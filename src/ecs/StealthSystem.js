/**
 * Hidden units, civilian traffic disguise and detection (U14 / AB31).
 *
 * Concealment modes:
 *   - `mirage`: `mirage-raider`, `stealth-tank`, `abilities.mirageStealth`
 *     Hidden moving or still; revealed briefly when firing or hit.
 *   - `infiltrator`: `saboteur`, `dug-in-gun`, `tunnel-entrance`, `minefield`,
 *     `abilities.infiltratorStealth` / `abilities.hiddenBuilding`
 *     Hidden until firing/triggered, adjacent enemy infantry (<= 1.5 tiles),
 *     or inside a detector radius (`field-engineer` detects mines at 3 tiles).
 *   - `crouch`: `wadi-runner`, `wadi-sharpshooter`, `thermal-cloak-marksman`,
 *     `abilities.crouchStealth`
 *     Hidden only while stationary and not recently firing or hit.
 *   - `nets`: open stands with `partEffects.netsOf` their side, as those of the Front, and the
 *     planes on them (B21). Hidden like `infiltrator`, but not while on fire.
 *   - `civilianDisguise`: unmodified `road-car`, `panel-van`, `pickup-truck`
 *     (`abilities.civilianDisguise`, no attack kit, unarmed) and closed
 *     `shutter-gun-ambush-van` (after 15 s unseen out of combat). Visible on
 *     the map as civilian traffic, but skipped by enemy auto-targeting unless
 *     explicitly ordered. Breaks on firing/passenger fire, within 3 tiles of
 *     an enemy detector/patrol, or within 4 tiles of an enemy non-wall building.
 *
 * Pure deterministic ECS logic: no PIXI, DOM, wall-clock timers, or Math.random.
 */

import { System } from "./System.js";
import {
    BuildingComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "./Component.js";
import { DEFAULT_TILE_SIZE } from "../map/TileMap.js";
import { areSidesEnemies, sideOf, teamKeyForSide } from "./combat/targeting.js";
import { isHiddenAmbushDefence } from "./building/baseDefences.js";

export const STEALTH_KINDS = Object.freeze({
    MIRAGE: "mirage",
    INFILTRATOR: "infiltrator",
    CROUCH: "crouch",
    CIVILIAN_DISGUISE: "civilianDisguise",
    NETS: "nets"
});

export const DEFAULT_STEALTH_RULES = Object.freeze({
    mirageRevealMs: 3500,
    infiltratorRevealMs: 4000,
    crouchRevealMs: 3000,
    civilianDisguiseBreakMs: 6000,
    shutterRedisguiseMs: 15000,
    adjacentInfantryTiles: 1.5,
    disguiseDetectorTiles: 3.0,
    disguiseBasePerimeterTiles: 4.0,
    flashSmokeRadiusTiles: 3.5,
    flashSmokeDurationMs: 6000
});

export const MIRAGE_IDS = Object.freeze(new Set(["mirage-raider", "stealth-tank"]));
export const INFILTRATOR_IDS = Object.freeze(new Set(["saboteur", "dug-in-gun", "tunnel-entrance", "minefield"]));
export const CROUCH_IDS = Object.freeze(new Set(["wadi-runner", "wadi-sharpshooter", "thermal-cloak-marksman"]));
export const CIVILIAN_DISGUISE_IDS = Object.freeze(new Set(["road-car", "panel-van", "pickup-truck"]));

export const DETECTOR_RADII_TILES = Object.freeze({
    "searchlight-tower": 7,
    "guard-tower": 8,
    "scaffold-guard-tower": 7,
    "alpine-guard-tower": 9,
    "listening-post": 8,
    "rangefinder-car": 7,
    "patrol-car": 5,
    "wadi-runner": 5,
    "survey-engineer": 4,
    "facility-shock-guard": 4,
    "field-engineer": 3,
    "breaching-tank": 3
});

function lookupDef(defs, id) {
    if (!defs || !id) return null;
    if (defs instanceof Map) return defs.get(id) ?? null;
    return defs[id] ?? null;
}

function entityTypeId(entity) {
    const unit = entity?.getComponent?.(UnitComponent);
    if (unit) return { isUnit: true, id: unit.unitType, comp: unit };
    const building = entity?.getComponent?.(BuildingComponent);
    if (building) return { isUnit: false, id: building.buildingType, comp: building };
    return null;
}

/** Whether a side hangs camouflage nets over this building. */
export const hasNets = (def, faction) => Boolean(def?.partEffects?.netsOf?.includes(faction));

/** Determine an entity's stealth or disguise mode, or `null` if ordinary. */
export function getStealthKind(entity, unitDefs = null, buildingDefs = null) {
    const info = entityTypeId(entity);
    if (!info) return null;
    const { isUnit, id, comp } = info;
    const def = isUnit ? lookupDef(unitDefs, id) : lookupDef(buildingDefs, id);

    if (isUnit ? comp.underNets : hasNets(def, comp.faction)) return STEALTH_KINDS.NETS;
    if (MIRAGE_IDS.has(id) || def?.abilities?.mirageStealth === true) {
        return STEALTH_KINDS.MIRAGE;
    }
    if (INFILTRATOR_IDS.has(id) || def?.abilities?.infiltratorStealth === true || def?.abilities?.hiddenBuilding === true || (!isUnit && isHiddenAmbushDefence(def, id))) {
        return STEALTH_KINDS.INFILTRATOR;
    }
    if (isUnit && (CROUCH_IDS.has(id) || def?.abilities?.crouchStealth === true)) {
        return STEALTH_KINDS.CROUCH;
    }
    if (isUnit) {
        if (comp.attackKitId === "shutter-gun-ambush-van" || def?.abilities?.shutterDisguise === true) {
            return STEALTH_KINDS.CIVILIAN_DISGUISE;
        }
        if (
            (CIVILIAN_DISGUISE_IDS.has(id) || def?.abilities?.civilianDisguise === true)
            && !comp.attackKitId
            && !def?.weapon
        ) {
            return STEALTH_KINDS.CIVILIAN_DISGUISE;
        }
    }
    return null;
}

function isDetectorBuilding(building) {
    return Boolean(building && building.buildingType && !building.isWall);
}

/**
 * Pure deterministic ECS stealth, civilian-traffic disguise and detector system.
 */
export class StealthSystem extends System {
    constructor(world, {
        tileSize = DEFAULT_TILE_SIZE,
        unitDefs = null,
        buildingDefs = null,
        rules = null,
        projectileSystem = null
    } = {}) {
        super(world);
        this.requiredComponents = [TransformComponent];
        this.priority = 1.5;
        this.tileSize = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
        this.unitDefs = unitDefs;
        this.buildingDefs = buildingDefs;
        this.rules = {
            ...DEFAULT_STEALTH_RULES,
            ...(rules && typeof rules === "object" ? rules : {})
        };

        this.revealedUntilMs = new Map(); // entityId -> timestamp ms
        this.disguiseBrokenUntilMs = new Map(); // entityId -> timestamp ms
        this.flashReveals = []; // { x, y, viewerTeamKey, radiusPx, untilMs }
        this._elapsedMs = 0;

        this._cacheTick = -1;
        this._detectors = [];
        this._infantry = [];
        this._baseBuildings = [];
        this._entitiesById = new Map();

        this._prevCanSeeEntity = null;
        this._projectileSystem = null;
        this._boundHandleImpact = (impact) => this._handleImpact(impact);

        if (world) {
            world.stealthSystem = this;
            if (typeof world.canSeeEntity === "function") {
                this._prevCanSeeEntity = world.canSeeEntity;
                const prev = this._prevCanSeeEntity;
                world.canSeeEntity = (faction, target) => (
                    prev(faction, target) && this.canSideSeeTarget(faction, target)
                );
            } else {
                world.canSeeEntity = (faction, target) => this.canSideSeeTarget(faction, target);
            }
        }

        const targetProj = projectileSystem
            ?? world?.systems?.find((s) => typeof s?.addImpactListener === "function")
            ?? null;
        if (targetProj) this.attachProjectileSystem(targetProj);
    }

    get nowMs() {
        return Number.isFinite(this.world?.simTimeMs) ? this.world.simTimeMs : this._elapsedMs;
    }

    attachProjectileSystem(projectileSystem) {
        if (this._projectileSystem === projectileSystem) return;
        this.detachProjectileSystem();
        if (projectileSystem && typeof projectileSystem.addImpactListener === "function") {
            projectileSystem.addImpactListener(this._boundHandleImpact);
            this._projectileSystem = projectileSystem;
        }
    }

    detachProjectileSystem() {
        if (this._projectileSystem && typeof this._projectileSystem.removeImpactListener === "function") {
            this._projectileSystem.removeImpactListener(this._boundHandleImpact);
        }
        this._projectileSystem = null;
    }

    destroy() {
        this.detachProjectileSystem();
        if (this.world) {
            if (this.world.stealthSystem === this) delete this.world.stealthSystem;
            if (this._prevCanSeeEntity) {
                this.world.canSeeEntity = this._prevCanSeeEntity;
            } else {
                delete this.world.canSeeEntity;
            }
        }
        super.destroy();
    }

    update(deltaTime) {
        if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;
        this._elapsedMs += Math.round(deltaTime * 1000);
        const now = this.nowMs;
        if (this.flashReveals.length > 0) {
            this.flashReveals = this.flashReveals.filter((r) => now < r.untilMs);
        }
        this._cacheTick = -1;
    }

    invalidateCache() {
        this._cacheTick = -1;
    }

    _ensureCache() {
        const tick = this.world?.tick ?? -2;
        if (tick >= 0 && this._cacheTick === tick) return;
        this._cacheTick = tick;
        this._detectors = [];
        this._infantry = [];
        this._baseBuildings = [];
        this._entitiesById.clear();

        if (!this.world?.entities) return;
        for (const entity of this.world.entities) {
            if (!entity?.active || entity.destroyed) continue;
            this._entitiesById.set(entity.id, entity);
            const pos = entity.getComponent?.(TransformComponent);
            if (!pos) continue;
            const info = entityTypeId(entity);
            if (!info) continue;
            const side = sideOf(entity);
            if (!side) continue;
            const teamKey = teamKeyForSide(side, this.world, info.comp.team);
            const radiusTiles = DETECTOR_RADII_TILES[info.id] ?? 0;
            if (radiusTiles > 0) {
                this._detectors.push({
                    entity,
                    id: info.id,
                    side,
                    teamKey,
                    x: pos.x,
                    y: pos.y,
                    radiusPx: radiusTiles * this.tileSize * ((entity.getComponent?.("GuardFatigueComponent")?.sightPermille ?? 1000) / 1000),
                    minesOnly: info.id === "field-engineer" || info.id === "breaching-tank"
                });
            }
            if (info.isUnit && (info.comp.unitClass === "infantry" || entity.getComponent?.(MovementComponent)?.movementClass === "infantry")) {
                this._infantry.push({ entity, side, teamKey, x: pos.x, y: pos.y });
            }
            if (!info.isUnit && isDetectorBuilding(info.comp)) {
                this._baseBuildings.push({ entity, side, teamKey, x: pos.x, y: pos.y });
            }
        }
    }

    _handleImpact(impact) {
        if (!impact?.hits) return;
        for (const hit of impact.hits) {
            if (hit?.target && hit.damage > 0) {
                this.notifyEntityDamaged(hit.target);
            }
        }
    }

    /** Reveal an entity after firing (and its transport if embarked). */
    notifyEntityFired(entity) {
        if (!entity) return;
        const kind = getStealthKind(entity, this.unitDefs, this.buildingDefs);
        const now = this.nowMs;
        if (kind === STEALTH_KINDS.MIRAGE) {
            this.revealedUntilMs.set(entity.id, now + this.rules.mirageRevealMs);
        } else if (kind === STEALTH_KINDS.INFILTRATOR) {
            this.revealedUntilMs.set(entity.id, now + this.rules.infiltratorRevealMs);
        } else if (kind === STEALTH_KINDS.CROUCH) {
            this.revealedUntilMs.set(entity.id, now + this.rules.crouchRevealMs);
        } else if (kind === STEALTH_KINDS.CIVILIAN_DISGUISE) {
            this.notifyDisguiseBroken(entity);
        }
        const unit = entity.getComponent?.(UnitComponent);
        if (unit?.embarkedInId !== null && unit?.embarkedInId !== undefined) {
            this.notifyPassengerFired(entity);
        }
    }

    /** Reveal the transport carrying an embarked passenger that fired. */
    notifyPassengerFired(passenger) {
        const unit = passenger?.getComponent?.(UnitComponent);
        if (!unit || unit.embarkedInId === null || unit.embarkedInId === undefined) return;
        this._ensureCache();
        const carrier = this._entitiesById.get(unit.embarkedInId);
        if (carrier) this.notifyDisguiseBroken(carrier);
    }

    /** Break civilian traffic disguise on `entity` (shutter van waits 15 s to re-disguise). */
    notifyDisguiseBroken(entity) {
        if (!entity) return;
        const unit = entity.getComponent?.(UnitComponent);
        const isShutter = unit?.attackKitId === "shutter-gun-ambush-van";
        const waitMs = isShutter ? this.rules.shutterRedisguiseMs : this.rules.civilianDisguiseBreakMs;
        this.disguiseBrokenUntilMs.set(entity.id, this.nowMs + waitMs);
    }

    /** Reveal an entity after taking damage. */
    notifyEntityDamaged(entity) {
        if (!entity) return;
        const kind = getStealthKind(entity, this.unitDefs, this.buildingDefs);
        const now = this.nowMs;
        if (kind === STEALTH_KINDS.MIRAGE) {
            this.revealedUntilMs.set(entity.id, now + this.rules.mirageRevealMs);
        } else if (kind === STEALTH_KINDS.INFILTRATOR || kind === STEALTH_KINDS.NETS) {
            this.revealedUntilMs.set(entity.id, now + this.rules.infiltratorRevealMs);
        } else if (kind === STEALTH_KINDS.CROUCH) {
            this.revealedUntilMs.set(entity.id, now + this.rules.crouchRevealMs);
        }
    }

    /** Trigger a Facility Shock Guard flash-smoke reveal pulse. */
    triggerFlashSmokeReveal(x, y, viewerSide, {
        radiusTiles = this.rules.flashSmokeRadiusTiles,
        durationMs = this.rules.flashSmokeDurationMs
    } = {}) {
        const viewerTeamKey = teamKeyForSide(viewerSide, this.world);
        if (!viewerTeamKey) return;
        this.flashReveals.push({
            x,
            y,
            viewerTeamKey,
            radiusPx: radiusTiles * this.tileSize,
            untilMs: this.nowMs + durationMs
        });
    }

    _isDetectedByFlash(x, y, viewerTeamKey) {
        const now = this.nowMs;
        for (const f of this.flashReveals) {
            if (now >= f.untilMs || f.viewerTeamKey !== viewerTeamKey) continue;
            if (Math.hypot(x - f.x, y - f.y) <= f.radiusPx) return true;
        }
        return false;
    }

    _isDetectedByEnemy(target, targetId, targetPos, viewerSide, { maxRadiusPx = Infinity, minesOnlyAllowed = true } = {}) {
        this._ensureCache();
        const viewerTeamKey = teamKeyForSide(viewerSide, this.world);
        if (!viewerTeamKey) return true;

        if (this._isDetectedByFlash(targetPos.x, targetPos.y, viewerTeamKey)) return true;

        const isMine = targetId === "minefield";
        for (const det of this._detectors) {
            if (det.teamKey !== viewerTeamKey) continue;
            if (det.minesOnly && (!minesOnlyAllowed || !isMine)) continue;
            const r = Math.min(det.radiusPx, maxRadiusPx);
            if (Math.hypot(targetPos.x - det.x, targetPos.y - det.y) <= r) return true;
        }
        return false;
    }

    /**
     * True if `viewerSide` can detect/see `target` through stealth (returns
     * `true` for ordinary non-stealth units and for civilian-disguised vehicles,
     * which remain visible on screen as civilian traffic).
     */
    canSideSeeTarget(viewerSide, target) {
        if (!viewerSide || !target) return true;
        const kind = getStealthKind(target, this.unitDefs, this.buildingDefs);
        if (!kind || kind === STEALTH_KINDS.CIVILIAN_DISGUISE) return true;

        const targetSide = sideOf(target);
        if (!targetSide || !areSidesEnemies(viewerSide, targetSide, this.world)) return true;

        const health = target.getComponent?.(HealthComponent);
        if (health?.isDead) return true;
        if (kind === STEALTH_KINDS.NETS && target.getComponent?.("BuildingFireComponent")?.onFire) return true;

        const now = this.nowMs;
        if (now < (this.revealedUntilMs.get(target.id) ?? 0)) return true;

        if (kind === STEALTH_KINDS.CROUCH) {
            const mv = target.getComponent?.(MovementComponent);
            if (mv?.isMoving) return true;
        }

        const pos = target.getComponent?.(TransformComponent);
        if (!pos) return true;

        if (this._isDetectedByEnemy(target, entityTypeId(target)?.id, pos, viewerSide)) return true;

        // Buried mines are revealed only by mine detectors, never ordinary infantry.
        const targetId = entityTypeId(target)?.id;
        if (targetId === "minefield" || target.hasComponent?.("MinefieldComponent")) {
            return false;
        }

        // Adjacent enemy infantry reveal any other hidden unit or building.
        const viewerTeamKey = teamKeyForSide(viewerSide, this.world);
        const adjPx = this.rules.adjacentInfantryTiles * this.tileSize;
        for (const inf of this._infantry) {
            if (inf.teamKey !== viewerTeamKey) continue;
            if (Math.hypot(pos.x - inf.x, pos.y - inf.y) <= adjPx) return true;
        }
        return false;
    }

    /**
     * True if `target` currently passes as harmless civilian traffic to `viewerSide`.
     */
    isDisguisedToSide(target, viewerSide) {
        if (!viewerSide || !target) return false;
        const kind = getStealthKind(target, this.unitDefs, this.buildingDefs);
        if (kind !== STEALTH_KINDS.CIVILIAN_DISGUISE) return false;

        const targetSide = sideOf(target);
        if (!targetSide || !areSidesEnemies(viewerSide, targetSide, this.world)) return false;

        if (this.nowMs < (this.disguiseBrokenUntilMs.get(target.id) ?? 0)) return false;

        const pos = target.getComponent?.(TransformComponent);
        if (!pos) return false;

        // Within 3 tiles of an enemy detector or patrol unit breaks disguise.
        const detPx = this.rules.disguiseDetectorTiles * this.tileSize;
        if (this._isDetectedByEnemy(target, entityTypeId(target)?.id, pos, viewerSide, { maxRadiusPx: detPx, minesOnlyAllowed: false })) {
            return false;
        }

        // Within 4 tiles of an enemy non-wall base building breaks disguise.
        const viewerTeamKey = teamKeyForSide(viewerSide, this.world);
        const perimPx = this.rules.disguiseBasePerimeterTiles * this.tileSize;
        for (const b of this._baseBuildings) {
            if (b.teamKey !== viewerTeamKey) continue;
            if (Math.hypot(pos.x - b.x, pos.y - b.y) <= perimPx) return false;
        }
        return true;
    }

    /**
     * True if `attacker` should skip auto-targeting `target` due to civilian
     * traffic disguise or stealth (explicit ATTACK orders on `target.id` bypass disguise).
     */
    shouldSkipAutoTarget(attacker, target) {
        if (!attacker || !target) return false;
        const kind = getStealthKind(target, this.unitDefs, this.buildingDefs);
        if (!kind) return false;
        const side = sideOf(attacker);
        if (!side) return false;

        if (kind === STEALTH_KINDS.CIVILIAN_DISGUISE) {
            const cmd = attacker.getComponent?.(CommandComponent);
            if (cmd?.currentCommand === "attack" && cmd.commandTarget?.targetId === target.id) {
                return false;
            }
            return this.isDisguisedToSide(target, side);
        }
        return !this.canSideSeeTarget(side, target);
    }
}

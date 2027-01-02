/**
 * Chemical Mortar residue, Geneva Cherenkovite catalyst sprayers and UN
 * flamethrower crystal burning (AB10 / AB11 / AB33 / Q87).
 *
 * - GEC Rocket-Assisted Chemical Mortar shells leave a small harvestable,
 *   reactive Cherenkovite residue patch on passable ground that triggers
 *   CrystalHazardSystem toxin damage and heal blocking for unprotected infantry.
 * - Geneva Cherenkovite chemical sprayers (`chem-sprayer-lance`,
 *   `chem-sprayer-jet`, `bio-crystal-sprayer`, `auto-chem-sprayer`) deal 0
 *   damage to closed vehicles (enforced in `targeting.js`), injure/kill
 *   infantry, garrisons, animals, trees and crops, rapidly nucleate regrowing
 *   Cherenkovite crystal fields (`2-4 s`) wherever organic things die, and
 *   slowly accumulate wet seed residue (`30-45 s`) on bare unpaved earth.
 * - UN flamethrowers (`flamethrower` on Crystal Burner, `tank-flamethrower` on
 *   Flame Tank, or any weapon/unit flagged `burnsCrystal`) burn back mortar
 *   residue, wet Cherenkovite seed residue, pending blooms, woods and live
 *   crystal fields, scorching the burned tiles for 90 s so crystal cannot
 *   re-nucleate, and clearing building garrisons.
 * - `GEC Foam Tender` (`washResidueArea`) washes unhardened wet seed residue
 *   and pending organic blooms clear without scorching the ground.
 *
 * Pure deterministic ECS logic: no PIXI, DOM, wall-clock timers, or Math.random.
 */

import {
    BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent
} from "../Component.js";
import { AnimalComponent, FarmComponent, ResourceNodeComponent } from "../ResourceComponents.js";
import { TransportComponent } from "../transport/UnitTransportSystem.js";
import { CRYSTAL_VARIANTS } from "./ResourceFieldSystem.js";
import { isInfantryUnit } from "./CrystalHazardSystem.js";
import { damageAgainst } from "../combat/damage.js";
import { isChemicalSprayerWeapon, isFlameStreamWeapon } from "../combat/targeting.js";
import { NEUTRAL_FACTION } from "../../data/gameData.js";
import { recordTownAttack } from "../../game/neutralTowns.js";
import { System } from "../System.js";
import { DEFAULT_TILE_SIZE, TERRAIN } from "../../map/TileMap.js";
import { applyCrystalResidueGroundMark } from "../../map/crystalGround.js";

export const DEFAULT_CHEMICAL_RESIDUE_RULES = Object.freeze({
    mortarWeaponIds: Object.freeze(["chemical-mortar-shell"]),
    mortarResidueAmount: 60,
    mortarTopUpAmount: 40,
    mortarMaxAmount: 200,
    mortarHarvestRate: 25,
    flameWeaponIds: Object.freeze(["flamethrower", "tank-flamethrower", "purge-flamethrower"]),
    sprayerWeaponIds: Object.freeze([
        "chem-sprayer-lance",
        "chem-sprayer-jet",
        "bio-crystal-sprayer",
        "auto-chem-sprayer"
    ]),
    flameBurnRadiusTiles: 1.2,
    tankFlameBurnRadiusTiles: 1.8,
    flameBurnAmount: 90,
    tankFlameBurnAmount: 180,
    defaultGroundSeedMs: 36000,
    defaultOrganicBloomMs: 3000,
    scorchDurationMs: 90000,
    burnOrderRadiusTiles: 5
});

export const DEFAULT_CHERENKOVITE_SPRAYER_RULES = Object.freeze({
    organicBloomMinSeconds: 2,
    organicBloomMaxSeconds: 4,
    organicBloomSeconds: 3,
    organicBloomAmount: 120,
    groundSeedMinSeconds: 30,
    groundSeedMaxSeconds: 45,
    groundSeedSeconds: 36,
    groundSeedAmount: 80,
    scorchLockSeconds: 90,
    maxMapCoverageShare: 0.25,
    foamWashRadiusTiles: 2.2,
    townSprayTrustPenalty: 8,
    coatedDurationMs: 6000
});

function tileKey(tx, ty) {
    return `${tx},${ty}`;
}

function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
}

function lookupUnitDef(unitDefs, unitType) {
    if (!unitDefs || !unitType) return null;
    if (unitDefs instanceof Map) return unitDefs.get(unitType) ?? null;
    return unitDefs[unitType] ?? null;
}

/** True if `weapon` leaves reactive Cherenkovite residue on impact. */
export function isChemicalMortarWeapon(weapon, rules = DEFAULT_CHEMICAL_RESIDUE_RULES) {
    if (!weapon) return false;
    if (weapon.leavesCrystalResidue === true) return true;
    return Array.isArray(rules?.mortarWeaponIds) && rules.mortarWeaponIds.includes(weapon.id);
}

/** True if `impact` is from a UN flamethrower or crystal-burning unit/weapon. */
export function isCrystalBurnWeapon(impact, unitDefs = null, rules = DEFAULT_CHEMICAL_RESIDUE_RULES) {
    const weapon = impact?.weapon;
    if (isFlameStreamWeapon(weapon)) return true;
    if (weapon?.id && Array.isArray(rules?.flameWeaponIds) && rules.flameWeaponIds.includes(weapon.id)) {
        return true;
    }
    const unit = impact?.attacker?.getComponent?.(UnitComponent);
    if (unit) {
        if (unit.burnsCrystal === true) return true;
        const def = lookupUnitDef(unitDefs, unit.unitType);
        if (def?.abilities?.burnsCrystal === true) return true;
    }
    return false;
}

/** True if `impact` is from a Geneva Cherenkovite catalyst sprayer (`Q87` / `AB11` / `AB33`). */
export function isCatalystSprayerWeapon(impact, unitDefs = null, rules = DEFAULT_CHEMICAL_RESIDUE_RULES) {
    const weapon = impact?.weapon;
    if (isChemicalSprayerWeapon(weapon)) return true;
    if (weapon?.id && Array.isArray(rules?.sprayerWeaponIds) && rules.sprayerWeaponIds.includes(weapon.id)) {
        return true;
    }
    const unit = impact?.attacker?.getComponent?.(UnitComponent);
    if (unit) {
        const def = lookupUnitDef(unitDefs, unit.unitType);
        if (def?.abilities?.seedsCrystal) return true;
    }
    return false;
}

function isOrganicEntity(entity, unitDefs = null) {
    if (!entity) return false;
    if (entity.hasComponent?.(AnimalComponent)) return true;
    return isInfantryUnit(entity, unitDefs);
}

function isTankFlameWeapon(weapon) {
    return weapon?.id === "tank-flamethrower";
}

function mixFnv(hash, str) {
    let h = hash >>> 0;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
}

/**
 * Deterministic ECS system handling chemical mortar Cherenkovite residue
 * patches, catalyst mist organic blooms, slow ground crystal seeding, Foam
 * Tender wash-off, and UN flamethrower sterilisation/scorching.
 */
export class ChemicalResidueSystem extends System {
    constructor(world, {
        tileMap = null,
        tileSize = DEFAULT_TILE_SIZE,
        unitDefs = null,
        rules = null,
        sprayerRules = null,
        match = null,
        projectileSystem = null,
        onSpawnResidue = null,
        onSpawnCrystal = null,
        onDrawCrystal = null,
        onClearCrystal = null,
        onDepletedChange = null,
        onOrganicSprayKill = null,
        onBloomEffect = null,
        onBurnoffEffect = null,
        onTreeBurn = null
    } = {}) {
        super(world);
        this.requiredComponents = [ResourceNodeComponent, TransformComponent];
        this.priority = 3.56; // right after CrystalHazardSystem (3.55)
        this.tileMap = tileMap;
        this.tileSize = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
        this.unitDefs = unitDefs;
        this.match = match;

        this.sprayerRules = {
            ...DEFAULT_CHERENKOVITE_SPRAYER_RULES,
            ...(sprayerRules && typeof sprayerRules === "object" ? sprayerRules : {})
        };
        const scorchMs = rules?.scorchDurationMs !== undefined
            ? Number(rules.scorchDurationMs)
            : Number(this.sprayerRules.scorchLockSeconds) * 1000;
        this.rules = {
            ...DEFAULT_CHEMICAL_RESIDUE_RULES,
            ...(rules && typeof rules === "object" ? rules : {}),
            scorchDurationMs: Number.isFinite(scorchMs) ? scorchMs : DEFAULT_CHEMICAL_RESIDUE_RULES.scorchDurationMs
        };
        if (rules?.mortarWeaponIds) this.rules.mortarWeaponIds = [...rules.mortarWeaponIds];
        if (rules?.flameWeaponIds) this.rules.flameWeaponIds = [...rules.flameWeaponIds];
        if (rules?.sprayerWeaponIds) this.rules.sprayerWeaponIds = [...rules.sprayerWeaponIds];

        this.onSpawnResidue = typeof onSpawnResidue === "function" ? onSpawnResidue : null;
        this.onSpawnCrystal = typeof onSpawnCrystal === "function" ? onSpawnCrystal : null;
        this.onDrawCrystal = typeof onDrawCrystal === "function" ? onDrawCrystal : null;
        this.onClearCrystal = typeof onClearCrystal === "function" ? onClearCrystal : null;
        this.onDepletedChange = typeof onDepletedChange === "function" ? onDepletedChange : null;
        this.onOrganicSprayKill = typeof onOrganicSprayKill === "function" ? onOrganicSprayKill : null;
        this.onBloomEffect = typeof onBloomEffect === "function" ? onBloomEffect : null;
        this.onBurnoffEffect = typeof onBurnoffEffect === "function" ? onBurnoffEffect : null;
        this.onTreeBurn = typeof onTreeBurn === "function" ? onTreeBurn : null;

        this.scorchedUntilMs = new Map();
        this.wetSeedTiles = new Map();
        this.pendingOrganicBlooms = [];
        this._elapsedMs = 0;
        this._projectileSystem = null;
        this._boundHandleImpact = (impact) => this.handleImpact(impact);

        if (this.world) {
            this.world.chemicalResidueSystem = this;
        }

        const targetProj = projectileSystem
            ?? world?.systems?.find((s) => typeof s?.addImpactListener === "function")
            ?? null;
        if (targetProj) this.attachProjectileSystem(targetProj);
    }

    get nowMs() {
        return Number.isFinite(this.world?.simTimeMs) ? this.world.simTimeMs : this._elapsedMs;
    }

    get _activeMatch() {
        return this.match ?? this.world?.match ?? null;
    }

    _bloomDurationMs(unitDef = null) {
        const raw = Number(unitDef?.abilities?.seedsCrystal?.organicBloomSeconds);
        const sec = Number.isFinite(raw) && raw > 0 ? raw : this.sprayerRules.organicBloomSeconds;
        return Math.round(clamp(sec, this.sprayerRules.organicBloomMinSeconds, this.sprayerRules.organicBloomMaxSeconds) * 1000);
    }

    _groundSeedDurationMs(unitDef = null) {
        const raw = Number(unitDef?.abilities?.seedsCrystal?.groundSeedSeconds);
        const sec = Number.isFinite(raw) && raw > 0 ? raw : this.sprayerRules.groundSeedSeconds;
        return Math.round(clamp(sec, this.sprayerRules.groundSeedMinSeconds, this.sprayerRules.groundSeedMaxSeconds) * 1000);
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
        if (this.world?.chemicalResidueSystem === this) {
            this.world.chemicalResidueSystem = null;
        }
        this.destroyed = true;
    }

    /** True if tile `(tx, ty)` is currently scorched by UN flamethrowers. */
    isTileScorched(tx, ty) {
        const until = this.scorchedUntilMs.get(tileKey(tx, ty));
        return until !== undefined && this.nowMs < until;
    }

    /** Number of distinct tiles holding active, non-depleted Cherenkovite crystal nodes. */
    countLiveCrystalTiles() {
        const seen = new Set();
        if (!this.world?.getEntitiesWith) return 0;
        for (const entity of this.world.getEntitiesWith(ResourceNodeComponent, TransformComponent)) {
            if (!entity?.active || entity.destroyed) continue;
            const node = entity.getComponent(ResourceNodeComponent);
            if (!node || node.resourceType !== "crystal" || node.depleted || node.currentAmount <= 0) continue;
            const pos = entity.getComponent(TransformComponent);
            if (!pos) continue;
            seen.add(tileKey(Math.floor(pos.x / this.tileSize), Math.floor(pos.y / this.tileSize)));
        }
        return seen.size;
    }

    /** True if live crystal tiles have reached the EC29 map coverage cap. */
    isAtCrystalCoverageCap() {
        const cap = Number(this.sprayerRules.maxMapCoverageShare);
        if (!Number.isFinite(cap) || cap <= 0) return true;
        if (!this.tileMap || !this.tileMap.width || !this.tileMap.height) return false;
        const limit = Math.floor(this.tileMap.width * this.tileMap.height * cap);
        return this.countLiveCrystalTiles() >= limit;
    }

    _hasBuildingFootprintAt(tx, ty) {
        if (!this.world?.getEntitiesWith) return false;
        const cx = (tx + 0.5) * this.tileSize;
        const cy = (ty + 0.5) * this.tileSize;
        for (const entity of this.world.getEntitiesWith(BuildingComponent, TransformComponent)) {
            if (!entity?.active || entity.destroyed) continue;
            const b = entity.getComponent(BuildingComponent);
            const pos = entity.getComponent(TransformComponent);
            if (!b || !pos) continue;
            const hw = (Number(b.footprintWidth) || this.tileSize) * 0.5;
            const hh = (Number(b.footprintHeight) || this.tileSize) * 0.5;
            if (Math.abs(cx - pos.x) < hw && Math.abs(cy - pos.y) < hh) {
                return true;
            }
        }
        return false;
    }

    /** True if `(tx, ty)` can receive slow bare-ground wet Cherenkovite seeding. */
    canSeedGroundAt(tx, ty) {
        if (this.isTileScorched(tx, ty)) return false;
        if (this.isAtCrystalCoverageCap()) return false;
        if (this._hasBuildingFootprintAt(tx, ty)) return false;
        const existing = this._findCrystalNodeAt(tx, ty);
        if (existing && !existing.node.depleted && existing.node.currentAmount > 0) return false;
        if (!this.tileMap) return true;
        if (!this.tileMap.inBounds(tx, ty)) return false;
        const terrain = this.tileMap.getTerrain(tx, ty);
        if (
            terrain === TERRAIN.WATER
            || terrain === TERRAIN.CLIFF
            || terrain === TERRAIN.ROAD
            || terrain === TERRAIN.BRIDGE
            || terrain === TERRAIN.CRYSTAL
        ) {
            return false;
        }
        if (this.tileMap.isOccupied?.(tx, ty, "infantry")) return false;
        return true;
    }

    /** True if `(tx, ty)` can nucleate a fast organic-death Cherenkovite bloom. */
    canBloomOrganicAt(tx, ty) {
        if (this.isTileScorched(tx, ty)) return false;
        const existing = this._findCrystalNodeAt(tx, ty);
        if (existing && !existing.node.depleted && existing.node.currentAmount > 0) return true;
        if (this.isAtCrystalCoverageCap()) return false;
        if (!this.tileMap) return true;
        if (!this.tileMap.inBounds(tx, ty)) return false;
        const terrain = this.tileMap.getTerrain(tx, ty);
        if (terrain === TERRAIN.WATER || terrain === TERRAIN.CLIFF || terrain === TERRAIN.BRIDGE) {
            return false;
        }
        return true;
    }

    addWetSeed(tx, ty, data = {}) {
        const key = tileKey(tx, ty);
        if (this.isTileScorched(tx, ty)) return false;
        const existing = this.wetSeedTiles.get(key);
        if (existing) {
            // Keep the earliest planted timestamp so continuous spraying doesn't reset progress.
            this.wetSeedTiles.set(key, {
                ...existing,
                ...data,
                tx,
                ty,
                plantedAtMs: existing.plantedAtMs ?? data.plantedAtMs ?? this.nowMs,
                seedReadyAtMs: Math.min(
                    existing.seedReadyAtMs ?? Infinity,
                    data.seedReadyAtMs ?? Infinity
                )
            });
            return true;
        }
        this.wetSeedTiles.set(key, {
            tx,
            ty,
            plantedAtMs: data.plantedAtMs ?? this.nowMs,
            ...data
        });
        return true;
    }

    getWetSeed(tx, ty) {
        return this.wetSeedTiles.get(tileKey(tx, ty)) ?? null;
    }

    clearWetSeed(tx, ty) {
        return this.wetSeedTiles.delete(tileKey(tx, ty));
    }

    /** Visual growth stage (`0` absent, `1..3` wet seed maturing) for GV113 rendering. */
    getGroundSeedStage(tx, ty) {
        const seed = this.getWetSeed(tx, ty);
        if (!seed || !Number.isFinite(seed.plantedAtMs) || !Number.isFinite(seed.seedReadyAtMs)) {
            return seed ? 1 : 0;
        }
        const total = Math.max(1, seed.seedReadyAtMs - seed.plantedAtMs);
        const progress = clamp((this.nowMs - seed.plantedAtMs) / total, 0, 1);
        if (progress < 1 / 3) return 1;
        if (progress < 2 / 3) return 2;
        return 3;
    }

    /** Create or reinforce a live, regrowing, harvestable cyan-blue Cherenkovite crystal tile. */
    spawnRegrowingCrystal(tx, ty, amount = this.sprayerRules.organicBloomAmount) {
        if (this.isTileScorched(tx, ty)) return null;
        const qty = Math.max(1, Math.round(Number(amount) || this.sprayerRules.organicBloomAmount));
        const existing = this._findCrystalNodeAt(tx, ty);
        if (existing) {
            if (existing.node.maxAmount < qty) existing.node.maxAmount = qty;
            existing.node.regrows = true;
            if (existing.node.regenerationRate <= 0) {
                existing.node.regenerationRate = CRYSTAL_VARIANTS.green.regrowPerSecond;
            }
            existing.node.addAmount(qty);
            this.onDepletedChange?.(existing.pos, false);
            return existing.entity;
        }
        if (this.isAtCrystalCoverageCap()) return null;

        const maxAmount = Math.max(CRYSTAL_VARIANTS.green.maxAmount, qty);
        if (this.tileMap?.ground) {
            applyCrystalResidueGroundMark(this.tileMap, (tx + 0.5) * this.tileSize, (ty + 0.5) * this.tileSize, {
                radiusTiles: 1.4,
                intensity: 120,
                tileSize: this.tileSize
            });
        }
        if (this.onSpawnCrystal) {
            const spawned = this.onSpawnCrystal({
                tx,
                ty,
                amount: qty,
                maxAmount,
                rich: false,
                regrows: true
            });
            if (spawned) {
                if (this.tileMap?.inBounds?.(tx, ty) && this.tileMap.getTerrain(tx, ty) !== TERRAIN.CRYSTAL) {
                    this.tileMap.setTerrain(tx, ty, TERRAIN.CRYSTAL);
                }
                this.onDrawCrystal?.(tx, ty, false);
                return spawned;
            }
        }

        const entity = this.world.createEntity();
        entity.addComponent(new TransformComponent((tx + 0.5) * this.tileSize, (ty + 0.5) * this.tileSize));
        const node = new ResourceNodeComponent("crystal", maxAmount, CRYSTAL_VARIANTS.green.harvestRate, {
            variant: "green",
            rich: false,
            regrows: true,
            regenerationRate: CRYSTAL_VARIANTS.green.regrowPerSecond
        });
        node.addAmount(qty - maxAmount);
        entity.addComponent(node);
        this.world.refreshEntity(entity);
        if (this.tileMap?.inBounds?.(tx, ty) && this.tileMap.getTerrain(tx, ty) !== TERRAIN.CRYSTAL) {
            this.tileMap.setTerrain(tx, ty, TERRAIN.CRYSTAL);
        }
        this.onDrawCrystal?.(tx, ty, false);
        return entity;
    }

    /** Called when an organic unit dies while coated in active Cherenkovite spray. */
    notifyCoatedOrganicDeath(entity, x, y, bloomMs = this._bloomDurationMs()) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
        return this._queueOrganicBloom(entity, x, y, bloomMs, {
            amount: this.sprayerRules.organicBloomAmount,
            cause: "coated-death"
        });
    }

    /** Wash away unhardened wet seed residue and pending blooms (GEC Foam Tender / AB14). */
    washResidueArea(worldX, worldY, radiusTiles = this.sprayerRules.foamWashRadiusTiles) {
        const size = this.tileSize;
        const maxDistSq = (radiusTiles * size) * (radiusTiles * size);
        const washedTiles = [];

        for (const [key, seed] of this.wetSeedTiles) {
            const cx = (seed.tx + 0.5) * size;
            const cy = (seed.ty + 0.5) * size;
            if (((cx - worldX) ** 2 + (cy - worldY) ** 2) <= maxDistSq + 1e-6) {
                this.wetSeedTiles.delete(key);
                washedTiles.push({ tx: seed.tx, ty: seed.ty });
            }
        }

        const keptBlooms = [];
        let washedBlooms = 0;
        for (const bloom of this.pendingOrganicBlooms) {
            const cx = Number.isFinite(bloom.x) ? bloom.x : (bloom.tx + 0.5) * size;
            const cy = Number.isFinite(bloom.y) ? bloom.y : (bloom.ty + 0.5) * size;
            if (((cx - worldX) ** 2 + (cy - worldY) ** 2) <= maxDistSq + 1e-6) {
                washedBlooms++;
            } else {
                keptBlooms.push(bloom);
            }
        }
        this.pendingOrganicBlooms = keptBlooms;

        return { washedTiles, washedBlooms };
    }

    update(deltaTime) {
        if (this.destroyed || !Number.isFinite(deltaTime) || deltaTime <= 0) return;
        this._elapsedMs += Math.round(deltaTime * 1000);

        const now = this.nowMs;
        for (const [key, until] of this.scorchedUntilMs) {
            if (now >= until) this.scorchedUntilMs.delete(key);
        }
        this._burnAsOrdered();

        if (this.pendingOrganicBlooms.length > 0) {
            const pending = [];
            const due = [];
            for (const entry of this.pendingOrganicBlooms) {
                if (now >= entry.bloomAtMs) due.push(entry);
                else pending.push(entry);
            }
            this.pendingOrganicBlooms = pending;
            due.sort((a, b) => (a.bloomAtMs - b.bloomAtMs) || (a.tx - b.tx) || (a.ty - b.ty) || ((a.entityId ?? -1) - (b.entityId ?? -1)));
            for (const entry of due) {
                if (this.canBloomOrganicAt(entry.tx, entry.ty)) {
                    this.spawnRegrowingCrystal(entry.tx, entry.ty, entry.amount ?? this.sprayerRules.organicBloomAmount);
                    this.wetSeedTiles.delete(tileKey(entry.tx, entry.ty));
                    this.onBloomEffect?.({ ...entry, kind: "organic-bloom" });
                }
            }
        }

        if (this.wetSeedTiles.size > 0) {
            const ready = [];
            for (const [key, seed] of this.wetSeedTiles) {
                if (Number.isFinite(seed.seedReadyAtMs) && now >= seed.seedReadyAtMs) {
                    ready.push({ key, seed });
                }
            }
            ready.sort((a, b) => (a.seed.tx - b.seed.tx) || (a.seed.ty - b.seed.ty));
            for (const { key, seed } of ready) {
                this.wetSeedTiles.delete(key);
                if (this.canSeedGroundAt(seed.tx, seed.ty)) {
                    this.spawnRegrowingCrystal(seed.tx, seed.ty, seed.amount ?? this.sprayerRules.groundSeedAmount);
                    this.onBloomEffect?.({
                        tx: seed.tx,
                        ty: seed.ty,
                        x: (seed.tx + 0.5) * this.tileSize,
                        y: (seed.ty + 0.5) * this.tileSize,
                        kind: "ground-seed"
                    });
                }
            }
        }
    }

    /** Whether a soldier or tank can be sent to burn crystals: a flamethrower that it aims itself. */
    burnsCrystal(entity) {
        const def = entity?.active ? lookupUnitDef(this.unitDefs, entity.getComponent(UnitComponent)?.unitType) : null;
        return Boolean(def?.abilities?.burnsCrystal === true && def.class !== "aircraft" && entity.getComponent(CombatComponent)?.weapon);
    }

    hasCrystalAt(x, y) {
        const node = this._findCrystalNodeAt(Math.floor(x / this.tileSize), Math.floor(y / this.tileSize))?.node;
        return Boolean(node && !node.depleted && node.currentAmount > 0);
    }

    /** The live crystal nearest to `from` within `tiles` of `spot`. */
    _nearestCrystal(spot, from, tiles) {
        const size = this.tileSize;
        const tx0 = Math.floor(spot.x / size);
        const ty0 = Math.floor(spot.y / size);
        let best = null;
        for (let ty = ty0 - tiles; ty <= ty0 + tiles; ty++) {
            for (let tx = tx0 - tiles; tx <= tx0 + tiles; tx++) {
                const at = { x: (tx + 0.5) * size, y: (ty + 0.5) * size };
                if (Math.hypot(tx - tx0, ty - ty0) > tiles || !this.hasCrystalAt(at.x, at.y)) continue;
                const away = Math.hypot(at.x - from.x, at.y - from.y);
                if (!best || away < best.away) best = { ...at, away };
            }
        }
        return best;
    }

    /** Whoever was sent to burn crystals walks up to them, burns one after the other, and is done when none is left near. */
    _burnAsOrdered() {
        for (const entity of this.world?.getEntitiesWith?.(CommandComponent, CombatComponent) ?? []) {
            const orders = entity.active ? entity.getComponent(CommandComponent) : null;
            if (orders?.currentCommand !== "harvest" || !this.burnsCrystal(entity)) continue;
            const combat = entity.getComponent(CombatComponent);
            const move = entity.getComponent(MovementComponent);
            if (combat.target?.active) continue; // somebody shoots at them: that comes first
            const here = entity.getComponent(TransformComponent);
            const crystal = this._nearestCrystal(orders.commandTarget, here, this.rules.burnOrderRadiusTiles);
            if (!crystal) {
                move?.stop();
                orders.finishCommand(this.world);
                continue;
            }
            if (crystal.away > combat.range * 0.85) {
                if (move && !move.isMoving) move.setTarget(crystal.x, crystal.y);
                continue;
            }
            if (move?.isMoving) move.stop();
            const now = combat.simNow();
            if (!combat.canAttack(now)) continue;
            here.rotation = Math.atan2(crystal.y - here.y, crystal.x - here.x);
            combat.attack(now);
            this._projectileSystem?.fireAtPoint(entity, crystal.x, crystal.y, combat);
        }
    }

    /** Handle a resolved ProjectileSystem impact event. */
    handleImpact(impact) {
        if (!impact || !Number.isFinite(impact.x) || !Number.isFinite(impact.y)) return;

        if (isChemicalMortarWeapon(impact.weapon, this.rules)) {
            this.depositMortarResidue(impact.x, impact.y);
        }
        if (isCrystalBurnWeapon(impact, this.unitDefs, this.rules)) {
            const tank = isTankFlameWeapon(impact.weapon);
            this.burnCrystalArea(
                impact.x,
                impact.y,
                tank ? this.rules.tankFlameBurnRadiusTiles : this.rules.flameBurnRadiusTiles,
                tank ? this.rules.tankFlameBurnAmount : this.rules.flameBurnAmount
            );
            this._damageGarrisons(impact, "fire");
        }
        if (isCatalystSprayerWeapon(impact, this.unitDefs, this.rules)) {
            this._handleCatalystSprayerImpact(impact);
        }
    }

    _damageGarrisons(impact, damageType, onKill = null) {
        const hits = Array.isArray(impact?.hits) ? impact.hits : [];
        const infantryDmg = impact?.weapon?.versus && "none" in impact.weapon.versus
            ? damageAgainst(impact.weapon, "none")
            : Math.max(0, Math.round(Number(impact?.weapon?.damage) || 0));
        if (infantryDmg <= 0) return;

        for (const hit of hits) {
            const target = hit?.target;
            if (!target) continue;
            const building = target.getComponent?.(BuildingComponent);
            if (!building) continue;
            const transport = target.getComponent?.(TransportComponent);
            const garrisonIds = transport?.passengerIds ?? building.garrisonIds ?? null;
            if (!Array.isArray(garrisonIds) || garrisonIds.length === 0) continue;

            const tPos = target.getComponent?.(TransformComponent);
            const tx = tPos?.x ?? impact.x;
            const ty = tPos?.y ?? impact.y;
            for (const pid of [...garrisonIds]) {
                const occupant = this.world?.getEntityById?.(pid);
                if (!occupant || occupant.destroyed) continue;
                const occHp = occupant.getComponent?.(HealthComponent);
                if (!occHp || occHp.isDead) continue;
                occHp.takeDamage(infantryDmg, damageType, impact.attackerSide ?? null);
                if (occHp.isDead) {
                    occupant.active = false;
                    if (onKill) onKill(occupant, tx, ty);
                }
            }
        }
    }

    /** Seed bare passable ground tiles with wet Cherenkovite catalyst mist. */
    seedCatalystMistArea(
        worldX,
        worldY,
        radiusTiles = 0.9,
        { attackerSide = null, groundSeedMs = this._groundSeedDurationMs() } = {}
    ) {
        const size = this.tileSize;
        const centerTx = Math.floor(worldX / size);
        const centerTy = Math.floor(worldY / size);
        const span = Math.ceil(Math.max(0, radiusTiles));
        const maxDistSq = (radiusTiles * size) * (radiusTiles * size);
        const seeded = [];

        for (let dy = -span; dy <= span; dy++) {
            for (let dx = -span; dx <= span; dx++) {
                const tx = centerTx + dx;
                const ty = centerTy + dy;
                const cx = (tx + 0.5) * size;
                const cy = (ty + 0.5) * size;
                if (((cx - worldX) ** 2 + (cy - worldY) ** 2) > maxDistSq + 1e-6) continue;
                if (!this.canSeedGroundAt(tx, ty)) continue;
                const ok = this.addWetSeed(tx, ty, {
                    kind: "catalyst-mist",
                    attackerSide,
                    plantedAtMs: this.nowMs,
                    seedReadyAtMs: this.nowMs + groundSeedMs,
                    amount: this.sprayerRules.groundSeedAmount
                });
                if (ok) seeded.push({ tx, ty });
            }
        }
        return seeded;
    }

    _queueOrganicBloom(entity, x, y, organicBloomMs, { amount = this.sprayerRules.organicBloomAmount, cause = "spray-kill" } = {}) {
        const tx = Math.floor(x / this.tileSize);
        const ty = Math.floor(y / this.tileSize);
        if (this.isTileScorched(tx, ty)) return null;
        const entityId = entity?.id ?? null;
        if (entityId !== null && this.pendingOrganicBlooms.some((b) => b.entityId === entityId)) {
            return null;
        }
        const entry = {
            entityId,
            x,
            y,
            tx,
            ty,
            amount: Math.max(1, Math.round(Number(amount) || this.sprayerRules.organicBloomAmount)),
            cause,
            plantedAtMs: this.nowMs,
            bloomAtMs: this.nowMs + organicBloomMs
        };
        this.pendingOrganicBlooms.push(entry);
        this.onOrganicSprayKill?.(entry);
        return entry;
    }

    _applyTownSprayPenalty(impact) {
        const match = this._activeMatch;
        const side = impact?.attackerSide;
        if (!match || !Array.isArray(match.neutralTowns) || !side || side === NEUTRAL_FACTION) return;
        const penalty = Number(this.sprayerRules.townSprayTrustPenalty) || 0;
        if (penalty <= 0) return;

        for (const town of match.neutralTowns) {
            if (!town) continue;
            const cx = (town.x + 0.5) * this.tileSize;
            const cy = (town.y + 0.5) * this.tileSize;
            const rPx = Math.max(1, Number(town.radius) || 6) * this.tileSize;
            if (((impact.x - cx) ** 2 + (impact.y - cy) ** 2) <= rPx * rPx) {
                recordTownAttack(match, town.id, side, penalty);
                break;
            }
        }
    }

    _sprayTreesAndCrops(worldX, worldY, radiusTiles, organicBloomMs) {
        const size = this.tileSize;
        const centerTx = Math.floor(worldX / size);
        const centerTy = Math.floor(worldY / size);
        const span = Math.ceil(Math.max(0, radiusTiles));
        const maxDistSq = (radiusTiles * size) * (radiusTiles * size);

        if (this.tileMap) {
            for (let dy = -span; dy <= span; dy++) {
                for (let dx = -span; dx <= span; dx++) {
                    const tx = centerTx + dx;
                    const ty = centerTy + dy;
                    if (!this.tileMap.inBounds(tx, ty)) continue;
                    const cx = (tx + 0.5) * size;
                    const cy = (ty + 0.5) * size;
                    if (((cx - worldX) ** 2 + (cy - worldY) ** 2) > maxDistSq + 1e-6) continue;
                    if (this.tileMap.getTerrain(tx, ty) === TERRAIN.TREES) {
                        this.tileMap.setTerrain(tx, ty, TERRAIN.GROUND);
                        this._queueOrganicBloom(null, cx, cy, organicBloomMs, { cause: "tree" });
                    }
                }
            }
        }

        if (this.world?.getEntitiesWith) {
            for (const entity of this.world.getEntitiesWith(FarmComponent)) {
                if (!entity?.active || entity.destroyed) continue;
                const farm = entity.getComponent(FarmComponent);
                const fields = Array.isArray(farm?.fields) ? farm.fields : [];
                for (const field of fields) {
                    const ftx = Math.trunc(field.x ?? field.tx ?? 0);
                    const fty = Math.trunc(field.y ?? field.ty ?? 0);
                    const cx = (ftx + 0.5) * size;
                    const cy = (fty + 0.5) * size;
                    if (((cx - worldX) ** 2 + (cy - worldY) ** 2) <= maxDistSq + 1e-6) {
                        if (!this.pendingOrganicBlooms.some((b) => b.tx === ftx && b.ty === fty && b.cause === "crop")) {
                            this._queueOrganicBloom(null, cx, cy, organicBloomMs, { cause: "crop" });
                        }
                    }
                }
            }
        }
    }

    _handleCatalystSprayerImpact(impact) {
        const unit = impact?.attacker?.getComponent?.(UnitComponent);
        const def = unit ? lookupUnitDef(this.unitDefs, unit.unitType) : null;
        const groundSeedMs = this._groundSeedDurationMs(def);
        const organicBloomMs = this._bloomDurationMs(def);
        const radiusTiles = Number(impact?.weapon?.splash?.radius) > 0
            ? Number(impact.weapon.splash.radius)
            : 0.9;

        this.seedCatalystMistArea(impact.x, impact.y, radiusTiles, {
            attackerSide: impact.attackerSide ?? null,
            groundSeedMs
        });
        this._sprayTreesAndCrops(impact.x, impact.y, radiusTiles, organicBloomMs);
        this._applyTownSprayPenalty(impact);

        const hits = Array.isArray(impact?.hits) ? impact.hits : [];
        for (const hit of hits) {
            const target = hit?.target;
            if (!target) continue;
            if (hit.killed && isOrganicEntity(target, this.unitDefs)) {
                const tPos = target.getComponent?.(TransformComponent);
                this._queueOrganicBloom(target, tPos?.x ?? impact.x, tPos?.y ?? impact.y, organicBloomMs);
            }
        }

        // Pressurized catalyst mist seeps into garrisoned buildings to injure/kill infantry inside.
        this._damageGarrisons(impact, "chem", (occupant, tx, ty) => {
            this._queueOrganicBloom(occupant, tx, ty, organicBloomMs, { cause: "garrison" });
        });
    }

    /** True if `(tx, ty)` can receive chemical mortar crystal residue. */
    canDepositAt(tx, ty) {
        if (this.isTileScorched(tx, ty)) return false;
        if (!this.tileMap) return true;
        if (!this.tileMap.inBounds(tx, ty)) return false;
        const terrain = this.tileMap.getTerrain(tx, ty);
        if (terrain === TERRAIN.WATER || terrain === TERRAIN.CLIFF || terrain === TERRAIN.BRIDGE) return false;
        if (this.tileMap.isOccupied?.(tx, ty, "infantry")) return false;
        return true;
    }

    _findCrystalNodeAt(tx, ty) {
        if (!this.world?.getEntitiesWith) return null;
        for (const entity of this.world.getEntitiesWith(ResourceNodeComponent, TransformComponent)) {
            if (!entity?.active || entity.destroyed) continue;
            const node = entity.getComponent(ResourceNodeComponent);
            if (!node || node.resourceType !== "crystal") continue;
            const pos = entity.getComponent(TransformComponent);
            if (!pos) continue;
            if (Math.floor(pos.x / this.tileSize) === tx && Math.floor(pos.y / this.tileSize) === ty) {
                return { entity, node, pos };
            }
        }
        return null;
    }

    /** Leave or reinforce a harvestable Cherenkovite residue patch at `(worldX, worldY)`. */
    depositMortarResidue(worldX, worldY) {
        const tx = Math.floor(worldX / this.tileSize);
        const ty = Math.floor(worldY / this.tileSize);
        if (!this.canDepositAt(tx, ty)) return null;

        const existing = this._findCrystalNodeAt(tx, ty);
        if (existing) {
            if (existing.node.ephemeralResidue && existing.node.maxAmount < this.rules.mortarMaxAmount) {
                existing.node.maxAmount = this.rules.mortarMaxAmount;
            }
            existing.node.addAmount(this.rules.mortarTopUpAmount);
            return existing.entity;
        }

        const amount = this.rules.mortarResidueAmount;
        if (this.tileMap?.ground) {
            applyCrystalResidueGroundMark(this.tileMap, (tx + 0.5) * this.tileSize, (ty + 0.5) * this.tileSize, {
                radiusTiles: 1.2,
                intensity: 110,
                tileSize: this.tileSize
            });
        }
        if (this.onSpawnResidue) {
            return this.onSpawnResidue({ tx, ty, amount, maxAmount: this.rules.mortarMaxAmount }) ?? null;
        }

        const entity = this.world.createEntity();
        entity.addComponent(new TransformComponent((tx + 0.5) * this.tileSize, (ty + 0.5) * this.tileSize));
        const node = new ResourceNodeComponent("crystal", this.rules.mortarMaxAmount, this.rules.mortarHarvestRate, {
            variant: "green",
            rich: false,
            regenerationRate: 0
        });
        node.currentAmount = amount;
        node.ephemeralResidue = true;
        entity.addComponent(node);
        this.world.refreshEntity(entity);
        if (this.onDrawCrystal) this.onDrawCrystal(tx, ty, false);
        return entity;
    }

    /** Burn back live crystal fields, mortar patches, wet seeds, pending blooms and trees around `(worldX, worldY)`. */
    burnCrystalArea(worldX, worldY, radiusTiles = this.rules.flameBurnRadiusTiles, burnAmount = this.rules.flameBurnAmount) {
        const size = this.tileSize;
        const centerTx = Math.floor(worldX / size);
        const centerTy = Math.floor(worldY / size);
        const span = Math.ceil(Math.max(0, radiusTiles));
        const maxDistSq = (radiusTiles * size) * (radiusTiles * size);
        const scorchUntil = this.nowMs + this.rules.scorchDurationMs;
        const burnedTiles = [];
        const burnedKeySet = new Set();
        let hadBurnoff = false;

        for (let dy = -span; dy <= span; dy++) {
            for (let dx = -span; dx <= span; dx++) {
                const tx = centerTx + dx;
                const ty = centerTy + dy;
                const cx = (tx + 0.5) * size;
                const cy = (ty + 0.5) * size;
                if (((cx - worldX) ** 2 + (cy - worldY) ** 2) > maxDistSq + 1e-6) continue;
                const key = tileKey(tx, ty);
                if (this.wetSeedTiles.delete(key)) hadBurnoff = true;
                this.scorchedUntilMs.set(key, scorchUntil);
                burnedTiles.push({ tx, ty });
                burnedKeySet.add(key);

                if (this.tileMap?.inBounds?.(tx, ty) && this.tileMap.getTerrain(tx, ty) === TERRAIN.TREES) {
                    this.tileMap.setTerrain(tx, ty, TERRAIN.EARTH);
                    hadBurnoff = true;
                    this.onTreeBurn?.({ tx, ty });
                }

                const existing = this._findCrystalNodeAt(tx, ty);
                if (!existing || existing.node.depleted || existing.node.currentAmount <= 0) continue;
                hadBurnoff = true;
                existing.node.harvest(burnAmount);
                if (existing.node.depleted) {
                    if (existing.node.ephemeralResidue) {
                        existing.entity.active = false;
                        this.onClearCrystal?.(existing.pos);
                    } else {
                        this.onDepletedChange?.(existing.pos, true);
                    }
                }
            }
        }

        if (this.pendingOrganicBlooms.length > 0 && burnedKeySet.size > 0) {
            const kept = [];
            for (const entry of this.pendingOrganicBlooms) {
                if (burnedKeySet.has(tileKey(entry.tx, entry.ty))) hadBurnoff = true;
                else kept.push(entry);
            }
            this.pendingOrganicBlooms = kept;
        }

        if (hadBurnoff) {
            this.onBurnoffEffect?.({ x: worldX, y: worldY, radiusTiles, burnedTiles });
        }

        return burnedTiles;
    }

    hasActiveState() {
        return this.scorchedUntilMs.size > 0
            || this.wetSeedTiles.size > 0
            || this.pendingOrganicBlooms.length > 0;
    }

    /** Deterministic JSON snapshot for SaveLoad.js. */
    toJSON() {
        const scorched = [...this.scorchedUntilMs.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([key, untilMs]) => [key, Math.trunc(untilMs)]);
        const wetSeeds = [...this.wetSeedTiles.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([key, seed]) => [key, {
                tx: seed.tx,
                ty: seed.ty,
                kind: seed.kind ?? "catalyst-mist",
                attackerSide: seed.attackerSide ?? null,
                plantedAtMs: Number.isFinite(seed.plantedAtMs) ? Math.trunc(seed.plantedAtMs) : 0,
                seedReadyAtMs: Number.isFinite(seed.seedReadyAtMs) ? Math.trunc(seed.seedReadyAtMs) : null,
                amount: Number.isFinite(seed.amount) ? Math.trunc(seed.amount) : this.sprayerRules.groundSeedAmount
            }]);
        const pendingOrganicBlooms = [...this.pendingOrganicBlooms]
            .sort((a, b) => (a.bloomAtMs - b.bloomAtMs) || (a.tx - b.tx) || (a.ty - b.ty) || ((a.entityId ?? -1) - (b.entityId ?? -1)))
            .map((b) => ({
                entityId: b.entityId ?? null,
                x: Math.round(b.x),
                y: Math.round(b.y),
                tx: b.tx,
                ty: b.ty,
                amount: Math.trunc(b.amount ?? this.sprayerRules.organicBloomAmount),
                cause: b.cause ?? "spray-kill",
                plantedAtMs: Math.trunc(b.plantedAtMs ?? 0),
                bloomAtMs: Math.trunc(b.bloomAtMs ?? 0)
            }));
        return {
            elapsedMs: Math.trunc(this._elapsedMs),
            scorched,
            wetSeeds,
            pendingOrganicBlooms
        };
    }

    /** Restore deterministic residue/bloom state from SaveLoad.js snapshot. */
    loadFromJSON(data) {
        this.scorchedUntilMs.clear();
        this.wetSeedTiles.clear();
        this.pendingOrganicBlooms = [];
        if (!data || typeof data !== "object") return;
        this._elapsedMs = Number.isFinite(data.elapsedMs) ? Math.trunc(data.elapsedMs) : 0;
        if (Array.isArray(data.scorched)) {
            for (const entry of data.scorched) {
                if (Array.isArray(entry) && entry.length >= 2) {
                    this.scorchedUntilMs.set(String(entry[0]), Math.trunc(Number(entry[1]) || 0));
                }
            }
        }
        if (Array.isArray(data.wetSeeds)) {
            for (const entry of data.wetSeeds) {
                if (Array.isArray(entry) && entry.length >= 2 && entry[1]) {
                    this.wetSeedTiles.set(String(entry[0]), { ...entry[1] });
                }
            }
        }
        if (Array.isArray(data.pendingOrganicBlooms)) {
            this.pendingOrganicBlooms = data.pendingOrganicBlooms.map((b) => ({ ...b }));
        }
    }

    /** Deterministic 32-bit hex digest mixed into `hashSimState`. */
    hash() {
        let h = 0x811c9dc5;
        const scorchedKeys = [...this.scorchedUntilMs.keys()].sort();
        for (const k of scorchedKeys) {
            h = mixFnv(h, `S:${k}=${Math.trunc(this.scorchedUntilMs.get(k))}|`);
        }
        const seedKeys = [...this.wetSeedTiles.keys()].sort();
        for (const k of seedKeys) {
            const s = this.wetSeedTiles.get(k);
            h = mixFnv(h, `W:${k}=${Math.trunc(s.plantedAtMs ?? 0)}:${Math.trunc(s.seedReadyAtMs ?? -1)}:${Math.trunc(s.amount ?? 0)}|`);
        }
        const blooms = [...this.pendingOrganicBlooms]
            .sort((a, b) => (a.bloomAtMs - b.bloomAtMs) || (a.tx - b.tx) || (a.ty - b.ty) || ((a.entityId ?? -1) - (b.entityId ?? -1)));
        for (const b of blooms) {
            h = mixFnv(h, `B:${b.tx},${b.ty}=${Math.trunc(b.bloomAtMs)}:${Math.trunc(b.amount ?? 0)}:${b.entityId ?? -1}|`);
        }
        return (h >>> 0).toString(16).padStart(8, "0");
    }
}

/**
 * Pure deterministic rules for Saboteur satchel charges, NALF Salvage Mechanic
 * vehicle theft and the three unique faction heroes (U17, Q67, EM04, AB31):
 *   - NALF Saboteur: plants a timed satchel charge on an enemy building (does not suicide).
 *   - NALF Salvage Mechanic: steals a badly damaged enemy ground vehicle (strictly NALF-exclusive).
 *   - GEC Alpine Marksman (Q67): longest direct-fire soldier range, picks off soldiers one at a time.
 *   - UNCC Wall Commander (EM04): steadies friendly soldiers & vehicle crews (panic later, calm sooner).
 *   - NALF Raid Leader (AB31): cars, raiders & modified attack vehicles drive and reload faster.
 *   - Hero limit: at most one living hero per side at a time.
 *
 * Zero DOM, PIXI, Math.random, structuredClone, or `System.js` imports.
 */

import {
    BuildingComponent,
    CombatComponent,
    Component,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { areSidesEnemies, sideOf } from "./targeting.js";

export const HERO_UNIT_IDS = Object.freeze(new Set([
    "wall-commander",
    "raid-leader",
    "alpine-marksman"
]));

export const RAID_LEADER_ELIGIBLE_TYPES = Object.freeze(new Set([
    "road-car",
    "panel-van",
    "pickup-truck",
    "courier-motorcycle",
    "wedge-raider-car",
    "gun-jeep",
    "troop-truck",
    "mirage-raider",
    "rocket-truck",
    "quad-gun-truck",
    "smoke-truck",
    "decoy-truck",
    "scrap-truck",
    "scout",
    "smg-raider",
    "petrol-bomber",
    "wadi-runner"
]));

export const DEFAULT_U17_RULES = Object.freeze({
    satchelReachTiles: 1.35,
    satchelFuseMs: 4000,
    satchelDamage: 1800,
    satchelCooldownMs: 18000,
    hijackReachTiles: 1.35,
    hijackMaxHealthFraction: 0.35,
    hijackMinFuelShare: 0.2,
    alpineMarksmanRangeTiles: 11.5,
    alpineMarksmanDamage: 115,
    alpineMarksmanReloadSeconds: 2.6,
    wallCommanderRadiusTiles: 6.0,
    wallCommanderFearFadeBonus: 16,
    wallCommanderPanicLineBonus: 65,
    raidLeaderRadiusTiles: 6.0,
    raidLeaderSpeedMultiplier: 1.18,
    raidLeaderReloadMultiplier: 0.82
});

function lookupDef(defs, id) {
    if (!defs || !id) return null;
    if (defs instanceof Map) return defs.get(id) ?? null;
    return defs[id] ?? null;
}

function isEntityAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const hp = entity.getComponent?.(HealthComponent);
    return !hp || !hp.isDead;
}

/**
 * Timed demolition satchel charge planted on an enemy building by a NALF Saboteur (U17).
 * Plain JSON-serialisable primitive fields only so `SaveLoad.js` preserves it verbatim.
 */
export class SatchelChargeComponent extends Component {
    constructor({
        fuseRemainingMs = DEFAULT_U17_RULES.satchelFuseMs,
        totalFuseMs = DEFAULT_U17_RULES.satchelFuseMs,
        damage = DEFAULT_U17_RULES.satchelDamage,
        planterId = null,
        planterSide = null
    } = {}) {
        super();
        this.fuseRemainingMs = Math.max(0, Math.round(Number(fuseRemainingMs) || DEFAULT_U17_RULES.satchelFuseMs));
        this.totalFuseMs = Math.max(1, Math.round(Number(totalFuseMs) || DEFAULT_U17_RULES.satchelFuseMs));
        this.damage = Math.max(1, Math.round(Number(damage) || DEFAULT_U17_RULES.satchelDamage));
        this.planterId = Number.isInteger(planterId) ? planterId : null;
        this.planterSide = typeof planterSide === "string" ? planterSide : null;
    }
}

/** True if `unitId` / `unitDef` is a unique faction hero (max 1 living per side). */
export function isHeroUnitId(unitId, unitDef = null) {
    if (typeof unitId === "string" && HERO_UNIT_IDS.has(unitId)) return true;
    return Boolean(unitDef?.abilities?.heroLimit === 1 || unitDef?.abilities?.uniquePerPlayer === true);
}

/** True if `entity` is a living hero unit. */
export function isHeroEntity(entity, unitDefs = null) {
    if (!isEntityAlive(entity)) return false;
    const unit = entity.getComponent?.(UnitComponent);
    if (!unit) return false;
    if (unit.abilities?.heroLimit === 1 || unit.abilities?.uniquePerPlayer === true) return true;
    return isHeroUnitId(unit.unitType, lookupDef(unitDefs, unit.unitType));
}

/** Count active, living hero units owned by `side`. */
export function countLivingHeroesForSide(world, side, unitDefs = null) {
    if (!world?.entities || !side) return 0;
    let count = 0;
    for (const entity of world.entities) {
        if (!isHeroEntity(entity, unitDefs)) continue;
        if (sideOf(entity) === side) count++;
    }
    return count;
}

/** True if `entity` is an active, living, unembarked NALF Saboteur. */
export function isSaboteurEntity(entity) {
    if (!isEntityAlive(entity)) return false;
    const unit = entity.getComponent?.(UnitComponent);
    if (!unit || unit.embarkedInId !== null && unit.embarkedInId !== undefined) return false;
    return unit.unitType === "saboteur";
}

/** True if `target` is an enemy building eligible for a Saboteur satchel charge. */
export function isSabotageableBuilding(target, saboteur, world = null) {
    if (!isEntityAlive(target) || !isSaboteurEntity(saboteur)) return false;
    const b = target.getComponent?.(BuildingComponent);
    if (!b || b.selling) return false;
    if (target.getComponent?.("LinePostComponent")) return false;
    const sabSide = sideOf(saboteur);
    const targetSide = sideOf(target);
    if (!sabSide || !targetSide) return false;
    return areSidesEnemies(sabSide, targetSide, world);
}

/** True if `entity` is an active, living, unembarked NALF Salvage Mechanic (theft is NALF-exclusive). */
export function isNalfVehicleThief(entity) {
    if (!isEntityAlive(entity)) return false;
    const unit = entity.getComponent?.(UnitComponent);
    if (!unit || unit.embarkedInId !== null && unit.embarkedInId !== undefined) return false;
    return unit.unitType === "salvage-mechanic" && unit.faction === "factionB";
}

/** Validate whether a NALF Salvage Mechanic may climb into and steal `target`. */
export function canHijackEnemyVehicle(target, mechanic, {
    world = null,
    maxHealthFraction = DEFAULT_U17_RULES.hijackMaxHealthFraction
} = {}) {
    if (!isNalfVehicleThief(mechanic)) return { ok: false, reason: "not-nalf-mechanic" };
    if (!isEntityAlive(target)) return { ok: false, reason: "invalid-target" };
    const targetUnit = target.getComponent?.(UnitComponent);
    const targetHp = target.getComponent?.(HealthComponent);
    const targetPos = target.getComponent?.(TransformComponent);
    if (!targetUnit || !targetHp || !targetPos) return { ok: false, reason: "invalid-target" };
    if (!areSidesEnemies(sideOf(mechanic), sideOf(target), world)) return { ok: false, reason: "not-enemy" };

    const mvClass = target.getComponent?.(MovementComponent)?.movementClass ?? null;
    const isGroundVehicle = targetUnit.unitClass === "vehicle"
        || (!targetUnit.unitClass && (mvClass === "tracked" || mvClass === "wheeled" || mvClass === "amphibious"));
    if (!isGroundVehicle || targetUnit.unitClass === "infantry" || targetUnit.unitClass === "air" || mvClass === "naval") {
        return { ok: false, reason: "not-ground-vehicle" };
    }
    if (target.getComponent?.("TrainComponent") || target.getComponent?.("TrainCarComponent")) {
        return { ok: false, reason: "not-ground-vehicle" };
    }
    if (target.getComponent?.("MobileMineComponent")?.unpacked === true) {
        return { ok: false, reason: "not-ground-vehicle" };
    }
    if (isHeroEntity(target)) return { ok: false, reason: "not-ground-vehicle" };

    const maxHp = Math.max(1, Number(targetHp.maxHealth) || 1);
    if (!(targetHp.currentHealth > 0 && targetHp.currentHealth <= maxHp * maxHealthFraction + 1e-6)) {
        return { ok: false, reason: "not-badly-damaged" };
    }
    return { ok: true, reason: null };
}

/** True if `entity` is a living GEC Alpine Marksman hero (Q67). */
export function isAlpineMarksmanEntity(entity) {
    if (!isEntityAlive(entity)) return false;
    return entity.getComponent?.(UnitComponent)?.unitType === "alpine-marksman";
}

/**
 * Ensure `alpine-marksman` always carries its Q67 longest-range anti-infantry
 * rifle stats even when spawned before its `units.json` entry lands.
 */
export function hydrateHeroCombatDefaults(entity, tileSize = DEFAULT_TILE_SIZE) {
    const unit = entity?.getComponent?.(UnitComponent);
    if (!unit || unit.unitType !== "alpine-marksman") return false;
    const ts = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
    const minRangePx = DEFAULT_U17_RULES.alpineMarksmanRangeTiles * ts;
    let combat = entity.getComponent?.(CombatComponent);
    if (!combat) {
        combat = new CombatComponent(
            DEFAULT_U17_RULES.alpineMarksmanDamage,
            minRangePx,
            1 / DEFAULT_U17_RULES.alpineMarksmanReloadSeconds,
            {
                name: "Alpine precision rifle",
                damage: DEFAULT_U17_RULES.alpineMarksmanDamage,
                range: DEFAULT_U17_RULES.alpineMarksmanRangeTiles,
                accurateRange: DEFAULT_U17_RULES.alpineMarksmanRangeTiles - 0.5,
                minRange: 0,
                reload: DEFAULT_U17_RULES.alpineMarksmanReloadSeconds,
                targets: ["ground"],
                projectile: { type: "instant" },
                splash: null,
                warhead: "small-arms",
                versus: { none: 1.5, light: 0.1, heavy: 0.05, concrete: 0.05, wood: 0.15 },
                trajectory: "direct"
            },
            0
        );
        combat.canAttackGround = true;
        combat.canAttackAir = false;
        entity.addComponent(combat);
        return true;
    }
    if (combat.range < minRangePx) combat.range = minRangePx;
    if (combat.damage < DEFAULT_U17_RULES.alpineMarksmanDamage) combat.damage = DEFAULT_U17_RULES.alpineMarksmanDamage;
    if (!combat.weapon) {
        combat.attackSpeed = 1 / DEFAULT_U17_RULES.alpineMarksmanReloadSeconds;
        combat.weapon = {
            name: "Alpine precision rifle",
            damage: combat.damage,
            range: DEFAULT_U17_RULES.alpineMarksmanRangeTiles,
            reload: DEFAULT_U17_RULES.alpineMarksmanReloadSeconds,
            targets: ["ground"],
            projectile: { type: "instant" },
            splash: null,
            warhead: "small-arms",
            versus: { none: 1.5, light: 0.1, heavy: 0.05, concrete: 0.05, wood: 0.15 },
            trajectory: "direct"
        };
    }
    combat.canAttackGround = true;
    combat.canAttackAir = false;
    return true;
}

/** True if an Alpine Marksman may spend a shot on `target` (soldiers & occupied open gun crews only). */
export function canAlpineMarksmanTarget(target) {
    if (!isEntityAlive(target)) return false;
    const b = target.getComponent?.(BuildingComponent);
    if (b) {
        return Number(b.crewMaxHealth) > 0 && !b.crewEmpty;
    }
    const unit = target.getComponent?.(UnitComponent);
    if (!unit) return false;
    if (unit.unitClass === "infantry") return true;
    if (unit.unitClass === "vehicle" || unit.unitClass === "air") return false;
    return target.getComponent?.(HealthComponent)?.armorType === "none";
}

function collectActiveHeroes(world) {
    const wallCommanders = [];
    const raidLeaders = [];
    if (!world?.entities) return { wallCommanders, raidLeaders };
    for (const other of world.entities) {
        if (!other || !isEntityAlive(other)) continue;
        const ou = other.getComponent?.(UnitComponent);
        if (!ou) continue;
        if (ou.embarkedInId !== null && ou.embarkedInId !== undefined) continue;
        if (ou.unitType === "wall-commander") wallCommanders.push(other);
        else if (ou.unitType === "raid-leader") raidLeaders.push(other);
    }
    return { wallCommanders, raidLeaders };
}

function getActiveHeroesForWorld(world) {
    if (!world?.entities) return { wallCommanders: [], raidLeaders: [] };
    const tick = Number(world.tick) || 0;
    const simTimeMs = Number(world.simTimeMs) || 0;
    if (tick <= 0 && simTimeMs <= 0) {
        return collectActiveHeroes(world);
    }
    const size = world.entities.size;
    const cached = world._u17HeroSnapshot;
    if (cached && cached.tick === tick && cached.simTimeMs === simTimeMs && cached.size === size) {
        return cached;
    }
    const fresh = collectActiveHeroes(world);
    const snapshot = {
        tick,
        simTimeMs,
        size,
        wallCommanders: fresh.wallCommanders,
        raidLeaders: fresh.raidLeaders
    };
    world._u17HeroSnapshot = snapshot;
    return snapshot;
}

/** True if a living friendly UNCC Wall Commander is within aura range (EM04, non-stacking). */
export function hasFriendlyWallCommanderAura(entity, world, tileSize = DEFAULT_TILE_SIZE, rules = DEFAULT_U17_RULES) {
    if (!world?.entities) return false;
    const { wallCommanders } = getActiveHeroesForWorld(world);
    if (wallCommanders.length === 0 || !isEntityAlive(entity)) return false;
    const unit = entity.getComponent?.(UnitComponent);
    const pos = entity.getComponent?.(TransformComponent);
    if (!unit || !pos) return false;
    if (unit.unitClass !== "infantry" && unit.unitClass !== "vehicle") return false;
    const side = sideOf(entity);
    if (!side) return false;
    const ts = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
    for (const other of wallCommanders) {
        if (!other || other.id === entity.id || !isEntityAlive(other)) continue;
        const ou = other.getComponent?.(UnitComponent);
        if (!ou || ou.unitType !== "wall-commander") continue;
        if (ou.embarkedInId !== null && ou.embarkedInId !== undefined) continue;
        if (sideOf(other) !== side) continue;
        const op = other.getComponent?.(TransformComponent);
        if (!op) continue;
        const radiusTiles = Number(ou.abilities?.calmAndHoldAura?.radiusTiles) || rules.wallCommanderRadiusTiles;
        if (Math.hypot(pos.x - op.x, pos.y - op.y) <= radiusTiles * ts) return true;
    }
    return false;
}

/** True if `entity` receives the NALF Raid Leader speed & reload aura (cars, raiders & AB31 attack kits). */
export function isRaidLeaderEligibleUnit(entity) {
    if (!isEntityAlive(entity)) return false;
    const unit = entity.getComponent?.(UnitComponent);
    if (!unit) return false;
    if (unit.unitType === "raid-leader") return false;
    if (unit.attackKitId) return true;
    return RAID_LEADER_ELIGIBLE_TYPES.has(unit.unitType);
}

/** True if an eligible friendly unit is within a living unembarked NALF Raid Leader's aura. */
export function hasFriendlyRaidLeaderAura(entity, world, tileSize = DEFAULT_TILE_SIZE, rules = DEFAULT_U17_RULES) {
    if (!world?.entities) return false;
    const { raidLeaders } = getActiveHeroesForWorld(world);
    if (raidLeaders.length === 0 || !isRaidLeaderEligibleUnit(entity)) return false;
    const pos = entity.getComponent?.(TransformComponent);
    const side = sideOf(entity);
    if (!pos || !side) return false;
    const ts = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
    for (const other of raidLeaders) {
        if (!other || other.id === entity.id || !isEntityAlive(other)) continue;
        const ou = other.getComponent?.(UnitComponent);
        if (!ou || ou.unitType !== "raid-leader") continue;
        if (ou.embarkedInId !== null && ou.embarkedInId !== undefined) continue;
        if (sideOf(other) !== side) continue;
        const op = other.getComponent?.(TransformComponent);
        if (!op) continue;
        const radiusTiles = Number(ou.abilities?.raidLeaderAura?.radiusTiles) || rules.raidLeaderRadiusTiles;
        if (Math.hypot(pos.x - op.x, pos.y - op.y) <= radiusTiles * ts) return true;
    }
    return false;
}

/** Movement speed multiplier from a nearby friendly NALF Raid Leader (non-stacking). */
export function getRaidLeaderSpeedMultiplier(entity, world, tileSize = DEFAULT_TILE_SIZE, rules = DEFAULT_U17_RULES) {
    return hasFriendlyRaidLeaderAura(entity, world, tileSize, rules)
        ? rules.raidLeaderSpeedMultiplier
        : 1;
}

/** Reload cooldown multiplier from a nearby friendly NALF Raid Leader (non-stacking). */
export function getRaidLeaderReloadMultiplier(entity, world, tileSize = DEFAULT_TILE_SIZE, rules = DEFAULT_U17_RULES) {
    return hasFriendlyRaidLeaderAura(entity, world, tileSize, rules)
        ? rules.raidLeaderReloadMultiplier
        : 1;
}

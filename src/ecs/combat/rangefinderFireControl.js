/**
 * Geneva precision rangefinders, oscillating autoloader fire-control and
 * lighter hull armour offsets (AB08).
 *
 * Pure deterministic simulation module: zero PIXI, DOM, wall-clock timers,
 * or Math.random. Imports ONLY from `Component.js`, `lineOfFire.js`,
 * `gameData.js`, and `players.js` so there are zero circular imports with
 * `targeting.js`, `turretAndFlank.js`, or `artillerySpotting.js`.
 */

import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../Component.js";
import { NEUTRAL_FACTION } from "../../data/gameData.js";
import { teamOfSide } from "../../game/players.js";
import {
    hasElevationData,
    hasSightLineToTile,
    isAerialSpotter,
    tileElevationOf
} from "./lineOfFire.js";

export const DEFAULT_RANGEFINDER_RULES = Object.freeze({
    stationaryVelocityMultiplier: 1.20,
    spottedVelocityMultiplier: 1.18,
    stationaryAndSpottedVelocityMultiplier: 1.32,
    spottedRangeBonusTiles: 0.75,
    fireControlStationRangeBonusTiles: 0.5,
    fireControlStationRadiusTiles: 14,
    fireControlStationVelocityMultiplier: 1.12,
    fireControlStationStationaryVelocityMultiplier: 1.26,
    fireControlStationReloadMultiplier: 0.92,
    fireControlStationDispersionMultiplier: 0.7,
    fireControlStationAccuracyBonus: 0.10,
    defaultStationaryRangeBonusTiles: 0.6,
    maxRangeBonusTiles: 1.5,
    spottedReloadMultiplier: 0.85,
    spottedDispersionMultiplier: 0.5,
    spottedAccuracyBonus: 0.15,
    autoloaderIntraClipMultiplier: 0.62,
    autoloaderDrumReloadMultiplier: 1.45,
    defaultSingleDrumSize: 6,
    defaultTwinDrumSize: 8,
    computingTruckLinkRadiusTiles: 8,
    gecSharedTankHealthScale: 0.84,
    gecFlankArmour: Object.freeze({
        frontArcDeg: 120,
        sideArcDeg: 270,
        frontMultiplier: 1.0,
        sideMultiplier: 1.35,
        rearMultiplier: 1.65
    })
});

export const DEFAULT_COMPUTING_TRUCK_RULES = Object.freeze({
    radiusTiles: 8,
    rangeBonusTiles: 1.0,
    dispersionMultiplier: 0.45,
    accuracyBonus: 0.16,
    reloadMultiplier: 0.88,
    velocityMultiplier: 1.2
});

/** Resolve Geneva Computing Truck aura tunables from world data or override (AB19). */
export function resolveComputingTruckRules(world = null, override = null) {
    const src = override ?? world?.genevaFieldTech?.computingTruck ?? null;
    if (!src || typeof src !== "object") return DEFAULT_COMPUTING_TRUCK_RULES;
    return {
        radiusTiles: Number.isFinite(src.radiusTiles) && src.radiusTiles > 0 ? src.radiusTiles : DEFAULT_COMPUTING_TRUCK_RULES.radiusTiles,
        rangeBonusTiles: Number.isFinite(src.rangeBonusTiles) && src.rangeBonusTiles >= 0 ? src.rangeBonusTiles : DEFAULT_COMPUTING_TRUCK_RULES.rangeBonusTiles,
        dispersionMultiplier: Number.isFinite(src.dispersionMultiplier) && src.dispersionMultiplier > 0 ? src.dispersionMultiplier : DEFAULT_COMPUTING_TRUCK_RULES.dispersionMultiplier,
        accuracyBonus: Number.isFinite(src.accuracyBonus) && src.accuracyBonus >= 0 ? src.accuracyBonus : DEFAULT_COMPUTING_TRUCK_RULES.accuracyBonus,
        reloadMultiplier: Number.isFinite(src.reloadMultiplier) && src.reloadMultiplier > 0 ? src.reloadMultiplier : DEFAULT_COMPUTING_TRUCK_RULES.reloadMultiplier,
        velocityMultiplier: Number.isFinite(src.velocityMultiplier) && src.velocityMultiplier > 0 ? src.velocityMultiplier : DEFAULT_COMPUTING_TRUCK_RULES.velocityMultiplier
    };
}

/** True iff `entity` is a live, un-embarked Geneva Computing Truck (AB19). */
export function isComputingTruckEntity(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    if (entity.getComponent?.(HealthComponent)?.isDead) return false;
    const unit = entity.getComponent?.(UnitComponent);
    if (!unit || unit.embarkedInId != null) return false;
    return unit.unitType === "computing-truck" || unit.abilities?.computingAura === true;
}

/**
 * True iff `entity` is a Geneva gun or tank eligible for the Computing Truck
 * aura (all rangefinder/autoloader gunners, armed non-infantry factionC units,
 * and armed powered factionC defensive buildings).
 */
export function isGenevaGunOrTank(entity) {
    if (!entity) return false;
    if (isRangefinderGunner(entity) || isAutoloaderGunner(entity)) return true;
    const combat = entity.getComponent?.(CombatComponent);
    if (!combat?.weapon) return false;
    const unit = entity.getComponent?.(UnitComponent);
    if (unit) return unit.faction === "factionC" && unit.unitClass !== "infantry";
    const building = entity.getComponent?.(BuildingComponent);
    if (building) return building.faction === "factionC" && !building.constructing && building.powered !== false;
    return false;
}

function collectRangefinderObservers(entities) {
    const computingTrucks = [];
    const spotters = [];
    const fireControlStations = [];
    for (const obs of entities) {
        if (!obs || !obs.active || obs.destroyed) continue;
        if (isComputingTruckEntity(obs)) {
            computingTrucks.push(obs);
        }
        if (isRangefinderSpotter(obs) && obs.getComponent?.(UnitComponent)?.unitType !== "computing-truck") {
            spotters.push(obs);
        }
        const b = obs.getComponent?.(BuildingComponent);
        if (b && !b.constructing && !b.selling && b.powered !== false) {
            if (
                b.buildingType === "fire-control-station"
                || b.hasFireControlDirector === true
                || (b.buildingType === "radar" && b.faction === "factionC")
            ) {
                fireControlStations.push(obs);
            }
        }
    }
    return { computingTrucks, spotters, fireControlStations };
}

function getRangefinderWorldSnapshot(world) {
    const entities = world?.entities;
    if (!entities) return { computingTrucks: [], spotters: [], fireControlStations: [] };
    const tick = Number(world.tick) || 0;
    const simTimeMs = Number(world.simTimeMs) || 0;
    const entityVersion = world._entityVersion;
    const canCache = (tick > 0 || simTimeMs > 0) && Number.isInteger(entityVersion);
    if (!canCache) {
        return collectRangefinderObservers(entities);
    }
    const size = entities.size;
    const cached = world._rangefinderSnapshot;
    if (
        cached
        && cached.tick === tick
        && cached.simTimeMs === simTimeMs
        && cached.entityVersion === entityVersion
        && cached.size === size
    ) {
        return cached;
    }
    const fresh = collectRangefinderObservers(entities);
    const snapshot = {
        tick,
        simTimeMs,
        entityVersion,
        size,
        computingTrucks: fresh.computingTrucks,
        spotters: fresh.spotters,
        fireControlStations: fresh.fireControlStations
    };
    world._rangefinderSnapshot = snapshot;
    return snapshot;
}

/**
 * True iff at least one live friendly/allied Computing Truck lies within
 * `radiusTiles` of `attacker` (non-stacking boolean aura, AB19).
 */
export function hasActiveComputingTruckAura(attacker, {
    world = attacker?.world,
    tileSize = 48,
    computingRules = null
} = {}) {
    if (!attacker || !isGenevaGunOrTank(attacker)) return false;
    const aPos = attacker.getComponent?.(TransformComponent);
    if (!world?.entities || !aPos) return false;
    const { computingTrucks } = getRangefinderWorldSnapshot(world);
    if (computingTrucks.length === 0) return false;
    const ts = tileSize > 0 ? tileSize : 48;
    const ctRules = resolveComputingTruckRules(world, computingRules);
    const maxDist = ctRules.radiusTiles * ts;
    for (let i = 0; i < computingTrucks.length; i++) {
        const obs = computingTrucks[i];
        if (obs === attacker || !isComputingTruckEntity(obs) || !isFriendlyObserver(attacker, obs)) continue;
        const obsPos = obs.getComponent?.(TransformComponent);
        if (!obsPos) continue;
        if (Math.hypot(obsPos.x - aPos.x, obsPos.y - aPos.y) <= maxDist) return true;
    }
    return false;
}

export const RANGEFINDER_GUN_TYPES = Object.freeze(new Set([
    "precision-tank",
    "oscillating-light-tank",
    "casemate-td",
    "casemate-destroyer",
    "chemical-mortar",
    "twin-drum-tank",
    "squash-head-tank",
    "hypergolic-casemate",
    "upright-missile-battery"
]));

export const SHARED_GEC_RANGEFINDER_ROLES = Object.freeze(new Set([
    "main-tank",
    "light-tank",
    "heavy-tank",
    "special-1",
    "artillery"
]));

export const AUTOLOADER_GUN_TYPES = Object.freeze(new Set([
    "oscillating-light-tank",
    "twin-drum-tank"
]));

export const SHARED_GEC_AUTOLOADER_ROLES = Object.freeze(new Set([
    "light-tank",
    "heavy-tank"
]));

export const SHARED_GEC_LIGHT_ARMOUR_ROLES = Object.freeze(new Set([
    "light-tank",
    "main-tank",
    "heavy-tank",
    "special-1"
]));

export const RANGEFINDER_SPOTTER_UNITS = Object.freeze(new Set([
    "rangefinder-car",
    "rangefinder-spotter",
    "computing-truck"
]));

export const RANGEFINDER_SPOTTER_BUILDINGS = Object.freeze(new Set([
    "rangefinder-balloon",
    "tethered-rangefinder-balloon",
    "telephone-observation-post",
    "observation-post"
]));

const DEFAULT_SPOTTER_SIGHT = Object.freeze({
    "rangefinder-balloon": 14,
    "tethered-rangefinder-balloon": 14,
    "telephone-observation-post": 12,
    "observation-post": 12,
    "rangefinder-car": 10,
    "rangefinder-spotter": 10,
    scout: 10
});

function ownerSideOf(entity) {
    if (!entity) return null;
    const owner = entity.getComponent?.(UnitComponent) ?? entity.getComponent?.(BuildingComponent);
    const side = owner?.playerId ?? owner?.faction ?? null;
    return side && side !== NEUTRAL_FACTION ? side : null;
}

function ownerTeamKeyOf(entity) {
    const side = ownerSideOf(entity);
    if (!side) return null;
    const owner = entity.getComponent?.(UnitComponent) ?? entity.getComponent?.(BuildingComponent);
    const team = owner?.team !== undefined && owner?.team !== null && owner?.team !== ""
        ? String(owner.team)
        : teamOfSide(entity?.world, side);
    if (team && team !== "none") return `team:${team}`;
    return `side:${side}`;
}

function isMoving(entity, speedThresholdPx = 2) {
    if (!entity?.getComponent) return false;
    const movement = entity.getComponent(MovementComponent);
    const velocity = entity.getComponent(VelocityComponent);
    if (movement?.isMoving) return true;
    if (Math.abs(movement?.pace || 0) > speedThresholdPx) return true;
    if (velocity && (velocity.vx * velocity.vx + velocity.vy * velocity.vy) > speedThresholdPx * speedThresholdPx) {
        return true;
    }
    return false;
}

function isFriendlyObserver(attacker, obs) {
    if (!obs || !obs.active || obs.destroyed) return false;
    if (obs.getComponent?.(HealthComponent)?.isDead) return false;
    const obsUnit = obs.getComponent?.(UnitComponent);
    if (obsUnit?.embarkedInId != null) return false;
    const obsBuilding = obs.getComponent?.(BuildingComponent);
    if (obsBuilding?.constructing === true) return false;
    const obsSide = ownerSideOf(obs);
    if (!obsSide) return false;
    const attackerTeam = ownerTeamKeyOf(attacker);
    const obsTeam = ownerTeamKeyOf(obs);
    return attackerTeam !== null && obsTeam !== null && attackerTeam === obsTeam;
}

function edgeDistToEntity(fromX, fromY, target) {
    const tPos = target.getComponent?.(TransformComponent);
    if (!tPos) return Infinity;
    const b = target.getComponent?.(BuildingComponent);
    const halfW = (b?.footprintWidth ?? 0) / 2;
    const halfH = (b?.footprintHeight ?? 0) / 2;
    const dx = Math.max(0, Math.abs(tPos.x - fromX) - halfW);
    const dy = Math.max(0, Math.abs(tPos.y - fromY) - halfH);
    return Math.sqrt(dx * dx + dy * dy);
}

/** True iff `entity` carries Geneva optical/computer rangefinder fire-control. */
export function isRangefinderGunner(entity) {
    if (!entity) return false;
    const unit = entity.getComponent?.(UnitComponent);
    const combat = entity.getComponent?.(CombatComponent);
    if (unit?.rangefinderOptics === true || combat?.rangefinderFireControl === true) return true;
    const building = entity.getComponent?.(BuildingComponent);
    const typeId = unit?.unitType ?? building?.buildingType ?? null;
    if (!typeId) return false;
    if (RANGEFINDER_GUN_TYPES.has(typeId)) return true;
    return unit?.faction === "factionC" && SHARED_GEC_RANGEFINDER_ROLES.has(typeId);
}

/** True iff `entity` uses an oscillating autoloader drum. */
export function isAutoloaderGunner(entity) {
    if (!entity) return false;
    const unit = entity.getComponent?.(UnitComponent);
    const combat = entity.getComponent?.(CombatComponent);
    if (unit?.autoloaderDrum || combat?.autoloader) return true;
    const typeId = unit?.unitType ?? null;
    if (!typeId) return false;
    if (AUTOLOADER_GUN_TYPES.has(typeId)) return true;
    return unit?.faction === "factionC" && SHARED_GEC_AUTOLOADER_ROLES.has(typeId);
}

/** Drum capacity in rounds for an autoloader gunner (`0` when not autoloading). */
export function autoloaderDrumSize(entity, combat = entity?.getComponent?.(CombatComponent), rules = DEFAULT_RANGEFINDER_RULES) {
    if (!isAutoloaderGunner(entity)) return 0;
    const explicit = combat?.autoloader?.clipSize;
    if (Number.isFinite(explicit) && explicit > 0) return Math.trunc(explicit);
    const unit = entity?.getComponent?.(UnitComponent);
    const unitType = unit?.unitType ?? null;
    if (unitType === "twin-drum-tank" || unitType === "heavy-tank") {
        return rules.defaultTwinDrumSize;
    }
    return rules.defaultSingleDrumSize;
}

/** True iff `entity` can feed pinpoint rangefinder data to friendly GEC guns. */
export function isRangefinderSpotter(entity) {
    if (!entity) return false;
    const unit = entity.getComponent?.(UnitComponent);
    if (unit) {
        if (unit.isRangefinderSpotter === true) return true;
        if (RANGEFINDER_SPOTTER_UNITS.has(unit.unitType)) return true;
        if (unit.unitType === "scout" && unit.faction === "factionC") return true;
    }
    const building = entity.getComponent?.(BuildingComponent);
    if (building) {
        if (building.isRangefinderSpotter === true) return true;
        if (RANGEFINDER_SPOTTER_BUILDINGS.has(building.buildingType)) return true;
    }
    return false;
}

/**
 * True iff a friendly Rangefinder Recon Car, Optical Rangefinder Soldier,
 * Tethered Rangefinder Balloon, Observation Post, or nearby Computing Truck
 * currently feeds rangefinder data for `attacker` firing on `target`.
 */
export function hasRangefinderSpotOnTarget(attacker, target, {
    world = attacker?.world,
    tileMap = null,
    tileSize = 48
} = {}) {
    if (!attacker || (!isRangefinderGunner(attacker) && !isAutoloaderGunner(attacker))) return false;
    if (!world?.entities) return false;
    const { spotters } = getRangefinderWorldSnapshot(world);
    if (spotters.length === 0) return false;
    const ts = tileSize > 0 ? tileSize : 48;
    const checkElev = Boolean(tileMap && hasElevationData(tileMap));
    const tPos = target?.active && !target.destroyed ? target.getComponent?.(TransformComponent) : null;
    if (!tPos) return false;
    const tTx = Math.floor(tPos.x / ts);
    const tTy = Math.floor(tPos.y / ts);

    for (let i = 0; i < spotters.length; i++) {
        const obs = spotters[i];
        if (obs === attacker || !isFriendlyObserver(attacker, obs)) continue;
        const obsPos = obs.getComponent?.(TransformComponent);
        if (!obsPos) continue;
        const obsUnit = obs.getComponent?.(UnitComponent);
        const obsBuilding = obs.getComponent?.(BuildingComponent);

        const typeId = obsUnit?.unitType ?? obsBuilding?.buildingType ?? null;
        let sightTiles = Math.max(
            Number(obsUnit?.sight) || 0,
            Number(obsBuilding?.sight) || 0,
            DEFAULT_SPOTTER_SIGHT[typeId] ?? 10
        );
        const aerial = isAerialSpotter(obs) || obsBuilding?.buildingType === "tethered-rangefinder-balloon";
        const ox = Math.floor(obsPos.x / ts);
        const oy = Math.floor(obsPos.y / ts);
        const oElev = checkElev ? tileElevationOf(tileMap, ox, oy) : 0;
        if (checkElev && oElev > 0 && !aerial) sightTiles += 1;

        if (edgeDistToEntity(obsPos.x, obsPos.y, target) > sightTiles * ts) continue;
        if (checkElev && !aerial && !hasSightLineToTile(tileMap, ox, oy, oElev, tTx, tTy)) continue;
        return true;
    }
    return false;
}

/** True iff `attacker` is within a friendly powered Fire-Control Station's local precision aura (AB08, B08). */
export function hasPoweredFireControlStation(attacker, world = attacker?.world, {
    tileSize = 48,
    rules = DEFAULT_RANGEFINDER_RULES
} = {}) {
    if (!attacker || (!isRangefinderGunner(attacker) && !isAutoloaderGunner(attacker))) return false;
    if (!world?.entities) return false;
    const { fireControlStations } = getRangefinderWorldSnapshot(world);
    if (fireControlStations.length === 0) return false;
    const ts = tileSize > 0 ? tileSize : 48;
    const radiusTiles = rules.fireControlStationRadiusTiles ?? 14;
    const aPos = attacker.getComponent?.(TransformComponent);
    for (let i = 0; i < fireControlStations.length; i++) {
        const ent = fireControlStations[i];
        if (!isFriendlyObserver(attacker, ent)) continue;
        const b = ent.getComponent?.(BuildingComponent);
        if (!b || b.powered === false || b.constructing || b.selling) continue;
        const entPos = ent.getComponent?.(TransformComponent);
        if (aPos && entPos && radiusTiles > 0) {
            if (Math.hypot(entPos.x - aPos.x, entPos.y - aPos.y) > radiusTiles * ts) continue;
        }
        return true;
    }
    return false;
}

/** Extra weapon range in pixels for stationary rangefinder, spotter link and Fire-Control Station. */
export function rangefinderRangeBonusPx(attacker, target, {
    world = attacker?.world,
    tileMap = null,
    tileSize = 48,
    speedThresholdPx = 2,
    rules = DEFAULT_RANGEFINDER_RULES
} = {}) {
    if (!attacker) return 0;
    const ts = tileSize > 0 ? tileSize : 48;
    const combat = attacker.getComponent?.(CombatComponent);
    const unit = attacker.getComponent?.(UnitComponent);
    const building = attacker.getComponent?.(BuildingComponent);
    const typeId = unit?.unitType ?? building?.buildingType ?? null;

    let statTiles = 0;
    if (!isMoving(attacker, speedThresholdPx)) {
        const explicit = combat?.stationaryFire?.rangeBonusTiles;
        if (Number.isFinite(explicit)) {
            statTiles = explicit;
        } else if (RANGEFINDER_GUN_TYPES.has(typeId)) {
            statTiles = rules.defaultStationaryRangeBonusTiles;
        }
    }

    if (!isRangefinderGunner(attacker) && !isAutoloaderGunner(attacker) && !isGenevaGunOrTank(attacker)) {
        return Math.max(0, statTiles) * ts;
    }

    let totalTiles = Math.max(0, statTiles);
    if (target && hasRangefinderSpotOnTarget(attacker, target, { world, tileMap, tileSize: ts, rules })) {
        totalTiles += rules.spottedRangeBonusTiles;
    }
    if (hasPoweredFireControlStation(attacker, world, { tileSize: ts, rules })) {
        totalTiles += rules.fireControlStationRangeBonusTiles;
    }
    const nearCt = hasActiveComputingTruckAura(attacker, { world, tileSize: ts });
    const ctRules = resolveComputingTruckRules(world);
    if (nearCt) {
        totalTiles += ctRules.rangeBonusTiles;
    }
    const cap = nearCt
        ? Math.max(rules.maxRangeBonusTiles, Math.max(0, statTiles) + ctRules.rangeBonusTiles)
        : rules.maxRangeBonusTiles;
    return Math.min(cap, totalTiles) * ts;
}

/** Upper-bound range bonus in pixels used to size `TargetGrid` queries. */
export function maxPossibleRangefinderBonusPx(attacker, {
    world = attacker?.world,
    tileSize = 48,
    speedThresholdPx = 2,
    rules = DEFAULT_RANGEFINDER_RULES
} = {}) {
    if (!attacker) return 0;
    const ts = tileSize > 0 ? tileSize : 48;
    const combat = attacker.getComponent?.(CombatComponent);
    const unit = attacker.getComponent?.(UnitComponent);
    const building = attacker.getComponent?.(BuildingComponent);
    const typeId = unit?.unitType ?? building?.buildingType ?? null;

    let statTiles = 0;
    if (!isMoving(attacker, speedThresholdPx)) {
        const explicit = combat?.stationaryFire?.rangeBonusTiles;
        if (Number.isFinite(explicit)) {
            statTiles = explicit;
        } else if (RANGEFINDER_GUN_TYPES.has(typeId)) {
            statTiles = rules.defaultStationaryRangeBonusTiles;
        }
    }

    if (!isRangefinderGunner(attacker) && !isAutoloaderGunner(attacker) && !isGenevaGunOrTank(attacker)) {
        return Math.max(0, statTiles) * ts;
    }

    let totalTiles = Math.max(0, statTiles);
    if (world?.entities) {
        const { spotters } = getRangefinderWorldSnapshot(world);
        for (let i = 0; i < spotters.length; i++) {
            const obs = spotters[i];
            if (obs !== attacker && isFriendlyObserver(attacker, obs)) {
                totalTiles += rules.spottedRangeBonusTiles;
                break;
            }
        }
    }
    if (hasPoweredFireControlStation(attacker, world, { tileSize: ts, rules })) {
        totalTiles += rules.fireControlStationRangeBonusTiles;
    }
    const nearCt = hasActiveComputingTruckAura(attacker, { world, tileSize: ts });
    const ctRules = resolveComputingTruckRules(world);
    if (nearCt) {
        totalTiles += ctRules.rangeBonusTiles;
    }
    const cap = nearCt
        ? Math.max(rules.maxRangeBonusTiles, Math.max(0, statTiles) + ctRules.rangeBonusTiles)
        : rules.maxRangeBonusTiles;
    return Math.min(cap, totalTiles) * ts;
}

/** Effective projectile speed in tiles/s (boosted when stationary, spotted, or near a Computing Truck / Fire-Control Station). */
export function effectiveProjectileSpeedTiles(attacker, target, weapon, {
    world = attacker?.world,
    tileMap = null,
    tileSize = 48,
    speedThresholdPx = 2,
    rules = DEFAULT_RANGEFINDER_RULES
} = {}) {
    const base = weapon?.projectile?.speed ?? 12;
    if (!attacker || (!isRangefinderGunner(attacker) && !isAutoloaderGunner(attacker) && !isGenevaGunOrTank(attacker))) return base;
    const stationary = !isMoving(attacker, speedThresholdPx);
    const spotted = Boolean(target) && hasRangefinderSpotOnTarget(attacker, target, { world, tileMap, tileSize, rules });
    const nearCt = !spotted && hasActiveComputingTruckAura(attacker, { world, tileSize });
    const nearFcs = !spotted && !nearCt && hasPoweredFireControlStation(attacker, world, { tileSize, rules });
    const ctRules = resolveComputingTruckRules(world);
    if (stationary && spotted) return base * rules.stationaryAndSpottedVelocityMultiplier;
    if (stationary && nearCt) return base * Math.max(rules.stationaryAndSpottedVelocityMultiplier, ctRules.velocityMultiplier);
    if (nearCt) return base * ctRules.velocityMultiplier;
    if (stationary && nearFcs) return base * rules.fireControlStationStationaryVelocityMultiplier;
    if (stationary) return base * rules.stationaryVelocityMultiplier;
    if (spotted) return base * rules.spottedVelocityMultiplier;
    if (nearFcs) return base * rules.fireControlStationVelocityMultiplier;
    return base;
}

/** Reload cooldown multiplier for rangefinder spotting, Computing Truck aura, local Fire-Control Station aura and oscillating autoloader drums. */
export function rangefinderCooldownMultiplier(attacker, combat, target = combat?.target, {
    world = attacker?.world,
    tileMap = null,
    tileSize = 48,
    rules = DEFAULT_RANGEFINDER_RULES
} = {}) {
    if (!attacker) return 1;
    let mult = 1;
    const isRf = isRangefinderGunner(attacker);
    const clip = autoloaderDrumSize(attacker, combat, rules);
    const nearCt = hasActiveComputingTruckAura(attacker, { world, tileSize });
    const ctRules = resolveComputingTruckRules(world);
    if ((isRf || clip > 0 || nearCt) && target) {
        if (hasRangefinderSpotOnTarget(attacker, target, { world, tileMap, tileSize, rules })) {
            mult *= rules.spottedReloadMultiplier;
        } else if (nearCt) {
            mult *= ctRules.reloadMultiplier;
        } else if (hasPoweredFireControlStation(attacker, world, { tileSize, rules })) {
            mult *= rules.fireControlStationReloadMultiplier;
        }
    }
    if (clip > 0) {
        const fired = combat?.autoloaderShotsFired || 0;
        if (fired > 0 && (fired % clip) === 0) {
            mult *= rules.autoloaderDrumReloadMultiplier;
        } else {
            mult *= rules.autoloaderIntraClipMultiplier;
        }
    }
    return mult;
}

/** Increment the autoloader drum shot counter when an autoloader fires. */
export function recordAutoloaderShot(attacker, combat = attacker?.getComponent?.(CombatComponent)) {
    if (!combat || autoloaderDrumSize(attacker, combat) <= 0) return;
    combat.autoloaderShotsFired = (combat.autoloaderShotsFired || 0) + 1;
}

/** Moving-dispersion multiplier (`0.45` near Computing Truck, `0.5` rangefinder-spotted, `0.7` near powered Fire-Control Station, else `1.0`). */
export function rangefinderDispersionMultiplier(attacker, target, opts = {}) {
    const rules = opts.rules ?? DEFAULT_RANGEFINDER_RULES;
    if (!attacker || !target) return 1;
    if (!isRangefinderGunner(attacker) && !isAutoloaderGunner(attacker) && !isGenevaGunOrTank(attacker)) return 1;
    const world = opts.world ?? attacker.world;
    const tileSize = opts.tileSize ?? 48;
    const spotted = hasRangefinderSpotOnTarget(attacker, target, { world, tileMap: opts.tileMap ?? null, tileSize, rules });
    const nearFcs = !spotted && hasPoweredFireControlStation(attacker, world, { tileSize, rules });
    const existing = spotted ? rules.spottedDispersionMultiplier : (nearFcs ? rules.fireControlStationDispersionMultiplier : 1);
    const nearCt = hasActiveComputingTruckAura(attacker, { world, tileSize });
    if (nearCt) {
        return Math.min(existing, resolveComputingTruckRules(world).dispersionMultiplier);
    }
    return existing;
}

/** Additive hit-chance bonus (`+0.15` spotted, `+0.16` near Computing Truck, `+0.10` near powered Fire-Control Station, `+0.20` spotted + FCS). */
export function rangefinderAccuracyBonus(attacker, target, opts = {}) {
    const rules = opts.rules ?? DEFAULT_RANGEFINDER_RULES;
    if (!attacker || !target) return 0;
    if (!isRangefinderGunner(attacker) && !isAutoloaderGunner(attacker) && !isGenevaGunOrTank(attacker)) return 0;
    const world = opts.world ?? attacker.world;
    const tileSize = opts.tileSize ?? 48;
    const spotted = hasRangefinderSpotOnTarget(attacker, target, { world, tileMap: opts.tileMap ?? null, tileSize, rules });
    const nearFcs = hasPoweredFireControlStation(attacker, world, { tileSize, rules });
    const baseBonus = (spotted && nearFcs)
        ? rules.spottedAccuracyBonus + rules.fireControlStationAccuracyBonus * 0.5
        : (spotted ? rules.spottedAccuracyBonus : (nearFcs ? rules.fireControlStationAccuracyBonus : 0));
    const nearCt = hasActiveComputingTruckAura(attacker, { world, tileSize });
    if (nearCt) {
        return Math.max(baseBonus, resolveComputingTruckRules(world).accuracyBonus);
    }
    return baseBonus;
}

/** Resolve lighter hull HP and thinner side/rear flank armour for Geneva armoured gunners. */
export function resolveGecLightArmourStats(unitId, faction, rawUnitInfo, resolvedUnitInfo, rules = DEFAULT_RANGEFINDER_RULES) {
    const isSharedGecTank = faction === "factionC" && SHARED_GEC_LIGHT_ARMOUR_ROLES.has(unitId);
    const hasExplicitGecHealth = Number.isFinite(rawUnitInfo?.factionOverrides?.factionC?.health);
    const baseHp = resolvedUnitInfo?.health || 100;
    const health = (isSharedGecTank && !hasExplicitGecHealth)
        ? Math.max(1, Math.round(baseHp * rules.gecSharedTankHealthScale))
        : baseHp;
    const isGecArmouredGunner = isSharedGecTank || (
        resolvedUnitInfo?.class !== "infantry"
        && resolvedUnitInfo?.class !== "air"
        && (RANGEFINDER_GUN_TYPES.has(unitId) || AUTOLOADER_GUN_TYPES.has(unitId))
    );
    const flankArmour = resolvedUnitInfo?.flankArmour ?? (isGecArmouredGunner ? { ...rules.gecFlankArmour } : null);
    return { health, flankArmour };
}

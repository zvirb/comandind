/**
 * Spotting for indirect / ballistic artillery (`AB02`).
 *
 * Artillery reaches further than it sees: it may fire at anything its own side
 * (or allied team) sees within range, so spotters (UNCC Spotter Plane / Radio
 * Spotter, GEC Rangefinder Recon Car / Optical Rangefinder Soldier / Tethered
 * Rangefinder Balloon, NALF Wadi Runner, etc.) lengthen its effective reach,
 * and losing the spotter immediately blinds it.
 *
 * Pure deterministic module: zero PIXI, DOM, wall-clock timers, or Math.random().
 */

import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { areHatchesClosed, CLOSED_HATCHES } from "./closedHatches.js";
import { areSidesAllied, distanceToEdge, halfSize, sideOf } from "./targeting.js";
import { TRAJECTORIES, weaponTrajectory } from "./weapons.js";
import {
    hasElevationData,
    hasSightLineToTile,
    isAerialSpotter,
    isAirEntity,
    tileElevationOf
} from "./lineOfFire.js";

/** What UnitComponent starts with: a unit without a sight in the data. */
const DEFAULT_UNIT_SIGHT = 4;

/** Default sight radii in tiles for 1950s/shared spotter units and buildings. */
export const SPOTTER_SIGHT_TILES = Object.freeze({
    "spotter-plane": 12,
    "radio-spotter": 9,
    "patrol-car": 7,
    "radar-station": 10,
    "searchlight-tower": 9,
    "guard-tower": 11,
    "scaffold-guard-tower": 10,
    "alpine-guard-tower": 12,
    "rangefinder-car": 10,
    "rangefinder-spotter": 10,
    "rangefinder-balloon": 12,
    "tethered-rangefinder-balloon": 12,
    "observation-post": 10,
    "telephone-observation-post": 10,
    "fire-control-station": 10,
    "turboprop-strike": 10,
    "wadi-runner": 8,
    "courier-motorcycle": 8,
    "listening-post": 9,
    "armed-trainer": 9
});

const AERIAL_OBSERVER_IDS = new Set([
    "rangefinder-balloon",
    "tethered-rangefinder-balloon"
]);

/** True if `entity` observes from above terrain cliffs (planes, helicopters, tethered balloons). */
export function isAerialObserver(entity) {
    if (!entity) return false;
    if (isAerialSpotter(entity)) return true;
    const unit = entity.getComponent?.(UnitComponent);
    if (unit && AERIAL_OBSERVER_IDS.has(unit.unitType)) return true;
    const building = entity.getComponent?.(BuildingComponent);
    if (building && AERIAL_OBSERVER_IDS.has(building.buildingType)) return true;
    return false;
}

/**
 * Intrinsic sight radius of a unit or building in tiles (without clamping up to
 * weapon range). Explicit non-default `unit.sight` values are always honoured.
 */
export function intrinsicSightTiles(entity, { defaultUnitSight = DEFAULT_UNIT_SIGHT, defaultBuildingSight = 6 } = {}) {
    if (!entity) return defaultUnitSight;
    const unit = entity.getComponent?.(UnitComponent);
    if (unit) {
        const base = Number.isFinite(unit.sight) && unit.sight > 0 ? unit.sight : defaultUnitSight;
        const spotterBonus = SPOTTER_SIGHT_TILES[unit.unitType];
        // Only a unit without a sight in the data gets the one for named spotters.
        if (spotterBonus && unit.sight === DEFAULT_UNIT_SIGHT) {
            return Math.max(base, spotterBonus);
        }
        return base;
    }
    const building = entity.getComponent?.(BuildingComponent);
    if (building) {
        const base = Number.isFinite(building.sight) && building.sight > 0 ? building.sight : defaultBuildingSight;
        const spotterBonus = SPOTTER_SIGHT_TILES[building.buildingType];
        return spotterBonus ? Math.max(base, spotterBonus) : base;
    }
    return defaultUnitSight;
}

/**
 * True if `entity` is ground/naval indirect artillery whose weapon range exceeds
 * its own intrinsic sight radius (so it needs a friendly spotter past own sight).
 */
export function isArtilleryAttacker(entity, tileSize = 48) {
    if (!entity || isAirEntity(entity)) return false;
    const combat = entity.getComponent?.(CombatComponent);
    if (!combat) return false;
    const isIndirect = weaponTrajectory(combat.weapon) === TRAJECTORIES.BALLISTIC
        || combat.weapon?.requiresSpotter === true;
    if (!isIndirect) return false;
    if (entity.hasComponent?.(BuildingComponent)) return true;
    const ts = tileSize > 0 ? tileSize : 48;
    const rangeTiles = (combat.range || 0) / ts;
    return rangeTiles > intrinsicSightTiles(entity);
}

/**
 * How far an entity sees by itself in tiles, before height and night. A sight of its own in the data counts as it
 * is, also where the weapon reaches farther: then somebody else has to look for it (C25). Without one, a unit
 * that is no artillery sees at least as far as it shoots.
 */
export function ownSightTiles(entity, tileSize = 48) {
    const sight = restedSightTiles(entity, tileSize);
    const permille = entity.getComponent?.("GuardFatigueComponent")?.sightPermille ?? 1000; // a tired guard sees less far (U85)
    return permille < 1000 ? Math.max(1, Math.round((sight * permille) / 1000)) : sight;
}

function restedSightTiles(entity, tileSize) {
    const unit = entity.getComponent?.(UnitComponent);
    const own = areHatchesClosed(entity)
        ? Math.max(1, Math.round(intrinsicSightTiles(entity) * CLOSED_HATCHES.sightShare))
        : intrinsicSightTiles(entity);
    const inData = unit ? unit.sight : entity.getComponent?.(BuildingComponent)?.sight;
    if (inData > 0 && !(unit && inData === DEFAULT_UNIT_SIGHT)) return own;
    if (isArtilleryAttacker(entity, tileSize)) return own;
    const range = (entity.getComponent?.(CombatComponent)?.range || 0) / (tileSize > 0 ? tileSize : 48);
    return Math.max(own, Math.ceil(range));
}

/** Effective observer sight radius in tiles: its own, and a little more from high ground. */
export function observerSightTiles(entity, tileSize = 48, tileMap = null, rimRangeBonusTiles = 1) {
    const ts = tileSize > 0 ? tileSize : 48;
    let sight = ownSightTiles(entity, ts);

    if (tileMap && rimRangeBonusTiles > 0 && !isAerialObserver(entity)) {
        const pos = entity.getComponent?.(TransformComponent);
        if (pos) {
            const tx = Math.floor(pos.x / ts);
            const ty = Math.floor(pos.y / ts);
            if (tileElevationOf(tileMap, tx, ty) > 0) {
                sight += rimRangeBonusTiles;
            }
        }
    }
    return sight;
}

/**
 * True if `attacker` (when indirect artillery) has a live friendly/allied spotter
 * that can currently see `target`. Non-artillery attackers always return `true`.
 */
export function canArtillerySpotTarget(attacker, target, {
    world = null,
    tileMap = null,
    tileSize = 48
} = {}) {
    const ts = tileSize > 0 ? tileSize : 48;
    if (!isArtilleryAttacker(attacker, ts)) return true;
    if (!target || !target.active || target.destroyed) return false;
    const tPos = target.getComponent?.(TransformComponent);
    if (!tPos) return false;

    const side = sideOf(attacker);
    if (!side) return true;

    if (world?.stealthSystem && !world.stealthSystem.canSideSeeTarget(side, target)) {
        return false;
    }

    if (world?.dayNight?.visibilityGrid) {
        if (world.dayNight.canSeeEntity(side, target)) return true;
        if (world.dayNight.observersByFaction) {
            for (const [otherSide, observers] of world.dayNight.observersByFaction.entries()) {
                if (otherSide === side || !observers || observers.length === 0) continue;
                const sample = observers[0];
                const sampleOwner = sample?.getComponent?.(UnitComponent) ?? sample?.getComponent?.(BuildingComponent);
                const attackerOwner = attacker?.getComponent?.(UnitComponent) ?? attacker?.getComponent?.(BuildingComponent);
                if (areSidesAllied(side, otherSide, world, attackerOwner?.team, sampleOwner?.team)
                    && world.dayNight.canSeeEntity(otherSide, target)) {
                    return true;
                }
            }
        }
        return false;
    }

    const candidates = world?.entities ?? [attacker];
    const targetBounds = { x: tPos.x, y: tPos.y, ...halfSize(target) };
    const tTx = Math.floor(tPos.x / ts);
    const tTy = Math.floor(tPos.y / ts);
    const checkElev = Boolean(tileMap && hasElevationData(tileMap));
    const attackerOwner = attacker?.getComponent?.(UnitComponent) ?? attacker?.getComponent?.(BuildingComponent);

    for (const obs of candidates) {
        if (!obs || !obs.active || obs.destroyed) continue;
        if (obs.getComponent?.(HealthComponent)?.isDead) continue;
        if (obs.getComponent?.(UnitComponent)?.embarkedInId != null) continue;
        if (obs.getComponent?.(BuildingComponent)?.constructing === true) continue;

        const obsSide = sideOf(obs);
        const obsOwner = obs.getComponent?.(UnitComponent) ?? obs.getComponent?.(BuildingComponent);
        if (!obsSide || !areSidesAllied(side, obsSide, world, attackerOwner?.team, obsOwner?.team)) continue;

        const obsPos = obs.getComponent?.(TransformComponent);
        if (!obsPos) continue;

        const sightTiles = observerSightTiles(obs, ts, tileMap);
        const distPx = distanceToEdge(obsPos.x, obsPos.y, targetBounds);
        if (distPx > sightTiles * ts) continue;

        if (checkElev && !isAerialObserver(obs)) {
            const ox = Math.floor(obsPos.x / ts);
            const oy = Math.floor(obsPos.y / ts);
            const oElev = tileElevationOf(tileMap, ox, oy);
            if (!hasSightLineToTile(tileMap, ox, oy, oElev, tTx, tTy)) continue;
        }
        return true;
    }
    return false;
}

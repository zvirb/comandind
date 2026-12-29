/**
 * UNCC Tier-4 Stratospheric Railway Gun rules (`AB12`).
 *
 * - Building (not a superweapon), requires base power (60 MW in `buildings.json`).
 * - Shells enemy buildings up to half a map away (`maxRangeTiles: 64` min, scaling
 *   with `Math.floor(Math.min(mapWidth, mapHeight) * 0.5)` on larger maps).
 * - Wide dead zone around the revetment (`minRangeTiles: 10`).
 * - Long reload (`20 s`), slow curved-track traverse (`15 deg/s`), high ballistic
 *   arc (`peakHeightPx: 260`), and incoming falling-whistle warning before impact.
 * - Mandatory friendly/allied sight (spotter) even when general spotting is off.
 *
 * Pure deterministic module: zero PIXI, DOM, wall-clock timers, or Math.random().
 * Zero circular imports (must not import `System.js`, `ProjectileSystem.js`,
 * `EntityFactory.js`, or `BaseControls.js`).
 */

import {
    BuildingComponent,
    HealthComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { canArtillerySpotTarget, observerSightTiles } from "./artillerySpotting.js";
import { hasElevationData, hasSightLineToTile, tileElevationOf } from "./lineOfFire.js";
import { areEnemies, sideOf, teamKeyOf } from "./targeting.js";

/** Building id for the UNCC Tier-4 Stratospheric Railway Gun. */
export const STRATOSPHERIC_GUN_ID = "railway-siege-gun";

/** Default stats for the Stratospheric Railway Gun (overridable via `effects.stratosphericSiegeGun`). */
export const STRATOSPHERIC_GUN_DEFAULTS = Object.freeze({
    requiresSpotter: true,
    minRangeTiles: 10,
    maxRangeTiles: 64,
    reloadSeconds: 20,
    damage: 360,
    splashRadiusTiles: 2.5,
    splashEdgeDamage: 0.35,
    projectileSpeedTiles: 9,
    peakHeightPx: 260,
    turretTraverseRate: 15,
    whistleLeadSeconds: 1.35,
    buildingsOnly: true
});

/** Normalize a raw `stratosphericSiegeGun` spec object against defaults. */
function normalizeSpec(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const num = (key, fallback, min = 0) => {
        const val = Number(src[key]);
        return Number.isFinite(val) && val >= min ? val : fallback;
    };
    return Object.freeze({
        requiresSpotter: src.requiresSpotter !== undefined ? Boolean(src.requiresSpotter) : STRATOSPHERIC_GUN_DEFAULTS.requiresSpotter,
        minRangeTiles: num("minRangeTiles", STRATOSPHERIC_GUN_DEFAULTS.minRangeTiles, 0),
        maxRangeTiles: num("maxRangeTiles", STRATOSPHERIC_GUN_DEFAULTS.maxRangeTiles, 1),
        reloadSeconds: num("reloadSeconds", STRATOSPHERIC_GUN_DEFAULTS.reloadSeconds, 1),
        damage: num("damage", STRATOSPHERIC_GUN_DEFAULTS.damage, 1),
        splashRadiusTiles: num("splashRadiusTiles", STRATOSPHERIC_GUN_DEFAULTS.splashRadiusTiles, 0),
        splashEdgeDamage: num("splashEdgeDamage", STRATOSPHERIC_GUN_DEFAULTS.splashEdgeDamage, 0),
        projectileSpeedTiles: num("projectileSpeedTiles", STRATOSPHERIC_GUN_DEFAULTS.projectileSpeedTiles, 1),
        peakHeightPx: num("peakHeightPx", STRATOSPHERIC_GUN_DEFAULTS.peakHeightPx, 36),
        turretTraverseRate: num("turretTraverseRate", STRATOSPHERIC_GUN_DEFAULTS.turretTraverseRate, 0),
        whistleLeadSeconds: num("whistleLeadSeconds", STRATOSPHERIC_GUN_DEFAULTS.whistleLeadSeconds, 0),
        buildingsOnly: src.buildingsOnly !== undefined ? Boolean(src.buildingsOnly) : STRATOSPHERIC_GUN_DEFAULTS.buildingsOnly
    });
}

/**
 * Return the normalized stratospheric siege gun spec for an entity or building
 * definition, or `null` if it is not a Stratospheric Railway Gun.
 */
export function getStratosphericGunSpec(entityOrDef) {
    if (!entityOrDef || typeof entityOrDef !== "object") return null;

    if (typeof entityOrDef.getComponent === "function") {
        const building = entityOrDef.getComponent(BuildingComponent);
        if (!building) return null;
        if (building.stratosphericSiegeGun) return normalizeSpec(building.stratosphericSiegeGun);
        if (building.buildingType === STRATOSPHERIC_GUN_ID) return normalizeSpec(null);
        return null;
    }

    const raw = entityOrDef.effects?.stratosphericSiegeGun;
    if (raw) return normalizeSpec(raw);
    if (entityOrDef.id === STRATOSPHERIC_GUN_ID) return normalizeSpec(null);
    return null;
}

/** True iff `entityOrDef` is a Stratospheric Railway Gun. */
export function isStratosphericSiegeGun(entityOrDef) {
    return getStratosphericGunSpec(entityOrDef) !== null;
}

/** Build the ballistic weapon definition for a Stratospheric Railway Gun. */
export function buildStratosphericWeapon(baseWeapon, specInput = null) {
    const spec = normalizeSpec(specInput);
    const versus = { ...(baseWeapon?.versus || {}), wood: 1.5, concrete: 1.4 };
    return {
        id: "stratospheric-shell",
        name: "Stratospheric Railway Shell",
        damage: spec.damage,
        range: spec.maxRangeTiles,
        accurateRange: Math.round(spec.maxRangeTiles * 0.85),
        minRange: spec.minRangeTiles,
        reload: spec.reloadSeconds,
        targets: ["ground"],
        trajectory: "ballistic",
        requiresSpotter: spec.requiresSpotter,
        stratosphericWhistle: true,
        whistleLeadSeconds: spec.whistleLeadSeconds,
        peakHeightPx: spec.peakHeightPx,
        projectile: { type: "ballistic", speed: spec.projectileSpeedTiles },
        splash: { radius: spec.splashRadiusTiles, edgeDamage: spec.splashEdgeDamage },
        warhead: "high-explosive",
        versus
    };
}

/** Effective max range in tiles: at least `spec.maxRangeTiles`, scaling to half the map's shorter side. */
export function effectiveStratosphericMaxRangeTiles(specInput, tileMap = null) {
    const spec = normalizeSpec(specInput);
    if (tileMap && tileMap.width > 0 && tileMap.height > 0) {
        return Math.max(spec.maxRangeTiles, Math.floor(Math.min(tileMap.width, tileMap.height) * 0.5));
    }
    return spec.maxRangeTiles;
}

/** Effective max range in pixels for an entity or building definition on `tileMap`. */
export function effectiveStratosphericMaxRangePx(entityOrDef, tileMap = null, tileSize = 48) {
    const spec = getStratosphericGunSpec(entityOrDef);
    if (!spec) return 0;
    const ts = tileSize > 0 ? tileSize : 48;
    return effectiveStratosphericMaxRangeTiles(spec, tileMap) * ts;
}

/**
 * True iff a Stratospheric Railway Gun may engage `target`.
 * Non-stratospheric attackers always return `true`.
 * Enforces `buildingsOnly` and mandatory `requiresSpotter` sight check.
 */
export function canStratosphericEngageTarget(attacker, target, {
    world = null,
    tileMap = null,
    tileSize = 48
} = {}) {
    const spec = getStratosphericGunSpec(attacker);
    if (!spec) return true;
    if (!target || !target.active || target.destroyed) return false;
    if (spec.buildingsOnly && !target.hasComponent?.(BuildingComponent)) return false;
    if (spec.requiresSpotter && !canArtillerySpotTarget(attacker, target, { world, tileMap, tileSize })) {
        return false;
    }
    return true;
}

/**
 * True iff `attacker`'s side or allied team currently has sight on world point
 * `(targetX, targetY)`. Mirrors `canArtillerySpotTarget` for ground-point bombard orders.
 */
export function canStratosphericSpotPoint(attacker, targetX, targetY, {
    world = null,
    tileMap = null,
    tileSize = 48
} = {}) {
    const spec = getStratosphericGunSpec(attacker);
    if (!spec || !spec.requiresSpotter) return true;
    if (!Number.isFinite(targetX) || !Number.isFinite(targetY)) return false;

    const side = sideOf(attacker);
    if (!side) return true;

    const ts = tileSize > 0 ? tileSize : 48;
    const tTx = Math.floor(targetX / ts);
    const tTy = Math.floor(targetY / ts);

    if (world?.dayNight?.visibilityGrid) {
        if (world.dayNight.visibilityGrid.isTileVisible(side, tTx, tTy)) return true;
        const attackerTeam = teamKeyOf(attacker);
        if (attackerTeam && world.dayNight.observersByFaction) {
            for (const [otherSide, observers] of world.dayNight.observersByFaction.entries()) {
                if (otherSide === side || !observers || observers.length === 0) continue;
                if (teamKeyOf(observers[0]) === attackerTeam && world.dayNight.visibilityGrid.isTileVisible(otherSide, tTx, tTy)) {
                    return true;
                }
            }
        }
        return false;
    }

    const candidates = world?.entities ?? [attacker];
    const checkElev = Boolean(tileMap && hasElevationData(tileMap));
    const isAerial = (obs) => {
        if (obs.getComponent?.(UnitComponent)?.movementClass === "air") return true;
        const b = obs.getComponent?.(BuildingComponent);
        return Boolean(b && (b.buildingType === "rangefinder-balloon" || b.buildingType === "tethered-rangefinder-balloon"));
    };

    for (const obs of candidates) {
        if (!obs || !obs.active || obs.destroyed) continue;
        if (obs.getComponent?.(HealthComponent)?.isDead) continue;
        if (obs.getComponent?.(UnitComponent)?.embarkedInId != null) continue;
        if (obs.getComponent?.(BuildingComponent)?.constructing === true) continue;

        const obsSide = sideOf(obs);
        if (!obsSide || areEnemies(attacker, obs)) continue;

        const obsPos = obs.getComponent?.(TransformComponent);
        if (!obsPos) continue;

        const sightTiles = observerSightTiles(obs, ts, tileMap);
        const distPx = Math.hypot(targetX - obsPos.x, targetY - obsPos.y);
        if (distPx > sightTiles * ts) continue;

        if (checkElev && !isAerial(obs)) {
            const ox = Math.floor(obsPos.x / ts);
            const oy = Math.floor(obsPos.y / ts);
            const oElev = tileElevationOf(tileMap, ox, oy);
            if (!hasSightLineToTile(tileMap, ox, oy, oElev, tTx, tTy)) continue;
        }
        return true;
    }
    return false;
}

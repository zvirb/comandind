/**
 * Wetland & jungle region rules (M37).
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 * Provides swamp soft-ground speeds (wheeled sinks most, tracks less, soldiers
 * wade), jungle concealment and slow tank push-through, higher rain rate,
 * morning mist over water, damp fire suppression, and inland boat checks.
 */

import { TERRAIN } from "./TileMap.js";

export const WETLAND_RULES = Object.freeze({
    swampSpeedMultiplier: Object.freeze({
        wheeled: 0.38,
        infantry: 0.72,
        tracked: 0.76,
        amphibious: 0.90,
        ship: 1.0,
        air: 1.0
    }),
    jungleTrackedCost: 2.2,
    jungleInfantryCost: 1.3,
    rainMultiplier: 1.8,
    mistHours: Object.freeze([5, 9]),
    mistMaxOpacity: 0.42,
    fireSpreadMultiplier: 0.25,
    jungleConcealSpotTiles: 2.5
});

function cfg(rules) {
    return rules && typeof rules === "object" ? rules : WETLAND_RULES;
}

/** True for the wetland/jungle climate id or alias. */
export function isWetlandBiome(biome) {
    return biome === "wetland" || biome === "jungle";
}

/** Soft-ground speed multiplier on swampy wetland soil. */
export function getWetlandSwampMultiplier(movementClass, rules = WETLAND_RULES) {
    const table = cfg(rules).swampSpeedMultiplier ?? WETLAND_RULES.swampSpeedMultiplier;
    return table[movementClass] ?? 1.0;
}

/**
 * Movement cost for `terrainId` and `movementClass` with wetland jungle rules.
 * Returns `null` when standard `TERRAIN_COST` applies.
 */
export function getJungleMovementCost(terrainId, movementClass, biome, rules = WETLAND_RULES) {
    if (!isWetlandBiome(biome) || terrainId !== TERRAIN.TREES) return null;
    const c = cfg(rules);
    if (movementClass === "tracked") {
        return Number.isFinite(c.jungleTrackedCost) ? c.jungleTrackedCost : WETLAND_RULES.jungleTrackedCost;
    }
    if (movementClass === "infantry") {
        return Number.isFinite(c.jungleInfantryCost) ? c.jungleInfantryCost : WETLAND_RULES.jungleInfantryCost;
    }
    return null;
}

/**
 * True when a soldier/infantry unit standing on jungle trees is concealed from
 * distant observers (must be approached within `jungleConcealSpotTiles`).
 */
export function isJungleConcealed(tileMap, tx, ty, unitClass = "infantry") {
    if (!tileMap || !isWetlandBiome(tileMap.biome)) return false;
    if (unitClass !== "infantry") return false;
    const terrain = typeof tileMap.getTerrain === "function"
        ? tileMap.getTerrain(tx, ty)
        : (tileMap.terrain ? tileMap.terrain[ty * tileMap.width + tx] : null);
    return terrain === TERRAIN.TREES;
}

/** Rain frequency/intensity multiplier for the given biome (M37: wetlands rain more). */
export function getClimateRainMultiplier(biome, rules = WETLAND_RULES) {
    if (!isWetlandBiome(biome)) return 1.0;
    const mult = cfg(rules).rainMultiplier;
    return Number.isFinite(mult) && mult > 0 ? mult : WETLAND_RULES.rainMultiplier;
}

/**
 * Morning mist opacity over wetland water between `mistHours[0]` and `mistHours[1]`
 * (default 05:00..09:00, peaking smoothly at 07:00).
 */
export function getMorningMistOpacity(hour, biome, rules = WETLAND_RULES) {
    if (!isWetlandBiome(biome) || !Number.isFinite(hour)) return 0;
    const c = cfg(rules);
    const [startH, endH] = Array.isArray(c.mistHours) ? c.mistHours : WETLAND_RULES.mistHours;
    const maxOp = Number.isFinite(c.mistMaxOpacity) ? c.mistMaxOpacity : WETLAND_RULES.mistMaxOpacity;
    const h = ((hour % 24) + 24) % 24;
    if (h < startH || h > endH || endH <= startH) return 0;
    const mid = (startH + endH) * 0.5;
    const halfSpan = (endH - startH) * 0.5;
    const t = 1 - Math.abs(h - mid) / halfSpan;
    return Math.max(0, Math.min(maxOp, maxOp * t));
}

/** Multiplier applied to fire spread and damage rate in the given biome (M37 / M32). */
export function getClimateFireSpreadMultiplier(biome, rules = WETLAND_RULES) {
    if (!isWetlandBiome(biome)) return 1.0;
    const mult = cfg(rules).fireSpreadMultiplier;
    return Number.isFinite(mult) && mult >= 0 ? mult : WETLAND_RULES.fireSpreadMultiplier;
}

/** True when a small boat can navigate the tile `(tx, ty)` (shallow river channels count). */
export function isBoatNavigableInland(tileMap, tx, ty) {
    if (!tileMap) return false;
    const terrain = typeof tileMap.getTerrain === "function"
        ? tileMap.getTerrain(tx, ty)
        : (tileMap.terrain ? tileMap.terrain[ty * tileMap.width + tx] : null);
    return terrain === TERRAIN.WATER;
}

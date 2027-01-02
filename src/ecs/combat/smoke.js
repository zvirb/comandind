/**
 * Smoke on the battlefield (AB04). Thick smoke, from a Smoke Truck or a mortar's smoke shell, hides what stands in it,
 * and nobody can aim into it, out of it or through it. Thin smoke, from a rifle grenade, only makes a hit less likely.
 * Shots that are on their way already fly on, and shells that arc over the smoke can be aimed past it.
 *
 * Only geometry here, so that every other combat module can import it.
 */

import { TransformComponent } from "../Component.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";

/** This close to each other, two see each other in any smoke. */
export const SMOKE_SIGHT_TILES = 1.5;
const THIN_ACCURACY = 0.55;
const NONE = Object.freeze([]);

/** The patches of smoke: with a SmokeSystem they are part of the match, and saved with it. */
export function smokePatchesOf(world) {
    return world?.smokeSystem?.patches ?? world?.tacticalSmokePatches ?? NONE;
}

/** Put a patch of smoke down. `thick` smoke can't be aimed through. */
export function addSmoke(world, x, y, { radiusPx, durationMs, thick = false, nowMs = world?.simTimeMs ?? 0 }) {
    if (!world || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const patch = { x, y, radiusPx, fromMs: nowMs, untilMs: nowMs + Math.max(1, durationMs), thick };
    const patches = smokePatchesOf(world).filter(({ untilMs }) => untilMs > nowMs);
    patches.push(patch);
    if (world.smokeSystem) world.smokeSystem.patches = patches;
    else world.tacticalSmokePatches = patches;
    return patch;
}

function isNearLine({ x, y, radiusPx }, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = dx * dx + dy * dy;
    const part = length > 1e-6 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / length)) : 0;
    return (x - a.x - dx * part) ** 2 + (y - a.y - dy * part) ** 2 <= radiusPx * radiusPx;
}

/** Whether a place lies in thick smoke. */
export function isInSmoke(world, { x, y }, nowMs = world?.simTimeMs ?? 0) {
    for (const patch of smokePatchesOf(world)) {
        if (patch.thick && nowMs < patch.untilMs && (x - patch.x) ** 2 + (y - patch.y) ** 2 <= patch.radiusPx ** 2) return true;
    }
    return false;
}

/** Whether thick smoke lies between two places, or around one of them. */
export function isSmokeBetween(world, a, b, nowMs = world?.simTimeMs ?? 0) {
    for (const patch of smokePatchesOf(world)) if (patch.thick && nowMs < patch.untilMs && isNearLine(patch, a, b)) return true;
    return false;
}

/** How much of its accuracy a shot keeps that crosses thin smoke. */
export function smokeAccuracyMultiplier(a, b, world, nowMs = world?.simTimeMs ?? 0) {
    if (!a || !b) return 1;
    for (const patch of smokePatchesOf(world)) if (nowMs < patch.untilMs && isNearLine(patch, a, b)) return THIN_ACCURACY;
    return 1;
}

/** Whether smoke keeps `target` out of sight: it stands in it, and nobody of `entities` who `looks` is right beside it. */
export function isHiddenInSmoke(world, target, entities, looks, tileSize = DEFAULT_TILE_SIZE) {
    if (smokePatchesOf(world).length === 0) return false;
    const at = target.getComponent(TransformComponent);
    if (!at || !isInSmoke(world, at)) return false;
    const reach = (SMOKE_SIGHT_TILES * tileSize) ** 2;
    for (const entity of entities) {
        const place = entity.active && entity.getComponent(TransformComponent);
        if (place && (place.x - at.x) ** 2 + (place.y - at.y) ** 2 <= reach && looks(entity)) return false;
    }
    return true;
}

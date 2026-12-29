/**
 * Naval routing helpers for ships on water (NV02).
 *
 * Uses NavMap's existing `("naval", navWidth)` layers so ships never enter
 * channels narrower than themselves, snap land orders to the nearest reachable
 * water, and refuse orders to disconnected seas with `no_water_route`.
 *
 * Pure deterministic module: zero DOM, PIXI, Math.random, or wall-clock calls.
 */

import { TERRAIN } from "../map/TileMap.js";

/**
 * Resolve a player move destination `(targetX, targetY)` for a naval unit.
 *
 * - Orders onto land/shore snap to the nearest reachable water tile in the
 *   ship's connected component (`snapped: true`).
 * - Orders onto a water tile in a different connected component (or blocked
 *   off by narrow channels, bridges, or buildings) return
 *   `{ ok: false, reason: "no_water_route" }`.
 */
export function resolveNavalMoveGoal(nav, movement, startPos, targetX, targetY) {
    if (!nav || !movement || movement.movementClass !== "naval" || !startPos) {
        return { ok: true, x: targetX, y: targetY, snapped: false };
    }
    const { tileSize, width: mapWidth, height: mapHeight } = nav.map;
    const width = Math.max(1, Math.ceil(movement.navWidth || 1));
    const layer = nav.layer("naval", width);
    const half = layer.width / 2;

    const startAx = Math.round(startPos.x / tileSize - half);
    const startAy = Math.round(startPos.y / tileSize - half);
    const startTile = layer.nearestFit(startAx, startAy);
    if (startTile < 0) {
        return { ok: false, reason: "no_water_route" };
    }
    const startComp = layer.componentOf(startTile);

    const tx = Math.floor(targetX / tileSize);
    const ty = Math.floor(targetY / tileSize);
    const goalAx = Math.round(targetX / tileSize - half);
    const goalAy = Math.round(targetY / tileSize - half);
    const targetIsWater = nav.map.inBounds(tx, ty) && nav.map.getTerrain(tx, ty) === TERRAIN.WATER;

    if (targetIsWater) {
        // Exact water destination: refuse if it belongs to a disconnected sea.
        const anyAnchor = layer.nearestFit(goalAx, goalAy, -1, Math.max(2, width));
        if (anyAnchor >= 0 && layer.componentOf(anyAnchor) !== startComp) {
            return { ok: false, reason: "no_water_route" };
        }
        // Check wider search for disconnected water body when the clicked tile is water.
        const nearestAny = layer.nearestFit(goalAx, goalAy);
        if (nearestAny < 0) {
            return { ok: false, reason: "no_water_route" };
        }
        if (layer.componentOf(nearestAny) !== startComp) {
            // If clicking straight into another sea that is closer than our own sea, refuse.
            const distAny = Math.hypot((nearestAny % mapWidth) - goalAx, Math.floor(nearestAny / mapWidth) - goalAy);
            const nearestMine = layer.nearestFit(goalAx, goalAy, startComp);
            if (nearestMine < 0) {
                return { ok: false, reason: "no_water_route" };
            }
            const distMine = Math.hypot((nearestMine % mapWidth) - goalAx, Math.floor(nearestMine / mapWidth) - goalAy);
            if (distAny <= distMine) {
                return { ok: false, reason: "no_water_route" };
            }
            const mx = nearestMine % mapWidth;
            const my = Math.floor(nearestMine / mapWidth);
            return {
                ok: true,
                x: (mx + half) * tileSize,
                y: (my + half) * tileSize,
                snapped: true
            };
        }
        const ax = nearestAny % mapWidth;
        const ay = Math.floor(nearestAny / mapWidth);
        const insideGoal = goalAx >= 0 && goalAy >= 0 && goalAx < mapWidth && goalAy < mapHeight
            && layer.fits(goalAx, goalAy) && layer.componentOf(goalAy * mapWidth + goalAx) === startComp;
        if (insideGoal) {
            return { ok: true, x: targetX, y: targetY, snapped: false };
        }
        return {
            ok: true,
            x: (ax + half) * tileSize,
            y: (ay + half) * tileSize,
            snapped: true
        };
    }

    // Order onto land/shore: snap to nearest reachable water tile in the ship's sea.
    const snapped = layer.nearestFit(goalAx, goalAy, startComp);
    if (snapped < 0) {
        return { ok: false, reason: "no_water_route" };
    }
    const sx = snapped % mapWidth;
    const sy = Math.floor(snapped / mapWidth);
    return {
        ok: true,
        x: (sx + half) * tileSize,
        y: (sy + half) * tileSize,
        snapped: true
    };
}

/**
 * True if a ship of `width` tiles can sail between `(fromX, fromY)` and `(toX, toY)`.
 */
export function canNavalReach(nav, width, fromX, fromY, toX, toY) {
    if (!nav) return false;
    const { tileSize } = nav.map;
    const layer = nav.layer("naval", Math.max(1, Math.ceil(width || 1)));
    const half = layer.width / 2;
    const a = layer.nearestFit(Math.round(fromX / tileSize - half), Math.round(fromY / tileSize - half), -1, 1);
    const b = layer.nearestFit(Math.round(toX / tileSize - half), Math.round(toY / tileSize - half), -1, 1);
    if (a < 0 || b < 0) return false;
    return layer.componentOf(a) === layer.componentOf(b);
}

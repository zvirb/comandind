/**
 * Where a computer player puts its farms: on open ground outside the base, so
 * that the wheat has room and the base keeps its own.
 */

import { generateFarmFieldRing } from "../../game/resources.js";
import { TERRAIN } from "../../map/TileMap.js";
import { blocksHaulRamp } from "../../ecs/keepClearZones.js";

const MIN_TILES = 8;
const MAX_TILES = 24;
const STEP_TILES = 2;
/** One tile further out has to be worth this many more tiles of wheat. */
const TILES_PER_FIELD = 0.5;
/** Before the base has its first buildings they need the room around the headquarters, where the power reaches. */
const ROOM_TILES = 14;
const ROOM_COST = 4;
const FIELD_TERRAIN = new Set([TERRAIN.GROUND, TERRAIN.EARTH]);

/** The base's own point to start from is in pixels, `yardId` the headquarters that built the farm; returns `{ tx, ty, x, y }`, or null when no good ground is near. With `isEarly` it leaves room for the base. */
export function findFarmSpot(baseSystem, side, buildingType, from, yardId = null, { isEarly = false } = {}) {
    const { tileMap, buildingDefs } = baseSystem;
    const { width, height } = buildingDefs.get(buildingType);
    const { tileSize } = tileMap;
    const cx = from.x / tileSize;
    const cy = from.y / tileSize;
    // The rival is on the other side of the middle of the map
    const middle = Math.hypot(tileMap.width / 2 - cx, tileMap.height / 2 - cy) || 1;
    const spots = [];
    for (let dy = -MAX_TILES; dy <= MAX_TILES; dy += STEP_TILES) {
        for (let dx = -MAX_TILES; dx <= MAX_TILES; dx += STEP_TILES) {
            const away = Math.hypot(dx, dy);
            if (away < MIN_TILES || away > MAX_TILES) continue;
            const tx = Math.floor(cx + dx - width / 2);
            const ty = Math.floor(cy + dy - height / 2);
            if (!tileMap.isBuildable(tx, ty, width, height)) continue;
            if (blocksHaulRamp(tileMap, tx, ty, width, height)) continue;
            const level = tileMap.getElevation(tx, ty);
            const fields = generateFarmFieldRing(tx, ty, 1, width, height).filter(({ x, y }) => tileMap.inBounds(x, y)
                && FIELD_TERRAIN.has(tileMap.getTerrain(x, y)) && tileMap.getElevation(x, y) === level && !tileMap.getBuildingAt(x, y)).length;
            const forward = (dx * (tileMap.width / 2 - cx) + dy * (tileMap.height / 2 - cy)) / middle;
            spots.push({ tx, ty, score: fields - TILES_PER_FIELD * (away + Math.max(0, forward)) - (isEarly ? ROOM_COST * Math.max(0, ROOM_TILES - away) : 0) });
        }
    }
    spots.sort((a, b) => b.score - a.score || a.ty - b.ty || a.tx - b.tx);
    const best = spots.find(({ tx, ty }) => !baseSystem.failedLately?.(side, tx, ty) && baseSystem.evaluate(side, buildingType, tx, ty, yardId).valid);
    return best ? { tx: best.tx, ty: best.ty, x: (best.tx + width / 2) * tileSize, y: (best.ty + height / 2) * tileSize } : null;
}

/**
 * Coastal placement and orientation rules for naval yards and piers (NV03).
 *
 * Pure deterministic module: zero DOM, PIXI, Math.random, or wall-clock calls.
 */

import { TERRAIN, TILE_FLAGS, WATER_DEPTH } from "../../map/TileMap.js";
import {
    DEFAULT_BUILD_RADIUS_TILES,
    PLACEMENT_REASONS,
    isNearFriendlyBuilding
} from "./placementRules.js";

/** Water side direction: 0 = North, 1 = East, 2 = South, 3 = West. */
export const COAST_FACINGS = Object.freeze([0, 1, 2, 3]);

export const COAST_REASONS = Object.freeze({
    NO_SEA_ACCESS: "no-sea-access",
    CLOSES_CHANNEL: "closes-channel",
    BAD_LAND_SIDE: "bad-land-side",
    BAD_WATER_SIDE: "bad-water-side",
    SHALLOW_WATER: "shallow-water"
});

const LAND_COAST_TERRAINS = new Set([TERRAIN.GROUND, TERRAIN.EARTH, TERRAIN.ROAD, TERRAIN.SHORE]);
const BLOCKING_FLAGS = TILE_FLAGS.UNBUILDABLE | TILE_FLAGS.IMPASSABLE | TILE_FLAGS.RAMP;
const CARDINAL_DIRS = Object.freeze([[0, -1], [1, 0], [0, 1], [-1, 0]]);
const DEEP_WATER_BERTH_STRIP = 3;
const DEEP_WATER_LOOKAHEAD = 10;

/** True when a building definition must be placed along a coast. */
export function isCoastalBuilding(def) {
    return Array.isArray(def?.terrain) && def.terrain.includes("coast");
}

/** True when a coastal building requires deep water in front (e.g. `container-quay`, NV17). */
export function requiresDeepWater(def) {
    return Boolean(def?.requiresDeepWater || def?.effects?.requiresDeepWater);
}

function landRowCount(height, def = null) {
    const explicit = Number.isInteger(def?.landRows) ? def.landRows
        : (Number.isInteger(def?.effects?.landRows) ? def.effects.landRows : null);
    if (explicit !== null && explicit >= 1 && explicit < height) {
        return explicit;
    }
    if (height >= 6) return Math.max(1, Math.floor(height / 3)); // 2x6 pier -> 2 land, 4 water
    return Math.max(1, Math.floor(height / 2)); // 6x4 yard -> 2 land, 2 water
}

/**
 * Rotate a canonical `(width x height)` coastal footprint for `facing`
 * (`0=N, 1=E, 2=S, 3=W` pointing toward the water side).
 */
export function orientedFootprint(width, height, facing = 2, def = null) {
    const w = Math.max(1, Math.trunc(Number(width) || 1));
    const h = Math.max(1, Math.trunc(Number(height) || 1));
    const f = ((Math.trunc(Number(facing) || 0) % 4) + 4) % 4;
    const landRows = landRowCount(h, def);

    const landOffsets = [];
    const waterOffsets = [];

    if (f === 2) {
        // Water South
        for (let dy = 0; dy < h; dy++) {
            for (let dx = 0; dx < w; dx++) {
                (dy < landRows ? landOffsets : waterOffsets).push({ dx, dy });
            }
        }
        return { width: w, height: h, facing: f, landOffsets, waterOffsets };
    }
    if (f === 0) {
        // Water North
        const waterRows = h - landRows;
        for (let dy = 0; dy < h; dy++) {
            for (let dx = 0; dx < w; dx++) {
                (dy < waterRows ? waterOffsets : landOffsets).push({ dx, dy });
            }
        }
        return { width: w, height: h, facing: f, landOffsets, waterOffsets };
    }
    if (f === 1) {
        // Water East (swapped dimensions: h wide x w tall)
        for (let dy = 0; dy < w; dy++) {
            for (let dx = 0; dx < h; dx++) {
                (dx < landRows ? landOffsets : waterOffsets).push({ dx, dy });
            }
        }
        return { width: h, height: w, facing: f, landOffsets, waterOffsets };
    }
    // Water West (facing === 3, swapped dimensions: h wide x w tall)
    const waterCols = h - landRows;
    for (let dy = 0; dy < w; dy++) {
        for (let dx = 0; dx < h; dx++) {
            (dx < waterCols ? waterOffsets : landOffsets).push({ dx, dy });
        }
    }
    return { width: h, height: w, facing: f, landOffsets, waterOffsets };
}

/**
 * Automatically choose the facing (`0=N, 1=E, 2=S, 3=W`) whose land/water
 * split best matches the coast at `(tx, ty)`.
 */
export function autoCoastFacing(tileMap, tx, ty, def) {
    if (!tileMap) return 2;
    const order = [2, 0, 1, 3];
    let bestFacing = 2;
    let bestScore = -1;

    for (const f of order) {
        const fp = orientedFootprint(def?.width ?? 1, def?.height ?? 1, f, def);
        let score = 0;
        for (const { dx, dy } of fp.landOffsets) {
            const x = tx + dx;
            const y = ty + dy;
            if (tileMap.inBounds(x, y) && LAND_COAST_TERRAINS.has(tileMap.getTerrain(x, y))) {
                score++;
            }
        }
        for (const { dx, dy } of fp.waterOffsets) {
            const x = tx + dx;
            const y = ty + dy;
            if (tileMap.inBounds(x, y) && tileMap.getTerrain(x, y) === TERRAIN.WATER) {
                score++;
            }
        }
        if (score > bestScore) {
            bestScore = score;
            bestFacing = f;
        }
    }
    return bestFacing;
}

function isPassableWaterTile(tileMap, x, y, excluded = null) {
    if (!tileMap.inBounds(x, y)) return false;
    const idx = y * tileMap.width + x;
    if (excluded && excluded.has(idx)) return false;
    if (tileMap.getTerrain(x, y) !== TERRAIN.WATER) return false;
    if (tileMap.hasFlag(x, y, TILE_FLAGS.IMPASSABLE)) return false;
    if (tileMap.getBuildingAt(x, y) !== 0) return false;
    return true;
}

function waterComponentFrom(tileMap, startX, startY, excluded = null) {
    const startIdx = startY * tileMap.width + startX;
    if (!isPassableWaterTile(tileMap, startX, startY, excluded)) return new Set();
    const seen = new Set([startIdx]);
    const queue = [[startX, startY]];
    for (let head = 0; head < queue.length; head++) {
        const [x, y] = queue[head];
        for (const [dx, dy] of CARDINAL_DIRS) {
            const nx = x + dx;
            const ny = y + dy;
            if (!isPassableWaterTile(tileMap, nx, ny, excluded)) continue;
            const idx = ny * tileMap.width + nx;
            if (seen.has(idx)) continue;
            seen.add(idx);
            queue.push([nx, ny]);
        }
    }
    return seen;
}

function findLargestWaterComponentSize(tileMap) {
    const seen = new Uint8Array(tileMap.width * tileMap.height);
    let maxSize = 0;
    let componentCount = 0;
    for (let y = 0; y < tileMap.height; y++) {
        for (let x = 0; x < tileMap.width; x++) {
            const idx = y * tileMap.width + x;
            if (seen[idx] || !isPassableWaterTile(tileMap, x, y)) continue;
            componentCount++;
            const comp = waterComponentFrom(tileMap, x, y);
            for (const cIdx of comp) seen[cIdx] = 1;
            if (comp.size > maxSize) maxSize = comp.size;
        }
    }
    return { maxSize, componentCount };
}

/**
 * Evaluate placement of a coastal building (`naval-yard` or `pier`) at `(tx, ty)`.
 */
export function evaluateCoastalPlacement({
    tileMap,
    tx,
    ty,
    def,
    facing = null,
    friendlyBuildings = [],
    buildRadiusTiles = DEFAULT_BUILD_RADIUS_TILES,
    allowInitialBase = false,
    site = null
}) {
    const gx = Math.trunc(Number(tx) || 0);
    const gy = Math.trunc(Number(ty) || 0);
    const chosenFacing = facing === null || facing === undefined
        ? autoCoastFacing(tileMap, gx, gy, def)
        : ((Math.trunc(Number(facing) || 0) % 4) + 4) % 4;

    const fp = orientedFootprint(def?.width ?? 1, def?.height ?? 1, chosenFacing, def);
    const radius = Number.isFinite(def?.buildDistance)
        ? Math.max(def.buildDistance, buildRadiusTiles)
        : buildRadiusTiles;
    const nearBase = isNearFriendlyBuilding({
        tx: gx,
        ty: gy,
        width: fp.width,
        height: fp.height,
        friendlyBuildings,
        buildRadiusTiles: radius,
        allowInitialBase
    });

    const landSet = new Set(fp.landOffsets.map(({ dx, dy }) => `${dx},${dy}`));
    const waterDepth = chosenFacing === 0 || chosenFacing === 2
        ? Math.max(0, fp.height - landRowCount(def?.height ?? 1, def))
        : Math.max(0, fp.width - landRowCount(def?.height ?? 1, def));
    const innerWaterSet = new Set();
    if (waterDepth >= 2) {
        const landRows = landRowCount(def?.height ?? 1, def);
        for (const { dx, dy } of fp.waterOffsets) {
            const isInner = (chosenFacing === 2 && dy === landRows)
                || (chosenFacing === 0 && dy === waterDepth - 1)
                || (chosenFacing === 1 && dx === landRows)
                || (chosenFacing === 3 && dx === waterDepth - 1);
            if (isInner) innerWaterSet.add(`${dx},${dy}`);
        }
    }
    const cells = Array.from({ length: fp.height }, () => Array(fp.width).fill(false));
    const tileResults = [];
    const blockedTiles = [];
    const landTiles = [];
    const waterTiles = [];
    const waterIdxSet = new Set();

    let expectedElevation = null;
    let firstReason = PLACEMENT_REASONS.OK;

    for (let dy = 0; dy < fp.height; dy++) {
        for (let dx = 0; dx < fp.width; dx++) {
            const x = gx + dx;
            const y = gy + dy;
            const isLand = landSet.has(`${dx},${dy}`);
            const allowsShoreOnWaterSide = !isLand && innerWaterSet.has(`${dx},${dy}`);
            let free = true;
            let reason = PLACEMENT_REASONS.OK;
            let elevation = null;

            if (!tileMap || !tileMap.inBounds(x, y)) {
                free = false;
                reason = PLACEMENT_REASONS.OUT_OF_BOUNDS;
            } else {
                const terrain = tileMap.getTerrain(x, y);
                elevation = tileMap.getElevation(x, y);
                if (tileMap.getBuildingAt(x, y) !== 0) {
                    free = false;
                    reason = PLACEMENT_REASONS.OCCUPIED_BUILDING;
                } else if (tileMap.isReserved(x, y, site)) {
                    free = false;
                    reason = PLACEMENT_REASONS.OCCUPIED_SITE;
                } else if (tileMap.hasFlag(x, y, BLOCKING_FLAGS)) {
                    free = false;
                    reason = PLACEMENT_REASONS.BLOCKED_TERRAIN;
                } else if (isLand) {
                    if (!LAND_COAST_TERRAINS.has(terrain)) {
                        free = false;
                        reason = COAST_REASONS.BAD_LAND_SIDE;
                    } else if (expectedElevation === null) {
                        expectedElevation = elevation;
                    } else if (elevation !== expectedElevation) {
                        free = false;
                        reason = PLACEMENT_REASONS.ELEVATION_MISMATCH;
                    }
                } else if (terrain !== TERRAIN.WATER && !(allowsShoreOnWaterSide && terrain === TERRAIN.SHORE)) {
                    free = false;
                    reason = COAST_REASONS.BAD_WATER_SIDE;
                }
            }

            const result = { tx: x, ty: y, free, reason, elevation, side: isLand ? "land" : "water" };
            tileResults.push(result);
            if (isLand) {
                landTiles.push({ tx: x, ty: y });
            } else if (tileMap?.inBounds(x, y) && tileMap.getTerrain(x, y) === TERRAIN.WATER) {
                waterTiles.push({ tx: x, ty: y });
                waterIdxSet.add(y * tileMap.width + x);
            }
            cells[dy][dx] = free && nearBase;
            if (!free) {
                blockedTiles.push(result);
                if (firstReason === PLACEMENT_REASONS.OK) firstReason = reason;
            }
        }
    }

    let reason = firstReason;
    let seaOk = true;
    let channelOk = true;
    let depthOk = true;

    if (blockedTiles.length === 0 && tileMap && waterTiles.length > 0) {
        // Check open-sea connectivity: if multiple disconnected water components exist,
        // the building's water side must connect to the largest (open sea) component.
        const { maxSize, componentCount } = findLargestWaterComponentSize(tileMap);
        const seedWater = waterTiles[0];
        const myComp = waterComponentFrom(tileMap, seedWater.tx, seedWater.ty);
        if (componentCount > 1 && myComp.size < maxSize) {
            seaOk = false;
            reason = COAST_REASONS.NO_SEA_ACCESS;
        } else {
            // Check that placing the building over these water tiles does not cut a channel.
            const adjacentWater = [];
            const seenAdj = new Set();
            for (const { tx: wx, ty: wy } of waterTiles) {
                for (const [dx, dy] of CARDINAL_DIRS) {
                    const nx = wx + dx;
                    const ny = wy + dy;
                    if (!isPassableWaterTile(tileMap, nx, ny, waterIdxSet)) continue;
                    const nIdx = ny * tileMap.width + nx;
                    if (seenAdj.has(nIdx)) continue;
                    seenAdj.add(nIdx);
                    adjacentWater.push([nx, ny]);
                }
            }
            if (adjacentWater.length > 1) {
                const afterComp = waterComponentFrom(tileMap, adjacentWater[0][0], adjacentWater[0][1], waterIdxSet);
                for (let i = 1; i < adjacentWater.length; i++) {
                    const [ax, ay] = adjacentWater[i];
                    if (!afterComp.has(ay * tileMap.width + ax)) {
                        channelOk = false;
                        reason = COAST_REASONS.CLOSES_CHANNEL;
                        break;
                    }
                }
            }
        }

        // Deep-water berth check (NV17): container quays need clear berth approach + deep water ahead.
        if (seaOk && channelOk && requiresDeepWater(def)) {
            const [fx, fy] = CARDINAL_DIRS[chosenFacing];
            let maxProj = -Infinity;
            for (const t of waterTiles) {
                const p = t.tx * fx + t.ty * fy;
                if (p > maxProj) maxProj = p;
            }
            const edgeTiles = waterTiles.filter((t) => t.tx * fx + t.ty * fy === maxProj);
            let deepCols = 0;
            let berthClear = true;

            for (const edge of edgeTiles) {
                // Immediate 3-tile berth strip must be continuous passable water.
                for (let step = 1; step <= DEEP_WATER_BERTH_STRIP; step++) {
                    const ax = edge.tx + fx * step;
                    const ay = edge.ty + fy * step;
                    if (!isPassableWaterTile(tileMap, ax, ay, waterIdxSet)) {
                        berthClear = false;
                        break;
                    }
                }
                if (!berthClear) break;

                // At least half the waterfront columns must reach DEEP water within lookahead.
                for (let step = 1; step <= DEEP_WATER_LOOKAHEAD; step++) {
                    const ax = edge.tx + fx * step;
                    const ay = edge.ty + fy * step;
                    if (!isPassableWaterTile(tileMap, ax, ay, waterIdxSet)) break;
                    const depth = typeof tileMap.getWaterDepth === "function"
                        ? tileMap.getWaterDepth(ax, ay)
                        : WATER_DEPTH.NONE;
                    if (depth >= WATER_DEPTH.DEEP) {
                        deepCols += 1;
                        break;
                    }
                }
            }

            if (!berthClear || edgeTiles.length === 0 || deepCols < Math.ceil(edgeTiles.length / 2)) {
                depthOk = false;
                reason = COAST_REASONS.SHALLOW_WATER;
            }
        }
    }

    if (!nearBase && reason === PLACEMENT_REASONS.OK) {
        reason = PLACEMENT_REASONS.TOO_FAR_FROM_BASE;
    }

    const valid = nearBase && blockedTiles.length === 0 && seaOk && channelOk && depthOk;
    if (!valid) {
        for (let dy = 0; dy < fp.height; dy++) {
            for (let dx = 0; dx < fp.width; dx++) {
                if (!seaOk || !channelOk || !depthOk) cells[dy][dx] = false;
            }
        }
    }

    return {
        valid,
        reason: valid ? PLACEMENT_REASONS.OK : reason,
        nearBase,
        facing: chosenFacing,
        cells,
        tileResults,
        blockedTiles,
        landTiles,
        waterTiles,
        footprint: { tx: gx, ty: gy, width: fp.width, height: fp.height }
    };
}

/**
 * Mark a placed pier footprint so land units may walk/drive across its deck
 * while ships remain blocked by the occupied building tiles underneath.
 */
export function markPierDeck(tileMap, entityId, { tx, ty, width, height }) {
    if (!tileMap) return;
    for (let dy = 0; dy < height; dy++) {
        for (let dx = 0; dx < width; dx++) {
            const x = tx + dx;
            const y = ty + dy;
            if (!tileMap.inBounds(x, y)) continue;
            tileMap.buildingGrid[tileMap.index(x, y)] = entityId;
            tileMap.setFlag(x, y, TILE_FLAGS.DECK);
        }
    }
}

/**
 * Clear a destroyed pier or naval yard footprint so water routes reopen.
 */
export function clearCoastalStructure(tileMap, entityId, { tx, ty, width, height }) {
    if (!tileMap) return;
    for (let dy = 0; dy < height; dy++) {
        for (let dx = 0; dx < width; dx++) {
            const x = tx + dx;
            const y = ty + dy;
            if (!tileMap.inBounds(x, y)) continue;
            const idx = tileMap.index(x, y);
            if (tileMap.buildingGrid[idx] === entityId) {
                tileMap.buildingGrid[idx] = 0;
            }
            tileMap.clearFlag(x, y, TILE_FLAGS.DECK);
        }
    }
}

/**
 * Shared dry-land, level-ground, clearance, and foot-connectivity validator
 * for all town buildings (TW58).
 *
 * Used identically at match start, build-site selection, build completion,
 * mayor placement, raid rebuilding, town mines, and saved-match evacuation.
 *
 * Pure deterministic ESM: no PIXI, DOM, `.json` imports, or `Math.random`
 * (Node v20 headless worker safe).
 */

import { TERRAIN, TILE_FLAGS } from "../map/TileMap.js";

export const TOWN_DRY_TERRAINS = new Set([TERRAIN.GROUND, TERRAIN.EARTH, TERRAIN.TREES]);
export const TOWN_TOUCH_FORBIDDEN_TERRAINS = new Set([
    TERRAIN.WATER,
    TERRAIN.CLIFF,
    TERRAIN.ROAD,
    TERRAIN.BRIDGE
]);

export const BLOCKED_PLOT_FLAGS =
    TILE_FLAGS.UNBUILDABLE
    | TILE_FLAGS.IMPASSABLE
    | TILE_FLAGS.RAMP
    | TILE_FLAGS.RAMP_NS
    | TILE_FLAGS.RAMP_EW
    | TILE_FLAGS.DECK;

const TERRAIN_REASON = Object.freeze({
    [TERRAIN.WATER]: "water",
    [TERRAIN.SHORE]: "shore",
    [TERRAIN.CLIFF]: "cliff",
    [TERRAIN.ROAD]: "road",
    [TERRAIN.BRIDGE]: "bridge",
    [TERRAIN.CRYSTAL]: "crystal"
});

const CARDINAL_DIRS = Object.freeze([
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
]);

const squareCache = new WeakMap();

function versionKey(tileMap) {
    return `${tileMap._terrainVersion || 0}:${tileMap._flagVersion || 0}:${tileMap._occupancyVersion || 0}`;
}

function isDryWalkableTerrain(terrain) {
    return terrain !== TERRAIN.WATER && terrain !== TERRAIN.CLIFF;
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function overlapsFeatureItem(px, py, pw, ph, item) {
    if (!item) return false;
    if (Array.isArray(item.pitTiles) && item.pitTiles.length > 0) {
        for (const t of item.pitTiles) {
            if (t && t.x >= px && t.x < px + pw && t.y >= py && t.y < py + ph) return true;
        }
        if (Array.isArray(item.rampTiles)) {
            for (const t of item.rampTiles) {
                if (t && t.x >= px && t.x < px + pw && t.y >= py && t.y < py + ph) return true;
            }
        }
        return false;
    }
    const b = item.pitBounds || item;
    if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) return false;
    const bw = Math.max(1, Number(b.w ?? b.width ?? 1));
    const bh = Math.max(1, Number(b.h ?? b.height ?? 1));
    return rectsOverlap(px, py, pw, ph, b.x, b.y, bw, bh);
}

function overlapsFeatureList(px, py, pw, ph, list) {
    if (!Array.isArray(list) || list.length === 0) return false;
    for (const item of list) {
        if (overlapsFeatureItem(px, py, pw, ph, item)) return true;
    }
    return false;
}

/**
 * Compute bounded 4-connected infantry foot distances from open dry tiles near
 * `squarePos` (within Chebyshev distance <= 3). Cached per `tileMap` and
 * invalidated on `_terrainVersion`, `_flagVersion`, or `_occupancyVersion`.
 */
export function computeSquareFootDistances(tileMap, squarePos, { maxRadius = 48 } = {}) {
    if (!tileMap || !squarePos) return { minX: 0, minY: 0, span: 0, dist: new Int16Array(0), seedCount: 0 };
    const sqX = Math.round(squarePos.x);
    const sqY = Math.round(squarePos.y);
    const rad = Math.max(4, Math.trunc(maxRadius));
    const cacheKey = `${sqX},${sqY},${rad}`;
    const vKey = versionKey(tileMap);

    let perMap = squareCache.get(tileMap);
    if (!perMap || perMap.vKey !== vKey) {
        perMap = { vKey, entries: new Map() };
        squareCache.set(tileMap, perMap);
    }
    const cached = perMap.entries.get(cacheKey);
    if (cached) return cached;

    const minX = sqX - rad;
    const minY = sqY - rad;
    const span = rad * 2 + 1;
    const total = span * span;
    const dist = new Int16Array(total);
    dist.fill(-1);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;
    let seedCount = 0;

    for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
            const gx = sqX + dx;
            const gy = sqY + dy;
            if (!tileMap.inBounds(gx, gy)) continue;
            const t = tileMap.getTerrain(gx, gy);
            if (!isDryWalkableTerrain(t)) continue;
            if (!tileMap.isPassable(gx, gy, "infantry")) continue;
            const lx = gx - minX;
            const ly = gy - minY;
            const lIdx = ly * span + lx;
            if (dist[lIdx] !== -1) continue;
            dist[lIdx] = 0;
            queue[tail++] = lIdx;
            seedCount++;
        }
    }

    while (head < tail) {
        const cur = queue[head++];
        const lx = cur % span;
        const ly = (cur - lx) / span;
        const cx = minX + lx;
        const cy = minY + ly;
        const nextDist = dist[cur] + 1;

        for (let i = 0; i < 4; i++) {
            const nx = cx + CARDINAL_DIRS[i][0];
            const ny = cy + CARDINAL_DIRS[i][1];
            const nlx = nx - minX;
            const nly = ny - minY;
            if (nlx < 0 || nlx >= span || nly < 0 || nly >= span) continue;
            const nIdx = nly * span + nlx;
            if (dist[nIdx] !== -1) continue;
            if (!tileMap.inBounds(nx, ny)) continue;
            if (!isDryWalkableTerrain(tileMap.getTerrain(nx, ny))) continue;
            if (!tileMap.canMoveBetween(cx, cy, nx, ny, "infantry")) continue;
            dist[nIdx] = nextDist;
            queue[tail++] = nIdx;
        }
    }

    const result = { minX, minY, span, dist, seedCount };
    perMap.entries.set(cacheKey, result);
    if (perMap.entries.size > 32) {
        const oldest = perMap.entries.keys().next().value;
        perMap.entries.delete(oldest);
    }
    return result;
}

function insidePlot(x, y, px, py, pw, ph) {
    return x >= px && x < px + pw && y >= py && y < py + ph;
}

function greedyReachesSquareAvoidingPlot(bfs, startX, startY, px, py, pw, ph) {
    const { minX, minY, span, dist } = bfs;
    let cx = startX;
    let cy = startY;
    let curDist = dist[(cy - minY) * span + (cx - minX)];
    while (curDist > 0) {
        let moved = false;
        for (let i = 0; i < 4; i++) {
            const nx = cx + CARDINAL_DIRS[i][0];
            const ny = cy + CARDINAL_DIRS[i][1];
            if (insidePlot(nx, ny, px, py, pw, ph)) continue;
            const nlx = nx - minX;
            const nly = ny - minY;
            if (nlx < 0 || nlx >= span || nly < 0 || nly >= span) continue;
            const nd = dist[nly * span + nlx];
            if (nd >= 0 && nd < curDist) {
                cx = nx;
                cy = ny;
                curDist = nd;
                moved = true;
                break;
            }
        }
        if (!moved) return false;
    }
    return curDist === 0;
}

/**
 * Verify that an orthogonal border tile beside `[px..px+pw-1] x [py..py+ph-1]`
 * can reach `squarePos` on foot over dry ground even after the plot itself is
 * occupied by the building.
 */
export function hasFootWayToSquare(tileMap, px, py, pw, ph, squarePos, { maxRadius = 48 } = {}) {
    if (!tileMap || !squarePos) return true;
    const bfs = computeSquareFootDistances(tileMap, squarePos, { maxRadius });
    if (bfs.seedCount === 0) return false;
    const { minX, minY, span, dist } = bfs;

    const borderStarts = [];
    for (let dx = 0; dx < pw; dx++) {
        borderStarts.push([px + dx, py - 1]);
        borderStarts.push([px + dx, py + ph]);
    }
    for (let dy = 0; dy < ph; dy++) {
        borderStarts.push([px - 1, py + dy]);
        borderStarts.push([px + pw, py + dy]);
    }

    const reachableBorders = [];
    for (let i = 0; i < borderStarts.length; i++) {
        const [bx, by] = borderStarts[i];
        if (!tileMap.inBounds(bx, by)) continue;
        const lx = bx - minX;
        const ly = by - minY;
        if (lx < 0 || lx >= span || ly < 0 || ly >= span) continue;
        const d = dist[ly * span + lx];
        if (d < 0) continue;
        if (!isDryWalkableTerrain(tileMap.getTerrain(bx, by))) continue;
        reachableBorders.push([bx, by]);
    }
    if (reachableBorders.length === 0) return false;

    let plotBlocksWalk = false;
    for (let dy = 0; dy < ph && !plotBlocksWalk; dy++) {
        for (let dx = 0; dx < pw; dx++) {
            const tx = px + dx;
            const ty = py + dy;
            const lx = tx - minX;
            const ly = ty - minY;
            if (lx >= 0 && lx < span && ly >= 0 && ly < span && dist[ly * span + lx] >= 0) {
                plotBlocksWalk = true;
                break;
            }
        }
    }
    if (!plotBlocksWalk) return true;

    for (let i = 0; i < reachableBorders.length; i++) {
        const [bx, by] = reachableBorders[i];
        if (greedyReachesSquareAvoidingPlot(bfs, bx, by, px, py, pw, ph)) return true;
    }

    // Fallback bounded BFS excluding the plot rectangle
    const visited = new Uint8Array(span * span);
    const queue = [];
    for (let i = 0; i < reachableBorders.length; i++) {
        const [bx, by] = reachableBorders[i];
        const lIdx = (by - minY) * span + (bx - minX);
        if (visited[lIdx]) continue;
        visited[lIdx] = 1;
        queue.push(lIdx);
    }
    let head = 0;
    while (head < queue.length) {
        const cur = queue[head++];
        if (dist[cur] === 0) return true;
        const lx = cur % span;
        const ly = (cur - lx) / span;
        const cx = minX + lx;
        const cy = minY + ly;
        for (let i = 0; i < 4; i++) {
            const nx = cx + CARDINAL_DIRS[i][0];
            const ny = cy + CARDINAL_DIRS[i][1];
            if (insidePlot(nx, ny, px, py, pw, ph)) continue;
            const nlx = nx - minX;
            const nly = ny - minY;
            if (nlx < 0 || nlx >= span || nly < 0 || nly >= span) continue;
            const nIdx = nly * span + nlx;
            if (visited[nIdx] || dist[nIdx] < 0) continue;
            if (!tileMap.inBounds(nx, ny)) continue;
            if (!isDryWalkableTerrain(tileMap.getTerrain(nx, ny))) continue;
            if (!tileMap.canMoveBetween(cx, cy, nx, ny, "infantry")) continue;
            visited[nIdx] = 1;
            queue.push(nIdx);
        }
    }
    return false;
}

/**
 * Verify that placing a building at `[blockX..blockX+blockW-1] x [blockY..blockY+blockH-1]`
 * does not cut off any existing building in `buildings` from reaching `squarePos` on foot.
 */
export function keepsBuildingsConnectedToSquare(tileMap, blockX, blockY, blockW, blockH, squarePos, buildings = [], { maxRadius = 48 } = {}) {
    if (!tileMap || !squarePos || !Array.isArray(buildings) || buildings.length === 0) return true;
    const bfs = computeSquareFootDistances(tileMap, squarePos, { maxRadius });
    if (bfs.seedCount === 0) return true;
    const { minX, minY, span, dist } = bfs;

    const needsFullBfs = [];
    for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        if (!b || (typeof b.health === "number" && b.health <= 0)) continue;
        const bx = Math.round(Number(b.x) || 0);
        const by = Math.round(Number(b.y) || 0);
        const bw = Math.max(1, Number(b.w) || 2);
        const bh = Math.max(1, Number(b.h) || 2);
        if (bx === blockX && by === blockY && bw === blockW && bh === blockH) continue;

        const borders = [];
        for (let dx = 0; dx < bw; dx++) {
            borders.push([bx + dx, by - 1], [bx + dx, by + bh]);
        }
        for (let dy = 0; dy < bh; dy++) {
            borders.push([bx - 1, by + dy], [bx + bw, by + dy]);
        }
        let hadPath = false;
        let stillGreedy = false;
        for (let j = 0; j < borders.length; j++) {
            const [ex, ey] = borders[j];
            if (insidePlot(ex, ey, blockX, blockY, blockW, blockH)) continue;
            if (!tileMap.inBounds(ex, ey)) continue;
            const lx = ex - minX;
            const ly = ey - minY;
            if (lx < 0 || lx >= span || ly < 0 || ly >= span) continue;
            if (dist[ly * span + lx] < 0) continue;
            hadPath = true;
            if (greedyReachesSquareAvoidingPlot(bfs, ex, ey, blockX, blockY, blockW, blockH)) {
                stillGreedy = true;
                break;
            }
        }
        // Only guard buildings that currently have a reachable border tile
        if (hadPath && !stillGreedy) needsFullBfs.push({ bx, by, bw, bh });
    }
    if (needsFullBfs.length === 0) return true;

    // Single reverse BFS from d===0 tiles excluding the proposed plot
    const reached = new Uint8Array(span * span);
    const queue = [];
    for (let lIdx = 0; lIdx < dist.length; lIdx++) {
        if (dist[lIdx] !== 0) continue;
        const lx = lIdx % span;
        const ly = (lIdx - lx) / span;
        const wx = minX + lx;
        const wy = minY + ly;
        if (insidePlot(wx, wy, blockX, blockY, blockW, blockH)) continue;
        reached[lIdx] = 1;
        queue.push(lIdx);
    }
    let head = 0;
    while (head < queue.length) {
        const cur = queue[head++];
        const lx = cur % span;
        const ly = (cur - lx) / span;
        const cx = minX + lx;
        const cy = minY + ly;
        for (let i = 0; i < 4; i++) {
            const nx = cx + CARDINAL_DIRS[i][0];
            const ny = cy + CARDINAL_DIRS[i][1];
            if (insidePlot(nx, ny, blockX, blockY, blockW, blockH)) continue;
            const nlx = nx - minX;
            const nly = ny - minY;
            if (nlx < 0 || nlx >= span || nly < 0 || nly >= span) continue;
            const nIdx = nly * span + nlx;
            if (reached[nIdx] || dist[nIdx] < 0) continue;
            if (!tileMap.inBounds(nx, ny)) continue;
            if (!isDryWalkableTerrain(tileMap.getTerrain(nx, ny))) continue;
            if (!tileMap.canMoveBetween(cx, cy, nx, ny, "infantry")) continue;
            reached[nIdx] = 1;
            queue.push(nIdx);
        }
    }

    for (let i = 0; i < needsFullBfs.length; i++) {
        const { bx, by, bw, bh } = needsFullBfs[i];
        let ok = false;
        for (let dx = 0; dx < bw && !ok; dx++) {
            for (const ey of [by - 1, by + bh]) {
                const ex = bx + dx;
                const lx = ex - minX;
                const ly = ey - minY;
                if (lx >= 0 && lx < span && ly >= 0 && ly < span && reached[ly * span + lx]) {
                    ok = true;
                    break;
                }
            }
        }
        for (let dy = 0; dy < bh && !ok; dy++) {
            for (const ex of [bx - 1, bx + bw]) {
                const ey = by + dy;
                const lx = ex - minX;
                const ly = ey - minY;
                if (lx >= 0 && lx < span && ly >= 0 && ly < span && reached[ly * span + lx]) {
                    ok = true;
                    break;
                }
            }
        }
        if (!ok) return false;
    }
    return true;
}

/**
 * Evaluate whether `[x..x+w-1] x [y..y+h-1]` is a valid dry, level town
 * building plot clear of water, shore, cliffs, steps, roads, bridges,
 * crystals, pits, seams (except `role === "town-mine"`), and connected on
 * foot to `squarePos` when provided.
 */
export function evaluateTownPlot(tileMap, x, y, w = 2, h = 2, options = {}) {
    if (!tileMap) return { valid: true, reason: "ok" };
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
        return { valid: false, reason: "invalid-bounds" };
    }
    const px = x;
    const py = y;
    const pw = w;
    const ph = h;
    const {
        role = "home",
        squarePos = null,
        seams = null,
        seeps = null,
        crystals = null,
        stripMines = null,
        ignoreEntityIds = null,
        ignoreReserveKey = null,
        startPositions = null,
        minStartDist = 0,
        requireBuildableTerrain = false
    } = options;

    const ignoreSet = ignoreEntityIds instanceof Set
        ? ignoreEntityIds
        : (Array.isArray(ignoreEntityIds) && ignoreEntityIds.length > 0 ? new Set(ignoreEntityIds.filter((id) => id != null)) : null);

    let plotHeight = null;
    for (let dy = 0; dy < ph; dy++) {
        for (let dx = 0; dx < pw; dx++) {
            const tx = px + dx;
            const ty = py + dy;
            if (!tileMap.inBounds(tx, ty)) return { valid: false, reason: "out-of-bounds" };
            const t = tileMap.getTerrain(tx, ty);
            if (!TOWN_DRY_TERRAINS.has(t) || (requireBuildableTerrain && t === TERRAIN.TREES)) {
                return { valid: false, reason: TERRAIN_REASON[t] || "blocked-terrain" };
            }
            const elev = tileMap.getHeight(tx, ty);
            if (elev < 0) return { valid: false, reason: "pit" };
            if (plotHeight === null) plotHeight = elev;
            else if (elev !== plotHeight) return { valid: false, reason: "step" };

            if (tileMap.hasFlag(tx, ty, BLOCKED_PLOT_FLAGS)) {
                return { valid: false, reason: "unbuildable-flag" };
            }
            if (role !== "town-mine" && tileMap.hasFlag(tx, ty, TILE_FLAGS.RESOURCE_RICH)) {
                return { valid: false, reason: "seam" };
            }
            const occ = tileMap.getBuildingAt(tx, ty);
            if (occ !== 0 && (!ignoreSet || !ignoreSet.has(occ))) {
                return { valid: false, reason: "occupied-building" };
            }
            if (tileMap.isReserved(tx, ty, ignoreReserveKey)) {
                return { valid: false, reason: "reserved" };
            }
        }
    }

    // 1-tile 8-connected surround: no town building touches water, a cliff, a road, or a bridge.
    for (let ny = py - 1; ny <= py + ph; ny++) {
        for (let nx = px - 1; nx <= px + pw; nx++) {
            if (insidePlot(nx, ny, px, py, pw, ph)) continue;
            if (!tileMap.inBounds(nx, ny)) continue;
            const nt = tileMap.getTerrain(nx, ny);
            if (TOWN_TOUCH_FORBIDDEN_TERRAINS.has(nt)) {
                return { valid: false, reason: "touches-forbidden-terrain" };
            }
        }
    }

    // Orthogonal neighbors of plot border tiles must match plotHeight with no cliff edge step.
    for (let dx = 0; dx < pw; dx++) {
        const bx = px + dx;
        if (tileMap.inBounds(bx, py - 1) && (tileMap.isCliffEdge(bx, py, bx, py - 1) || tileMap.getHeight(bx, py - 1) !== plotHeight)) {
            return { valid: false, reason: "step" };
        }
        if (tileMap.inBounds(bx, py + ph) && (tileMap.isCliffEdge(bx, py + ph - 1, bx, py + ph) || tileMap.getHeight(bx, py + ph) !== plotHeight)) {
            return { valid: false, reason: "step" };
        }
    }
    for (let dy = 0; dy < ph; dy++) {
        const by = py + dy;
        if (tileMap.inBounds(px - 1, by) && (tileMap.isCliffEdge(px, by, px - 1, by) || tileMap.getHeight(px - 1, by) !== plotHeight)) {
            return { valid: false, reason: "step" };
        }
        if (tileMap.inBounds(px + pw, by) && (tileMap.isCliffEdge(px + pw - 1, by, px + pw, by) || tileMap.getHeight(px + pw, by) !== plotHeight)) {
            return { valid: false, reason: "step" };
        }
    }

    if (overlapsFeatureList(px, py, pw, ph, stripMines)) {
        return { valid: false, reason: "pit" };
    }
    if (overlapsFeatureList(px, py, pw, ph, seeps)) {
        return { valid: false, reason: "seep" };
    }
    if (overlapsFeatureList(px, py, pw, ph, crystals)) {
        return { valid: false, reason: "crystal" };
    }
    if (role !== "town-mine" && overlapsFeatureList(px, py, pw, ph, seams)) {
        return { valid: false, reason: "seam" };
    }

    if (minStartDist > 0 && Array.isArray(startPositions) && startPositions.length > 0) {
        const cx = px + pw / 2;
        const cy = py + ph / 2;
        for (const s of startPositions) {
            if (s && Math.hypot(cx - s.x, cy - s.y) < minStartDist) {
                return { valid: false, reason: "too-close-to-start" };
            }
        }
    }

    if (squarePos && !hasFootWayToSquare(tileMap, px, py, pw, ph, squarePos)) {
        return { valid: false, reason: "no-foot-way" };
    }

    return { valid: true, reason: "ok" };
}

export function isTownPlotBuildable(tileMap, x, y, w = 2, h = 2, options = {}) {
    return evaluateTownPlot(tileMap, x, y, w, h, options).valid;
}

/**
 * True if a building footprint sits out of bounds, on water or shore, or
 * touches a water tile on its 1-tile 8-connected border.
 */
export function isPlotOnOrTouchingWater(tileMap, x, y, w = 2, h = 2) {
    if (!tileMap) return false;
    const px = Math.floor(x);
    const py = Math.floor(y);
    const pw = Math.max(1, Math.trunc(w));
    const ph = Math.max(1, Math.trunc(h));

    for (let dy = 0; dy < ph; dy++) {
        for (let dx = 0; dx < pw; dx++) {
            const tx = px + dx;
            const ty = py + dy;
            if (!tileMap.inBounds(tx, ty)) return true;
            const t = tileMap.getTerrain(tx, ty);
            if (t === TERRAIN.WATER || t === TERRAIN.SHORE) return true;
        }
    }
    for (let ny = py - 1; ny <= py + ph; ny++) {
        for (let nx = px - 1; nx <= px + pw; nx++) {
            if (insidePlot(nx, ny, px, py, pw, ph)) continue;
            if (!tileMap.inBounds(nx, ny)) continue;
            if (tileMap.getTerrain(nx, ny) === TERRAIN.WATER) return true;
        }
    }
    return false;
}

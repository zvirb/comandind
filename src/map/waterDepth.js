/**
 * Water depth model: shallow, middle, and deep water tiles (M46).
 *
 * Every water tile gets one of three depths based on:
 *   1. Distance to shore/land (<= 4 tiles shallow, 5-8 middle, > 8 deep; matches `docs/gameplay/sinking-ships.md`).
 *   2. Narrow channels, harbours, and river mouths (water span <= 8 tiles) forced to shallow.
 *   3. Optional deterministic seeded sandbanks laid in open water (shallow core + middle ring).
 *
 * Does NOT alter ship routing (NV02 allows ships on all water tiles).
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { createSeededRng } from "../core/seededRandom.js";

/** Terrain id for water (matches `TERRAIN.WATER` in `TileMap.js` without circular import). */
const WATER_TERRAIN_ID = 0;

export const WATER_DEPTH = Object.freeze({
    NONE: 0,
    SHALLOW: 1,
    MIDDLE: 2,
    DEEP: 3
});

export const WATER_DEPTH_NAME = Object.freeze({
    [WATER_DEPTH.NONE]: "none",
    [WATER_DEPTH.SHALLOW]: "shallow",
    [WATER_DEPTH.MIDDLE]: "middle",
    [WATER_DEPTH.DEEP]: "deep"
});

export const SHALLOW_MAX_DIST = 4;
export const MIDDLE_MAX_DIST = 8;
export const NARROW_CHANNEL_MAX_WIDTH = 8;

function isWaterTile(tiles, i) {
    return tiles[i] === WATER_TERRAIN_ID;
}

/**
 * Multi-source BFS distance (in tiles, 4-neighbor) from every non-water tile.
 * Returns `Int16Array` where land = 0 and water >= 1.
 */
function distanceFromLand(tiles, width, height) {
    const total = width * height;
    const dist = new Int16Array(total).fill(-1);
    const queue = new Int32Array(total);
    let qHead = 0;
    let qTail = 0;

    for (let i = 0; i < total; i++) {
        if (!isWaterTile(tiles, i)) {
            dist[i] = 0;
            queue[qTail++] = i;
        }
    }

    // All-water map: treat every tile as deep.
    if (qTail === 0) {
        dist.fill(MIDDLE_MAX_DIST + 1);
        return dist;
    }

    while (qHead < qTail) {
        const cur = queue[qHead++];
        const x = cur % width;
        const y = (cur - x) / width;
        const nd = dist[cur] + 1;

        if (x > 0 && dist[cur - 1] === -1) {
            dist[cur - 1] = nd;
            queue[qTail++] = cur - 1;
        }
        if (x + 1 < width && dist[cur + 1] === -1) {
            dist[cur + 1] = nd;
            queue[qTail++] = cur + 1;
        }
        if (y > 0 && dist[cur - width] === -1) {
            dist[cur - width] = nd;
            queue[qTail++] = cur - width;
        }
        if (y + 1 < height && dist[cur + width] === -1) {
            dist[cur + width] = nd;
            queue[qTail++] = cur + width;
        }
    }

    return dist;
}

/**
 * Force narrow channels, straits, harbours, and river mouths (contiguous water
 * runs bounded by land on both ends of length <= `maxWidth`) to `SHALLOW`.
 */
function markNarrowChannelsShallow(tiles, depths, width, height, maxWidth = NARROW_CHANNEL_MAX_WIDTH) {
    // Horizontal runs
    for (let y = 0; y < height; y++) {
        const row = y * width;
        let x = 0;
        while (x < width) {
            if (!isWaterTile(tiles, row + x)) {
                x++;
                continue;
            }
            const start = x;
            while (x < width && isWaterTile(tiles, row + x)) x++;
            const len = x - start;
            if (len <= maxWidth && start > 0 && x < width) {
                for (let k = start; k < x; k++) {
                    depths[row + k] = WATER_DEPTH.SHALLOW;
                }
            }
        }
    }
    // Vertical runs
    for (let x = 0; x < width; x++) {
        let y = 0;
        while (y < height) {
            if (!isWaterTile(tiles, y * width + x)) {
                y++;
                continue;
            }
            const start = y;
            while (y < height && isWaterTile(tiles, y * width + x)) y++;
            const len = y - start;
            if (len <= maxWidth && start > 0 && y < height) {
                for (let k = start; k < y; k++) {
                    depths[k * width + x] = WATER_DEPTH.SHALLOW;
                }
            }
        }
    }
}

/**
 * Lay deterministic seeded open-water sandbanks (shallow core + middle ring)
 * inside each connected body of water that contains enough deep tiles.
 */
function placeSandbanks(tiles, depths, width, height, seed, maxPerSea = 4) {
    const total = width * height;
    const seen = new Uint8Array(total);
    const queue = new Int32Array(total);
    const rng = createSeededRng(seed);

    for (let start = 0; start < total; start++) {
        if (seen[start] || !isWaterTile(tiles, start)) continue;
        let qHead = 0;
        let qTail = 0;
        seen[start] = 1;
        queue[qTail++] = start;
        const deepTiles = [];

        while (qHead < qTail) {
            const cur = queue[qHead++];
            if (depths[cur] === WATER_DEPTH.DEEP) deepTiles.push(cur);
            const x = cur % width;
            const y = (cur - x) / width;

            if (x > 0 && !seen[cur - 1] && isWaterTile(tiles, cur - 1)) {
                seen[cur - 1] = 1;
                queue[qTail++] = cur - 1;
            }
            if (x + 1 < width && !seen[cur + 1] && isWaterTile(tiles, cur + 1)) {
                seen[cur + 1] = 1;
                queue[qTail++] = cur + 1;
            }
            if (y > 0 && !seen[cur - width] && isWaterTile(tiles, cur - width)) {
                seen[cur - width] = 1;
                queue[qTail++] = cur - width;
            }
            if (y + 1 < height && !seen[cur + width] && isWaterTile(tiles, cur + width)) {
                seen[cur + width] = 1;
                queue[qTail++] = cur + width;
            }
        }

        if (deepTiles.length < 24) continue;
        const count = Math.min(maxPerSea, Math.max(1, Math.floor(deepTiles.length / 180)));
        const placed = [];

        for (let b = 0; b < count; b++) {
            let chosen = -1;
            for (let attempt = 0; attempt < 24; attempt++) {
                const cand = deepTiles[rng.nextInt(0, deepTiles.length - 1)];
                const cx = cand % width;
                const cy = (cand - cx) / width;
                if (placed.every((p) => Math.hypot(cx - p.x, cy - p.y) >= 12)) {
                    chosen = cand;
                    break;
                }
            }
            if (chosen < 0) continue;
            const cx = chosen % width;
            const cy = (chosen - cx) / width;
            const rx = rng.nextFloat(1.8, 3.0);
            const ry = rng.nextFloat(1.4, 2.5);
            const ringPad = 2.0;
            const padX = Math.ceil(rx + ringPad);
            const padY = Math.ceil(ry + ringPad);
            placed.push({ x: cx, y: cy });

            for (let dy = -padY; dy <= padY; dy++) {
                const y = cy + dy;
                if (y < 0 || y >= height) continue;
                for (let dx = -padX; dx <= padX; dx++) {
                    const x = cx + dx;
                    if (x < 0 || x >= width) continue;
                    const idx = y * width + x;
                    if (!isWaterTile(tiles, idx)) continue;
                    const dCore = Math.hypot(dx / rx, dy / ry);
                    const dRing = Math.hypot(dx / (rx + ringPad), dy / (ry + ringPad));
                    if (dCore <= 1.0) {
                        depths[idx] = WATER_DEPTH.SHALLOW;
                    } else if (dRing <= 1.0 && depths[idx] > WATER_DEPTH.MIDDLE) {
                        depths[idx] = WATER_DEPTH.MIDDLE;
                    }
                }
            }
        }
    }
}

/**
 * Compute per-tile water depth (`Uint8Array` of `WATER_DEPTH` values) from a
 * flat `tiles` array (`TERRAIN` ids row-major).
 */
export function computeWaterDepth(tiles, width, height, {
    seed = null,
    addSandbanks = false,
    shallowMaxDist = SHALLOW_MAX_DIST,
    middleMaxDist = MIDDLE_MAX_DIST,
    narrowChannelMaxWidth = NARROW_CHANNEL_MAX_WIDTH,
    harbourTiles = null
} = {}) {
    const total = width * height;
    const depths = new Uint8Array(total);
    if (!tiles || width <= 0 || height <= 0) return depths;

    const dist = distanceFromLand(tiles, width, height);
    for (let i = 0; i < total; i++) {
        if (!isWaterTile(tiles, i)) {
            depths[i] = WATER_DEPTH.NONE;
            continue;
        }
        const d = dist[i];
        if (d <= shallowMaxDist) depths[i] = WATER_DEPTH.SHALLOW;
        else if (d <= middleMaxDist) depths[i] = WATER_DEPTH.MIDDLE;
        else depths[i] = WATER_DEPTH.DEEP;
    }

    markNarrowChannelsShallow(tiles, depths, width, height, narrowChannelMaxWidth);

    if (harbourTiles) {
        for (const pt of harbourTiles) {
            const tx = Math.trunc(pt.x ?? pt.tx);
            const ty = Math.trunc(pt.y ?? pt.ty);
            if (tx >= 0 && tx < width && ty >= 0 && ty < height) {
                const idx = ty * width + tx;
                if (isWaterTile(tiles, idx)) depths[idx] = WATER_DEPTH.SHALLOW;
            }
        }
    }

    if (addSandbanks && seed !== null && seed !== undefined) {
        placeSandbanks(tiles, depths, width, height, seed);
    }

    return depths;
}

/**
 * Shared public query for water depth at `(tx, ty)` — used by wrecks (`NV13`),
 * swimmers (`U42`), sea animals (`M47`), and wading rules.
 *
 * Accepts either a `TileMap` (`.terrain`) or a renderer tile grid (`.tiles`).
 * Returns `WATER_DEPTH.NONE` (0) for land/out-of-bounds, else `1` (`SHALLOW`),
 * `2` (`MIDDLE`), or `3` (`DEEP`).
 */
export function waterDepthAt(mapOrGrid, tx, ty) {
    if (!mapOrGrid) return WATER_DEPTH.NONE;
    const width = mapOrGrid.width || 0;
    const height = mapOrGrid.height || 0;
    const x = Math.trunc(tx);
    const y = Math.trunc(ty);
    if (x < 0 || x >= width || y < 0 || y >= height) return WATER_DEPTH.NONE;
    const tiles = mapOrGrid.terrain instanceof Uint8Array ? mapOrGrid.terrain : mapOrGrid.tiles;
    if (!tiles) return WATER_DEPTH.NONE;
    const idx = y * width + x;
    if (!isWaterTile(tiles, idx)) return WATER_DEPTH.NONE;

    const stored = mapOrGrid.waterDepth;
    if (stored instanceof Uint8Array && stored.length === tiles.length) {
        const val = stored[idx];
        if (val >= WATER_DEPTH.SHALLOW && val <= WATER_DEPTH.DEEP) return val;
    }

    // Fallback for maps without a precomputed depth array: quick bounded BFS up to MIDDLE_MAX_DIST + 1.
    const maxR = MIDDLE_MAX_DIST + 1;
    let best = maxR + 1;
    const y0 = Math.max(0, y - maxR);
    const y1 = Math.min(height - 1, y + maxR);
    const x0 = Math.max(0, x - maxR);
    const x1 = Math.min(width - 1, x + maxR);
    for (let cy = y0; cy <= y1; cy++) {
        const dy = Math.abs(cy - y);
        if (dy >= best) continue;
        const row = cy * width;
        for (let cx = x0; cx <= x1; cx++) {
            const d = Math.abs(cx - x) + dy;
            if (d >= best) continue;
            if (!isWaterTile(tiles, row + cx)) {
                best = d;
                if (best <= 1) return WATER_DEPTH.SHALLOW;
            }
        }
    }
    if (best <= SHALLOW_MAX_DIST) return WATER_DEPTH.SHALLOW;
    if (best <= MIDDLE_MAX_DIST) return WATER_DEPTH.MIDDLE;
    return WATER_DEPTH.DEEP;
}

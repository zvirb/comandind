/**
 * Pure deterministic math for animated water, shore classification, and
 * pixel-exact shoreline cutout masks (M29, DS15 §2 & §4).
 *
 * Zero PIXI, DOM, wall-clock timers, or Math.random so every calculation is
 * unit-tested directly in Node.
 */

import { BIOME_COLORS } from "../theme/colors.js";
import { TERRAIN } from "../map/TileMap.js";
import { WATER_DEPTH } from "../map/waterDepth.js";

/** Exact tile macro-grid constants matching `scripts/art/terrainTiles.js`. */
export const WATER_TILE_PX = 48;
export const WATER_MACRO_PX = 2;
export const WATER_MACRO_GRID = WATER_TILE_PX / WATER_MACRO_PX; // 24

/** Sea vs river foam cadence multipliers (rivers pulse noticeably slower). */
export const SEA_FOAM_CADENCE = 1.0;
export const RIVER_FOAM_CADENCE = 0.38;

/** Connected water bodies touching map edges, or at least this large & deep, count as sea. */
const SEA_MIN_CORNERS = 180;
const SEA_MIN_MAX_DIST = 5;
/** Distance (in tiles) over which the shoreline shallow/foam field decays into open water. */
const SHORE_FIELD_FALLOFF_TILES = 5.5;

/** Exact `pairSeed` for `water-shore` in `scripts/art/terrainTiles.js` (`materialSeed("water")*3 + materialSeed("shore")*7`). */
const WATER_SHORE_BASE_SEED = (1 * 1013 + 7919) * 3 + (2 * 1013 + 7919) * 7;

/** Quality presets that disable animated water in favour of `water-still` (P04 / M29). */
const STATIC_WATER_QUALITIES = new Set(["very-low", "verylow", "very_low", "low"]);

/**
 * Water surface palettes aligned with `BIOME_COLORS` and `scripts/art/terrainTiles.js`.
 * Strictly darker than every ground tile (DS15 §4) so units and ships read clearly.
 */
export const WATER_BIOME_PALETTES = Object.freeze({
    temperate: Object.freeze({
        shallow: "#688A83",
        mid: BIOME_COLORS.temperate.water, // #33505A
        deep: "#1D3139",
        crest: "#84AAB2",
        foam: "#D4E6EA"
    }),
    desert: Object.freeze({
        shallow: "#7C9787",
        mid: BIOME_COLORS.desert.water, // #3E6468
        deep: "#223E42",
        crest: "#94BAB4",
        foam: "#E6DFCE"
    }),
    winter: Object.freeze({
        shallow: "#6D8C9A",
        mid: BIOME_COLORS.winter.water, // #3F5A6B
        deep: "#213340",
        crest: "#8BAAC0",
        foam: "#E2ECF4"
    }),
    wetland: Object.freeze({
        shallow: "#6E6545",
        mid: BIOME_COLORS.wetland.water, // #4A432E
        deep: "#2C2719",
        crest: "#6C6447",
        foam: "#C6C2A8"
    })
});

function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

/** Convert `#RRGGBB` hex string to normalized `[r, g, b]` in `[0, 1]`. */
export function hexToRgbNorm(hex) {
    const clean = String(hex).replace("#", "");
    const n = parseInt(clean, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Return normalized RGB palette tuples for the given biome. */
export function getWaterPaletteRgb(biome) {
    const key = biome === "arctic" ? "winter" : biome;
    const p = WATER_BIOME_PALETTES[key] || WATER_BIOME_PALETTES.temperate;
    return {
        shallow: hexToRgbNorm(p.shallow),
        deep: hexToRgbNorm(p.deep),
        mid: hexToRgbNorm(p.mid),
        crest: hexToRgbNorm(p.crest),
        foam: hexToRgbNorm(p.foam)
    };
}

/**
 * Determine whether live animated water should run for the player's graphics
 * quality level and reduced-motion preference (M29, P04).
 */
export function isWaterAnimated({ quality = "high", reducedMotion = false } = {}) {
    if (reducedMotion) return false;
    if (quality == null) return true;
    return !STATIC_WATER_QUALITIES.has(String(quality).trim().toLowerCase());
}

/** Deterministic integer hash in `[0, 1)` matching `scripts/art/terrainTiles.js`. */
function hash2D(x, y, seed) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
}

/** Periodic toroidal value noise wrapping cleanly at `period` (`terrainTiles.js`). */
function periodicNoise(x, y, period, seed) {
    const px = ((x % period) + period) % period;
    const py = ((y % period) + period) % period;
    const ix = Math.floor(px);
    const iy = Math.floor(py);
    const fx = px - ix;
    const fy = py - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const ix1 = (ix + 1) % period;
    const iy1 = (iy + 1) % period;
    const a = hash2D(ix, iy, seed);
    const b = hash2D(ix1, iy, seed);
    const c = hash2D(ix, iy1, seed);
    const d = hash2D(ix1, iy1, seed);
    return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
}

/**
 * Compute exact `water-shore` transition mix value at normalized tile UV `(u, v)`
 * for corner bitmask `mask` (`0..15`) and edge variant `version` (`0..`).
 *
 * Returns `0` for pure water (fully transparent hole in ground chunk) and `1`
 * for pure shore land (fully opaque ground chunk). Matches `drawTransitionTile`
 * in `scripts/art/terrainTiles.js` pixel-for-pixel so shorelines never shift.
 */
export function computeWaterShoreMix(u, v, mask, version = 0) {
    if (mask === 0) return 0;
    if (mask === 15) return 1;
    const tl = (mask & 1) ? 1 : 0;
    const tr = (mask & 2) ? 1 : 0;
    const br = (mask & 4) ? 1 : 0;
    const bl = (mask & 8) ? 1 : 0;
    const bilinear = tl * (1 - u) * (1 - v)
        + tr * u * (1 - v)
        + br * u * v
        + bl * (1 - u) * v;
    const pairSeed = WATER_SHORE_BASE_SEED + version * 5557;
    const pin = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
    const wobble = (periodicNoise(u * 4, v * 4, 4, pairSeed) - 0.5) * 0.24 * pin;
    return clamp((bilinear + wobble - 0.5) * 16 + 0.5, 0, 1);
}

/**
 * Inverse erase alpha (`1 - mix`) stamped onto the ground chunk for `water-shore`
 * using `blendMode = "erase"` so moving water reveals cleanly beneath the shore edge.
 */
export function computeWaterShoreEraseAlpha(u, v, mask, version = 0) {
    return 1 - computeWaterShoreMix(u, v, mask, version);
}

/**
 * Build a compact `(width + 1) x (height + 1)` RGBA shoreline & water-body field
 * via deterministic BFS distance transform and connected-component classification.
 *
 * Channels (0..255):
 *   R: shore proximity (255 at water/shore boundary, smoothly decaying over ~2.75 tiles)
 *   G: water cadence (255 = sea surf speed, ~97 = slower river/pond flow)
 *   B: smooth spatial phase offset so neighbouring shore tiles never pulse together
 *   A: water depth & mask (0 = land, 85 = shallow, 170 = middle, 255 = deep)
 */
export function classifyWaterBodiesAndShoreField(grid, cornerGrid = null) {
    const mapW = grid?.width || 0;
    const mapH = grid?.height || 0;
    const cw = mapW + 1;
    const ch = mapH + 1;
    const total = cw * ch;
    const data = new Uint8Array(total * 4);

    if (mapW <= 0 || mapH <= 0) {
        return { data, width: cw, height: ch, seaBodies: 0, riverBodies: 0, waterCorners: 0, maxDist: 0 };
    }

    const isWater = new Uint8Array(total);
    let waterCorners = 0;

    if (cornerGrid && cornerGrid.length === total) {
        for (let i = 0; i < total; i++) {
            if (cornerGrid[i] === 0) {
                isWater[i] = 1;
                waterCorners++;
            }
        }
    } else if (grid.tiles) {
        const tiles = grid.tiles;
        for (let cy = 0; cy < ch; cy++) {
            for (let cx = 0; cx < cw; cx++) {
                let touchingWater = false;
                for (let dy = -1; dy <= 0 && !touchingWater; dy++) {
                    const ty = cy + dy;
                    if (ty < 0 || ty >= mapH) continue;
                    for (let dx = -1; dx <= 0; dx++) {
                        const tx = cx + dx;
                        if (tx < 0 || tx >= mapW) continue;
                        if (tiles[ty * mapW + tx] === TERRAIN.WATER) {
                            touchingWater = true;
                            break;
                        }
                    }
                }
                if (touchingWater) {
                    isWater[cy * cw + cx] = 1;
                    waterCorners++;
                }
            }
        }
    }

    if (waterCorners === 0) {
        return { data, width: cw, height: ch, seaBodies: 0, riverBodies: 0, waterCorners: 0, maxDist: 0 };
    }

    // 1. Multi-source Euclidean-chamfer distance transform from every land corner
    // (8-neighbor chamfer with 1.0 orthogonal / 1.414 diagonal avoids 45-degree diamond artifacts)
    const dist = new Float32Array(total).fill(-1);
    const queue = new Int32Array(total * 2);
    let qHead = 0;
    let qTail = 0;

    for (let i = 0; i < total; i++) {
        if (!isWater[i]) {
            dist[i] = 0;
            queue[qTail++] = i;
        }
    }

    const SQRT2 = Math.SQRT2;
    const dirs = [
        [-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1],
        [-1, -1, SQRT2], [1, -1, SQRT2], [-1, 1, SQRT2], [1, 1, SQRT2]
    ];
    let maxDist = 0;
    // Two-pass bucket/relaxation: BFS propagates rough order, relaxing shorter diagonal paths
    while (qHead < qTail) {
        const cur = queue[qHead++];
        const cx = cur % cw;
        const cy = (cur - cx) / cw;
        const curD = dist[cur];

        for (let k = 0; k < 8; k++) {
            const nx = cx + dirs[k][0];
            const ny = cy + dirs[k][1];
            if (nx < 0 || nx >= cw || ny < 0 || ny >= ch) continue;
            const ni = ny * cw + nx;
            const nextD = curD + dirs[k][2];
            if (dist[ni] < 0 || nextD + 1e-4 < dist[ni]) {
                dist[ni] = nextD;
                if (nextD > maxDist) maxDist = nextD;
                queue[qTail++] = ni;
            }
        }
    }

    // 2. Connected-component flood fill classifying each water body as sea vs river/pond
    const bodyId = new Int32Array(total).fill(-1);
    const isSeaBody = [];
    let seaBodies = 0;
    let riverBodies = 0;

    for (let start = 0; start < total; start++) {
        if (!isWater[start] || bodyId[start] !== -1) continue;
        const id = isSeaBody.length;
        let area = 0;
        let touchesEdge = false;
        let bodyMaxDist = 0;

        qHead = 0;
        qTail = 0;
        bodyId[start] = id;
        queue[qTail++] = start;

        while (qHead < qTail) {
            const cur = queue[qHead++];
            const cx = cur % cw;
            const cy = (cur - cx) / cw;
            area++;
            if (cx === 0 || cy === 0 || cx === cw - 1 || cy === ch - 1) touchesEdge = true;
            if (dist[cur] > bodyMaxDist) bodyMaxDist = dist[cur];

            if (cx > 0 && isWater[cur - 1] && bodyId[cur - 1] === -1) {
                bodyId[cur - 1] = id;
                queue[qTail++] = cur - 1;
            }
            if (cx + 1 < cw && isWater[cur + 1] && bodyId[cur + 1] === -1) {
                bodyId[cur + 1] = id;
                queue[qTail++] = cur + 1;
            }
            if (cy > 0 && isWater[cur - cw] && bodyId[cur - cw] === -1) {
                bodyId[cur - cw] = id;
                queue[qTail++] = cur - cw;
            }
            if (cy + 1 < ch && isWater[cur + cw] && bodyId[cur + cw] === -1) {
                bodyId[cur + cw] = id;
                queue[qTail++] = cur + cw;
            }
        }

        const isSea = touchesEdge || (area >= SEA_MIN_CORNERS && bodyMaxDist >= SEA_MIN_MAX_DIST);
        isSeaBody.push(isSea);
        if (isSea) seaBodies++;
        else riverBodies++;
    }

    // 3. Populate RGBA shore field (land corners carry full proximity & nearest water cadence for smooth bilinear sampling)
    const seaByte = Math.round(SEA_FOAM_CADENCE * 255);
    const riverByte = Math.round(RIVER_FOAM_CADENCE * 255);

    for (let cy = 0; cy < ch; cy++) {
        for (let cx = 0; cx < cw; cx++) {
            const i = cy * cw + cx;
            const o = i * 4;
            const phase = Math.round(periodicNoise(cx * 0.27, cy * 0.27, 32, 9901) * 255);

            if (!isWater[i]) {
                // Land corners stay bright in R so shore edges keep crisp foam right up to the bank
                let nearSea = false;
                let nearWater = false;
                const nbrs = [
                    cx > 0 ? i - 1 : -1,
                    cx + 1 < cw ? i + 1 : -1,
                    cy > 0 ? i - cw : -1,
                    cy + 1 < ch ? i + cw : -1
                ];
                for (const ni of nbrs) {
                    if (ni >= 0 && isWater[ni]) {
                        nearWater = true;
                        if (isSeaBody[bodyId[ni]]) nearSea = true;
                    }
                }
                data[o] = nearWater ? 255 : 0;
                data[o + 1] = nearSea ? seaByte : riverByte;
                data[o + 2] = phase;
                data[o + 3] = 0;
            } else {
                const d = dist[i] >= 0 ? dist[i] : SHORE_FIELD_FALLOFF_TILES;
                const prox = clamp(1 - (d - 0.35) / SHORE_FIELD_FALLOFF_TILES, 0, 1);
                // Average depth of touching water tiles when precomputed; else derive O(1) from BFS dist[].
                let depthByte;
                const storedDepth = grid.waterDepth;
                if (storedDepth instanceof Uint8Array && storedDepth.length === mapW * mapH) {
                    let depthSum = 0;
                    let depthCount = 0;
                    for (let dy = -1; dy <= 0; dy++) {
                        const ny = cy + dy;
                        if (ny < 0 || ny >= mapH) continue;
                        for (let dx = -1; dx <= 0; dx++) {
                            const nx = cx + dx;
                            if (nx < 0 || nx >= mapW) continue;
                            const wd = storedDepth[ny * mapW + nx];
                            if (wd > WATER_DEPTH.NONE) {
                                depthSum += wd;
                                depthCount++;
                            }
                        }
                    }
                    const cornerDepth = depthCount > 0 ? depthSum / depthCount : WATER_DEPTH.SHALLOW;
                    depthByte = clamp(Math.round((cornerDepth / WATER_DEPTH.DEEP) * 255), 85, 255);
                } else {
                    const cornerDepth = d <= 4 ? WATER_DEPTH.SHALLOW : (d <= 8 ? WATER_DEPTH.MIDDLE : WATER_DEPTH.DEEP);
                    depthByte = Math.round((cornerDepth / WATER_DEPTH.DEEP) * 255);
                }
                data[o] = Math.round(prox * 255);
                data[o + 1] = isSeaBody[bodyId[i]] ? seaByte : riverByte;
                data[o + 2] = phase;
                data[o + 3] = depthByte;
            }
        }
    }

    return { data, width: cw, height: ch, seaBodies, riverBodies, waterCorners, maxDist };
}

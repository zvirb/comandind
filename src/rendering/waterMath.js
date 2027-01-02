/**
 * Pure deterministic math for animated water, shore classification, and
 * pixel-exact shoreline cutout masks (M29, DS15 §2 & §4).
 *
 * Zero PIXI, DOM, wall-clock timers, or Math.random so every calculation is
 * unit-tested directly in Node.
 */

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
const SHORE_FIELD_FALLOFF_TILES = 2.75;

/** Three passes of this many corners to each side turn the three steps of depth into one slope of about ten tiles. */
const DEPTH_BLUR_RADIUS = 2;
const DEPTH_BLUR_PASSES = 3;

/** Exact `pairSeed` for `water-shore` in `scripts/art/terrainTiles.js` (`materialSeed("water")*3 + materialSeed("shore")*7`). */
const WATER_SHORE_BASE_SEED = (1 * 1013 + 7919) * 3 + (2 * 1013 + 7919) * 7;

/** Quality presets that disable animated water in favour of `water-still` (P04 / M29). */
const STATIC_WATER_QUALITIES = new Set(["very-low", "verylow", "very_low", "low"]);

/**
 * Water surface palettes aligned with `BIOME_COLORS` and `scripts/art/terrainTiles.js`.
 * Water is the darkest part of the land, at least 8 steps of lightness below the rock at its shore (M101), so that units
 * and ships read clearly (DS15 §4).
 */
export const WATER_BIOME_PALETTES = Object.freeze({
    temperate: Object.freeze({
        shallow: "#25494A",
        mid: "#1F363D", // in the shade of a wave; the token #33505A is the water in the light
        deep: "#132127",
        crest: "#3A5C64",
        foam: "#C8DCE0"
    }),
    desert: Object.freeze({
        shallow: "#3F635B",
        mid: "#304E51", // in the shade of a wave; the token #3E6468 is the water in the light
        deep: "#1B3235",
        crest: "#4D7073",
        foam: "#DFD7C4"
    }),
    winter: Object.freeze({
        shallow: "#4A5F69",
        mid: "#354C5A", // in the shade of a wave; the token #3F5A6B is the water in the light
        deep: "#1C2B36",
        crest: "#597485",
        foam: "#DCE6EE"
    }),
    wetland: Object.freeze({
        shallow: "#4D4730",
        mid: "#3F3927", // in the shade of a wave; the token #4A432E is the water in the light
        deep: "#282316",
        crest: "#5C553C",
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

/** Mean depth of the water tiles that touch a corner. */
function cornerDepth(stored, cx, cy, mapW, mapH) {
    let sum = 0;
    let count = 0;
    for (let ny = Math.max(0, cy - 1); ny <= Math.min(mapH - 1, cy); ny++) {
        for (let nx = Math.max(0, cx - 1); nx <= Math.min(mapW - 1, cx); nx++) {
            const depth = stored[ny * mapW + nx];
            if (depth === WATER_DEPTH.NONE) continue;
            sum += depth;
            count++;
        }
    }
    return count > 0 ? sum / count : WATER_DEPTH.SHALLOW;
}

/** The depth that the rules give a tile this far from the shore, for a map that has none stored. */
function depthFromShore(distance) {
    if (distance < 0) return WATER_DEPTH.DEEP;
    return distance <= 4 ? WATER_DEPTH.SHALLOW : distance <= 8 ? WATER_DEPTH.MIDDLE : WATER_DEPTH.DEEP;
}

/** Cells of noise along one side of the picture of noise, and dots to a cell. */
export const NOISE_CELLS = 32;
const NOISE_DOTS = 8;

/** Smooth noise that repeats after `NOISE_CELLS`, as a picture: one look at it is much cheaper than working it out. */
export function buildNoisePicture() {
    const size = NOISE_CELLS * NOISE_DOTS;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const value = periodicNoise((x + 0.5) / NOISE_DOTS, (y + 0.5) / NOISE_DOTS, NOISE_CELLS, 4711) * 255;
            data.fill(Math.round(value), (y * size + x) * 4, (y * size + x) * 4 + 4);
        }
    }
    return { data, size };
}

/** The masks with one corner on land, in the order of their cutouts. */
export const BANK_MASKS = Object.freeze([1, 2, 4, 8]);

/**
 * How much is cut from a tile with rock on it that has only the corner `mask` on land (M96). The rock runs from corner
 * to corner there, and so does the water's edge below it; the round edge of a beach would show water behind the rock.
 */
export function computeBankEraseAlpha(u, v, mask) {
    const across = mask === 1 || mask === 8 ? 1 - u : u;
    const down = mask === 1 || mask === 2 ? 1 - v : v;
    return 1 - clamp(((across + down) / 2 - 0.5) * 16 + 0.5, 0, 1);
}

/** One pass of a running mean along rows or columns; cells beyond the edge count as the edge itself. */
function runningSum(from, to, lines, length, lineStep, cellStep, radius) {
    for (let line = 0; line < lines; line++) {
        const start = line * lineStep;
        const at = (cell) => from[start + clamp(cell, 0, length - 1) * cellStep];
        let sum = 0;
        for (let cell = -radius; cell <= radius; cell++) sum += at(cell);
        for (let cell = 0; cell < length; cell++) {
            to[start + cell * cellStep] = sum;
            sum += at(cell + radius + 1) - at(cell - radius);
        }
    }
}

/**
 * Depth for the picture (M96). The rules know three depths, and drawn as they are each change is a dark stripe as wide
 * as a tile that follows every step of the coast. Here they become one slope. Land counts for nothing, so a
 * coast doesn't make the water beside it shallower.
 * @param {Float32Array} depths - for each corner, 0 on land
 * @returns {Float32Array} the same corners, smoothed; only those in water mean something
 */
export function smoothWaterDepth(depths, width, height) {
    const size = 2 * DEPTH_BLUR_RADIUS + 1;
    const values = Float32Array.from(depths);
    const weights = Float32Array.from(depths, (depth) => (depth > 0 ? 1 : 0));
    const spare = new Float32Array(depths.length);
    const pass = (from) => {
        runningSum(from, spare, height, width, width, 1, DEPTH_BLUR_RADIUS);
        runningSum(spare, from, width, height, 1, width, DEPTH_BLUR_RADIUS);
        for (let i = 0; i < from.length; i++) from[i] /= size * size;
    };
    for (let i = 0; i < DEPTH_BLUR_PASSES; i++) {
        pass(values);
        pass(weights);
    }
    for (let i = 0; i < values.length; i++) spare[i] = weights[i] > 1e-4 ? values[i] / weights[i] : 0;
    return spare;
}

/**
 * Build a compact `(width + 1) x (height + 1)` RGBA shoreline & water-body field
 * via deterministic BFS distance transform and connected-component classification.
 *
 * Channels (0..255):
 *   R: shore proximity (255 at water/shore boundary, smoothly decaying over ~2.75 tiles)
 *   G: water cadence (255 = sea surf speed, ~97 = slower river/pond flow)
 *   B: smooth spatial phase offset so neighbouring shore tiles never pulse together
 *   A: water depth & mask (0 = land, 85 = shallow, 170 = middle, 255 = deep, and every value between on the slope)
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

    // 1. Multi-source BFS from every land corner to measure distance-to-shore in tiles
    const dist = new Int16Array(total).fill(-1);
    const queue = new Int32Array(total);
    let qHead = 0;
    let qTail = 0;

    for (let i = 0; i < total; i++) {
        if (!isWater[i]) {
            dist[i] = 0;
            queue[qTail++] = i;
        }
    }

    let maxDist = 0;
    while (qHead < qTail) {
        const cur = queue[qHead++];
        const cx = cur % cw;
        const cy = (cur - cx) / cw;
        const nextD = dist[cur] + 1;

        if (cx > 0 && dist[cur - 1] === -1) {
            dist[cur - 1] = nextD;
            if (nextD > maxDist) maxDist = nextD;
            queue[qTail++] = cur - 1;
        }
        if (cx + 1 < cw && dist[cur + 1] === -1) {
            dist[cur + 1] = nextD;
            if (nextD > maxDist) maxDist = nextD;
            queue[qTail++] = cur + 1;
        }
        if (cy > 0 && dist[cur - cw] === -1) {
            dist[cur - cw] = nextD;
            if (nextD > maxDist) maxDist = nextD;
            queue[qTail++] = cur - cw;
        }
        if (cy + 1 < ch && dist[cur + cw] === -1) {
            dist[cur + cw] = nextD;
            if (nextD > maxDist) maxDist = nextD;
            queue[qTail++] = cur + cw;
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

    const stored = grid.waterDepth instanceof Uint8Array && grid.waterDepth.length === mapW * mapH ? grid.waterDepth : null;
    const steps = new Float32Array(total);
    for (let i = 0; i < total; i++) {
        if (isWater[i]) steps[i] = stored ? cornerDepth(stored, i % cw, Math.floor(i / cw), mapW, mapH) : depthFromShore(dist[i]);
    }
    const depths = smoothWaterDepth(steps, cw, ch);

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
                const depthByte = clamp(Math.round((depths[i] / WATER_DEPTH.DEEP) * 255), 85, 255);
                data[o] = Math.round(prox * 255);
                data[o + 1] = isSeaBody[bodyId[i]] ? seaByte : riverByte;
                data[o + 2] = phase;
                data[o + 3] = depthByte;
            }
        }
    }

    return { data, width: cw, height: ch, seaBodies, riverBodies, waterCorners, maxDist };
}

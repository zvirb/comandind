/**
 * Shared 1-2 tile soft border kernel, pure-land corner perturbation, and
 * 10-20 tile macro-tone variation for natural terrain, GroundState (M19/M20),
 * and PL25 warming transitions (M60).
 *
 * Visual-only and fully deterministic: never alters TileMap terrain ids,
 * passability, or movement speeds. Zero DOM, PIXI, or Math.random() calls.
 */

import { TERRAIN } from "./TileMap.js";
import { GROUND_CHANNEL_INDEX, canChannelMarkTerrain } from "./GroundState.js";
import { deriveCornerGrid, enforceAdjacentOrder, raiseRoadShoulders, tileToMaterialIndex } from "../mapgen/AutoTiler.js";

// Capture TERRAIN ids, Math methods, and typed-array constructors at module scope
// so Jest's vm.Context property interceptor is never hit inside hot chunk loops.
const T_WATER = TERRAIN.WATER;
const T_SHORE = TERRAIN.SHORE;
const T_GROUND = TERRAIN.GROUND;
const T_EARTH = TERRAIN.EARTH;
const T_ROAD = TERRAIN.ROAD;
const T_CLIFF = TERRAIN.CLIFF;
const T_TREES = TERRAIN.TREES;
const T_BRIDGE = TERRAIN.BRIDGE;

const CH_WET = GROUND_CHANNEL_INDEX.wet;
const CH_BURNT = GROUND_CHANNEL_INDEX.burnt;
const CH_WORN = GROUND_CHANNEL_INDEX.worn;

const LocalMath = globalThis.Math;
const mAbs = LocalMath.abs;
const mFloor = LocalMath.floor;
const mHypot = LocalMath.hypot;
const mImul = LocalMath.imul;
const mMax = LocalMath.max;
const mMin = LocalMath.min;
const mRound = LocalMath.round;
const mSqrt = LocalMath.sqrt;

const U8 = globalThis.Uint8Array;
const LocalSet = globalThis.Set;

/** Terrain-kind codes used inside local padded stamp grids. */
const K_OTHER = 0;
const K_SHORE = 1;
const K_GROUND = 2;
const K_EARTH = 3;

const KIND_NAMES = ["other", "shore", "ground", "earth"];

/** Per-biome relative luma and base RGB approximations matching terrainTiles.js (DS03). */
const BIOME_TONES = Object.freeze({
    temperate: Object.freeze({
        luma: Object.freeze({ ground: 0.384, earth: 0.373, shore: 0.435, rock: 0.325 }),
        rgb: Object.freeze({
            ground: Object.freeze([0.353, 0.400, 0.282]),
            earth: Object.freeze([0.416, 0.369, 0.294]),
            shore: Object.freeze([0.471, 0.435, 0.357]),
            rock: Object.freeze([0.333, 0.322, 0.290])
        })
    }),
    desert: Object.freeze({
        luma: Object.freeze({ ground: 0.533, earth: 0.447, shore: 0.451, rock: 0.392 }),
        rgb: Object.freeze({
            ground: Object.freeze([0.604, 0.522, 0.384]),
            earth: Object.freeze([0.525, 0.431, 0.318]),
            shore: Object.freeze([0.494, 0.447, 0.349]),
            rock: Object.freeze([0.455, 0.376, 0.290])
        })
    }),
    winter: Object.freeze({
        luma: Object.freeze({ ground: 0.651, earth: 0.561, shore: 0.463, rock: 0.396 }),
        rgb: Object.freeze({
            ground: Object.freeze([0.624, 0.659, 0.690]),
            earth: Object.freeze([0.525, 0.569, 0.608]),
            shore: Object.freeze([0.427, 0.471, 0.510]),
            rock: Object.freeze([0.369, 0.404, 0.439])
        })
    }),
    wetland: Object.freeze({
        luma: Object.freeze({ ground: 0.330, earth: 0.300, shore: 0.372, rock: 0.294 }),
        rgb: Object.freeze({
            ground: Object.freeze([0.298, 0.349, 0.235]),
            earth: Object.freeze([0.349, 0.294, 0.220]),
            shore: Object.freeze([0.416, 0.369, 0.275]),
            rock: Object.freeze([0.310, 0.294, 0.243])
        })
    })
});

function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

function fastFloor(v) {
    const i = v | 0;
    return v < i ? i - 1 : i;
}

/** Combine a map seed and salt into a deterministic 32-bit integer salt. */
export function seedSalt(seed = 1, salt = 0) {
    let h = (mImul((seed | 0) + 1, 1597334677) ^ mImul((salt | 0) + 1, 3812015801)) | 0;
    h = mImul(h ^ (h >>> 15), 2246822519);
    h = mImul(h ^ (h >>> 13), 3266489917);
    return (h ^ (h >>> 16)) | 0;
}

/** Deterministic integer hash in [0, 1) using 32-bit Murmur avalanche mixing. */
export function borderHash2D(x, y, salt = 0) {
    let h = (mImul(x | 0, 374761393) + mImul(y | 0, 668265263) + mImul((salt | 0) + 1, 1442695041)) | 0;
    h = (h ^ (h >>> 13)) >>> 0;
    h = mImul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
}

/** Smooth Hermite value noise in [0, 1) with period scale in tiles. */
export function borderNoise2D(x, y, scale, salt = 0) {
    const inv = scale > 0 ? 1 / scale : 1;
    const px = x * inv;
    const py = y * inv;
    const ix = fastFloor(px);
    const iy = fastFloor(py);
    const fx = px - ix;
    const fy = py - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = borderHash2D(ix, iy, salt);
    const b = borderHash2D(ix + 1, iy, salt);
    const c = borderHash2D(ix, iy + 1, salt);
    const d = borderHash2D(ix + 1, iy + 1, salt);
    const top = a + (b - a) * ux;
    return top + (c + (d - c) * ux - top) * uy;
}

/**
 * Unified 1-2 tile soft border kernel shared by natural ground transitions,
 * GroundState channels (M19/M20: wet, burnt, worn), and PL25 warming steps.
 */
export function sampleSoftBorder(strengthAt, tx, ty, seed = 1, salt = 0) {
    const s = seedSalt(seed, salt);
    const own = clamp(Number(strengthAt(tx, ty)) || 0, 0, 1);

    let ring1Max = 0;
    let ring1Min = 1;
    let ring2Max = 0;
    let ring2Min = 1;
    let gx = 0;
    let gy = 0;

    for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
            if (dx === 0 && dy === 0) continue;
            const val = clamp(Number(strengthAt(tx + dx, ty + dy)) || 0, 0, 1);
            const cheb = mMax(mAbs(dx), mAbs(dy));
            if (cheb === 1) {
                const w = (dx === 0 || dy === 0) ? 1.0 : 0.78;
                const wHigh = val * w;
                const wLow = (1 - val) * w;
                if (wHigh > ring1Max) ring1Max = wHigh;
                const invLow = 1 - wLow;
                if (invLow < ring1Min) ring1Min = invLow;
                gx += dx * (val - own) * w;
                gy += dy * (val - own) * w;
            } else {
                const w = (dx === 0 || dy === 0) ? 0.55 : 0.38;
                const wHigh = val * w;
                const wLow = (1 - val) * w;
                if (wHigh > ring2Max) ring2Max = wHigh;
                const invLow = 1 - wLow;
                if (invLow < ring2Min) ring2Min = invLow;
                gx += dx * (val - own) * (w * 0.45);
                gy += dy * (val - own) * (w * 0.45);
            }
        }
    }

    const gLen = mHypot(gx, gy);
    const dirX = gLen > 1e-4 ? gx / gLen : 0;
    const dirY = gLen > 1e-4 ? gy / gLen : 0;

    const wave = borderNoise2D(tx, ty, 2.2, s) * 0.62 + borderHash2D(tx, ty, s + 11) * 0.38;
    const reachTiles = 0.55 + wave * 1.60;

    const r1In = mMax(0, ring1Max - own);
    const r2In = reachTiles > 1.15 ? mMax(0, ring2Max - own) * clamp((reachTiles - 1.15) / 0.85, 0, 1) : 0;
    const bleedIn = clamp(mMax(r1In, r2In), 0, 1);

    const r1Out = mMax(0, own - ring1Min);
    const r2Out = reachTiles > 1.15 ? mMax(0, own - ring2Min) * clamp((reachTiles - 1.15) / 0.85, 0, 1) : 0;
    const erodeOut = clamp(mMax(r1Out, r2Out), 0, 1);

    const jx = (borderHash2D(tx, ty, s + 17) - 0.5) * 0.28;
    const jy = (borderHash2D(tx, ty, s + 23) - 0.5) * 0.28;
    const offsetX = clamp(dirX * 0.22 + jx, -0.32, 0.32);
    const offsetY = clamp(dirY * 0.22 + jy, -0.32, 0.32);
    const variant = mFloor(borderHash2D(tx, ty, s + 29) * 4) & 3;

    return { own, bleedIn, erodeOut, reachTiles, dirX, dirY, offsetX, offsetY, variant };
}

/**
 * Build the DS15 corner material grid with seed-driven uneven borders on
 * pure-land corners (shore=1, ground=2, earth=3). Water, bridge, road, and
 * cliff-adjacent corners stay strictly protected so cutouts and road shoulders
 * never shift. Uses the exact same byte footprint as `buildCornerGrid`.
 */
export function buildSoftLandCornerGrid(grid) {
    const width = grid.width;
    const height = grid.height;
    const tiles = grid.tiles;
    const materials = new U8(width * height);
    for (let i = 0; i < materials.length; i++) {
        materials[i] = tileToMaterialIndex(tiles[i]);
    }
    const corners = deriveCornerGrid(materials, width, height);
    raiseRoadShoulders(corners, materials, width, height);
    enforceAdjacentOrder(corners, width, height);

    const cw = width + 1;
    const ch = height + 1;
    const s = seedSalt(grid.seed ?? 1, 601);

    let mineTiles = null;
    const mines = grid.stripMines;
    if (mines && mines.length > 0) {
        mineTiles = new LocalSet();
        for (let m = 0; m < mines.length; m++) {
            const site = mines[m];
            const pits = site.pitTiles;
            if (pits) {
                for (let i = 0; i < pits.length; i++) mineTiles.add(pits[i].y * width + pits[i].x);
            }
            const ramps = site.rampTiles;
            if (ramps) {
                for (let i = 0; i < ramps.length; i++) mineTiles.add(ramps[i].y * width + ramps[i].x);
            }
        }
    }

    const isProtectedTile = (t) => t === T_WATER || t === T_BRIDGE || t === T_ROAD || t === T_CLIFF;
    const isLandMat = (v) => v === 1 || v === 2 || v === 3;

    // Identify protected corners and apply pure-land perturbations from the unmodified base grid.
    const base = new U8(corners);
    const protectedMask = new U8(cw * ch);

    for (let cy = 0; cy < ch; cy++) {
        const yMin = cy > 0 ? cy - 1 : 0;
        const yMax = cy < height ? cy : height - 1;
        for (let cx = 0; cx < cw; cx++) {
            const ci = cy * cw + cx;
            const cv = base[ci];
            if (cv === 0 || cv === 4) {
                protectedMask[ci] = 1;
                continue;
            }
            let prot = false;
            const xMin = cx > 0 ? cx - 1 : 0;
            const xMax = cx < width ? cx : width - 1;
            // Protect corners touching or within 1 tile of water, bridge, road, or cliff
            const py0 = cy > 1 ? cy - 2 : 0;
            const py1 = cy + 1 < height ? cy + 1 : height - 1;
            const px0 = cx > 1 ? cx - 2 : 0;
            const px1 = cx + 1 < width ? cx + 1 : width - 1;
            for (let ty = py0; ty <= py1 && !prot; ty++) {
                const row = ty * width;
                for (let tx = px0; tx <= px1; tx++) {
                    if (isProtectedTile(tiles[row + tx])) {
                        prot = true;
                        break;
                    }
                }
            }
            if (prot) {
                protectedMask[ci] = 1;
                continue;
            }

            // Collect materials of the 4 touching tiles
            let lo = 4;
            let hi = 0;
            let touchesMine = false;
            for (let ty = yMin; ty <= yMax; ty++) {
                const row = ty * width;
                for (let tx = xMin; tx <= xMax; tx++) {
                    const idx = row + tx;
                    const mv = materials[idx];
                    if (mv < lo) lo = mv;
                    if (mv > hi) hi = mv;
                    if (mineTiles && mineTiles.has(idx)) touchesMine = true;
                }
            }

            if (!isLandMat(lo) || !isLandMat(hi)) continue;

            if (lo < hi && hi - lo === 1) {
                // Direct border corner: alternate unevenly so straight lines break every 1-3 corners
                const n = borderNoise2D(cx, cy, 2.1, s) * 0.60 + borderHash2D(cx, cy, s + 7) * 0.40;
                corners[ci] = n < 0.48 ? lo : hi;
            } else if (lo === hi && !touchesMine) {
                // 1-tile-out scallop corner protruding into a neighboring land material
                const own = lo;
                let adj = -1;
                for (let ty = py0; ty <= py1; ty++) {
                    const row = ty * width;
                    for (let tx = px0; tx <= px1; tx++) {
                        const mv = materials[row + tx];
                        if (isLandMat(mv) && mAbs(mv - own) === 1) {
                            adj = mv;
                            break;
                        }
                    }
                    if (adj !== -1) break;
                }
                if (adj !== -1) {
                    const n = borderNoise2D(cx, cy, 2.4, s + 19) * 0.58 + borderHash2D(cx, cy, s + 23) * 0.42;
                    if (n > 0.74) {
                        corners[ci] = adj;
                    }
                }
            }
        }
    }

    // Enforce land-safe adjacent order (hi - lo <= 1) without mutating protected 0 or 4 corners.
    for (let pass = 0; pass < 4; pass++) {
        let changed = false;
        for (let ty = 0; ty < height; ty++) {
            const cRow = ty * cw;
            for (let tx = 0; tx < width; tx++) {
                const i0 = cRow + tx;
                const i1 = i0 + 1;
                const i2 = i0 + cw + 1;
                const i3 = i0 + cw;
                const v0 = corners[i0];
                const v1 = corners[i1];
                const v2 = corners[i2];
                const v3 = corners[i3];
                const lo = mMin(v0, v1, v2, v3);
                const hi = mMax(v0, v1, v2, v3);
                if (hi <= lo + 1) continue;
                const cap = lo + 1;
                if (!protectedMask[i0] && v0 > cap) { corners[i0] = cap; changed = true; }
                if (!protectedMask[i1] && v1 > cap) { corners[i1] = cap; changed = true; }
                if (!protectedMask[i2] && v2 > cap) { corners[i2] = cap; changed = true; }
                if (!protectedMask[i3] && v3 > cap) { corners[i3] = cap; changed = true; }
                const lo2 = mMin(corners[i0], corners[i1], corners[i2], corners[i3]);
                const hi2 = mMax(corners[i0], corners[i1], corners[i2], corners[i3]);
                if (hi2 > lo2 + 1) {
                    const flr = hi2 - 1;
                    if (!protectedMask[i0] && corners[i0] < flr) { corners[i0] = flr; changed = true; }
                    if (!protectedMask[i1] && corners[i1] < flr) { corners[i1] = flr; changed = true; }
                    if (!protectedMask[i2] && corners[i2] < flr) { corners[i2] = flr; changed = true; }
                    if (!protectedMask[i3] && corners[i3] < flr) { corners[i3] = flr; changed = true; }
                }
            }
        }
        if (!changed) break;
    }

    return corners;
}

/**
 * Smooth 10-20 tile macro field controlling slow interior lightness shifts
 * and vegetation growth density.
 */
export function groundMacroFieldAt(tx, ty, seed = 1) {
    const s = seedSalt(seed, 709);
    const n16 = borderNoise2D(tx, ty, 16, s);
    const n10 = borderNoise2D(tx, ty, 10, s + 13);
    const raw = n16 * 0.65 + n10 * 0.35;
    const wave = clamp((raw - 0.5) * 2.4, -1, 1);
    const growth = clamp(0.5 + (raw - 0.5) * 2.6, 0.02, 0.98);
    const lightnessDelta = -wave * 0.062;
    return { wave, growth, lightnessDelta };
}

/**
 * Compute multiplicative Pixi tint for a land tile combining 10-20 tile macro
 * variation, shared-border lightness convergence + subtle RGB shift, and PL25
 * warming steps (0..4). Centered around 0.94 so both brightening and darkening
 * work without clipping at 0xffffff.
 */
export function groundTileTintAt(biome, tx, ty, ownKind, neighborKind = null, neighborWeight = 0, seed = 1, warmingStep = 0) {
    const table = BIOME_TONES[biome] || BIOME_TONES.temperate;
    const baseMul = 0.94;
    const macro = groundMacroFieldAt(tx, ty, seed);

    const ownLuma = table.luma[ownKind] ?? table.luma.ground;
    const ownRgb = table.rgb[ownKind] ?? table.rgb.ground;
    const nw = clamp(Number(neighborWeight) || 0, 0, 1);

    let borderShift = 0;
    let rBias = 1;
    let gBias = 1;
    let bBias = 1;

    if (nw > 0 && neighborKind && neighborKind !== ownKind && table.luma[neighborKind] !== undefined) {
        const nbLuma = table.luma[neighborKind];
        const nbRgb = table.rgb[neighborKind];
        borderShift = 0.42 * ((nbLuma - ownLuma) / ownLuma) * nw;
        const mixRgb = 0.18 * nw;
        // Isolate normalized chromatic shift from pure luminance shift
        const lumRatio = nbLuma > 1e-4 ? ownLuma / nbLuma : 1;
        rBias = 1 + (clamp((nbRgb[0] * lumRatio) / ownRgb[0], 0.82, 1.18) - 1) * mixRgb;
        gBias = 1 + (clamp((nbRgb[1] * lumRatio) / ownRgb[1], 0.82, 1.18) - 1) * mixRgb;
        bBias = 1 + (clamp((nbRgb[2] * lumRatio) / ownRgb[2], 0.82, 1.18) - 1) * mixRgb;
    }

    const warmT = clamp((Number(warmingStep) || 0) / 4, 0, 1);
    let lumaFactor = baseMul * (1 + macro.lightnessDelta + borderShift + 0.025 * warmT);
    const maxLumaMul = (biome === "winter" && ownKind === "ground") ? mMin(1.0, 0.675 / ownLuma) : 1.0;
    lumaFactor = clamp(lumaFactor, 0.78, maxLumaMul);

    const rMul = clamp(lumaFactor * (rBias + 0.055 * warmT), 0.72, maxLumaMul);
    const gMul = clamp(lumaFactor * (gBias + 0.015 * warmT), 0.72, maxLumaMul);
    const bMul = clamp(lumaFactor * (bBias - 0.065 * warmT), 0.72, maxLumaMul);

    const rByte = mRound(clamp(rMul * 255, 0, 255));
    const gByte = mRound(clamp(gMul * 255, 0, 255));
    const bByte = mRound(clamp(bMul * 255, 0, 255));
    const tint = (rByte << 16) | (gByte << 8) | bByte;
    return { tint, lumaFactor, rMul, gMul, bMul };
}

function classifyKind(t) {
    if (t === T_SHORE) return K_SHORE;
    if (t === T_GROUND || t === T_TREES) return K_GROUND;
    if (t === T_EARTH) return K_EARTH;
    return K_OTHER;
}

/**
 * Resolve nearest contrasting neighbor kind and soft falloff weight (0..1)
 * within 2.5 tiles of `(tx, ty)` using the local tile array.
 */
export function sampleBorderNeighbor(tiles, width, height, tx, ty, ownKind, rockSet = null) {
    if (ownKind !== "ground" && ownKind !== "earth" && ownKind !== "shore") {
        return { neighborKind: null, neighborWeight: 0 };
    }
    const ownCode = ownKind === "shore" ? K_SHORE : ownKind === "ground" ? K_GROUND : K_EARTH;
    let bestDistSq = 99;
    let bestKind = null;

    for (let dy = -2; dy <= 2; dy++) {
        const ny = ty + dy;
        if (ny < 0 || ny >= height) continue;
        const row = ny * width;
        for (let dx = -2; dx <= 2; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = tx + dx;
            if (nx < 0 || nx >= width) continue;
            const dSq = dx * dx + dy * dy;
            if (dSq >= bestDistSq) continue;
            const idx = row + nx;
            const nt = tiles[idx];
            if (nt === T_CLIFF || (rockSet && rockSet.has(idx))) {
                bestDistSq = dSq;
                bestKind = "rock";
                continue;
            }
            const nk = classifyKind(nt);
            if (nk !== K_OTHER && nk !== ownCode) {
                bestDistSq = dSq;
                bestKind = KIND_NAMES[nk];
            }
        }
    }

    if (!bestKind || bestDistSq > 6.25) return { neighborKind: null, neighborWeight: 0 };
    const dist = mSqrt(bestDistSq);
    const weight = clamp(1 - (dist - 0.8) / 1.7, 0, 1);
    return { neighborKind: bestKind, neighborWeight: weight };
}

/**
 * Collect soft `changed-ground-<biome>` stamp descriptors around chunk `rect`.
 * Uses `margin = 2` so 64x64 stamps straddling chunk edges draw identically
 * on neighboring chunks with zero seams.
 */
export function collectSoftBorderStamps(grid, rect, {
    biome = "temperate",
    ground = null,
    margin = 2,
    skipWetCore = false
} = {}) {
    const { width, height, tiles } = grid;
    if (!tiles || width <= 0 || height <= 0 || rect.width <= 0 || rect.height <= 0) return [];

    const seed = grid.seed ?? 1;
    const pad = mMax(4, margin + 2);
    const x0 = rect.x0 - pad;
    const y0 = rect.y0 - pad;
    const pw = rect.width + pad * 2;
    const ph = rect.height + pad * 2;
    const pSize = pw * ph;

    const kindBuf = new U8(pSize);
    const rockBuf = new U8(pSize);
    const mineInteriorBuf = new U8(pSize);
    const terrainBuf = new U8(pSize);

    const hasGround = Boolean(ground && ground.blockCount > 0);
    const wetBuf = hasGround ? new U8(pSize) : null;
    const burntBuf = hasGround ? new U8(pSize) : null;
    const wornBuf = hasGround ? new U8(pSize) : null;

    const warming = grid.warming || null;
    const hasWarming = Boolean(warming && warming.length === width * height);
    const warmBuf = hasWarming ? new U8(pSize) : null;

    // Collect outer non-ramp pit walls as rock sources and mark inner pit/ramp tiles
    let pitRock = null;
    let mineInterior = null;
    const mines = grid.stripMines;
    if (mines && mines.length > 0) {
        const rampSet = new LocalSet();
        pitRock = new LocalSet();
        mineInterior = new LocalSet();
        for (let m = 0; m < mines.length; m++) {
            const site = mines[m];
            const ramps = site.rampTiles;
            if (ramps) {
                for (let i = 0; i < ramps.length; i++) {
                    const idx = ramps[i].y * width + ramps[i].x;
                    rampSet.add(idx);
                    mineInterior.add(idx);
                }
            }
            const pits = site.pitTiles;
            if (pits) {
                for (let i = 0; i < pits.length; i++) {
                    const pt = pits[i];
                    const idx = pt.y * width + pt.x;
                    mineInterior.add(idx);
                    if ((pt.depth || 1) >= 1 && !rampSet.has(idx)) {
                        pitRock.add(idx);
                    }
                }
            }
        }
    }

    for (let ly = 0; ly < ph; ly++) {
        const ty = y0 + ly;
        const inY = ty >= 0 && ty < height;
        const pRow = ly * pw;
        const tRow = ty * width;
        for (let lx = 0; lx < pw; lx++) {
            const tx = x0 + lx;
            const pi = pRow + lx;
            if (!inY || tx < 0 || tx >= width) {
                terrainBuf[pi] = T_CLIFF;
                rockBuf[pi] = 1;
                continue;
            }
            const idx = tRow + tx;
            const t = tiles[idx];
            terrainBuf[pi] = t;
            kindBuf[pi] = classifyKind(t);
            if (t === T_CLIFF || (pitRock && pitRock.has(idx))) {
                rockBuf[pi] = 1;
            }
            if (mineInterior && mineInterior.has(idx)) {
                mineInteriorBuf[pi] = 1;
            }
            if (hasGround) {
                wetBuf[pi] = ground.getWet(tx, ty);
                burntBuf[pi] = ground.getBurnt(tx, ty);
                wornBuf[pi] = ground.getWorn(tx, ty);
            }
            if (hasWarming) {
                warmBuf[pi] = warming[idx];
            }
        }
    }

    const sBase = seedSalt(seed, 809);
    const stamps = [];
    const maxLx = rect.x0 + rect.width + margin - x0;
    const maxLy = rect.y0 + rect.height + margin - y0;
    const minLx = rect.x0 - margin - x0;
    const minLy = rect.y0 - margin - y0;

    // Fast padded samplers (bounds guaranteed by pad >= margin + 2)
    const earthAt = (tx, ty) => {
        const pi = (ty - y0) * pw + (tx - x0);
        const k = kindBuf[pi];
        return (k === K_EARTH || k === K_SHORE) ? 1 : 0;
    };
    const grassAt = (tx, ty) => {
        const pi = (ty - y0) * pw + (tx - x0);
        return kindBuf[pi] === K_GROUND ? 1 : 0;
    };
    const rockAt = (tx, ty) => rockBuf[(ty - y0) * pw + (tx - x0)];
    const wetAt = (tx, ty) => wetBuf[(ty - y0) * pw + (tx - x0)] / 255;
    const burntAt = (tx, ty) => burntBuf[(ty - y0) * pw + (tx - x0)] / 255;
    const wornAt = (tx, ty) => wornBuf[(ty - y0) * pw + (tx - x0)] / 255;
    const warmAt = (tx, ty) => warmBuf[(ty - y0) * pw + (tx - x0)] / 4;

    for (let ly = minLy; ly < maxLy; ly++) {
        const ty = y0 + ly;
        if (ty < 0 || ty >= height) continue;
        const pRow = ly * pw;
        for (let lx = minLx; lx < maxLx; lx++) {
            const tx = x0 + lx;
            if (tx < 0 || tx >= width) continue;
            const pi = pRow + lx;
            const t = terrainBuf[pi];
            if (t === T_WATER || t === T_ROAD || t === T_CLIFF || t === T_BRIDGE) continue;

            const ownKind = kindBuf[pi];
            const ownWarm = hasWarming ? warmBuf[pi] : 0;
            const ownWet = hasGround ? wetBuf[pi] : 0;
            const ownBurnt = hasGround ? burntBuf[pi] : 0;
            const ownWorn = hasGround ? wornBuf[pi] : 0;

            // Fast O(1) homogeneous 5x5 skip for flat interior tiles
            let hasContrast = false;
            let hasRock = false;
            let hasWetNear = ownWet > 0;
            let hasBurntNear = ownBurnt > 0;
            let hasWornNear = ownWorn > 0;
            let hasWarmDiff = false;
            for (let dy = -2; dy <= 2; dy++) {
                const nRow = (ly + dy) * pw;
                for (let dx = -2; dx <= 2; dx++) {
                    const ni = nRow + (lx + dx);
                    if (kindBuf[ni] !== ownKind && kindBuf[ni] !== K_OTHER) hasContrast = true;
                    if (rockBuf[ni]) hasRock = true;
                    if (hasGround) {
                        if (wetBuf[ni] > 0) hasWetNear = true;
                        if (burntBuf[ni] > 0) hasBurntNear = true;
                        if (wornBuf[ni] > 0) hasWornNear = true;
                    }
                    if (hasWarming && warmBuf[ni] !== ownWarm) hasWarmDiff = true;
                }
            }
            if (!hasContrast && !hasRock && !hasWetNear && !hasBurntNear && !hasWornNear && !hasWarmDiff) {
                continue;
            }

            const inMine = mineInteriorBuf[pi] === 1;
            const hPick = borderHash2D(tx, ty, sBase);

            // 1. Bare spots in the grass near earth/shore (1-2 tiles)
            if (ownKind === K_GROUND && hasContrast && !inMine) {
                const b = sampleSoftBorder(earthAt, tx, ty, seed, 811);
                if (b.bleedIn > 0.22 && hPick < 0.30 + b.bleedIn * 0.56) {
                    const str = b.bleedIn > 0.72 ? 1 : 0;
                    stamps.push({
                        kind: "bare",
                        animation: b.variant === 0 ? "damp" : "bare-trail",
                        strength: str,
                        version: b.variant,
                        x: tx + 0.5 + b.offsetX,
                        y: ty + 0.5 + b.offsetY,
                        scale: 0.72 + b.bleedIn * 0.50,
                        alpha: clamp(0.18 + b.bleedIn * 0.34, 0, 0.56),
                        tint: 0xffffff
                    });
                }
            }

            // 2. Grassy patches reaching into earth/shore near grass (1-2 tiles)
            if ((ownKind === K_EARTH || ownKind === K_SHORE) && hasContrast && !inMine) {
                const b = sampleSoftBorder(grassAt, tx, ty, seed, 823);
                if (b.bleedIn > 0.22 && hPick < 0.28 + b.bleedIn * 0.58) {
                    const str = b.bleedIn > 0.74 ? 1 : 0;
                    stamps.push({
                        kind: "grass",
                        animation: (biome === "temperate" && b.variant === 0) ? "ash-regrowth" : "trampled",
                        strength: str,
                        version: b.variant,
                        x: tx + 0.5 + b.offsetX,
                        y: ty + 0.5 + b.offsetY,
                        scale: 0.70 + b.bleedIn * 0.50,
                        alpha: clamp(0.18 + b.bleedIn * 0.34, 0, 0.56),
                        tint: 0xffffff
                    });
                }
            }

            // 3. Stony scree along grey rock / cliffs / outer pit rims (never inside pit/ramp)
            if (ownKind !== K_OTHER && hasRock && !inMine) {
                const b = sampleSoftBorder(rockAt, tx, ty, seed, 839);
                if (b.bleedIn > 0.20 && borderHash2D(tx, ty, sBase + 3) < 0.32 + b.bleedIn * 0.55) {
                    const str = b.bleedIn > 0.75 ? 1 : 0;
                    // Push stamp slightly away from rock so it hugs the foot cleanly
                    stamps.push({
                        kind: "rock",
                        animation: "churned",
                        strength: str,
                        version: b.variant,
                        x: tx + 0.5 + clamp(-b.dirX * 0.16 + (borderHash2D(tx, ty, sBase + 5) - 0.5) * 0.24, -0.32, 0.32),
                        y: ty + 0.5 + clamp(-b.dirY * 0.16 + (borderHash2D(tx, ty, sBase + 7) - 0.5) * 0.24, -0.32, 0.32),
                        scale: 0.68 + b.bleedIn * 0.48,
                        alpha: clamp(0.18 + b.bleedIn * 0.32, 0, 0.52),
                        tint: 0xd8dce2
                    });
                }
            }

            // 4. GroundState channels (M19 / M20): wet, burnt, worn share the same border kernel
            if (hasGround) {
                if (hasWetNear && canChannelMarkTerrain(t, CH_WET)) {
                    const b = sampleSoftBorder(wetAt, tx, ty, seed, 853);
                    const eff = mMax(b.own, b.bleedIn * 0.75);
                    if (eff > 0.12 && !(skipWetCore && b.own >= 0.76)) {
                        const anim = b.own >= 0.76 ? "mud" : (eff >= 0.48 ? "wet" : "damp");
                        const str = eff >= 0.72 ? 2 : (eff >= 0.38 ? 1 : 0);
                        stamps.push({
                            kind: "wet",
                            animation: anim,
                            strength: str,
                            version: b.variant,
                            x: tx + 0.5 + b.offsetX,
                            y: ty + 0.5 + b.offsetY,
                            scale: 0.85 + eff * 0.35,
                            alpha: clamp(0.20 + eff * 0.58, 0, 0.82),
                            tint: 0xffffff
                        });
                    }
                }
                if (hasBurntNear && canChannelMarkTerrain(t, CH_BURNT)) {
                    const b = sampleSoftBorder(burntAt, tx, ty, seed, 863);
                    const eff = mMax(b.own, b.bleedIn * 0.72);
                    if (eff > 0.12) {
                        const anim = (b.own < 0.32 && b.variant === 0) ? "ash-regrowth" : "scorched";
                        const str = eff >= 0.70 ? 2 : (eff >= 0.35 ? 1 : 0);
                        stamps.push({
                            kind: "burnt",
                            animation: anim,
                            strength: str,
                            version: b.variant,
                            x: tx + 0.5 + b.offsetX,
                            y: ty + 0.5 + b.offsetY,
                            scale: 0.82 + eff * 0.36,
                            alpha: clamp(0.22 + eff * 0.58, 0, 0.82),
                            tint: 0xffffff
                        });
                    }
                }
                if (hasWornNear && canChannelMarkTerrain(t, CH_WORN)) {
                    const b = sampleSoftBorder(wornAt, tx, ty, seed, 877);
                    const eff = mMax(b.own, b.bleedIn * 0.70);
                    if (eff > 0.12) {
                        const anim = b.own >= 0.50 ? "bare-trail" : "trampled";
                        const str = eff >= 0.72 ? 2 : (eff >= 0.38 ? 1 : 0);
                        stamps.push({
                            kind: "worn",
                            animation: anim,
                            strength: str,
                            version: b.variant,
                            x: tx + 0.5 + b.offsetX,
                            y: ty + 0.5 + b.offsetY,
                            scale: 0.80 + eff * 0.36,
                            alpha: clamp(0.20 + eff * 0.50, 0, 0.72),
                            tint: 0xffffff
                        });
                    }
                }
            }

            // 5. PL25 warming step borders (0..4) share the same border kernel
            if (hasWarming && hasWarmDiff) {
                const b = sampleSoftBorder(warmAt, tx, ty, seed, 887);
                if (b.bleedIn > 0.08) {
                    const anim = b.variant === 0 ? "cracked-dry" : (b.variant === 1 ? "bare-trail" : "trampled");
                    const str = b.bleedIn >= 0.60 ? 2 : (b.bleedIn >= 0.28 ? 1 : 0);
                    stamps.push({
                        kind: "warming",
                        animation: anim,
                        strength: str,
                        version: b.variant,
                        x: tx + 0.5 + b.offsetX,
                        y: ty + 0.5 + b.offsetY,
                        scale: 0.76 + b.bleedIn * 0.44,
                        alpha: clamp(0.16 + b.bleedIn * 0.42, 0, 0.60),
                        tint: 0xffffff
                    });
                }
            }
        }
    }

    return stamps;
}

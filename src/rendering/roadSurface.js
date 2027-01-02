/**
 * Procedural ground-painted road and bridge renderer (M30).
 *
 * Draws warm dusty grey-brown gravel / worn asphalt roads with two pairs of
 * wheel tracks, sun-lit raised verges, shaded roadside ditches, junction sweeps
 * at bends/forks/crossings, 3-tile dirt-track runouts at open ends, and
 * oriented bridges with parapet rails and stone abutments over water.
 *
 * Pure deterministic pixel buffer logic: zero PIXI, DOM, Math.random, or wall-clock calls.
 */

import { TERRAIN } from "../map/TileMap.js";

// Capture TERRAIN ids, Math methods, and built-in constructors at module scope
// so Jest's vm.Context property interceptor is never hit inside hot pixel loops.
const T_GROUND = TERRAIN.GROUND;
const T_WATER = TERRAIN.WATER;
const T_CLIFF = TERRAIN.CLIFF;
const T_TREES = TERRAIN.TREES;
const T_ROAD = TERRAIN.ROAD;
const T_SHORE = TERRAIN.SHORE;
const T_EARTH = TERRAIN.EARTH;
const T_BRIDGE = TERRAIN.BRIDGE;

const LocalMath = globalThis.Math;
const mAbs = LocalMath.abs;
const mAtan2 = LocalMath.atan2;
const mCos = LocalMath.cos;
const mFloor = LocalMath.floor;
const mHypot = LocalMath.hypot;
const mImul = LocalMath.imul;
const mMax = LocalMath.max;
const mMin = LocalMath.min;
const mPow = LocalMath.pow;
const mRound = LocalMath.round;
const mSin = LocalMath.sin;
const mSqrt = LocalMath.sqrt;
const M_PI = LocalMath.PI;
const TWO_PI = M_PI * 2;
const QUARTER_PI = M_PI / 4;
const MIN_ARM_SEP = (55 * M_PI) / 180;

const F32 = globalThis.Float32Array;
const U8 = globalThis.Uint8Array;
const U8C = globalThis.Uint8ClampedArray;
const LocalSet = globalThis.Set;
const LocalMap = globalThis.Map;

/** Extra tiles sampled around each chunk so verges, ditches, tangents, and 3-tile runouts match seamlessly. */
export const ROAD_MARGIN_TILES = 4;

/** Sun unit vector (upper-left NW light, matching terrain-art-spec.md and RA04). */
const SUN_X = -0.7071;
const SUN_Y = -0.7071;

/**
 * Warm climate palettes (R >= B on road crown/surface so roads never resemble
 * cold blue-grey water; low internal contrast keeps units easy to read).
 */
export const ROAD_CLIMATE_PALETTES = Object.freeze({
    temperate: Object.freeze({
        crown: [128, 115, 97],
        surface: [116, 104, 87],
        rut: [84, 73, 59],
        rutLip: [138, 124, 104],
        vergeLight: [126, 126, 84],
        vergeBase: [101, 102, 68],
        vergeShade: [72, 74, 49],
        ditch: [56, 52, 39],
        dirtTrack: [102, 85, 63],
        dirtEdge: [122, 106, 82],
        bridgeDeck: [124, 109, 88],
        bridgeJoint: [82, 71, 56],
        bridgeRail: [76, 67, 56],
        bridgeStone: [148, 138, 124],
        bridgeShadow: [16, 24, 28]
    }),
    desert: Object.freeze({
        crown: [168, 146, 112],
        surface: [154, 132, 100],
        rut: [112, 92, 67],
        rutLip: [179, 157, 122],
        vergeLight: [188, 166, 126],
        vergeBase: [162, 140, 104],
        vergeShade: [118, 99, 72],
        ditch: [96, 76, 52],
        dirtTrack: [132, 105, 74],
        dirtEdge: [158, 132, 96],
        bridgeDeck: [150, 128, 96],
        bridgeJoint: [98, 82, 60],
        bridgeRail: [94, 78, 58],
        bridgeStone: [174, 154, 126],
        bridgeShadow: [28, 28, 22]
    }),
    winter: Object.freeze({
        crown: [126, 117, 106],
        surface: [114, 106, 96],
        rut: [80, 73, 66],
        rutLip: [136, 126, 115],
        vergeLight: [182, 189, 195],
        vergeBase: [155, 162, 168],
        vergeShade: [118, 124, 130],
        ditch: [84, 87, 90],
        dirtTrack: [98, 89, 78],
        dirtEdge: [122, 114, 102],
        bridgeDeck: [118, 109, 98],
        bridgeJoint: [78, 72, 64],
        bridgeRail: [76, 73, 70],
        bridgeStone: [148, 148, 146],
        bridgeShadow: [18, 26, 34]
    })
});

const SUB_GRID = 4; // Samples per tile for smooth tangent/width interpolation
const SUB_GRID_STEP = 1 / SUB_GRID; // Exact 0.25
const NOISE_SUB = 8; // Samples per tile for smooth world-aligned low-frequency noise
const NOISE_SUB_STEP = 1 / NOISE_SUB; // Exact 0.125
const MASK_PAD = 5; // Covers ROAD_MARGIN_TILES + marchEdge reach with 1-tile spare margin

function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

function smooth(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return t * t * (3 - 2 * t);
}

function fastFloor(v) {
    const i = v | 0;
    return v < i ? i - 1 : i;
}

function hash2D(x, y, salt = 0) {
    let h = (mImul(x | 0, 374761393) + mImul(y | 0, 668265263) + mImul(salt | 0, 1442695041)) | 0;
    h = (h ^ (h >>> 13)) >>> 0;
    h = mImul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
}

function valueNoise2D(wx, wy, salt = 0) {
    const ix = fastFloor(wx);
    const iy = fastFloor(wy);
    const tx = wx - ix;
    const ty = wy - iy;
    const fx = tx * tx * (3 - 2 * tx);
    const fy = ty * ty * (3 - 2 * ty);
    const a = hash2D(ix, iy, salt);
    const b = hash2D(ix + 1, iy, salt);
    const c = hash2D(ix, iy + 1, salt);
    const d = hash2D(ix + 1, iy + 1, salt);
    const top = a + (b - a) * fx;
    return top + ((c + (d - c) * fx) - top) * fy;
}

function fbm2D(wx, wy, salt = 17) {
    return valueNoise2D(wx, wy, salt) * 0.65
        + valueNoise2D(wx * 2.13 + 7.1, wy * 2.13 - 3.7, salt + 31) * 0.35;
}

function blendOverPixel(buf, idx, r, g, b, a) {
    if (a <= 0.002) return;
    if (a >= 1) {
        buf[idx] = mRound(r);
        buf[idx + 1] = mRound(g);
        buf[idx + 2] = mRound(b);
        buf[idx + 3] = 255;
        return;
    }
    const sa = a;
    const da = buf[idx + 3] * 0.00392156862745098;
    const invSa = 1 - sa;
    const outA = sa + da * invSa;
    if (outA <= 0) return;
    const inv = 1 / outA;
    const dstW = da * invSa;
    buf[idx] = mRound((r * sa + buf[idx] * dstW) * inv);
    buf[idx + 1] = mRound((g * sa + buf[idx + 1] * dstW) * inv);
    buf[idx + 2] = mRound((b * sa + buf[idx + 2] * dstW) * inv);
    buf[idx + 3] = mRound(outA * 255);
}

const EMPTY_ARMS = Object.freeze([]);
const EMPTY_SG_NODE = Object.freeze({
    ux: 1,
    uy: 0,
    nx: 0,
    ny: 1,
    barX: 0,
    barY: 0,
    corridorW: 0,
    offset: 0,
    arms: EMPTY_ARMS,
    junction: 0
});

// Module-level reusable scratch buffers for analyzeLocalRoad (up to 9x9 = 81 samples)
const sPx = new F32(81);
const sPy = new F32(81);
const sRx = new F32(81);
const sRy = new F32(81);
const sD2 = new F32(81);
const sW = new F32(81);
const localBins = new F32(24);
const localSmoothBins = new F32(24);

const PIT_SET_CACHE = new WeakMap();

function buildPitSet(stripMines, width = 0) {
    if (!Array.isArray(stripMines) || stripMines.length === 0) return new LocalSet();
    const cached = PIT_SET_CACHE.get(stripMines);
    if (cached && cached.width === width && cached.len === stripMines.length) {
        return cached.set;
    }
    const pit = new LocalSet();
    const useInt = Number.isInteger(width) && width > 0;
    for (let i = 0; i < stripMines.length; i++) {
        const pts = stripMines[i].pitTiles;
        if (!pts) continue;
        for (let j = 0; j < pts.length; j++) {
            const pt = pts[j];
            pit.add(useInt ? pt.y * width + pt.x : `${pt.x},${pt.y}`);
        }
    }
    PIT_SET_CACHE.set(stripMines, { width, len: stripMines.length, set: pit });
    return pit;
}

function sampleTileKind(tiles, width, height, tx, ty) {
    if (tx < 0 || ty < 0 || tx >= width || ty >= height) return T_GROUND;
    return tiles[ty * width + tx];
}

function isRoadOrBridgeTile(t) {
    return t === T_ROAD || t === T_BRIDGE;
}

function sampleMembership(tiles, width, height, wx, wy, predicate) {
    const gx = wx - 0.5;
    const gy = wy - 0.5;
    const ix = fastFloor(gx);
    const iy = fastFloor(gy);
    const tx = gx - ix;
    const ty = gy - iy;
    const u = tx <= 0 ? 0 : tx >= 1 ? 1 : tx * tx * (3 - 2 * tx);
    const v = ty <= 0 ? 0 : ty >= 1 ? 1 : ty * ty * (3 - 2 * ty);
    const a = predicate(sampleTileKind(tiles, width, height, ix, iy)) ? 1 : 0;
    const b = predicate(sampleTileKind(tiles, width, height, ix + 1, iy)) ? 1 : 0;
    const c = predicate(sampleTileKind(tiles, width, height, ix, iy + 1)) ? 1 : 0;
    const d = predicate(sampleTileKind(tiles, width, height, ix + 1, iy + 1)) ? 1 : 0;
    const top = a + (b - a) * u;
    const bot = c + (d - c) * u;
    return top + (bot - top) * v;
}

function sampleMask(mask, padW, xPad0, yPad0, wx, wy) {
    const gx = wx - 0.5;
    const gy = wy - 0.5;
    const ix = fastFloor(gx);
    const iy = fastFloor(gy);
    const tx = gx - ix;
    const ty = gy - iy;
    const u = tx * tx * (3 - 2 * tx);
    const v = ty * ty * (3 - 2 * ty);
    const base = (iy - yPad0) * padW + (ix - xPad0);
    const a = mask[base];
    const b = mask[base + 1];
    const base1 = base + padW;
    const c = mask[base1];
    const d = mask[base1 + 1];
    const top = a + (b - a) * u;
    return top + (c + (d - c) * u - top) * v;
}

function sampleBilin(arr, stride, ix, iy, u, v) {
    const r0 = iy * stride + ix;
    const r1 = r0 + stride;
    const a = arr[r0];
    const top = a + (arr[r0 + 1] - a) * u;
    const c = arr[r1];
    return top + (c + (arr[r1 + 1] - c) * u - top) * v;
}

function extractArmsFromSamples(sCount) {
    if (sCount < 3) return EMPTY_ARMS;
    localBins.fill(0);
    for (let i = 0; i < sCount; i++) {
        const d2 = sD2[i];
        if (d2 >= 1.35 * 1.35 && d2 <= 3.3 * 3.3) {
            let ang = mAtan2(sRy[i], sRx[i]);
            if (ang < 0) ang += TWO_PI;
            const bin = mFloor((ang / TWO_PI) * 24) % 24;
            localBins[bin] += sW[i];
        }
    }

    // Count distinct angular arm clusters (24 bins, separated by >= 55 deg)
    let maxBin = 0;
    for (let i = 0; i < 24; i++) {
        const v = localBins[(i + 23) % 24] * 0.25 + localBins[i] * 0.5 + localBins[(i + 1) % 24] * 0.25;
        localSmoothBins[i] = v;
        if (v > maxBin) maxBin = v;
    }
    const armAngles = [];
    if (maxBin > 0.08) {
        const thresh = maxBin * 0.36;
        for (let i = 0; i < 24; i++) {
            const v = localSmoothBins[i];
            if (v >= thresh && v >= localSmoothBins[(i + 23) % 24] && v >= localSmoothBins[(i + 1) % 24]) {
                const ang = ((i + 0.5) / 24) * TWO_PI;
                let ok = true;
                for (let j = 0; j < armAngles.length; j++) {
                    const ad = mAbs(armAngles[j] - ang);
                    if (mMin(ad, TWO_PI - ad) < MIN_ARM_SEP) {
                        ok = false;
                        break;
                    }
                }
                if (ok) armAngles.push(ang);
            }
        }
    }

    if (armAngles.length < 3) return EMPTY_ARMS;
    const arms = [];
    for (let aIdx = 0; aIdx < armAngles.length; aIdx++) {
        const ang = armAngles[aIdx];
        const ax = mCos(ang);
        const ay = mSin(ang);
        let aw = 0;
        let acx = 0;
        let acy = 0;
        for (let i = 0; i < sCount; i++) {
            const d2 = sD2[i];
            if (d2 < 1.2 * 1.2 || d2 > 3.3 * 3.3) continue;
            const dLen = mSqrt(d2);
            const cosA = (sRx[i] * ax + sRy[i] * ay) / dLen;
            if (cosA >= 0.78) {
                const w = sW[i];
                acx += sPx[i] * w;
                acy += sPy[i] * w;
                aw += w;
            }
        }
        if (aw > 0.001) {
            arms.push({ ang, ax, ay, cx: acx / aw, cy: acy / aw });
        }
    }
    return arms;
}

function computeArmsAt(tiles, width, height, wx, wy, rbMask = null, padW = 0, xPad0 = 0, yPad0 = 0) {
    const cx = fastFloor(wx);
    const cy = fastFloor(wy);
    const maxR2 = 3.4 * 3.4;
    let sCount = 0;
    const useMaskDirect = rbMask !== null;
    for (let dy = -4; dy <= 4; dy++) {
        const ty = cy + dy;
        if (ty < 0 || ty >= height) continue;
        const rowBase = ty * width;
        const maskRow = useMaskDirect ? (ty - yPad0) * padW - xPad0 : 0;
        const py = ty + 0.5;
        const ry = py - wy;
        const ry2 = ry * ry;
        for (let dx = -4; dx <= 4; dx++) {
            const tx = cx + dx;
            if (tx < 0 || tx >= width) continue;
            if (useMaskDirect) {
                if (!rbMask[maskRow + tx]) continue;
            } else {
                const t = tiles[rowBase + tx];
                if (t !== T_ROAD && t !== T_BRIDGE) continue;
            }
            const px = tx + 0.5;
            const rx = px - wx;
            const d2 = rx * rx + ry2;
            if (d2 >= maxR2) continue;
            const falloff = 1 - d2 / maxR2;
            const weight = (falloff * falloff) / (0.85 + d2);
            sPx[sCount] = px;
            sPy[sCount] = py;
            sRx[sCount] = rx;
            sRy[sCount] = ry;
            sD2[sCount] = d2;
            sW[sCount] = weight;
            sCount++;
        }
    }
    return extractArmsFromSamples(sCount);
}

/**
 * Compute dominant local road tangent `(ux, uy)`, centroid `(barX, barY)`,
 * sub-step interpolated corridor width/offset, and world-space junction arms
 * around `(wx, wy)` using smooth C1 radial falloff inside radius 3.4 tiles.
 */
function analyzeLocalRoad(tiles, width, height, wx, wy, isBridgeMode = false, rbMask = null, padW = 0, xPad0 = 0, yPad0 = 0, deferHighAnisotropyArms = false) {
    const cx = fastFloor(wx);
    const cy = fastFloor(wy);
    const maxR2 = 3.4 * 3.4;
    let sCount = 0;
    let wSum = 0;
    let sumX = 0;
    let sumY = 0;
    const useMaskDirect = rbMask !== null && !isBridgeMode;

    for (let dy = -4; dy <= 4; dy++) {
        const ty = cy + dy;
        if (ty < 0 || ty >= height) continue;
        const rowBase = ty * width;
        const maskRow = useMaskDirect ? (ty - yPad0) * padW - xPad0 : 0;
        const py = ty + 0.5;
        const ry = py - wy;
        const ry2 = ry * ry;
        for (let dx = -4; dx <= 4; dx++) {
            const tx = cx + dx;
            if (tx < 0 || tx >= width) continue;
            let baseW = 1.0;
            if (useMaskDirect) {
                if (!rbMask[maskRow + tx]) continue;
            } else {
                const t = tiles[rowBase + tx];
                if (t !== T_ROAD && t !== T_BRIDGE) continue;
                if (isBridgeMode && t === T_BRIDGE) baseW = 2.4;
            }
            const px = tx + 0.5;
            const rx = px - wx;
            const d2 = rx * rx + ry2;
            if (d2 >= maxR2) continue;
            const falloff = 1 - d2 / maxR2;
            const weight = baseW * (falloff * falloff) / (0.85 + d2);
            sumX += px * weight;
            sumY += py * weight;
            wSum += weight;
            sPx[sCount] = px;
            sPy[sCount] = py;
            sRx[sCount] = rx;
            sRy[sCount] = ry;
            sD2[sCount] = d2;
            sW[sCount] = weight;
            sCount++;
        }
    }

    const barX = wSum > 0.001 ? sumX / wSum : wx;
    const barY = wSum > 0.001 ? sumY / wSum : wy;
    let cxx = 0;
    let cyy = 0;
    let cxy = 0;
    for (let i = 0; i < sCount; i++) {
        const mx = sPx[i] - barX;
        const my = sPy[i] - barY;
        const w = sW[i];
        cxx += mx * mx * w;
        cyy += my * my * w;
        cxy += mx * my * w;
    }

    let ux = 1;
    let uy = 0;
    const trace = cxx + cyy;
    const diff = mHypot(cxx - cyy, 2 * cxy);
    const anisotropy = trace > 1e-5 ? diff / (trace + 1e-5) : 1;
    if (wSum > 0.001 && (mAbs(cxx - cyy) > 1e-4 || mAbs(cxy) > 1e-4)) {
        const theta = 0.5 * mAtan2(2 * cxy, cxx - cyy);
        ux = mCos(theta);
        uy = mSin(theta);
    }

    let arms = EMPTY_ARMS;
    if (sCount >= 3) {
        if (anisotropy < 0.46) {
            arms = extractArmsFromSamples(sCount);
        } else if (deferHighAnisotropyArms) {
            arms = null;
        } else {
            arms = extractArmsFromSamples(sCount);
        }
    }

    // Measure transverse distances to road edges along normal (-uy, ux) with linear sub-step crossing
    const nx = -uy;
    const ny = ux;
    const step = 0.125;
    const maxReach = 3.2;
    const edgeThresh = 0.48;
    const useMask = rbMask !== null;
    const baseV = useMask
        ? sampleMask(rbMask, padW, xPad0, yPad0, wx, wy)
        : sampleMembership(tiles, width, height, wx, wy, isRoadOrBridgeTile);

    const marchEdge = (sign) => {
        if (baseV < edgeThresh) return 0;
        let prevD = 0;
        let prevV = baseV;
        const sxN = nx * sign;
        const syN = ny * sign;
        for (let d = step; d <= maxReach; d += step) {
            const px = wx + sxN * d;
            const py = wy + syN * d;
            const v = useMask
                ? sampleMask(rbMask, padW, xPad0, yPad0, px, py)
                : sampleMembership(tiles, width, height, px, py, isRoadOrBridgeTile);
            if (v < edgeThresh) {
                const frac = (prevV - edgeThresh) / mMax(1e-5, prevV - v);
                return prevD + clamp(frac, 0, 1) * step;
            }
            prevD = d;
            prevV = v;
        }
        return maxReach;
    };
    const dLeft = marchEdge(-1);
    const dRight = marchEdge(1);

    const corridorW = dLeft + dRight;
    const offset = (dRight - dLeft) * 0.5;
    return {
        ux,
        uy,
        nx,
        ny,
        barX,
        barY,
        corridorW,
        offset,
        arms,
        junction: arms && arms.length >= 3 ? clamp(1 - anisotropy / 0.46, 0, 1) : 0
    };
}

/**
 * Evaluate wheel-track rut intensity in `[0, 1]` across a roadbed of width `corridorW`
 * at signed centerline offset `s`, using pre-sampled `wear`. Roads >= 1.65 tiles wide
 * carry two pairs of wheel tracks.
 */
const rutOut = { rut: 0, lip: 0 };

function rutIntensityAt(s, corridorW, wobble, wear) {
    const sw = s + wobble;
    const halfRut = 0.085;
    const invHalfRut = 1 / halfRut;
    const maxRutD = halfRut * 1.4;
    const lipBase = halfRut * 1.25;
    const invLipW = 1 / 0.075;
    let rut = 0;
    let lip = 0;

    if (corridorW >= 1.65) {
        const lane = corridorW * 0.22 < 0.68 ? corridorW * 0.22 : 0.68;
        const d0 = mAbs(sw + lane + 0.16);
        if (d0 < maxRutD) { const c = 1 - smooth(d0 * invHalfRut); if (c > rut) rut = c; }
        const l0 = mAbs(d0 - lipBase);
        if (l0 < 0.075) { const c = 1 - smooth(l0 * invLipW); if (c > lip) lip = c; }

        const d1 = mAbs(sw + lane - 0.16);
        if (d1 < maxRutD) { const c = 1 - smooth(d1 * invHalfRut); if (c > rut) rut = c; }
        const l1 = mAbs(d1 - lipBase);
        if (l1 < 0.075) { const c = 1 - smooth(l1 * invLipW); if (c > lip) lip = c; }

        const d2 = mAbs(sw - lane + 0.16);
        if (d2 < maxRutD) { const c = 1 - smooth(d2 * invHalfRut); if (c > rut) rut = c; }
        const l2 = mAbs(d2 - lipBase);
        if (l2 < 0.075) { const c = 1 - smooth(l2 * invLipW); if (c > lip) lip = c; }

        const d3 = mAbs(sw - lane - 0.16);
        if (d3 < maxRutD) { const c = 1 - smooth(d3 * invHalfRut); if (c > rut) rut = c; }
        const l3 = mAbs(d3 - lipBase);
        if (l3 < 0.075) { const c = 1 - smooth(l3 * invLipW); if (c > lip) lip = c; }
    } else {
        const d0 = mAbs(sw + 0.18);
        if (d0 < maxRutD) { const c = 1 - smooth(d0 * invHalfRut); if (c > rut) rut = c; }
        const l0 = mAbs(d0 - lipBase);
        if (l0 < 0.075) { const c = 1 - smooth(l0 * invLipW); if (c > lip) lip = c; }

        const d1 = mAbs(sw - 0.18);
        if (d1 < maxRutD) { const c = 1 - smooth(d1 * invHalfRut); if (c > rut) rut = c; }
        const l1 = mAbs(d1 - lipBase);
        if (l1 < 0.075) { const c = 1 - smooth(l1 * invLipW); if (c > lip) lip = c; }
    }

    if (rut === 0 && lip === 0) {
        rutOut.rut = 0;
        rutOut.lip = 0;
        return rutOut;
    }
    rutOut.rut = rut * wear;
    rutOut.lip = lip * wear * 0.55;
    return rutOut;
}

const CARDINAL_DX = [1, -1, 0, 0];
const CARDINAL_DY = [0, 0, 1, -1];

/**
 * Compute one constant quantized span axis per 8-connected `TERRAIN.BRIDGE`
 * component overlapping `[xMin..xMax, yMin..yMax)`. Flood-fills across the full
 * map so chunk boundaries always select the exact same axis for every pixel.
 */
function buildBridgeComponents(tiles, width, height, xMin, yMin, xMax, yMax) {
    const compByTile = new LocalMap();

    for (let ty = yMin; ty < yMax; ty++) {
        for (let tx = xMin; tx < xMax; tx++) {
            const startIdx = ty * width + tx;
            if (tiles[startIdx] !== T_BRIDGE || compByTile.has(startIdx)) continue;

            const visited = new LocalSet([startIdx]);
            const queue = [startIdx];
            const comp = [];
            while (queue.length > 0) {
                const cur = queue.pop();
                const x = cur % width;
                const y = (cur - x) / width;
                comp.push(cur);
                for (let dy = -1; dy <= 1; dy++) {
                    const ny = y + dy;
                    if (ny < 0 || ny >= height) continue;
                    const nRow = ny * width;
                    for (let dx = -1; dx <= 1; dx++) {
                        if (dx === 0 && dy === 0) continue;
                        const nx = x + dx;
                        if (nx < 0 || nx >= width) continue;
                        const k = nRow + nx;
                        if (!visited.has(k) && tiles[k] === T_BRIDGE) {
                            visited.add(k);
                            queue.push(k);
                        }
                    }
                }
            }

            let sx = 0;
            let sy = 0;
            for (let i = 0; i < comp.length; i++) {
                const idx = comp[i];
                const x = idx % width;
                const y = (idx - x) / width;
                sx += x + 0.5;
                sy += y + 0.5;
            }
            const cx = sx / comp.length;
            const cy = sy / comp.length;

            // BFS up to 4 cardinal steps into adjacent ROAD tiles to capture approach direction
            const roadDist = new LocalMap();
            const rq = [];
            const rd = [];
            for (let i = 0; i < comp.length; i++) {
                roadDist.set(comp[i], 0);
                rq.push(comp[i]);
                rd.push(0);
            }
            let head = 0;
            while (head < rq.length) {
                const cur = rq[head];
                const d = rd[head];
                head++;
                if (d >= 4) continue;
                const x = cur % width;
                const y = (cur - x) / width;
                for (let ci = 0; ci < 4; ci++) {
                    const nx = x + CARDINAL_DX[ci];
                    const ny = y + CARDINAL_DY[ci];
                    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
                    const rk = ny * width + nx;
                    if (!roadDist.has(rk) && tiles[rk] === T_ROAD) {
                        roadDist.set(rk, d + 1);
                        rq.push(rk);
                        rd.push(d + 1);
                    }
                }
            }

            let txx = 0;
            let tyy = 0;
            let txy = 0;
            for (let i = 0; i < comp.length; i++) {
                const idx = comp[i];
                const x = idx % width;
                const y = (idx - x) / width;
                const mx = x + 0.5 - cx;
                const my = y + 0.5 - cy;
                txx += mx * mx;
                tyy += my * my;
                txy += mx * my;
                for (let ci = 0; ci < 4; ci++) {
                    const dx = CARDINAL_DX[ci];
                    const dy = CARDINAL_DY[ci];
                    const nx = x + dx;
                    const ny = y + dy;
                    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
                    if (tiles[ny * width + nx] === T_WATER) {
                        const uxW = -dy;
                        const uyW = dx;
                        txx += uxW * uxW * 2.0;
                        tyy += uyW * uyW * 2.0;
                        txy += uxW * uyW * 2.0;
                    }
                }
            }
            for (const [rk, d] of roadDist.entries()) {
                if (d === 0) continue;
                const rx = (rk % width) + 0.5 - cx;
                const ry = mFloor(rk / width) + 0.5 - cy;
                const w = 1.5 / d;
                txx += rx * rx * w;
                tyy += ry * ry * w;
                txy += rx * ry * w;
            }

            let theta = 0.5 * mAtan2(2 * txy, txx - tyy);
            theta = ((theta % M_PI) + M_PI) % M_PI;
            const qa = (mRound(theta / QUARTER_PI) % 4) * QUARTER_PI;
            const bux = mCos(qa);
            const buy = mSin(qa);
            const axis = { bux, buy, bnx: -buy, bny: bux };
            for (let i = 0; i < comp.length; i++) compByTile.set(comp[i], axis);
        }
    }
    return compByTile;
}

const DEFAULT_BRIDGE_AXIS = Object.freeze({ bux: 1, buy: 0, bnx: 0, bny: 1 });

function lookupBridgeAxis(bridgeAxisPad, padW, xPad0, yPad0, wx, wy) {
    const ix = fastFloor(wx - 0.5);
    const iy = fastFloor(wy - 0.5);
    const base = (iy - yPad0) * padW + (ix - xPad0);
    let axis = DEFAULT_BRIDGE_AXIS;
    let bestD2 = Infinity;

    let hit = bridgeAxisPad[base];
    if (hit) {
        const dx = ix + 0.5 - wx;
        const dy = iy + 0.5 - wy;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; axis = hit; }
    }
    hit = bridgeAxisPad[base + 1];
    if (hit) {
        const dx = ix + 1.5 - wx;
        const dy = iy + 0.5 - wy;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; axis = hit; }
    }
    const base1 = base + padW;
    hit = bridgeAxisPad[base1];
    if (hit) {
        const dx = ix + 0.5 - wx;
        const dy = iy + 1.5 - wy;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; axis = hit; }
    }
    hit = bridgeAxisPad[base1 + 1];
    if (hit) {
        const dx = ix + 1.5 - wx;
        const dy = iy + 1.5 - wy;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { axis = hit; }
    }
    return axis;
}

/**
 * Detect open road ends in the padded chunk window and return grouped runout anchors
 * `{ ex, ey, ox, oy, halfW }` so each open end tapers into a 3-tile dirt track.
 */
export function findOpenRoadEnds(tiles, width, height, rect, margin = ROAD_MARGIN_TILES, pitSet = new LocalSet()) {
    const x0 = mMax(0, rect.x0 - margin);
    const y0 = mMax(0, rect.y0 - margin);
    const x1 = mMin(width - 1, rect.x0 + rect.width + margin - 1);
    const y1 = mMin(height - 1, rect.y0 + rect.height + margin - 1);
    const hasPits = pitSet && pitSet.size > 0;
    const isPassableGround = (tx, ty) => {
        if (tx < 0 || ty < 0 || tx >= width || ty >= height) return false;
        if (hasPits && (pitSet.has(ty * width + tx) || pitSet.has(`${tx},${ty}`))) return false;
        const t = tiles[ty * width + tx];
        return t === T_GROUND || t === T_EARTH || t === T_SHORE || t === T_TREES;
    };

    const tips = [];
    for (let ty = y0; ty <= y1; ty++) {
        const row = ty * width;
        for (let tx = x0; tx <= x1; tx++) {
            if (tiles[row + tx] !== T_ROAD) continue;
            for (let di = 0; di < 4; di++) {
                const ox = CARDINAL_DX[di];
                const oy = CARDINAL_DY[di];
                // Must be a true forward tip: road behind, no road ahead, and at least 2 tiles of open ground ahead
                if (!isRoadOrBridgeTile(sampleTileKind(tiles, width, height, tx - ox, ty - oy))) continue;
                if (isRoadOrBridgeTile(sampleTileKind(tiles, width, height, tx + ox, ty + oy))) continue;
                if (!isPassableGround(tx + ox, ty + oy)) continue;
                // Exclude side edges of a corridor: at least one tile 2 steps back stays road
                if (!isRoadOrBridgeTile(sampleTileKind(tiles, width, height, tx - ox * 2, ty - oy * 2))) continue;
                // Exclude diagonal flanks that are still continuing forward in same direction
                if (isRoadOrBridgeTile(sampleTileKind(tiles, width, height, tx + ox - oy, ty + oy + ox))
                    || isRoadOrBridgeTile(sampleTileKind(tiles, width, height, tx + ox + oy, ty + oy - ox))) {
                    continue;
                }
                tips.push({ tx, ty, ox, oy });
            }
        }
    }

    // Group adjacent tip tiles sharing the same outward normal into one wide runout
    const used = new U8(tips.length);
    const ends = [];
    for (let i = 0; i < tips.length; i++) {
        if (used[i]) continue;
        used[i] = 1;
        const first = tips[i];
        const group = [first];
        const queue = [first];
        const ox = first.ox;
        const oy = first.oy;
        while (queue.length > 0) {
            const cur = queue.pop();
            for (let j = 0; j < tips.length; j++) {
                if (used[j]) continue;
                const cand = tips[j];
                if (cand.ox !== ox || cand.oy !== oy) continue;
                const dist = mHypot(cand.tx - cur.tx, cand.ty - cur.ty);
                if (dist <= 1.5) {
                    used[j] = 1;
                    group.push(cand);
                    queue.push(cand);
                }
            }
        }
        // Only treat compact groups (<= 4 tiles wide) as true open road ends, not long straight edges
        if (group.length > 4) continue;
        let sx = 0;
        let sy = 0;
        for (let gIdx = 0; gIdx < group.length; gIdx++) {
            const t = group[gIdx];
            sx += t.tx + 0.5 + ox * 0.5;
            sy += t.ty + 0.5 + oy * 0.5;
        }
        const ex = sx / group.length;
        const ey = sy / group.length;
        const halfW = mMax(0.55, group.length * 0.5);
        const latX = -oy;
        const latY = ox;

        // 1. Require a clean 2-deep x 3-wide open box ahead and passable ground at step=1, lat=0
        let aheadBlocked = false;
        for (let step = 1; step <= 2 && !aheadBlocked; step++) {
            for (let lat = -1; lat <= 1; lat++) {
                const ax = mFloor(ex + ox * (step - 0.5) + latX * lat);
                const ay = mFloor(ey + oy * (step - 0.5) + latY * lat);
                if (isRoadOrBridgeTile(sampleTileKind(tiles, width, height, ax, ay))) {
                    aheadBlocked = true;
                    break;
                }
            }
        }
        const g1x = mFloor(ex + ox * 0.5);
        const g1y = mFloor(ey + oy * 0.5);
        if (aheadBlocked || !isPassableGround(g1x, g1y)) continue;

        // 2. Reject side jogs/edges of perpendicular through-roads
        const hasRoadAt = (wx, wy) => isRoadOrBridgeTile(sampleTileKind(tiles, width, height, mFloor(wx), mFloor(wy)));
        const latDist = halfW + 1.0;
        const leftContinues = hasRoadAt(ex - ox * 0.5 - latX * latDist, ey - oy * 0.5 - latY * latDist)
            && hasRoadAt(ex - ox * 0.5 - latX * (latDist + 1), ey - oy * 0.5 - latY * (latDist + 1));
        const rightContinues = hasRoadAt(ex - ox * 0.5 + latX * latDist, ey - oy * 0.5 + latY * latDist)
            && hasRoadAt(ex - ox * 0.5 + latX * (latDist + 1), ey - oy * 0.5 + latY * (latDist + 1));
        const bothFlanksImmediate = hasRoadAt(ex - ox * 0.5 - latX * (halfW + 0.6), ey - oy * 0.5 - latY * (halfW + 0.6))
            && hasRoadAt(ex - ox * 0.5 + latX * (halfW + 0.6), ey - oy * 0.5 + latY * (halfW + 0.6));
        if (leftContinues || rightContinues || bothFlanksImmediate) continue;

        // 3. Require the road behind to run along (ox, oy) and continue at least 3 tiles back
        if (!hasRoadAt(ex - ox * 2.5, ey - oy * 2.5)) continue;
        const backInfo = analyzeLocalRoad(tiles, width, height, ex - ox * 1.5, ey - oy * 1.5, false);
        if (mAbs(backInfo.ux * ox + backInfo.uy * oy) < 0.68) continue;

        ends.push({
            ex,
            ey,
            ox,
            oy,
            halfW
        });
    }
    return ends;
}

/**
 * Render road surface (`groundPixels`) and bridge overlay (`bridgePixels`) for
 * chunk `rect` (`{ x0, y0, width, height }` in tiles).
 * Returns `null` when no road or bridge lies within `ROAD_MARGIN_TILES` of `rect`.
 */
export function renderRoadChunk(grid, rect, { biome = "temperate", tileSize = 48 } = {}) {
    const tiles = grid.tiles;
    const mapW = grid.width;
    const mapH = grid.height;
    const rx0 = rect.x0;
    const ry0 = rect.y0;
    const rw = rect.width;
    const rh = rect.height;
    const xMin = mMax(0, rx0 - ROAD_MARGIN_TILES);
    const yMin = mMax(0, ry0 - ROAD_MARGIN_TILES);
    const xMax = mMin(mapW, rx0 + rw + ROAD_MARGIN_TILES);
    const yMax = mMin(mapH, ry0 + rh + ROAD_MARGIN_TILES);

    let anyRoad = false;
    let anyBridge = false;
    for (let ty = yMin; ty < yMax; ty++) {
        const row = ty * mapW;
        for (let tx = xMin; tx < xMax; tx++) {
            const t = tiles[row + tx];
            if (t === T_ROAD) anyRoad = true;
            else if (t === T_BRIDGE) {
                anyRoad = true;
                anyBridge = true;
            }
        }
    }
    if (!anyRoad) return null;

    const palette = ROAD_CLIMATE_PALETTES[biome] || ROAD_CLIMATE_PALETTES.temperate;
    const pitSet = buildPitSet(grid.stripMines, mapW);
    const hasPits = pitSet.size > 0;
    const pxW = rw * tileSize;
    const pxH = rh * tileSize;
    const groundPixels = new U8C(pxW * pxH * 4);
    const bridgePixels = anyBridge ? new U8C(pxW * pxH * 4) : null;

    // Build flat padded membership masks so inner loops perform zero bounds checks or callbacks
    const xPad0 = rx0 - MASK_PAD;
    const yPad0 = ry0 - MASK_PAD;
    const padW = rw + MASK_PAD * 2;
    const padH = rh + MASK_PAD * 2;
    const rbMask = new U8(padW * padH);
    const brMask = anyBridge ? new U8(padW * padH) : null;
    for (let py = 0; py < padH; py++) {
        const ty = yPad0 + py;
        if (ty < 0 || ty >= mapH) continue;
        const mapRow = ty * mapW;
        const maskRow = py * padW;
        for (let px = 0; px < padW; px++) {
            const tx = xPad0 + px;
            if (tx < 0 || tx >= mapW) continue;
            const t = tiles[mapRow + tx];
            if (t === T_ROAD) rbMask[maskRow + px] = 1;
            else if (t === T_BRIDGE) {
                rbMask[maskRow + px] = 1;
                if (brMask) brMask[maskRow + px] = 1;
            }
        }
    }

    const bridgeComps = anyBridge ? buildBridgeComponents(tiles, mapW, mapH, xMin, yMin, xMax, yMax) : null;
    const bridgeAxisPad = anyBridge ? new Array(padW * padH) : null;
    if (anyBridge) {
        for (let py = 0; py < padH; py++) {
            const ty = yPad0 + py;
            if (ty < 0 || ty >= mapH) continue;
            const mapRow = ty * mapW;
            const padRow = py * padW;
            for (let px = 0; px < padW; px++) {
                const tx = xPad0 + px;
                if (tx < 0 || tx >= mapW) continue;
                bridgeAxisPad[padRow + px] = bridgeComps.get(mapRow + tx) || null;
            }
        }
    }

    const openEnds = findOpenRoadEnds(tiles, mapW, mapH, rect, ROAD_MARGIN_TILES, pitSet);
    const openEndCount = openEnds.length;

    // Build per-tile active bitmask (1=skip, 2=nearRoad, 4=nearEnd, 8=nearBridge)
    const tileFlags = new U8(rw * rh);
    for (let lty = 0; lty < rh; lty++) {
        const ty = ry0 + lty;
        const rowOff = lty * rw;
        for (let ltx = 0; ltx < rw; ltx++) {
            const tx = rx0 + ltx;
            const cur = sampleTileKind(tiles, mapW, mapH, tx, ty);
            if (cur === T_CLIFF || (hasPits && pitSet.has(ty * mapW + tx))) {
                tileFlags[rowOff + ltx] = 1;
                continue;
            }
            let f = 0;
            const mRowC = (ty - yPad0) * padW + (tx - xPad0);
            for (let dy = -1; dy <= 1; dy++) {
                const mRow = mRowC + dy * padW;
                for (let dx = -1; dx <= 1; dx++) {
                    if (rbMask[mRow + dx]) {
                        f |= 2;
                        if (brMask && brMask[mRow + dx]) f |= 8;
                    }
                }
            }
            if (openEndCount > 0) {
                const cx = tx + 0.5;
                const cy = ty + 0.5;
                for (let ei = 0; ei < openEndCount; ei++) {
                    const end = openEnds[ei];
                    if (mAbs(cx - end.ex) <= 4.5 && mAbs(cy - end.ey) <= 4.5) {
                        f |= 4;
                        break;
                    }
                }
            }
            tileFlags[rowOff + ltx] = f;
        }
    }

    // Precompute exact active sub-grid mask (1=needs analyzeLocalRoad, 2=needs bridge width/offset)
    // Because SUB_GRID === 4, each half-tile quadrant samples one exact 2x2 mask quad.
    const sgW = rw * SUB_GRID + 1;
    const sgH = rh * SUB_GRID + 1;
    const sgActive = new U8(sgW * sgH);
    for (let lty = 0; lty < rh; lty++) {
        const ty = ry0 + lty;
        const fRow = lty * rw;
        const syTile = lty * SUB_GRID;
        for (let ltx = 0; ltx < rw; ltx++) {
            const tf = tileFlags[fRow + ltx];
            if ((tf & 1) || !(tf & 10)) continue;
            const tx = rx0 + ltx;
            const doRoadTile = (tf & 2) !== 0 && sampleTileKind(tiles, mapW, mapH, tx, ty) !== T_WATER;
            const doBridgeTile = (tf & 8) !== 0 && bridgePixels !== null;
            if (!doRoadTile && !doBridgeTile) continue;
            const sxTile = ltx * SUB_GRID;
            for (let qY = 0; qY < 2; qY++) {
                const iy = ty + qY - 1;
                const sy0 = syTile + qY * 2;
                for (let qX = 0; qX < 2; qX++) {
                    const ix = tx + qX - 1;
                    const base = (iy - yPad0) * padW + (ix - xPad0);
                    if ((rbMask[base] | rbMask[base + 1] | rbMask[base + padW] | rbMask[base + padW + 1]) === 0) continue;
                    let bits = doRoadTile ? 1 : 0;
                    if (doBridgeTile && (brMask[base] | brMask[base + 1] | brMask[base + padW] | brMask[base + padW + 1]) !== 0) {
                        bits |= 2;
                    }
                    if (bits === 0) continue;
                    const sx0 = sxTile + qX * 2;
                    for (let dy = 0; dy <= 2; dy++) {
                        const sRow = (sy0 + dy) * sgW + sx0;
                        sgActive[sRow] |= bits;
                        sgActive[sRow + 1] |= bits;
                        sgActive[sRow + 2] |= bits;
                    }
                }
            }
        }
    }

    // Precompute coarse world-aligned sub-grid of road tangent/width info (exact across chunk seams)
    const sgData = new Array(sgW * sgH);
    const sgBridgeW = anyBridge ? new F32(sgW * sgH) : null;
    const sgBridgeOff = anyBridge ? new F32(sgW * sgH) : null;
    const baseSgX = rx0 * SUB_GRID;
    const baseSgY = ry0 * SUB_GRID;
    for (let sy = 0; sy < sgH; sy++) {
        const wy = (baseSgY + sy) * SUB_GRID_STEP;
        const sgRow = sy * sgW;
        for (let sx = 0; sx < sgW; sx++) {
            const sIdx = sgRow + sx;
            const flagsS = sgActive[sIdx];
            if (flagsS === 0) {
                sgData[sIdx] = EMPTY_SG_NODE;
                continue;
            }
            const wx = (baseSgX + sx) * SUB_GRID_STEP;
            sgData[sIdx] = (flagsS & 1) !== 0
                ? analyzeLocalRoad(tiles, mapW, mapH, wx, wy, false, rbMask, padW, xPad0, yPad0, true)
                : EMPTY_SG_NODE;
            if ((flagsS & 2) !== 0) {
                const axis = lookupBridgeAxis(bridgeAxisPad, padW, xPad0, yPad0, wx, wy);
                const baseV = sampleMask(rbMask, padW, xPad0, yPad0, wx, wy);
                const step = 0.15;
                const maxReach = 2.4;
                const edgeThresh = 0.48;
                let dLeft = 0;
                let dRight = 0;
                if (baseV >= edgeThresh) {
                    let prevD = 0;
                    let prevV = baseV;
                    dLeft = maxReach;
                    for (let d = step; d <= maxReach; d += step) {
                        const v = sampleMask(rbMask, padW, xPad0, yPad0, wx - axis.bnx * d, wy - axis.bny * d);
                        if (v < edgeThresh) {
                            const frac = (prevV - edgeThresh) / mMax(1e-5, prevV - v);
                            dLeft = prevD + clamp(frac, 0, 1) * step;
                            break;
                        }
                        prevD = d;
                        prevV = v;
                    }
                    prevD = 0;
                    prevV = baseV;
                    dRight = maxReach;
                    for (let d = step; d <= maxReach; d += step) {
                        const v = sampleMask(rbMask, padW, xPad0, yPad0, wx + axis.bnx * d, wy + axis.bny * d);
                        if (v < edgeThresh) {
                            const frac = (prevV - edgeThresh) / mMax(1e-5, prevV - v);
                            dRight = prevD + clamp(frac, 0, 1) * step;
                            break;
                        }
                        prevD = d;
                        prevV = v;
                    }
                }
                sgBridgeW[sIdx] = dLeft + dRight;
                sgBridgeOff[sIdx] = (dRight - dLeft) * 0.5;
            }
        }
    }

    // Lazily populate deferred arms only on high-anisotropy nodes sharing a 2x2 cell with a junction node
    for (let sy = 0; sy < sgH - 1; sy++) {
        const r0 = sy * sgW;
        const r1 = r0 + sgW;
        for (let sx = 0; sx < sgW - 1; sx++) {
            if (sgData[r0 + sx].junction <= 0 && sgData[r0 + sx + 1].junction <= 0
                && sgData[r1 + sx].junction <= 0 && sgData[r1 + sx + 1].junction <= 0) {
                continue;
            }
            for (let dy = 0; dy < 2; dy++) {
                const cRow = (sy + dy) * sgW;
                for (let dx = 0; dx < 2; dx++) {
                    const node = sgData[cRow + sx + dx];
                    if (node.arms === null) {
                        node.arms = computeArmsAt(
                            tiles,
                            mapW,
                            mapH,
                            (baseSgX + sx + dx) * SUB_GRID_STEP,
                            (baseSgY + sy + dy) * SUB_GRID_STEP,
                            rbMask,
                            padW,
                            xPad0,
                            yPad0
                        );
                    }
                }
            }
        }
    }

    // Precompute world-aligned NOISE_SUB=8 grid only on nodes touching active tiles (exact across chunk seams)
    const nW = rw * NOISE_SUB + 1;
    const nH = rh * NOISE_SUB + 1;
    const nSize = nW * nH;
    const nActive = new U8(nSize);
    for (let lty = 0; lty < rh; lty++) {
        const fRow = lty * rw;
        const ny0 = lty * NOISE_SUB;
        for (let ltx = 0; ltx < rw; ltx++) {
            const tf = tileFlags[fRow + ltx];
            if ((tf & 1) || !(tf & 10)) continue;
            const nx0 = ltx * NOISE_SUB;
            for (let dy = 0; dy <= NOISE_SUB; dy++) {
                const nRow = (ny0 + dy) * nW + nx0;
                for (let dx = 0; dx <= NOISE_SUB; dx++) nActive[nRow + dx] = 1;
            }
        }
    }
    const nRoadNoise = new F32(nSize);
    const nMacro = new F32(nSize);
    const nWobble = new F32(nSize);
    const nWear = new F32(nSize);
    const nBridge = anyBridge ? new F32(nSize) : null;
    const baseNx = rx0 * NOISE_SUB;
    const baseNy = ry0 * NOISE_SUB;
    for (let nsy = 0; nsy < nH; nsy++) {
        const wy = (baseNy + nsy) * NOISE_SUB_STEP;
        const nRow = nsy * nW;
        for (let nsx = 0; nsx < nW; nsx++) {
            const nIdx = nRow + nsx;
            if (!nActive[nIdx]) continue;
            const wx = (baseNx + nsx) * NOISE_SUB_STEP;
            nRoadNoise[nIdx] = (fbm2D(wx * 1.5, wy * 1.5, 41) - 0.5) * 0.15
                + (fbm2D(wx * 4.2, wy * 4.2, 73) - 0.5) * 0.07;
            nMacro[nIdx] = fbm2D(wx * 4.5, wy * 4.5, 101);
            nWobble[nIdx] = (fbm2D(wx * 1.4, wy * 1.4, 53) - 0.5) * 0.04;
            nWear[nIdx] = 0.72 + 0.28 * fbm2D(wx * 1.1, wy * 1.1, 83);
            if (nBridge) nBridge[nIdx] = (fbm2D(wx * 5.0, wy * 5.0, 313) - 0.5) * 10;
        }
    }

    // Intra-tile coordinate tables (depend strictly on plx/ply so chunk borders are bit-exact)
    const pixFrac = new F32(tileSize);
    const maskU = new Float64Array(tileSize);
    const subIdx = new U8(tileSize);
    const subFrac = new F32(tileSize);
    const noiseIdx = new U8(tileSize);
    const noiseFrac = new F32(tileSize);
    for (let p = 0; p < tileSize; p++) {
        const pf = (p + 0.5) / tileSize;
        pixFrac[p] = pf;
        const gx = pixFrac[p] - 0.5;
        const frac = gx - fastFloor(gx);
        maskU[p] = frac * frac * (3 - 2 * frac);
        const sq = pf * SUB_GRID;
        const si = mMin(SUB_GRID - 1, sq | 0);
        subIdx[p] = si;
        subFrac[p] = sq - si;
        const nq = pf * NOISE_SUB;
        const ni = mMin(NOISE_SUB - 1, nq | 0);
        noiseIdx[p] = ni;
        noiseFrac[p] = nq - ni;
    }

    const infoOut = { ux: 1, uy: 0, corridorW: 0, offset: 0, barX: 0, barY: 0, junction: 0, arms: EMPTY_ARMS };
    const interpInfo = (arr, ix, iy, u, v) => {
        const rowA = iy * sgW + ix;
        const rowC = rowA + sgW;
        const a = arr[rowA];
        const b = arr[rowA + 1];
        const c = arr[rowC];
        const d = arr[rowC + 1];
        // Align tangent signs before interpolating AND flip signed centerline offset
        // by the same sign so vertical roads near atan2's ±π/2 cut never twist into loops.
        const flipB = (a.ux * b.ux + a.uy * b.uy) < 0 ? -1 : 1;
        const flipC = (a.ux * c.ux + a.uy * c.uy) < 0 ? -1 : 1;
        const flipD = (a.ux * d.ux + a.uy * d.uy) < 0 ? -1 : 1;
        const uxTop = a.ux + (b.ux * flipB - a.ux) * u;
        const uxBot = c.ux * flipC + (d.ux * flipD - c.ux * flipC) * u;
        let ux = uxTop + (uxBot - uxTop) * v;
        const uyTop = a.uy + (b.uy * flipB - a.uy) * u;
        const uyBot = c.uy * flipC + (d.uy * flipD - c.uy * flipC) * u;
        let uy = uyTop + (uyBot - uyTop) * v;
        const len = mHypot(ux, uy) || 1;
        ux /= len;
        uy /= len;
        const cwTop = a.corridorW + (b.corridorW - a.corridorW) * u;
        const cwBot = c.corridorW + (d.corridorW - c.corridorW) * u;
        const offB = b.offset * flipB;
        const offC = c.offset * flipC;
        const offD = d.offset * flipD;
        const offTop = a.offset + (offB - a.offset) * u;
        const offBot = offC + (offD - offC) * u;
        const bxTop = a.barX + (b.barX - a.barX) * u;
        const bxBot = c.barX + (d.barX - c.barX) * u;
        const byTop = a.barY + (b.barY - a.barY) * u;
        const byBot = c.barY + (d.barY - c.barY) * u;
        const jTop = a.junction + (b.junction - a.junction) * u;
        const jBot = c.junction + (d.junction - c.junction) * u;
        // Pick nearest sub-grid node's arm anchors so junctions stay stable in world space
        const nu = u < 0.5 ? 0 : 1;
        const nv = v < 0.5 ? 0 : 1;
        infoOut.ux = ux;
        infoOut.uy = uy;
        infoOut.corridorW = cwTop + (cwBot - cwTop) * v;
        infoOut.offset = offTop + (offBot - offTop) * v;
        infoOut.barX = bxTop + (bxBot - bxTop) * v;
        infoOut.barY = byTop + (byBot - byTop) * v;
        infoOut.junction = jTop + (jBot - jTop) * v;
        infoOut.arms = arr[(iy + nv) * sgW + (ix + nu)].arms || EMPTY_ARMS;
        return infoOut;
    };

    let halfSplit = tileSize;
    for (let p = 0; p < tileSize; p++) {
        if (subIdx[p] >= 2) {
            halfSplit = p;
            break;
        }
    }

    const pSurface = palette.surface;
    const pCrown = palette.crown;
    const pRut = palette.rut;
    const pRutLip = palette.rutLip;
    const pVergeLight = palette.vergeLight;
    const pVergeBase = palette.vergeBase;
    const pVergeShade = palette.vergeShade;
    const pDitch = palette.ditch;
    const pDirtTrack = palette.dirtTrack;
    const pDirtEdge = palette.dirtEdge;
    const pBridgeDeck = palette.bridgeDeck;
    const pBridgeJoint = palette.bridgeJoint;
    const pBridgeRail = palette.bridgeRail;
    const pBridgeStone = palette.bridgeStone;
    const pBridgeShadow = palette.bridgeShadow;

    const eps = 0.14;
    let hasGround = false;
    let hasBridge = false;

    for (let lty = 0; lty < rh; lty++) {
        const ty = ry0 + lty;
        const flagRow = lty * rw;
        const sgTileY = lty * SUB_GRID;
        const nTileY = lty * NOISE_SUB;
        const lyBase = lty * tileSize;

        for (let ltx = 0; ltx < rw; ltx++) {
            const tf = tileFlags[flagRow + ltx];
            if (tf === 0 || (tf & 1)) continue;
            const tx = rx0 + ltx;
            const curTile = sampleTileKind(tiles, mapW, mapH, tx, ty);
            const notWater = curTile !== T_WATER;
            const isBridgeCur = curTile === T_BRIDGE;
            const allowShadowTile = curTile === T_WATER || curTile === T_SHORE || isBridgeCur;
            const doRoad = (tf & 2) !== 0;
            const doEnd = (tf & 4) !== 0 && notWater && !isBridgeCur;
            const doBridge = (tf & 8) !== 0 && bridgePixels !== null;
            const sgTileX = ltx * SUB_GRID;
            const nTileX = ltx * NOISE_SUB;
            const lxBase = ltx * tileSize;

            const mCenter = (ty - yPad0) * padW + (tx - xPad0);
            const qb00 = mCenter - padW - 1;
            const qb10 = mCenter - padW;
            const qb01 = mCenter - 1;
            const qb11 = mCenter;
            const q00a = rbMask[qb00], q00b = rbMask[qb00 + 1], q00c = rbMask[qb00 + padW], q00d = rbMask[qb00 + padW + 1];
            const q10a = rbMask[qb10], q10b = rbMask[qb10 + 1], q10c = rbMask[qb10 + padW], q10d = rbMask[qb10 + padW + 1];
            const q01a = rbMask[qb01], q01b = rbMask[qb01 + 1], q01c = rbMask[qb01 + padW], q01d = rbMask[qb01 + padW + 1];
            const q11a = rbMask[qb11], q11b = rbMask[qb11 + 1], q11c = rbMask[qb11 + padW], q11d = rbMask[qb11 + padW + 1];
            const qEmpty00 = doRoad && !doEnd && !doBridge && (q00a | q00b | q00c | q00d) === 0;
            const qEmpty10 = doRoad && !doEnd && !doBridge && (q10a | q10b | q10c | q10d) === 0;
            const qEmpty01 = doRoad && !doEnd && !doBridge && (q01a | q01b | q01c | q01d) === 0;
            const qEmpty11 = doRoad && !doEnd && !doBridge && (q11a | q11b | q11c | q11d) === 0;
            if (qEmpty00 && qEmpty10 && qEmpty01 && qEmpty11) continue;

            for (let ply = 0; ply < tileSize; ply++) {
                const isBotQ = ply >= halfSplit;
                const skipLeftQ = isBotQ ? qEmpty01 : qEmpty00;
                const skipRightQ = isBotQ ? qEmpty11 : qEmpty10;
                if (skipLeftQ && skipRightQ) continue;
                const plxStart = skipLeftQ ? halfSplit : 0;
                const plxEnd = skipRightQ ? halfSplit : tileSize;
                const wy = ty + pixFrac[ply];
                const mv = maskU[ply];
                const pebbleY = mFloor(wy * 22);
                let prevPebbleX = -2147483648;
                let prevPebble = 0;
                const sgIy = sgTileY + subIdx[ply];
                const sgV = subFrac[ply];
                const nIy = nTileY + noiseIdx[ply];
                const nV = noiseFrac[ply];
                const rowPx = (lyBase + ply) * pxW;

                const lA = isBotQ ? q01a : q00a;
                const lB = isBotQ ? q01b : q00b;
                const lC = isBotQ ? q01c : q00c;
                const lD = isBotQ ? q01d : q00d;
                const lAll1 = (lA & lB & lC & lD) === 1;
                const lAll0 = (lA | lB | lC | lD) === 0;

                const rA = isBotQ ? q11a : q10a;
                const rB = isBotQ ? q11b : q10b;
                const rC = isBotQ ? q11c : q10c;
                const rD = isBotQ ? q11d : q10d;
                const rAll1 = (rA & rB & rC & rD) === 1;
                const rAll0 = (rA | rB | rC | rD) === 0;

                for (let plx = plxStart; plx < plxEnd; plx++) {
                    const wx = tx + pixFrac[plx];
                    const sgIx = sgTileX + subIdx[plx];
                    const sgU = subFrac[plx];
                    const nIx = nTileX + noiseIdx[plx];
                    const nU = noiseFrac[plx];
                    const pIdx = (rowPx + lxBase + plx) * 4;

                    let m = 0;
                    let mRoad = 0;
                    let roadSampled = false;
                    if (doRoad) {
                        const isRightQ = plx >= halfSplit;
                        if (isRightQ ? rAll1 : lAll1) {
                            mRoad = 1;
                            m = 1;
                        } else if (isRightQ ? rAll0 : lAll0) {
                            mRoad = 0;
                            m = 0;
                        } else {
                            const mu = maskU[plx];
                            if (isRightQ) {
                                const top = rA + (rB - rA) * mu;
                                mRoad = top + (rC + (rD - rC) * mu - top) * mv;
                            } else {
                                const top = lA + (lB - lA) * mu;
                                mRoad = top + (lC + (lD - lC) * mu - top) * mv;
                            }
                            if (mRoad <= 0.001 || mRoad >= 0.999) {
                                m = mRoad;
                            } else {
                                m = clamp(mRoad + sampleBilin(nRoadNoise, nW, nIx, nIy, nU, nV), 0, 1);
                            }
                        }
                        roadSampled = true;
                    }

                    // 1. Roadbed, two pairs of wheel tracks, raised verge & roadside ditch (ground layer)
                    if (doRoad && notWater && m > 0.008) {
                        const macroGrain = sampleBilin(nMacro, nW, nIx, nIy, nU, nV);
                        // 2px+ pebble flecks per terrain-art-spec.md §1
                        const pebbleX = mFloor(wx * 22);
                        let pebble;
                        if (pebbleX === prevPebbleX) {
                            pebble = prevPebble;
                        } else {
                            pebble = hash2D(pebbleX, pebbleY, 199);
                            prevPebbleX = pebbleX;
                            prevPebble = pebble;
                        }

                        if (m >= 0.44) {
                            const info = interpInfo(sgData, sgIx, sgIy, sgU, sgV);
                            const fineGrain = fbm2D(wx * 14.0, wy * 14.0, 157);
                            const edgeDist = (m - 0.44) / 0.56;
                            const crown = smooth(edgeDist * 1.6);
                            let r = pSurface[0] + (pCrown[0] - pSurface[0]) * crown;
                            let g = pSurface[1] + (pCrown[1] - pSurface[1]) * crown;
                            let b = pSurface[2] + (pCrown[2] - pSurface[2]) * crown;

                            const grainDelta = (macroGrain - 0.5) * 14 + (fineGrain - 0.5) * 8 + (pebble > 0.89 ? 9 : pebble < 0.10 ? -8 : 0);
                            r += grainDelta;
                            g += grainDelta;
                            b += grainDelta * 0.90;

                            // Wheel tracks aligned along road tangent (two pairs when corridorW >= 1.65)
                            const wobble = sampleBilin(nWobble, nW, nIx, nIy, nU, nV);
                            const wear = sampleBilin(nWear, nW, nIx, nIy, nU, nV);
                            const baseHit = rutIntensityAt(info.offset, info.corridorW, wobble, wear);
                            let rut = baseHit.rut;
                            let lip = baseHit.lip;

                            const jn = info.junction;
                            const arms = info.arms;
                            const armLen = arms.length;
                            if (jn > 0.05 && armLen >= 3) {
                                const baseWeight = 1 - jn * 0.85;
                                let jRut = rut * baseWeight;
                                let jLip = lip * baseWeight;
                                const armCW = info.corridorW > 2.0 ? info.corridorW : 2.0;
                                for (let ai = 0; ai < armLen; ai++) {
                                    const arm = arms[ai];
                                    const ax = arm.ax;
                                    const ay = arm.ay;
                                    const alongArm = (wx - info.barX) * ax + (wy - info.barY) * ay;
                                    const reach = smooth((alongArm + 0.65) / 1.30);
                                    if (reach <= 0.01) continue;
                                    const sArm = -(wx - arm.cx) * ay + (wy - arm.cy) * ax;
                                    const armHit = rutIntensityAt(sArm, armCW, wobble, wear);
                                    const rCand = armHit.rut * reach * jn;
                                    if (rCand > jRut) jRut = rCand;
                                    const lCand = armHit.lip * reach * jn * 0.72;
                                    if (lCand > jLip) jLip = lCand;
                                }
                                rut = jRut;
                                lip = jLip;
                            }

                            // Keep ruts subtle near outer gravel shoulder
                            const rutFade = smooth((edgeDist + 0.08) * 3.0);
                            rut *= rutFade;
                            lip *= rutFade;

                            const lipMix = lip * 0.55;
                            r += (pRutLip[0] - r) * lipMix;
                            g += (pRutLip[1] - g) * lipMix;
                            b += (pRutLip[2] - b) * lipMix;
                            const rutMix = rut * 0.86;
                            r += (pRut[0] - r) * rutMix;
                            g += (pRut[1] - g) * rutMix;
                            b += (pRut[2] - b) * rutMix;

                            const alpha = smooth((m - 0.44) * 10);
                            blendOverPixel(groundPixels, pIdx, r, g, b, alpha);
                            hasGround = true;
                        } else {
                            // Raised verge (0.22 <= m < 0.44) and shaded roadside ditch (0.018 <= m < 0.22)
                            const speck = pebble > 0.91 ? 8 : pebble < 0.08 ? -7 : 0;
                            if (m >= 0.22) {
                                const gx = sampleMask(rbMask, padW, xPad0, yPad0, wx + eps, wy)
                                    - sampleMask(rbMask, padW, xPad0, yPad0, wx - eps, wy);
                                const gy = sampleMask(rbMask, padW, xPad0, yPad0, wx, wy + eps)
                                    - sampleMask(rbMask, padW, xPad0, yPad0, wx, wy - eps);
                                const gLen = mHypot(gx, gy) || 1;
                                // Outward normal points down the gradient of M
                                const sunDot = (-gx / gLen) * SUN_X + (-gy / gLen) * SUN_Y;
                                const t = (m - 0.22) / 0.22;
                                const bankBell = mSin(t * M_PI);
                                const shadeCol = sunDot >= 0 ? pVergeLight : pVergeShade;
                                const mix = clamp(mAbs(sunDot) * 0.62, 0, 0.62);
                                const gOff = (macroGrain - 0.5) * 12 + speck;
                                const r = pVergeBase[0] + (shadeCol[0] - pVergeBase[0]) * mix + gOff;
                                const g = pVergeBase[1] + (shadeCol[1] - pVergeBase[1]) * mix + gOff;
                                const b = pVergeBase[2] + (shadeCol[2] - pVergeBase[2]) * mix + (macroGrain - 0.5) * 10 + speck * 0.85;
                                blendOverPixel(groundPixels, pIdx, r, g, b, bankBell * 0.56);
                                hasGround = true;
                            } else if (m >= 0.018) {
                                const t = (m - 0.018) / 0.202;
                                const ditchBell = mSin(t * M_PI);
                                const r = pDitch[0] + (macroGrain - 0.5) * 9 + speck * 0.5;
                                const g = pDitch[1] + (macroGrain - 0.5) * 9 + speck * 0.5;
                                const b = pDitch[2] + (macroGrain - 0.5) * 8 + speck * 0.4;
                                blendOverPixel(groundPixels, pIdx, r, g, b, ditchBell * 0.46);
                                hasGround = true;
                            }
                        }
                    }

                    // 2. Three-tile dirt-track runout at open road ends
                    if (doEnd && m < 0.52) {
                        for (let ei = 0; ei < openEndCount; ei++) {
                            const end = openEnds[ei];
                            const rx = wx - end.ex;
                            const ry = wy - end.ey;
                            const along = rx * end.ox + ry * end.oy;
                            if (along < -0.35 || along > 3.05) continue;
                            const across = -rx * end.oy + ry * end.ox;
                            if (mAbs(across) > end.halfW + 0.35) continue;

                            const wobble = (fbm2D(wx * 2.1, wy * 2.1, 149) - 0.5) * 0.08;
                            const alongNorm = clamp(along / 3.0, 0, 1);
                            const fade = mPow(1 - alongNorm, 1.35);
                            const gravelTaper = clamp(1 - along / 1.1, 0, 1);

                            // Gravel crown fading over the first tile past the end
                            const span = mMax(0.45, end.halfW * (1 - alongNorm * 0.45));
                            const body = gravelTaper > 0 ? (1 - smooth((mAbs(across + wobble) - span * 0.55) / 0.45)) * gravelTaper * 0.72 : 0;
                            if (body > 0.01) {
                                blendOverPixel(groundPixels, pIdx, pDirtEdge[0], pDirtEdge[1], pDirtEdge[2], body * (1 - m * 0.8));
                                hasGround = true;
                            }

                            // Twin worn earth wheel ruts running 3 tiles into open ground
                            const wide = end.halfW >= 1.15;
                            let trackAlpha = 0;
                            if (wide) {
                                const innerFade = fade;
                                const outerFade = mPow(clamp(1 - along / 1.85, 0, 1), 1.3);
                                let d = mAbs((across + wobble) + 0.52);
                                if (d < 0.14) { const c = (1 - smooth(d / 0.14)) * outerFade * 0.78; if (c > trackAlpha) trackAlpha = c; }
                                d = mAbs((across + wobble) + 0.22);
                                if (d < 0.14) { const c = (1 - smooth(d / 0.14)) * innerFade * 0.78; if (c > trackAlpha) trackAlpha = c; }
                                d = mAbs((across + wobble) - 0.22);
                                if (d < 0.14) { const c = (1 - smooth(d / 0.14)) * innerFade * 0.78; if (c > trackAlpha) trackAlpha = c; }
                                d = mAbs((across + wobble) - 0.52);
                                if (d < 0.14) { const c = (1 - smooth(d / 0.14)) * outerFade * 0.78; if (c > trackAlpha) trackAlpha = c; }
                            } else {
                                let d = mAbs((across + wobble) + 0.22);
                                if (d < 0.14) { const c = (1 - smooth(d / 0.14)) * fade * 0.78; if (c > trackAlpha) trackAlpha = c; }
                                d = mAbs((across + wobble) - 0.22);
                                if (d < 0.14) { const c = (1 - smooth(d / 0.14)) * fade * 0.78; if (c > trackAlpha) trackAlpha = c; }
                            }
                            if (trackAlpha > 0.01) {
                                const grain = (fbm2D(wx * 5.0, wy * 5.0, 211) - 0.5) * 12;
                                blendOverPixel(
                                    groundPixels,
                                    pIdx,
                                    pDirtTrack[0] + grain,
                                    pDirtTrack[1] + grain,
                                    pDirtTrack[2] + grain * 0.9,
                                    trackAlpha * (1 - smooth((m - 0.42) / 0.12))
                                );
                                hasGround = true;
                            }
                        }
                    }

                    // 3. Oriented bridge deck, wheel tracks, stone abutments, parapet rails & SE water shadow
                    if (doBridge) {
                        if (!roadSampled) mRoad = sampleMask(rbMask, padW, xPad0, yPad0, wx, wy);
                        const mBridge = sampleMask(brMask, padW, xPad0, yPad0, wx, wy);

                        // SE drop shadow onto water/shore beside and under the bridge span
                        if (allowShadowTile && (mRoad < 0.34 || mBridge < 0.08)) {
                            const shBridge = sampleMask(brMask, padW, xPad0, yPad0, wx - 0.30, wy - 0.34);
                            if (shBridge >= 0.20) {
                                const shRoad = sampleMask(rbMask, padW, xPad0, yPad0, wx - 0.30, wy - 0.34);
                                if (shRoad >= 0.34) {
                                    const sa = smooth((shBridge - 0.20) / 0.25) * smooth((shRoad - 0.34) / 0.16) * 0.48;
                                    blendOverPixel(bridgePixels, pIdx, pBridgeShadow[0], pBridgeShadow[1], pBridgeShadow[2], sa);
                                    hasBridge = true;
                                }
                            }
                        }

                        // Bridge body uses continuous mRoad and per-component quantized span axis
                        if (mRoad >= 0.28 && mBridge >= 0.10) {
                            const axis = lookupBridgeAxis(bridgeAxisPad, padW, xPad0, yPad0, wx, wy);
                            const arc = wx * axis.bux + wy * axis.buy;
                            const noise = sampleBilin(nBridge, nW, nIx, nIy, nU, nV);

                            if (mRoad < 0.47) {
                                // Lateral sides: parapets along the span, masonry wing-walls at bank ends
                                if (mBridge >= 0.34 && mRoad >= 0.30) {
                                    const gx = sampleMask(rbMask, padW, xPad0, yPad0, wx + eps, wy)
                                        - sampleMask(rbMask, padW, xPad0, yPad0, wx - eps, wy);
                                    const gy = sampleMask(rbMask, padW, xPad0, yPad0, wx, wy + eps)
                                        - sampleMask(rbMask, padW, xPad0, yPad0, wx, wy - eps);
                                    const gLen = mHypot(gx, gy) || 1;
                                    const isLightSide = ((-gx / gLen) * SUN_X + (-gy / gLen) * SUN_Y) >= 0;

                                    // Raised square parapet posts every 0.75 tiles along the bridge span
                                    const postCycle = (((arc / 0.75) % 1) + 1) % 1;
                                    const isPost = postCycle < 0.20 || postCycle > 0.80;
                                    const isPostShade = postCycle > 0.72 && postCycle <= 0.80;
                                    const isOuterFace = mRoad < 0.37;
                                    const isInnerLip = mRoad >= 0.445;

                                    const col = isOuterFace
                                        ? pBridgeRail
                                        : (isLightSide ? pBridgeStone : pBridgeRail);
                                    let r = col[0] + noise * 0.4;
                                    let g = col[1] + noise * 0.4;
                                    let b = col[2] + noise * 0.4;
                                    if (isPost) {
                                        const lift = isOuterFace ? 6 : 24;
                                        r = pBridgeStone[0] + lift + noise * 0.3;
                                        g = pBridgeStone[1] + lift + noise * 0.3;
                                        b = pBridgeStone[2] + lift + noise * 0.3;
                                    } else if (isPostShade || isInnerLip) {
                                        r += (pBridgeJoint[0] - r) * 0.65;
                                        g += (pBridgeJoint[1] - g) * 0.65;
                                        b += (pBridgeJoint[2] - b) * 0.65;
                                    }
                                    const alpha = smooth((mRoad - 0.30) * 20);
                                    blendOverPixel(bridgePixels, pIdx, r, g, b, alpha);
                                    hasBridge = true;
                                } else if (mBridge < 0.34) {
                                    const stoneBlock = hash2D(mFloor(wx * 6), mFloor(wy * 6), 401);
                                    const r = pBridgeStone[0] + noise * 0.8 + (stoneBlock - 0.5) * 14;
                                    const g = pBridgeStone[1] + noise * 0.8 + (stoneBlock - 0.5) * 14;
                                    const b = pBridgeStone[2] + noise * 0.7 + (stoneBlock - 0.5) * 12;
                                    const alpha = smooth((mRoad - 0.28) / 0.07) * smooth((mBridge - 0.10) / 0.14);
                                    blendOverPixel(bridgePixels, pIdx, r, g, b, alpha);
                                    hasBridge = true;
                                }
                            } else if (mBridge >= 0.16) {
                                // Bridge carriageway deck with straight joints & continuous parallel wheel tracks
                                const fine = (fbm2D(wx * 14.0, wy * 14.0, 353) - 0.5) * 6;
                                let r = pBridgeDeck[0] + noise + fine;
                                let g = pBridgeDeck[1] + noise + fine;
                                let b = pBridgeDeck[2] + (noise + fine) * 0.90;

                                // Subtle inner parapet cast shadow along deck kerb
                                const kerbShadow = 1 - smooth((mRoad - 0.47) / 0.07);
                                if (kerbShadow > 0.01) {
                                    const kMix = kerbShadow * 0.30;
                                    r += (pBridgeJoint[0] - r) * kMix;
                                    g += (pBridgeJoint[1] - g) * kMix;
                                    b += (pBridgeJoint[2] - b) * kMix;
                                }

                                const joint = mAbs(((arc * 2.0) % 1 + 1) % 1 - 0.5);
                                if (joint > 0.45) {
                                    r += (pBridgeJoint[0] - r) * 0.38;
                                    g += (pBridgeJoint[1] - g) * 0.38;
                                    b += (pBridgeJoint[2] - b) * 0.38;
                                }

                                // Transverse bank expansion joint where road meets deck
                                if (mBridge >= 0.28 && mBridge < 0.36) {
                                    const expJ = 0.55 * mSin(((mBridge - 0.28) / 0.08) * M_PI);
                                    r += (pBridgeJoint[0] - r) * expJ;
                                    g += (pBridgeJoint[1] - g) * expJ;
                                    b += (pBridgeJoint[2] - b) * expJ;
                                }

                                const bCorridorW = sampleBilin(sgBridgeW, sgW, sgIx, sgIy, sgU, sgV);
                                const bOffset = sampleBilin(sgBridgeOff, sgW, sgIx, sgIy, sgU, sgV);
                                const wear = sampleBilin(nWear, nW, nIx, nIy, nU, nV);
                                const hit = rutIntensityAt(bOffset, bCorridorW > 2.0 ? bCorridorW : 2.0, 0, wear);
                                const lipMix = hit.lip * 0.35;
                                r += (pRutLip[0] - r) * lipMix;
                                g += (pRutLip[1] - g) * lipMix;
                                b += (pRutLip[2] - b) * lipMix;
                                const rutMix = hit.rut * 0.76;
                                r += (pRut[0] - r) * rutMix;
                                g += (pRut[1] - g) * rutMix;
                                b += (pRut[2] - b) * rutMix;

                                const alpha = smooth((mBridge - 0.16) / 0.16);
                                blendOverPixel(bridgePixels, pIdx, r, g, b, alpha);
                                hasBridge = true;
                            }
                        }
                    }
                }
            }
        }
    }

    if (!hasGround && !hasBridge) return null;
    return { hasGround, groundPixels, hasBridge, bridgePixels, width: pxW, height: pxH };
}

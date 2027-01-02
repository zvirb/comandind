/**
 * Procedural ground-painted road and bridge renderer (M30).
 *
 * Roads come from `roadGround.js` (M104). Here are their colours, and the oriented
 * bridges with parapet rails and stone abutments over water.
 *
 * Pure deterministic pixel buffer logic: zero PIXI, DOM, Math.random, or wall-clock calls.
 */

import { paintRoadGround } from "./roadGround.js";
import { shapeOfPits } from "../map/pitRecovery.js";
import { TERRAIN } from "../map/TileMap.js";

// Capture TERRAIN ids, Math methods, and built-in constructors at module scope
// so Jest's vm.Context property interceptor is never hit inside hot pixel loops.
const T_GROUND = TERRAIN.GROUND;
const T_WATER = TERRAIN.WATER;
const T_CLIFF = TERRAIN.CLIFF;
const T_ROAD = TERRAIN.ROAD;
const T_SHORE = TERRAIN.SHORE;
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
const mRound = LocalMath.round;
const mSin = LocalMath.sin;
const M_PI = LocalMath.PI;
const QUARTER_PI = M_PI / 4;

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
        crown: [159, 143, 120],
        surface: [144, 129, 108],
        rut: [104, 91, 73],
        rutLip: [171, 154, 129],
        vergeLight: [126, 126, 84],
        vergeBase: [101, 102, 68],
        vergeShade: [72, 74, 49],
        ditch: [56, 52, 39],
        dirtTrack: [126, 105, 78],
        dirtEdge: [151, 131, 102],
        bridgeDeck: [124, 109, 88],
        bridgeJoint: [82, 71, 56],
        bridgeRail: [76, 67, 56],
        bridgeStone: [148, 138, 124],
        bridgeShadow: [16, 24, 28]
    }),
    desert: Object.freeze({
        crown: [208, 181, 139],
        surface: [191, 164, 124],
        rut: [132, 109, 79],
        rutLip: [211, 185, 144],
        vergeLight: [188, 166, 126],
        vergeBase: [162, 140, 104],
        vergeShade: [118, 99, 72],
        ditch: [96, 76, 52],
        dirtTrack: [156, 124, 87],
        dirtEdge: [195, 164, 119],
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

const PIT_SET_CACHE = new WeakMap();

function buildPitSet(stripMines, width = 0) {
    if (!Array.isArray(stripMines) || stripMines.length === 0) return new LocalSet();
    const cached = PIT_SET_CACHE.get(stripMines);
    const shape = shapeOfPits(stripMines);
    if (cached && cached.width === width && cached.len === stripMines.length && cached.shape === shape) {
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
    PIT_SET_CACHE.set(stripMines, { width, len: stripMines.length, shape, set: pit });
    return pit;
}

function sampleTileKind(tiles, width, height, tx, ty) {
    if (tx < 0 || ty < 0 || tx >= width || ty >= height) return T_GROUND;
    return tiles[ty * width + tx];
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
    if (!anyRoad && !grid.startingPositions?.some(({ x, y }) => x > rx0 - 8 && x < rx0 + rw + 8 && y > ry0 - 8 && y < ry0 + rh + 8)) return null;

    const palette = ROAD_CLIMATE_PALETTES[biome] || ROAD_CLIMATE_PALETTES.temperate;
    const pitSet = buildPitSet(grid.stripMines, mapW);
    const hasPits = pitSet.size > 0;
    const pxW = rw * tileSize;
    const pxH = rh * tileSize;
    const groundPixels = paintRoadGround(grid, rect, {
        palette,
        tileSize,
        skip: (tx, ty) => {
            const t = sampleTileKind(tiles, mapW, mapH, tx, ty);
            return t === T_WATER || t === T_CLIFF || (hasPits && pitSet.has(ty * mapW + tx));
        }
    });
    if (!anyBridge) return groundPixels && { hasGround: true, groundPixels, hasBridge: false, bridgePixels: null, width: pxW, height: pxH };
    const bridgePixels = new U8C(pxW * pxH * 4);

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
            if (t === T_ROAD) {
                rbMask[maskRow + px] = 1;
                // The deck lies a little way onto the road at each bank. The water cut out for the tile of the bridge
                // reaches that far, and left a moat between the two
                if (brMask && (sampleTileKind(tiles, mapW, mapH, tx - 1, ty) === T_BRIDGE || sampleTileKind(tiles, mapW, mapH, tx + 1, ty) === T_BRIDGE
                    || sampleTileKind(tiles, mapW, mapH, tx, ty - 1) === T_BRIDGE || sampleTileKind(tiles, mapW, mapH, tx, ty + 1) === T_BRIDGE)) {
                    brMask[maskRow + px] = 1;
                }
            }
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

    // Build per-tile active bitmask (1=skip, 2=nearRoad, 8=nearBridge)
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
            const doBridgeTile = (tf & 8) !== 0 && bridgePixels !== null;
            if (!doBridgeTile) continue;
            const sxTile = ltx * SUB_GRID;
            for (let qY = 0; qY < 2; qY++) {
                const iy = ty + qY - 1;
                const sy0 = syTile + qY * 2;
                for (let qX = 0; qX < 2; qX++) {
                    const ix = tx + qX - 1;
                    const base = (iy - yPad0) * padW + (ix - xPad0);
                    if ((rbMask[base] | rbMask[base + 1] | rbMask[base + padW] | rbMask[base + padW + 1]) === 0) continue;
                    let bits = 0;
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
            if (flagsS === 0) continue;
            const wx = (baseSgX + sx) * SUB_GRID_STEP;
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

    let halfSplit = tileSize;
    for (let p = 0; p < tileSize; p++) {
        if (subIdx[p] >= 2) {
            halfSplit = p;
            break;
        }
    }

    const pRut = palette.rut;
    const pRutLip = palette.rutLip;
    const pBridgeDeck = palette.bridgeDeck;
    const pBridgeJoint = palette.bridgeJoint;
    const pBridgeRail = palette.bridgeRail;
    const pBridgeStone = palette.bridgeStone;
    const pBridgeShadow = palette.bridgeShadow;

    const eps = 0.14;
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
            const isBridgeCur = curTile === T_BRIDGE;
            const allowShadowTile = curTile === T_WATER || curTile === T_SHORE || isBridgeCur;
            const doRoad = (tf & 2) !== 0;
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
            const qEmpty00 = doRoad && !doBridge && (q00a | q00b | q00c | q00d) === 0;
            const qEmpty10 = doRoad && !doBridge && (q10a | q10b | q10c | q10d) === 0;
            const qEmpty01 = doRoad && !doBridge && (q01a | q01b | q01c | q01d) === 0;
            const qEmpty11 = doRoad && !doBridge && (q11a | q11b | q11c | q11d) === 0;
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

                    let mRoad = 0;
                    let roadSampled = false;
                    if (doRoad) {
                        const isRightQ = plx >= halfSplit;
                        if (isRightQ ? rAll1 : lAll1) {
                            mRoad = 1;
                        } else if (isRightQ ? rAll0 : lAll0) {
                            mRoad = 0;
                        } else {
                            const mu = maskU[plx];
                            if (isRightQ) {
                                const top = rA + (rB - rA) * mu;
                                mRoad = top + (rC + (rD - rC) * mu - top) * mv;
                            } else {
                                const top = lA + (lB - lA) * mu;
                                mRoad = top + (lC + (lD - lC) * mu - top) * mv;
                            }
                        }
                        roadSampled = true;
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

    if (!groundPixels && !hasBridge) return null;
    return { hasGround: groundPixels !== null, groundPixels, hasBridge, bridgePixels, width: pxW, height: pxH };
}

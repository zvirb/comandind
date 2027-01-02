/**
 * Procedural strip mine ramp, rubble shoulder, pit floor, and wall lighting
 * renderer (M59).
 *
 * Complements `n-quarry-<biome>` sprites by removing striped repetition on
 * haul ramps, extending uneven 2x-truck wheel tracks onto outer ground and
 * fanning them onto the pit floor, building irregular rubble shoulders where
 * ramps cut through pit walls, darkening ramps progressively with depth under
 * wall cast shadows, lighting sun-facing wall rims, and breaking up flat pit
 * floors with seed-fixed tracks to seams, puddles, dust patches, and loose rock.
 *
 * Pure deterministic pixel buffer logic: zero PIXI, DOM, Math.random, or wall-clock calls.
 */

import { TERRAIN } from "../map/TileMap.js";
import { planStripMineRampSteps } from "../map/stripMines.js";

// Capture TERRAIN ids, Math methods, and built-in constructors at module scope
// so Jest's vm.Context property interceptor is never hit inside hot pixel loops.
const T_WATER = TERRAIN.WATER;
const T_CLIFF = TERRAIN.CLIFF;
const T_GROUND = TERRAIN.GROUND;

const LocalMath = globalThis.Math;
const mAbs = LocalMath.abs;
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

const F32 = globalThis.Float32Array;
const U8 = globalThis.Uint8Array;
const U8C = globalThis.Uint8ClampedArray;
const LocalSet = globalThis.Set;

/** Extra tiles sampled around each chunk so outer tracks, shoulders, and wall rims match seamlessly. */
export const STRIP_MINE_MARGIN_TILES = 3;
/**
 * Dots for each tile in the picture of light, dust and tracks: half of what the ground has. At full size one chunk took
 * up to 2.6 s in the browser, so a pit stood unfinished after each jump (M109). The rock below keeps the full size.
 */
export const stripMinePaintSize = (tileSize) => Math.max(8, Math.round(tileSize / 2));

/** Sun unit vector (upper-left NW light, matching terrain-art-spec.md and RA04). */
const SUN_X = -0.7071;
const SUN_Y = -0.7071;

/**
 * Climate palettes tuned to harmonize with `n-quarry-<biome>` tone-mapped sprites
 * while keeping ramps readable and warm (no flat dark grey box floors).
 */
export const STRIP_MINE_CLIMATE_PALETTES = Object.freeze({
    temperate: Object.freeze({
        rampTop: [124, 112, 92],
        rampMid: [104, 94, 77],
        rampDeep: [54, 49, 41],
        rutDark: [58, 51, 41],
        rutLip: [138, 126, 105],
        outerTrack: [96, 82, 62],
        rubbleLight: [158, 149, 130],
        rubbleMid: [110, 102, 88],
        rubbleDark: [52, 47, 40],
        wallSun: [188, 175, 146],
        wallShadow: [16, 16, 15],
        floorDust: [96, 87, 73],
        floorRockLight: [134, 125, 109],
        floorRockDark: [36, 33, 28],
        puddleMud: [40, 35, 29],
        puddleWater: [54, 72, 82],
        puddleGlint: [152, 170, 180]
    }),
    desert: Object.freeze({
        rampTop: [172, 146, 110],
        rampMid: [148, 123, 92],
        rampDeep: [82, 66, 49],
        rutDark: [84, 65, 46],
        rutLip: [188, 162, 124],
        outerTrack: [134, 108, 76],
        rubbleLight: [204, 176, 136],
        rubbleMid: [152, 125, 92],
        rubbleDark: [74, 58, 42],
        wallSun: [224, 194, 148],
        wallShadow: [28, 22, 16],
        floorDust: [136, 111, 83],
        floorRockLight: [174, 145, 109],
        floorRockDark: [56, 43, 31],
        puddleMud: [62, 47, 34],
        puddleWater: [76, 94, 96],
        puddleGlint: [176, 186, 182]
    }),
    winter: Object.freeze({
        rampTop: [138, 146, 154],
        rampMid: [112, 120, 128],
        rampDeep: [62, 69, 76],
        rutDark: [60, 67, 75],
        rutLip: [164, 172, 180],
        outerTrack: [108, 115, 122],
        rubbleLight: [182, 190, 198],
        rubbleMid: [122, 131, 140],
        rubbleDark: [52, 59, 66],
        wallSun: [208, 216, 224],
        wallShadow: [16, 22, 29],
        floorDust: [106, 115, 124],
        floorRockLight: [152, 160, 168],
        floorRockDark: [40, 46, 54],
        puddleMud: [48, 55, 62],
        puddleWater: [72, 94, 112],
        puddleGlint: [192, 210, 224]
    })
});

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
    const sa = a > 1 ? 1 : a;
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

function hashSiteSeed(mapSeed, site) {
    let h = ((mapSeed | 0) ^ 0x811c9dc5) >>> 0;
    const id = String(site.id || "site");
    for (let i = 0; i < id.length; i++) {
        h ^= id.charCodeAt(i);
        h = mImul(h, 0x01000193) >>> 0;
    }
    h ^= (site.x | 0) * 73856093;
    h = mImul(h, 0x01000193) >>> 0;
    h ^= (site.y | 0) * 19349663;
    h = mImul(h, 0x01000193) >>> 0;
    return h >>> 0;
}

function makeDetRng(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) | 0;
        let t = mImul(s ^ (s >>> 15), 1 | s);
        t = (t + mImul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) * 2.3283064365386963e-10;
    };
}

function sampleTileKind(tiles, width, height, tx, ty) {
    if (tx < 0 || ty < 0 || tx >= width || ty >= height) return T_GROUND;
    return tiles[ty * width + tx];
}

/**
 * Depth at the corners of the tiles: as deep as the shallowest of the four tiles that meet there. The walls of
 * `n-quarry-<biome>` are drawn between such corners (`computeDualCornerMaskAt`), so light, shadow, tracks and snow
 * placed by them lie on the drawn walls and floor and never on the ground outside (M108).
 */
function cornerDepths(rawDepth, dW, dH) {
    const corners = new U8((dW + 1) * (dH + 1));
    for (let y = 1; y < dH; y++) {
        for (let x = 1; x < dW; x++) {
            const i = y * dW + x;
            corners[y * (dW + 1) + x] = mMin(mMin(rawDepth[i], rawDepth[i - 1]), mMin(rawDepth[i - dW], rawDepth[i - dW - 1]));
        }
    }
    return corners;
}

function sampleCornerDepth(corners, dW, dX0, dY0, dH, wx, wy) {
    const ix = fastFloor(wx);
    const iy = fastFloor(wy);
    const lx = ix - dX0;
    const ly = iy - dY0;
    if (lx < 0 || ly < 0 || lx >= dW || ly >= dH) return 0;
    const tx = wx - ix;
    const ty = wy - iy;
    const u = tx * tx * (3 - 2 * tx);
    const v = ty * ty * (3 - 2 * ty);
    const at = ly * (dW + 1) + lx;
    const top = corners[at] + (corners[at + 1] - corners[at]) * u;
    const below = at + dW + 1;
    return top + (corners[below] + (corners[below + 1] - corners[below]) * u - top) * v;
}

const SITE_CONTEXT_CACHE = new WeakMap();

function getCachedSiteContext(site, mapSeed) {
    const pitLen = Array.isArray(site.pitTiles) ? site.pitTiles.length : 0;
    const rampLen = Array.isArray(site.rampTiles) ? site.rampTiles.length : 0;
    const seamLen = Array.isArray(site.seamTiles) ? site.seamTiles.length : 0;
    const cached = SITE_CONTEXT_CACHE.get(site);
    if (
        cached
        && cached.shape === site.shape
        && cached.mapSeed === mapSeed
        && cached.pitLen === pitLen
        && cached.rampLen === rampLen
        && cached.seamLen === seamLen
        && cached.siteX === site.x
        && cached.siteY === site.y
        && cached.siteW === site.width
        && cached.siteH === site.height
    ) {
        return cached.ctx;
    }
    const ctx = buildSiteContext(site, mapSeed);
    SITE_CONTEXT_CACHE.set(site, {
        mapSeed,
        pitLen,
        rampLen,
        seamLen,
        shape: site.shape,
        siteX: site.x,
        siteY: site.y,
        siteW: site.width,
        siteH: site.height,
        ctx
    });
    return ctx;
}

/**
 * Compute deterministic pit-floor haul tracks, dust patches, puddles, loose rocks,
 * and ramp geometric frames for a single strip mine site (independent of chunk rect).
 */
function buildSiteContext(site, mapSeed) {
    const siteSeed = hashSiteSeed(mapSeed, site);
    const rng = makeDetRng(siteSeed);
    const dPad = STRIP_MINE_MARGIN_TILES;
    const dX0 = site.x - dPad;
    const dY0 = site.y - dPad;
    const dW = site.width + dPad * 2;
    const dH = site.height + dPad * 2;
    const rawDepth = new U8(dW * dH);
    const pitTiles = Array.isArray(site.pitTiles) ? site.pitTiles : [];
    const deepTiles = [];
    const rimCandidates = [];

    for (let i = 0; i < pitTiles.length; i++) {
        const pt = pitTiles[i];
        const lx = pt.x - dX0;
        const ly = pt.y - dY0;
        if (lx < 0 || ly < 0 || lx >= dW || ly >= dH) continue;
        const dep = pt.depth || 1;
        rawDepth[ly * dW + lx] = dep;
    }

    const { rampByKey, rampGeom } = planStripMineRampSteps(site);
    const rampMask = new U8(dW * dH);
    for (const info of rampByKey.values()) {
        const lx = info.tx - dX0;
        const ly = info.ty - dY0;
        if (lx >= 0 && ly >= 0 && lx < dW && ly < dH) {
            rampMask[ly * dW + lx] = 1;
        }
    }

    const ramps = [];
    for (let i = 0; i < rampGeom.length; i++) {
        const rg = rampGeom[i];
        const horiz = rg.direction === "east" || rg.direction === "west";
        const rampW = rg.laneCoords.length;
        const alongOrigin = horiz
            ? (rg.inX > 0 ? rg.stepCoords[0] : rg.stepCoords[0] + 1)
            : (rg.inY > 0 ? rg.stepCoords[0] : rg.stepCoords[0] + 1);
        const acrossOrigin = rg.laneCoords[0];
        const latX = horiz ? 0 : 1;
        const latY = horiz ? 1 : 0;
        const toeCenterX = horiz
            ? alongOrigin + rg.inX * rg.stepCount
            : acrossOrigin + rampW * 0.5;
        const toeCenterY = horiz
            ? acrossOrigin + rampW * 0.5
            : alongOrigin + rg.inY * rg.stepCount;
        const alongEnd = horiz ? alongOrigin + rg.inX * (rg.stepCount + 1.50) : alongOrigin + rg.inY * (rg.stepCount + 1.50);
        const alongStart = horiz ? alongOrigin - rg.inX * 1.75 : alongOrigin - rg.inY * 1.75;
        const minX = horiz ? mMin(alongStart, alongEnd) : acrossOrigin - 1.05;
        const maxX = horiz ? mMax(alongStart, alongEnd) : acrossOrigin + rampW + 1.05;
        const minY = horiz ? acrossOrigin - 1.05 : mMin(alongStart, alongEnd);
        const maxY = horiz ? acrossOrigin + rampW + 1.05 : mMax(alongStart, alongEnd);
        ramps.push({
            direction: rg.direction,
            horiz,
            inX: rg.inX,
            inY: rg.inY,
            latX,
            latY,
            alongOrigin,
            acrossOrigin,
            rampW,
            stepCount: rg.stepCount,
            toeCenterX,
            toeCenterY,
            minX,
            maxX,
            minY,
            maxY,
            salt: (siteSeed + i * 997) | 0
        });
    }

    // Collect seam centers (pockets preferred, else individual seam tiles)
    const seamTiles = Array.isArray(site.seamTiles) ? site.seamTiles : [];
    const seamSet = new LocalSet();
    for (let i = 0; i < seamTiles.length; i++) {
        seamSet.add(`${seamTiles[i].x},${seamTiles[i].y}`);
    }
    const seamTargets = [];
    if (Array.isArray(site.seamPockets) && site.seamPockets.length > 0) {
        for (let i = 0; i < site.seamPockets.length; i++) {
            const p = site.seamPockets[i];
            const pts = Array.isArray(p?.tiles) ? p.tiles : [];
            if (pts.length === 0) continue;
            let sx = 0;
            let sy = 0;
            for (let j = 0; j < pts.length; j++) {
                sx += pts[j].x + 0.5;
                sy += pts[j].y + 0.5;
            }
            seamTargets.push({ x: sx / pts.length, y: sy / pts.length });
        }
    } else if (seamTiles.length > 0) {
        for (let i = 0; i < seamTiles.length; i += 2) {
            seamTargets.push({ x: seamTiles[i].x + 0.5, y: seamTiles[i].y + 0.5 });
        }
    }

    for (let i = 0; i < pitTiles.length; i++) {
        const pt = pitTiles[i];
        const lx = pt.x - dX0;
        const ly = pt.y - dY0;
        if (lx < 1 || ly < 1 || lx >= dW - 1 || ly >= dH - 1) continue;
        const dep = pt.depth || 1;
        if (rampMask[ly * dW + lx]) continue;
        const nMin = mMin(
            rawDepth[(ly - 1) * dW + lx],
            rawDepth[(ly + 1) * dW + lx],
            rawDepth[ly * dW + (lx - 1)],
            rawDepth[ly * dW + (lx + 1)]
        );
        if (dep >= 2) {
            deepTiles.push(pt);
            if (nMin < 2) rimCandidates.push(pt);
        } else {
            rimCandidates.push(pt);
        }
    }

    // Build curved 2x-truck haul-track polylines from each ramp toe toward seam pockets
    const centerX = (Number.isFinite(site.centerX) ? site.centerX : site.x + site.width * 0.5) + 0.5;
    const centerY = (Number.isFinite(site.centerY) ? site.centerY : site.y + site.height * 0.5) + 0.5;
    const haulPaths = [];
    const segCount = 14;
    for (let ri = 0; ri < ramps.length; ri++) {
        const r = ramps[ri];
        for (let si = 0; si < seamTargets.length; si++) {
            const tgt = seamTargets[si];
            const relX = tgt.x - r.toeCenterX;
            const relY = tgt.y - r.toeCenterY;
            const latProj = relX * r.latX + relY * r.latY;
            const laneShift = latProj < 0 ? r.rampW * 0.25 : r.rampW * 0.75;
            const startX = r.horiz
                ? r.alongOrigin + r.inX * (r.stepCount - 0.15)
                : r.acrossOrigin + laneShift;
            const startY = r.horiz
                ? r.acrossOrigin + laneShift
                : r.alongOrigin + r.inY * (r.stepCount - 0.15);

            const dx = tgt.x - startX;
            const dy = tgt.y - startY;
            const dist = mHypot(dx, dy);
            if (dist < 1.1) continue;
            const stopRatio = (dist - 0.55) / dist;
            const endX = startX + dx * stopRatio;
            const endY = startY + dy * stopRatio;

            // Pull control point slightly toward pit center for a natural turning sweep
            const midX = (startX + endX) * 0.5;
            const midY = (startY + endY) * 0.5;
            const ctrlX = midX + (centerX - midX) * 0.45 + (rng() - 0.5) * 0.65;
            const ctrlY = midY + (centerY - midY) * 0.45 + (rng() - 0.5) * 0.65;

            const xs = new F32(segCount + 1);
            const ys = new F32(segCount + 1);
            let minX = Infinity;
            let minY = Infinity;
            let maxX = -Infinity;
            let maxY = -Infinity;
            for (let k = 0; k <= segCount; k++) {
                const t = k / segCount;
                const it = 1 - t;
                const px = it * it * startX + 2 * it * t * ctrlX + t * t * endX;
                const py = it * it * startY + 2 * it * t * ctrlY + t * t * endY;
                xs[k] = px;
                ys[k] = py;
                if (px < minX) minX = px;
                if (py < minY) minY = py;
                if (px > maxX) maxX = px;
                if (py > maxY) maxY = py;
            }
            haulPaths.push({
                xs,
                ys,
                segCount,
                minX: minX - 0.65,
                minY: minY - 0.65,
                maxX: maxX + 0.65,
                maxY: maxY + 0.65,
                salt: (siteSeed + ri * 313 + si * 71) | 0
            });
        }
    }

    // Lighter crushed-stone floor patches (3-5 seed-fixed ellipses)
    const dustPatches = [];
    const patchTarget = 3 + mFloor(rng() * 3);
    if (deepTiles.length > 0) {
        for (let i = 0; i < patchTarget; i++) {
            const pick = deepTiles[mFloor(rng() * deepTiles.length)];
            dustPatches.push({
                x: pick.x + 0.25 + rng() * 0.5,
                y: pick.y + 0.25 + rng() * 0.5,
                rx: 1.05 + rng() * 1.15,
                ry: 0.85 + rng() * 1.05,
                strength: 0.16 + rng() * 0.14,
                salt: (siteSeed + 401 + i * 37) | 0
            });
        }
    }

    // Helper: ensure puddles stay clear of seams and ramp interiors
    const isClearForPuddle = (px, py) => {
        for (let i = 0; i < seamTiles.length; i++) {
            const dx = seamTiles[i].x + 0.5 - px;
            const dy = seamTiles[i].y + 0.5 - py;
            if (dx * dx + dy * dy < 1.25 * 1.25) return false;
        }
        for (let i = 0; i < ramps.length; i++) {
            const r = ramps[i];
            const sAlong = r.horiz ? (px - r.alongOrigin) * r.inX : (py - r.alongOrigin) * r.inY;
            const sAcross = r.horiz ? (py - r.acrossOrigin) : (px - r.acrossOrigin);
            if (sAlong > -0.5 && sAlong < r.stepCount + 0.9 && sAcross > -0.7 && sAcross < r.rampW + 0.7) {
                return false;
            }
        }
        return true;
    };

    const puddles = [];
    const puddleGoal = 2 + mFloor(rng() * 2);
    for (let attempt = 0; attempt < 48 && puddles.length < puddleGoal && deepTiles.length > 0; attempt++) {
        const pick = deepTiles[mFloor(rng() * deepTiles.length)];
        const px = pick.x + 0.2 + rng() * 0.6;
        const py = pick.y + 0.2 + rng() * 0.6;
        if (!isClearForPuddle(px, py)) continue;
        let overlaps = false;
        for (let j = 0; j < puddles.length; j++) {
            const dx = puddles[j].x - px;
            const dy = puddles[j].y - py;
            if (dx * dx + dy * dy < 2.2 * 2.2) {
                overlaps = true;
                break;
            }
        }
        if (overlaps) continue;
        puddles.push({
            x: px,
            y: py,
            rx: 0.36 + rng() * 0.34,
            ry: 0.28 + rng() * 0.26,
            salt: (siteSeed + 709 + puddles.length * 53) | 0
        });
    }

    // Loose blasted rock clusters near inner walls and floor
    const rocks = [];
    const rockGoal = 16 + mFloor(rng() * 9);
    const rockPool = rimCandidates.length > 0 ? rimCandidates : deepTiles;
    for (let i = 0; i < rockGoal && rockPool.length > 0; i++) {
        const useDeep = i >= rockGoal - 6 && deepTiles.length > 0;
        const pool = useDeep ? deepTiles : rockPool;
        const pick = pool[mFloor(rng() * pool.length)];
        if (seamSet.has(`${pick.x},${pick.y}`)) continue;
        const rx = pick.x + 0.14 + rng() * 0.72;
        const ry = pick.y + 0.14 + rng() * 0.72;
        rocks.push({
            x: rx,
            y: ry,
            rad: 0.065 + rng() * 0.065,
            stretchX: 0.8 + rng() * 0.45,
            stretchY: 0.75 + rng() * 0.45
        });
    }

    return {
        site,
        siteSeed,
        dX0,
        dY0,
        dW,
        dH,
        rawDepth,
        corners: cornerDepths(rawDepth, dW, dH),
        rampMask,
        ramps,
        haulPaths,
        dustPatches,
        puddles,
        rocks,
        xMin: site.x - STRIP_MINE_MARGIN_TILES,
        yMin: site.y - STRIP_MINE_MARGIN_TILES,
        xMax: site.x + site.width + STRIP_MINE_MARGIN_TILES,
        yMax: site.y + site.height + STRIP_MINE_MARGIN_TILES
    };
}

/**
 * Evaluate minimum distance to any curved 2x-truck haul polyline (`±0.34` tiles wheel offset).
 */
function sampleHaulTrackRut(haulPaths, wx, wy) {
    let best = 0;
    for (let pi = 0; pi < haulPaths.length; pi++) {
        const p = haulPaths[pi];
        if (wx < p.minX || wx > p.maxX || wy < p.minY || wy > p.maxY) continue;
        const xs = p.xs;
        const ys = p.ys;
        const segCount = p.segCount;
        let minD2 = 1e9;
        let bestAlong = 0;
        for (let k = 0; k < segCount; k++) {
            const ax = xs[k];
            const ay = ys[k];
            const vx = xs[k + 1] - ax;
            const vy = ys[k + 1] - ay;
            const len2 = vx * vx + vy * vy;
            let t = len2 > 1e-6 ? ((wx - ax) * vx + (wy - ay) * vy) / len2 : 0;
            if (t < 0) t = 0;
            else if (t > 1) t = 1;
            const cx = ax + vx * t;
            const cy = ay + vy * t;
            const dx = wx - cx;
            const dy = wy - cy;
            const d2 = dx * dx + dy * dy;
            if (d2 < minD2) {
                minD2 = d2;
                bestAlong = (k + t) / segCount;
            }
        }
        if (minD2 > 0.56 * 0.56) continue;
        const dist = mSqrt(minD2);
        // True 2x-truck wheel spacing: 0.68 tiles -> wheels 0.34 tiles from centerline
        const wheelD = mAbs(dist - 0.34);
        if (wheelD >= 0.105) continue;
        const endFade = smooth(bestAlong / 0.12) * (1 - smooth((bestAlong - 0.80) / 0.20));
        const wear = clamp(0.32 + 0.82 * fbm2D(wx * 1.15, wy * 1.15, p.salt), 0.24, 1.0);
        const rut = (1 - smooth(wheelD / 0.105)) * endFade * wear;
        if (rut > best) best = rut;
    }
    return best;
}

/**
 * Render procedural strip mine ramp, rubble shoulder, wall light/shadow, and
 * pit-floor surface overlay for chunk `rect`.
 * Returns `null` when no strip mine overlaps `rect` within `STRIP_MINE_MARGIN_TILES`.
 */
export function renderStripMineChunk(grid, rect, { biome = "temperate", tileSize = 48 } = {}) {
    const mines = grid?.stripMines;
    if (!Array.isArray(mines) || mines.length === 0) return null;

    const rx0 = rect.x0;
    const ry0 = rect.y0;
    const rw = rect.width;
    const rh = rect.height;
    const rx1 = rx0 + rw;
    const ry1 = ry0 + rh;
    const pad = STRIP_MINE_MARGIN_TILES;

    const overlapping = [];
    for (let i = 0; i < mines.length; i++) {
        const s = mines[i];
        if (!s || s.filled) continue;
        if (s.x + s.width + pad <= rx0 || s.x - pad >= rx1 || s.y + s.height + pad <= ry0 || s.y - pad >= ry1) {
            continue;
        }
        overlapping.push(s);
    }
    if (overlapping.length === 0) return null;

    const mapSeed = grid.seed ?? 1;
    const contexts = overlapping.map((site) => getCachedSiteContext(site, mapSeed));
    const palette = STRIP_MINE_CLIMATE_PALETTES[biome] || STRIP_MINE_CLIMATE_PALETTES.temperate;

    const pRampTop = palette.rampTop;
    const pRampMid = palette.rampMid;
    const pRampDeep = palette.rampDeep;
    const pRutDark = palette.rutDark;
    const pRutLip = palette.rutLip;
    const pOuterTrack = palette.outerTrack;
    const pRubbleLight = palette.rubbleLight;
    const pRubbleMid = palette.rubbleMid;
    const pRubbleDark = palette.rubbleDark;
    const pWallSun = palette.wallSun;
    const pWallShadow = palette.wallShadow;
    const pFloorDust = palette.floorDust;
    const pFloorRockLight = palette.floorRockLight;
    const pFloorRockDark = palette.floorRockDark;
    const pPuddleMud = palette.puddleMud;
    const pPuddleWater = palette.puddleWater;
    const pPuddleGlint = palette.puddleGlint;

    const snowy = biome === "winter";
    const tiles = grid.tiles;
    const mapW = grid.width;
    const mapH = grid.height;
    const pxW = rw * tileSize;
    const pxH = rh * tileSize;
    const pixels = new U8C(pxW * pxH * 4);
    const pixFrac = new F32(tileSize);
    for (let p = 0; p < tileSize; p++) pixFrac[p] = (p + 0.5) / tileSize;

    const eps = 0.18;
    let hasPixels = false;

    for (let lty = 0; lty < rh; lty++) {
        const ty = ry0 + lty;
        const lyBase = lty * tileSize;
        for (let ltx = 0; ltx < rw; ltx++) {
            const tx = rx0 + ltx;
            const curTile = sampleTileKind(tiles, mapW, mapH, tx, ty);
            if (curTile === T_WATER || curTile === T_CLIFF) continue;

            // Find sites covering tile (tx, ty)
            let tileSites = null;
            for (let ci = 0; ci < contexts.length; ci++) {
                const c = contexts[ci];
                if (tx >= c.xMin && tx < c.xMax && ty >= c.yMin && ty < c.yMax) {
                    if (!tileSites) tileSites = [c];
                    else tileSites.push(c);
                }
            }
            if (!tileSites) continue;

            const lxBase = ltx * tileSize;
            const tx0 = tx;
            const tx1 = tx + 1;
            const ty0 = ty;
            const ty1 = ty + 1;

            // Pre-filter per-site bounds, depth ranges, ramps, dust, puddles, rocks, and haul paths once per tile
            const activeSites = [];
            for (let si = 0; si < tileSites.length; si++) {
                const ctx = tileSites[si];
                const dW = ctx.dW;
                const dH = ctx.dH;
                const rawDepth = ctx.rawDepth;
                const rxMin = mMax(0, tx - ctx.dX0 - 1);
                const rxMax = mMin(dW - 1, tx - ctx.dX0 + 2);
                const ryMin = mMax(0, ty - ctx.dY0 - 1);
                const ryMax = mMin(dH - 1, ty - ctx.dY0 + 2);
                let maxDepth = 0;
                for (let ry = ryMin; ry <= ryMax; ry++) {
                    const rowOff = ry * dW;
                    for (let rx = rxMin; rx <= rxMax; rx++) {
                        const dv = rawDepth[rowOff + rx];
                        if (dv > maxDepth) maxDepth = dv;
                    }
                }
                const tileRamps = [];
                for (let ri = 0; ri < ctx.ramps.length; ri++) {
                    const r = ctx.ramps[ri];
                    if (r.maxX >= tx0 && r.minX <= tx1 && r.maxY >= ty0 && r.minY <= ty1) {
                        tileRamps.push(r);
                    }
                }
                if (maxDepth === 0 && tileRamps.length === 0) continue;

                const tileDust = [];
                const tilePuddles = [];
                const tileHaulPaths = [];
                if (maxDepth >= 2) {
                    for (let di = 0; di < ctx.dustPatches.length; di++) {
                        const dp = ctx.dustPatches[di];
                        const bx = dp.rx * 1.25;
                        const by = dp.ry * 1.25;
                        if (dp.x + bx >= tx0 && dp.x - bx <= tx1 && dp.y + by >= ty0 && dp.y - by <= ty1) {
                            tileDust.push(dp);
                        }
                    }
                    for (let pi = 0; pi < ctx.puddles.length; pi++) {
                        const pd = ctx.puddles[pi];
                        const bx = pd.rx * 1.75;
                        const by = pd.ry * 1.75;
                        if (pd.x + bx >= tx0 && pd.x - bx <= tx1 && pd.y + by >= ty0 && pd.y - by <= ty1) {
                            tilePuddles.push(pd);
                        }
                    }
                    for (let hi = 0; hi < ctx.haulPaths.length; hi++) {
                        const hp = ctx.haulPaths[hi];
                        if (hp.maxX >= tx0 && hp.minX <= tx1 && hp.maxY >= ty0 && hp.minY <= ty1) {
                            tileHaulPaths.push(hp);
                        }
                    }
                }
                const tileRocks = [];
                if (maxDepth >= 1) {
                    for (let ri = 0; ri < ctx.rocks.length; ri++) {
                        const rk = ctx.rocks[ri];
                        const bx = rk.rad * rk.stretchX * 1.5;
                        const by = rk.rad * rk.stretchY * 1.5;
                        if (rk.x + bx >= tx0 && rk.x - bx <= tx1 && rk.y + by >= ty0 && rk.y - by <= ty1) {
                            tileRocks.push(rk);
                        }
                    }
                }
                activeSites.push({ ctx, maxDepth, tileRamps, tileDust, tilePuddles, tileHaulPaths, tileRocks });
            }
            if (activeSites.length === 0) continue;

            for (let ply = 0; ply < tileSize; ply++) {
                const wy = ty + pixFrac[ply];
                const rowPx = (lyBase + ply) * pxW;

                for (let plx = 0; plx < tileSize; plx++) {
                    const wx = tx + pixFrac[plx];
                    const pIdx = (rowPx + lxBase + plx) * 4;

                    for (let si = 0; si < activeSites.length; si++) {
                        const entry = activeSites[si];
                        const ctx = entry.ctx;
                        const d = entry.maxDepth > 0
                            ? sampleCornerDepth(ctx.corners, ctx.dW, ctx.dX0, ctx.dY0, ctx.dH, wx, wy)
                            : 0;
                        let noiseReady = false;
                        let grain = 0;
                        let fine = 0;
                        let pebble = 0;
                        const ensureNoise = () => {
                            if (noiseReady) return;
                            grain = (fbm2D(wx * 5.2, wy * 5.2, ctx.siteSeed + 13) - 0.5);
                            fine = (valueNoise2D(wx * 14.0, wy * 14.0, ctx.siteSeed + 29) - 0.5);
                            pebble = hash2D(mFloor(wx * 22), mFloor(wy * 22), ctx.siteSeed + 71);
                            noiseReady = true;
                        };

                        // Pre-check whether pixel falls inside any ramp carriageway (to suppress flat wall tint across ramp)
                        const ramps = entry.tileRamps;
                        let inRampBody = false;
                        for (let ri = 0; ri < ramps.length; ri++) {
                            const r = ramps[ri];
                            const sAlong = r.horiz ? (wx - r.alongOrigin) * r.inX : (wy - r.alongOrigin) * r.inY;
                            const sAcross = r.horiz ? (wy - r.acrossOrigin) : (wx - r.acrossOrigin);
                            const distFlank = mMin(sAcross, r.rampW - sAcross);
                            if (sAlong >= 0.05 && sAlong <= r.stepCount - 0.05 && distFlank >= 0.36) {
                                inRampBody = true;
                                break;
                            }
                        }

                        // 1. Sun-lit pit wall edges & NW-shaded wall faces / foot shadows (M59 Do #5)
                        if (d > 0.06 && d < 1.96 && !inRampBody) {
                            const gx = sampleCornerDepth(ctx.corners, ctx.dW, ctx.dX0, ctx.dY0, ctx.dH, wx + eps, wy)
                                - sampleCornerDepth(ctx.corners, ctx.dW, ctx.dX0, ctx.dY0, ctx.dH, wx - eps, wy);
                            const gy = sampleCornerDepth(ctx.corners, ctx.dW, ctx.dX0, ctx.dY0, ctx.dH, wx, wy + eps)
                                - sampleCornerDepth(ctx.corners, ctx.dW, ctx.dX0, ctx.dY0, ctx.dH, wx, wy - eps);
                            const gLen = mHypot(gx, gy);
                            if (gLen > 0.08) {
                                const sunDot = (gx * SUN_X + gy * SUN_Y) / gLen;
                                const faceBand = (d < 1.0 ? mSin(clamp(d, 0, 1) * M_PI) : mSin(clamp(d - 1.0, 0, 1) * M_PI));
                                const rockMod = 0.72 + 0.48 * fbm2D(wx * 3.8, wy * 3.8, ctx.siteSeed + 109);
                                if (sunDot > 0.08) {
                                    // South & East walls face directly into NW sun
                                    const litA = sunDot * (0.28 * faceBand + (d < 0.35 || (d > 1.0 && d < 1.32) ? 0.16 : 0)) * rockMod;
                                    blendOverPixel(pixels, pIdx, pWallSun[0], pWallSun[1], pWallSun[2], clamp(litA, 0, 0.38));
                                    hasPixels = true;
                                } else if (sunDot < -0.08) {
                                    // North & West walls: crisp sunlit lip crest + shaded face & toe
                                    if ((d >= 0.06 && d <= 0.28) || (d >= 1.02 && d <= 1.24)) {
                                        const crestT = d < 0.5 ? (d - 0.06) / 0.22 : (d - 1.02) / 0.22;
                                        blendOverPixel(pixels, pIdx, pWallSun[0], pWallSun[1], pWallSun[2], mSin(crestT * M_PI) * 0.18 * (-sunDot));
                                        hasPixels = true;
                                    } else {
                                        const shA = (-sunDot) * 0.28 * faceBand * rockMod;
                                        blendOverPixel(pixels, pIdx, pWallShadow[0], pWallShadow[1], pWallShadow[2], clamp(shA, 0, 0.34));
                                        hasPixels = true;
                                    }
                                }
                            }
                        }

                        // Floors stay readable: a thin veil of dust that lifts them out of the dark (M108)
                        if (d > 1.3 && !inRampBody) {
                            ensureNoise();
                            const veil = smooth((d - 1.3) / 0.6) * (0.2 + grain * 0.14);
                            blendOverPixel(pixels, pIdx, pFloorDust[0], pFloorDust[1], pFloorDust[2], clamp(veil, 0, 0.3));
                            hasPixels = true;
                        }

                        // Snow that the wind leaves on the floor and at the foot of the walls in the shade
                        if (snowy && d > 0.72 && !inRampBody) {
                            const level = d > 1 ? d - 1 : d;
                            const foot = level > 0.7 && level < 0.999 ? mSin(((level - 0.7) / 0.3) * M_PI) : 0;
                            const drift = fbm2D(wx * 0.9, wy * 1.1, ctx.siteSeed + 211) + (fbm2D(wx * 4.2, wy * 4.2, ctx.siteSeed + 223) - 0.5) * 0.3;
                            const lies = smooth((drift + foot * 0.16 - 0.6) / 0.14) * (d >= 1.9 || d <= 1 ? 1 : foot);
                            if (lies > 0.02) {
                                blendOverPixel(pixels, pIdx, 196, 207, 219, lies * 0.5);
                                hasPixels = true;
                            }
                        }

                        // 2. Varied pit floor: lighter dust patches, tracks to seams, puddles & loose rock (M59 Do #5)
                        if (d >= 1.55 && !inRampBody) {
                            const floorFade = smooth((d - 1.55) / 0.32);

                            // Lighter dusty/crushed-stone floor areas
                            const dustPatches = entry.tileDust;
                            for (let di = 0; di < dustPatches.length; di++) {
                                const dp = dustPatches[di];
                                const dx = (wx - dp.x) / dp.rx;
                                const dy = (wy - dp.y) / dp.ry;
                                const r2 = dx * dx + dy * dy;
                                if (r2 > 1.35) continue;
                                const n = (fbm2D(wx * 2.3, wy * 2.3, dp.salt) - 0.5) * 0.42;
                                const m = 1 - smooth((mSqrt(r2) + n - 0.35) / 0.72);
                                if (m > 0.01) {
                                    ensureNoise();
                                    blendOverPixel(
                                        pixels, pIdx,
                                        pFloorDust[0] + grain * 18,
                                        pFloorDust[1] + grain * 16,
                                        pFloorDust[2] + grain * 14,
                                        m * dp.strength * floorFade
                                    );
                                    hasPixels = true;
                                }
                            }

                            // Curved 2x-truck haul tracks connecting ramp toes to ore seams
                            if (entry.tileHaulPaths.length > 0) {
                                const hRut = sampleHaulTrackRut(entry.tileHaulPaths, wx, wy);
                                if (hRut > 0.02) {
                                    ensureNoise();
                                    blendOverPixel(
                                        pixels, pIdx,
                                        pFloorDust[0] * 0.92 + grain * 12,
                                        pFloorDust[1] * 0.92 + grain * 12,
                                        pFloorDust[2] * 0.90 + grain * 10,
                                        hRut * 0.34 * floorFade
                                    );
                                    blendOverPixel(
                                        pixels, pIdx,
                                        pRutDark[0] + grain * 8,
                                        pRutDark[1] + grain * 8,
                                        pRutDark[2] + grain * 8,
                                        hRut * 0.38 * floorFade
                                    );
                                    hasPixels = true;
                                }
                            }

                            // Seed-fixed puddles with soft damp mud collar, deep slate-blue water & gentle NW glint
                            const puddles = entry.tilePuddles;
                            for (let pi = 0; pi < puddles.length; pi++) {
                                const pd = puddles[pi];
                                const dx = (wx - pd.x) / pd.rx;
                                const dy = (wy - pd.y) / pd.ry;
                                const r2 = dx * dx + dy * dy;
                                if (r2 > 2.8) continue;
                                const edgeN = (fbm2D(wx * 2.8, wy * 2.8, pd.salt) - 0.5) * 0.56
                                    + (valueNoise2D(wx * 6.5, wy * 6.5, pd.salt + 17) - 0.5) * 0.22;
                                const rd = mSqrt(r2) + edgeN;
                                if (rd < 1.38) {
                                    const mudA = (1 - smooth((rd - 0.55) / 0.83)) * 0.44 * floorFade;
                                    blendOverPixel(pixels, pIdx, pPuddleMud[0], pPuddleMud[1], pPuddleMud[2], mudA);
                                    hasPixels = true;
                                }
                                if (rd < 0.86) {
                                    const wA = (1 - smooth((rd - 0.42) / 0.44)) * 0.48 * floorFade;
                                    const wr = pPuddleMud[0] * 0.42 + pPuddleWater[0] * 0.58;
                                    const wg = pPuddleMud[1] * 0.42 + pPuddleWater[1] * 0.58;
                                    const wb = pPuddleMud[2] * 0.42 + pPuddleWater[2] * 0.58;
                                    blendOverPixel(pixels, pIdx, wr, wg, wb, wA);
                                    const glintDot = dx * SUN_X + dy * SUN_Y;
                                    if (glintDot > 0.18 && rd > 0.28 && rd < 0.78) {
                                        const gA = (1 - smooth(mAbs(rd - 0.56) / 0.24)) * clamp((glintDot - 0.18) * 1.4, 0, 1) * 0.22 * floorFade;
                                        blendOverPixel(pixels, pIdx, pPuddleGlint[0], pPuddleGlint[1], pPuddleGlint[2], gA);
                                    }
                                    hasPixels = true;
                                }
                            }
                        }

                        // Loose rock chips along wall toes and floor (3-6 px)
                        if (d >= 0.85 && !inRampBody) {
                            const rocks = entry.tileRocks;
                            for (let ri = 0; ri < rocks.length; ri++) {
                                const rk = rocks[ri];
                                const dx = (wx - rk.x) / (rk.rad * rk.stretchX);
                                const dy = (wy - rk.y) / (rk.rad * rk.stretchY);
                                const d2 = dx * dx + dy * dy;
                                if (d2 > 2.0) continue;
                                if (d2 > 1.0 && dx > -0.15 && dy > -0.15) {
                                    // SE drop shadow
                                    const sh = (1 - smooth((mSqrt(d2) - 0.95) / 0.46)) * 0.35;
                                    blendOverPixel(pixels, pIdx, pWallShadow[0], pWallShadow[1], pWallShadow[2], sh);
                                    hasPixels = true;
                                } else if (d2 <= 1.0) {
                                    const lit = clamp(0.5 + (dx * SUN_X + dy * SUN_Y) * 0.55, 0, 1);
                                    const rr = pFloorRockDark[0] + (pFloorRockLight[0] - pFloorRockDark[0]) * lit;
                                    const rg = pFloorRockDark[1] + (pFloorRockLight[1] - pFloorRockDark[1]) * lit;
                                    const rb = pFloorRockDark[2] + (pFloorRockLight[2] - pFloorRockDark[2]) * lit;
                                    blendOverPixel(pixels, pIdx, rr, rg, rb, 0.86);
                                    hasPixels = true;
                                }
                            }
                        }

                        // 3. Ramps: outer ground track runout, uneven 2x-truck wear, depth darkening,
                        //    sun-side wall cast shadow, inner floor fan & rubble shoulders (M59 Do #2, #3, #4)
                        for (let ri = 0; ri < ramps.length; ri++) {
                            const r = ramps[ri];
                            const sAlong = r.horiz ? (wx - r.alongOrigin) * r.inX : (wy - r.alongOrigin) * r.inY;
                            if (sAlong < -1.75 || sAlong > r.stepCount + 1.50) continue;
                            const sAcross = r.horiz ? (wy - r.acrossOrigin) : (wx - r.acrossOrigin);
                            if (sAcross < -1.05 || sAcross > r.rampW + 1.05) continue;
                            ensureNoise();

                            const laneHalf = r.rampW * 0.5;
                            const cOff = sAcross - laneHalf;
                            const laneL = r.rampW * 0.25;
                            const laneR = r.rampW * 0.75;
                            const distFlank = mMin(sAcross, r.rampW - sAcross);

                            // Wobble & uneven per-tile rut wear (eliminates repeating uniform stripes!)
                            const wobble = (fbm2D(wx * 1.35, wy * 1.35, r.salt + 41) - 0.5) * 0.065;
                            const wear = clamp(0.26 + 0.94 * fbm2D(wx * 0.78, wy * 0.78, r.salt + 59), 0.20, 1.0);
                            const wearBreak = 0.65 + 0.35 * fbm2D(wx * 3.1, wy * 3.1, r.salt + 97);
                            const dWheelL = mAbs(mAbs((sAcross + wobble) - laneL) - 0.34);
                            const dWheelR = mAbs(mAbs((sAcross + wobble) - laneR) - 0.34);
                            const dWheel = mMin(dWheelL, dWheelR);
                            const rut = dWheel < 0.115 ? (1 - smooth(dWheel / 0.115)) * wear * wearBreak : 0;
                            const lipD = mAbs(dWheel - 0.125);
                            const lip = lipD < 0.075 ? (1 - smooth(lipD / 0.075)) * wear * 0.55 : 0;

                            // 3a. Outer ground track runout (-1.75 <= sAlong < 0.45)
                            if (sAlong < 0.45 && sAcross > 0.1 && sAcross < r.rampW - 0.1) {
                                const runFade = smooth((sAlong + 1.65) / 1.65);
                                const dustFade = smooth((sAlong + 0.85) / 1.15);
                                const laneBodyL = 1 - smooth((mAbs(sAcross - laneL) - 0.42) / 0.45);
                                const laneBodyR = 1 - smooth((mAbs(sAcross - laneR) - 0.42) / 0.45);
                                const bodyMask = mMax(laneBodyL, laneBodyR);
                                if (bodyMask > 0.01 && dustFade > 0.01) {
                                    const backFade = sAlong > 0 ? (1 - smooth(sAlong / 0.45)) : 1;
                                    blendOverPixel(
                                        pixels, pIdx,
                                        pOuterTrack[0] + grain * 18,
                                        pOuterTrack[1] + grain * 16,
                                        pOuterTrack[2] + grain * 12,
                                        bodyMask * dustFade * backFade * 0.40
                                    );
                                    hasPixels = true;
                                }
                                if (rut > 0.01 && runFade > 0.01) {
                                    const backFade = sAlong > 0.05 ? (1 - smooth((sAlong - 0.05) / 0.40)) : 1;
                                    blendOverPixel(
                                        pixels, pIdx,
                                        pRutDark[0] + grain * 10,
                                        pRutDark[1] + grain * 10,
                                        pRutDark[2] + grain * 8,
                                        rut * runFade * backFade * 0.60
                                    );
                                    hasPixels = true;
                                }
                            }

                            // 3b. Ramp carriageway surface, depth darkening, wall shadow & inner floor fan
                            if (sAlong >= -0.05 && sAlong <= r.stepCount + 1.45) {
                                const isFan = sAlong > r.stepCount - 0.45;
                                const fanT = isFan ? smooth((sAlong - (r.stepCount - 0.45)) / 1.85) : 0;
                                const flare = fanT * 0.72;
                                const normA = cOff / mMax(0.5, laneHalf + flare);
                                const edgeN = (fbm2D(wx * 2.6, wy * 2.6, r.salt + 173) - 0.5) * 0.28;
                                const toeMax = r.stepCount + 1.38 * (1 - 0.36 * normA * normA) + edgeN;

                                if (sAlong <= toeMax && mAbs(cOff) <= laneHalf + flare + 0.14) {
                                    const depthNorm = clamp(sAlong / mMax(1, r.stepCount), 0, 1);
                                    const outerStart = smooth((sAlong + 0.05) / 0.58);
                                    const cornerMask = mMax(
                                        1 - smooth((mAbs(sAcross - laneL) - 0.46) / 0.42),
                                        1 - smooth((mAbs(sAcross - laneR) - 0.46) / 0.42)
                                    );
                                    const mouthAlpha = sAlong < 0.75
                                        ? mMax(smooth((sAlong - 0.18) / 0.57), outerStart * cornerMask)
                                        : 1;
                                    const fanAlpha = isFan ? (1 - smooth((sAlong - (toeMax - 0.65)) / 0.65)) : 1;
                                    const sideAlpha = smooth((laneHalf + flare + 0.10 - mAbs(cOff)) / 0.28);
                                    const deckAlpha = mouthAlpha * fanAlpha * sideAlpha;

                                    if (deckAlpha > 0.01 && (!isFan || d >= 1.15 || sAlong <= r.stepCount)) {
                                        // Base gravel grading smoothly from rampTop -> rampMid -> rampDeep
                                        let rr;
                                        let rg;
                                        let rb;
                                        if (depthNorm <= 0.55) {
                                            const gt = depthNorm / 0.55;
                                            rr = pRampTop[0] + (pRampMid[0] - pRampTop[0]) * gt;
                                            rg = pRampTop[1] + (pRampMid[1] - pRampTop[1]) * gt;
                                            rb = pRampTop[2] + (pRampMid[2] - pRampTop[2]) * gt;
                                        } else {
                                            const gt = (depthNorm - 0.55) / 0.45;
                                            rr = pRampMid[0] + (pRampDeep[0] - pRampMid[0]) * gt;
                                            rg = pRampMid[1] + (pRampDeep[1] - pRampMid[1]) * gt;
                                            rb = pRampMid[2] + (pRampDeep[2] - pRampMid[2]) * gt;
                                        }
                                        const gDelta = grain * 20 + fine * 10 + (pebble > 0.89 ? 9 : pebble < 0.10 ? -8 : 0);
                                        rr += gDelta;
                                        rg += gDelta;
                                        rb += gDelta * 0.88;

                                        // Lip highlights & uneven 2x-truck compacted ruts
                                        const lipMix = lip * 0.48;
                                        rr += (pRutLip[0] - rr) * lipMix;
                                        rg += (pRutLip[1] - rg) * lipMix;
                                        rb += (pRutLip[2] - rb) * lipMix;
                                        const rutMix = rut * 0.72;
                                        rr += (pRutDark[0] - rr) * rutMix;
                                        rg += (pRutDark[1] - rg) * rutMix;
                                        rb += (pRutDark[2] - rb) * rutMix;

                                        // Progressive depth darkening matching adjacent pit walls (M59 Do #4)
                                        const darkMix = 0.44 * mPow(depthNorm, 0.90);
                                        rr += (pRampDeep[0] - rr) * darkMix;
                                        rg += (pRampDeep[1] - rg) * darkMix;
                                        rb += (pRampDeep[2] - rb) * darkMix;

                                        // Soft cast shadow from the sun-side cut wall (west on N/S, north on E/W)
                                        const wallReach = 0.35 + 1.05 * mSin(mMin(1, depthNorm * 1.15) * M_PI * 0.85);
                                        if (sAcross >= 0 && sAcross < wallReach && depthNorm > 0.04) {
                                            const shEdge = 1 - smooth(sAcross / wallReach);
                                            const shA = shEdge * 0.38 * smooth(depthNorm / 0.25);
                                            rr += (pWallShadow[0] - rr) * shA;
                                            rg += (pWallShadow[1] - rg) * shA;
                                            rb += (pWallShadow[2] - rb) * shA;
                                        }

                                        blendOverPixel(pixels, pIdx, rr, rg, rb, deckAlpha * (isFan ? 0.72 : 0.78));
                                        hasPixels = true;
                                    }
                                }
                            }

                            // 3c. Smooth organic rubble / scree shoulders joining walls into both ramp flanks (M59 Do #3)
                            if (sAlong >= 0.18 && sAlong <= r.stepCount + 0.18 && distFlank >= -0.84 && distFlank <= 0.56) {
                                const alongEnv = smooth((sAlong - 0.18) / 0.65) * (1 - smooth((sAlong - (r.stepCount - 0.55)) / 0.72));
                                const wallEnv = 0.28 + 0.72 * smooth((d - 0.04) / 0.36) * (1 - smooth((d - 1.72) / 0.38));
                                const jag = (fbm2D(wx * 2.1, wy * 2.1, r.salt + 131) - 0.5) * 0.48
                                    + (valueNoise2D(wx * 5.2, wy * 5.2, r.salt + 157) - 0.5) * 0.18;
                                const outerLim = -0.68 + jag;
                                const innerLim = 0.46 + jag * 0.52;
                                if (distFlank >= outerLim && distFlank <= innerLim && alongEnv > 0.01) {
                                    const span = mMax(0.28, innerLim - outerLim);
                                    const normS = (distFlank - outerLim) / span;
                                    const bell = mSin(normS * M_PI);
                                    const shAlpha = bell * alongEnv * wallEnv * 0.86;
                                    if (shAlpha > 0.02) {
                                        // Smooth multi-octave broken scree texture + subtle directional facet noise (zero grid blocks!)
                                        const screeA = fbm2D(wx * 4.4, wy * 4.4, r.salt + 211);
                                        const screeB = valueNoise2D(wx * 11.5, wy * 11.5, r.salt + 257);
                                        const screeC = valueNoise2D(wx * 18.0 + 3.1, wy * 18.0 - 2.4, r.salt + 293);
                                        const isSunFlank = sAcross < r.rampW * 0.5;
                                        const depthShade = 1 - 0.36 * clamp(sAlong / mMax(1, r.stepCount), 0, 1);
                                        const shadeBias = (isSunFlank ? 0.30 : 0.68) * depthShade;
                                        const stoneRidge = (screeB > 0.68 ? 0.24 : screeB < 0.30 ? -0.22 : 0) + (screeC - 0.5) * 0.20;
                                        const litT = clamp(shadeBias + (screeA - 0.5) * 0.55 + stoneRidge + grain * 0.25, 0, 1);
                                        let sr;
                                        let sg;
                                        let sb;
                                        if (litT < 0.5) {
                                            const t = litT * 2;
                                            sr = pRubbleDark[0] + (pRubbleMid[0] - pRubbleDark[0]) * t;
                                            sg = pRubbleDark[1] + (pRubbleMid[1] - pRubbleDark[1]) * t;
                                            sb = pRubbleDark[2] + (pRubbleMid[2] - pRubbleDark[2]) * t;
                                        } else {
                                            const t = (litT - 0.5) * 2;
                                            sr = pRubbleMid[0] + (pRubbleLight[0] - pRubbleMid[0]) * t;
                                            sg = pRubbleMid[1] + (pRubbleLight[1] - pRubbleMid[1]) * t;
                                            sb = pRubbleMid[2] + (pRubbleLight[2] - pRubbleMid[2]) * t;
                                        }
                                        // Slight shadow darkening near lower toe where scree spills into deep pit
                                        const screeShadow = clamp(d - 1.1, 0, 0.8) * 0.25;
                                        sr += (pRubbleDark[0] - sr) * screeShadow;
                                        sg += (pRubbleDark[1] - sg) * screeShadow;
                                        sb += (pRubbleDark[2] - sb) * screeShadow;
                                        blendOverPixel(pixels, pIdx, sr, sg, sb, shAlpha);
                                        hasPixels = true;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (!hasPixels) return null;
    return { pixels, width: pxW, height: pxH };
}

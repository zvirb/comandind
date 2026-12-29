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

function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

function smooth(t) {
    const e = clamp(t, 0, 1);
    return e * e * (3 - 2 * e);
}

function hash2D(x, y, salt = 0) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(salt | 0, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(wx, wy, salt = 0) {
    const ix = Math.floor(wx);
    const iy = Math.floor(wy);
    const fx = smooth(wx - ix);
    const fy = smooth(wy - iy);
    const a = hash2D(ix, iy, salt);
    const b = hash2D(ix + 1, iy, salt);
    const c = hash2D(ix, iy + 1, salt);
    const d = hash2D(ix + 1, iy + 1, salt);
    return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
}

function fbm2D(wx, wy, salt = 17) {
    return valueNoise2D(wx, wy, salt) * 0.65
        + valueNoise2D(wx * 2.13 + 7.1, wy * 2.13 - 3.7, salt + 31) * 0.35;
}

function blendOverPixel(buf, idx, r, g, b, a) {
    if (a <= 0.002) return;
    const sa = clamp(a, 0, 1);
    const da = buf[idx + 3] / 255;
    const outA = sa + da * (1 - sa);
    if (outA <= 0) return;
    const inv = 1 / outA;
    buf[idx] = Math.round((r * sa + buf[idx] * da * (1 - sa)) * inv);
    buf[idx + 1] = Math.round((g * sa + buf[idx + 1] * da * (1 - sa)) * inv);
    buf[idx + 2] = Math.round((b * sa + buf[idx + 2] * da * (1 - sa)) * inv);
    buf[idx + 3] = Math.round(outA * 255);
}

function buildPitSet(stripMines) {
    const pit = new Set();
    if (!Array.isArray(stripMines)) return pit;
    for (const site of stripMines) {
        for (const pt of site.pitTiles || []) pit.add(`${pt.x},${pt.y}`);
    }
    return pit;
}

function sampleTileKind(tiles, width, height, tx, ty) {
    if (tx < 0 || ty < 0 || tx >= width || ty >= height) return TERRAIN.GROUND;
    return tiles[ty * width + tx];
}

function isRoadOrBridgeTile(t) {
    return t === TERRAIN.ROAD || t === TERRAIN.BRIDGE;
}

function sampleMembership(tiles, width, height, wx, wy, predicate) {
    const gx = wx - 0.5;
    const gy = wy - 0.5;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const u = smooth(gx - ix);
    const v = smooth(gy - iy);
    const a = predicate(sampleTileKind(tiles, width, height, ix, iy)) ? 1 : 0;
    const b = predicate(sampleTileKind(tiles, width, height, ix + 1, iy)) ? 1 : 0;
    const c = predicate(sampleTileKind(tiles, width, height, ix, iy + 1)) ? 1 : 0;
    const d = predicate(sampleTileKind(tiles, width, height, ix + 1, iy + 1)) ? 1 : 0;
    const top = a + (b - a) * u;
    const bot = c + (d - c) * u;
    return top + (bot - top) * v;
}

function sampleRoadNoise(wx, wy) {
    return (fbm2D(wx * 1.5, wy * 1.5, 41) - 0.5) * 0.15
        + (fbm2D(wx * 4.2, wy * 4.2, 73) - 0.5) * 0.07;
}

function sampleRoadField(tiles, width, height, wx, wy) {
    const base = sampleMembership(tiles, width, height, wx, wy, isRoadOrBridgeTile);
    if (base <= 0.001 || base >= 0.999) return base;
    return clamp(base + sampleRoadNoise(wx, wy), 0, 1);
}

/**
 * Compute dominant local road tangent `(ux, uy)`, centroid `(barX, barY)`,
 * sub-step interpolated corridor width/offset, and world-space junction arms
 * around `(wx, wy)` using smooth C1 radial falloff inside radius 3.4 tiles.
 */
function analyzeLocalRoad(tiles, width, height, wx, wy, isBridgeMode = false) {
    const cx = Math.floor(wx);
    const cy = Math.floor(wy);
    const pred = isBridgeMode ? ((t) => t === TERRAIN.BRIDGE) : isRoadOrBridgeTile;
    const maxR = 3.4;
    const maxR2 = maxR * maxR;
    const samples = [];
    let wSum = 0;
    let sumX = 0;
    let sumY = 0;
    const bins = new Float32Array(24);

    for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
            const tx = cx + dx;
            const ty = cy + dy;
            if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
            const t = tiles[ty * width + tx];
            if (!(isBridgeMode ? (pred(t) || t === TERRAIN.ROAD) : pred(t))) continue;
            const px = tx + 0.5;
            const py = ty + 0.5;
            const rx = px - wx;
            const ry = py - wy;
            const d2 = rx * rx + ry * ry;
            if (d2 >= maxR2) continue;
            const falloff = 1 - d2 / maxR2;
            const baseW = isBridgeMode && t === TERRAIN.BRIDGE ? 2.4 : 1.0;
            const weight = baseW * (falloff * falloff) / (0.85 + d2);
            sumX += px * weight;
            sumY += py * weight;
            wSum += weight;
            samples.push({ px, py, rx, ry, d2, weight });
            if (d2 >= 1.35 * 1.35 && d2 <= 3.3 * 3.3) {
                let ang = Math.atan2(ry, rx);
                if (ang < 0) ang += Math.PI * 2;
                const bin = Math.floor((ang / (Math.PI * 2)) * 24) % 24;
                bins[bin] += weight;
            }
        }
    }

    const barX = wSum > 0.001 ? sumX / wSum : wx;
    const barY = wSum > 0.001 ? sumY / wSum : wy;
    let cxx = 0;
    let cyy = 0;
    let cxy = 0;
    for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const mx = s.px - barX;
        const my = s.py - barY;
        cxx += mx * mx * s.weight;
        cyy += my * my * s.weight;
        cxy += mx * my * s.weight;
    }

    let ux = 1;
    let uy = 0;
    const trace = cxx + cyy;
    const diff = Math.hypot(cxx - cyy, 2 * cxy);
    const anisotropy = trace > 1e-5 ? diff / (trace + 1e-5) : 1;
    if (wSum > 0.001 && (Math.abs(cxx - cyy) > 1e-4 || Math.abs(cxy) > 1e-4)) {
        const theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
        ux = Math.cos(theta);
        uy = Math.sin(theta);
    }

    // Count distinct angular arm clusters (24 bins, separated by >= 55 deg)
    const smoothBins = new Float32Array(24);
    for (let i = 0; i < 24; i++) {
        smoothBins[i] = bins[(i + 23) % 24] * 0.25 + bins[i] * 0.5 + bins[(i + 1) % 24] * 0.25;
    }
    const maxBin = Math.max(...smoothBins, 0);
    const armAngles = [];
    if (maxBin > 0.08) {
        const thresh = maxBin * 0.36;
        const minSep = (55 * Math.PI) / 180;
        for (let i = 0; i < 24; i++) {
            const v = smoothBins[i];
            if (v >= thresh && v >= smoothBins[(i + 23) % 24] && v >= smoothBins[(i + 1) % 24]) {
                const ang = ((i + 0.5) / 24) * Math.PI * 2;
                if (armAngles.every((prev) => {
                    const ad = Math.abs(prev - ang);
                    return Math.min(ad, Math.PI * 2 - ad) >= minSep;
                })) {
                    armAngles.push(ang);
                }
            }
        }
    }

    const arms = [];
    if (armAngles.length >= 3) {
        for (const ang of armAngles) {
            const ax = Math.cos(ang);
            const ay = Math.sin(ang);
            let aw = 0;
            let acx = 0;
            let acy = 0;
            for (let i = 0; i < samples.length; i++) {
                const s = samples[i];
                if (s.d2 < 1.2 * 1.2 || s.d2 > 3.3 * 3.3) continue;
                const dLen = Math.sqrt(s.d2);
                const cosA = (s.rx * ax + s.ry * ay) / dLen;
                if (cosA >= 0.78) {
                    acx += s.px * s.weight;
                    acy += s.py * s.weight;
                    aw += s.weight;
                }
            }
            if (aw > 0.001) {
                arms.push({ ang, cx: acx / aw, cy: acy / aw });
            }
        }
    }

    // Measure transverse distances to road edges along normal (-uy, ux) with linear sub-step crossing
    const nx = -uy;
    const ny = ux;
    const step = 0.125;
    const maxReach = 3.2;
    const edgeThresh = 0.48;
    const marchEdge = (sign) => {
        let prevD = 0;
        let prevV = sampleMembership(tiles, width, height, wx, wy, isRoadOrBridgeTile);
        if (prevV < edgeThresh) return 0;
        for (let d = step; d <= maxReach; d += step) {
            const v = sampleMembership(tiles, width, height, wx + nx * sign * d, wy + ny * sign * d, isRoadOrBridgeTile);
            if (v < edgeThresh) {
                const frac = (prevV - edgeThresh) / Math.max(1e-5, prevV - v);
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
        junction: arms.length >= 3 ? clamp(1 - anisotropy / 0.46, 0, 1) : 0
    };
}

/**
 * Evaluate wheel-track rut intensity in `[0, 1]` across a roadbed of width `corridorW`
 * at signed centerline offset `s`. Roads >= 1.65 tiles wide carry two pairs of wheel tracks.
 */
function rutIntensityAt(s, corridorW, wx, wy, wobble) {
    const offsets = corridorW >= 1.65
        ? (() => {
            const lane = Math.min(0.68, corridorW * 0.22);
            const wheel = 0.16;
            return [-lane - wheel, -lane + wheel, lane - wheel, lane + wheel];
        })()
        : [-0.18, 0.18];

    const halfRut = 0.085;
    let rut = 0;
    let lip = 0;
    for (const c of offsets) {
        const d = Math.abs((s + wobble) - c);
        if (d < halfRut * 1.4) {
            const core = 1 - smooth(d / halfRut);
            rut = Math.max(rut, core);
        }
        const lipD = Math.abs(d - halfRut * 1.25);
        if (lipD < 0.075) {
            lip = Math.max(lip, 1 - smooth(lipD / 0.075));
        }
    }
    const wear = 0.72 + 0.28 * fbm2D(wx * 1.1, wy * 1.1, 83);
    return { rut: rut * wear, lip: lip * wear * 0.55 };
}

/**
 * Compute one constant quantized span axis per 8-connected `TERRAIN.BRIDGE`
 * component overlapping `[xMin..xMax, yMin..yMax)`. Flood-fills across the full
 * map so chunk boundaries always select the exact same axis for every pixel.
 */
function buildBridgeComponents(tiles, width, height, xMin, yMin, xMax, yMax) {
    const compByTile = new Map();
    const cardinals = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    for (let ty = yMin; ty < yMax; ty++) {
        for (let tx = xMin; tx < xMax; tx++) {
            const startIdx = ty * width + tx;
            if (tiles[startIdx] !== TERRAIN.BRIDGE || compByTile.has(startIdx)) continue;

            const visited = new Set([startIdx]);
            const queue = [[tx, ty]];
            const comp = [];
            while (queue.length > 0) {
                const [x, y] = queue.pop();
                comp.push([x, y]);
                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        if (dx === 0 && dy === 0) continue;
                        const nx = x + dx;
                        const ny = y + dy;
                        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
                        const k = ny * width + nx;
                        if (!visited.has(k) && tiles[k] === TERRAIN.BRIDGE) {
                            visited.add(k);
                            queue.push([nx, ny]);
                        }
                    }
                }
            }

            let sx = 0;
            let sy = 0;
            for (const [x, y] of comp) {
                sx += x + 0.5;
                sy += y + 0.5;
            }
            const cx = sx / comp.length;
            const cy = sy / comp.length;

            // BFS up to 4 cardinal steps into adjacent ROAD tiles to capture approach direction
            const roadDist = new Map();
            const rq = [];
            for (const [x, y] of comp) {
                roadDist.set(y * width + x, 0);
                rq.push([x, y, 0]);
            }
            let head = 0;
            while (head < rq.length) {
                const [x, y, d] = rq[head++];
                if (d >= 4) continue;
                for (const [dx, dy] of cardinals) {
                    const nx = x + dx;
                    const ny = y + dy;
                    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
                    const rk = ny * width + nx;
                    if (!roadDist.has(rk) && tiles[rk] === TERRAIN.ROAD) {
                        roadDist.set(rk, d + 1);
                        rq.push([nx, ny, d + 1]);
                    }
                }
            }

            let txx = 0;
            let tyy = 0;
            let txy = 0;
            for (const [x, y] of comp) {
                const mx = x + 0.5 - cx;
                const my = y + 0.5 - cy;
                txx += mx * mx;
                tyy += my * my;
                txy += mx * my;
                for (const [dx, dy] of cardinals) {
                    const nx = x + dx;
                    const ny = y + dy;
                    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
                    if (tiles[ny * width + nx] === TERRAIN.WATER) {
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
                const ry = Math.floor(rk / width) + 0.5 - cy;
                const w = 1.5 / d;
                txx += rx * rx * w;
                tyy += ry * ry * w;
                txy += rx * ry * w;
            }

            let theta = 0.5 * Math.atan2(2 * txy, txx - tyy);
            theta = ((theta % Math.PI) + Math.PI) % Math.PI;
            const qa = (Math.round(theta / (Math.PI / 4)) % 4) * (Math.PI / 4);
            const bux = Math.cos(qa);
            const buy = Math.sin(qa);
            const axis = { bux, buy, bnx: -buy, bny: bux };
            for (const [x, y] of comp) compByTile.set(y * width + x, axis);
        }
    }
    return compByTile;
}

const DEFAULT_BRIDGE_AXIS = Object.freeze({ bux: 1, buy: 0, bnx: 0, bny: 1 });

function sampleBridgeSpanAt(tiles, width, height, compByTile, wx, wy) {
    const ix = Math.floor(wx - 0.5);
    const iy = Math.floor(wy - 0.5);
    let axis = DEFAULT_BRIDGE_AXIS;
    let bestD2 = Infinity;
    for (const [tx, ty] of [[ix, iy], [ix + 1, iy], [ix, iy + 1], [ix + 1, iy + 1]]) {
        if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
        const hit = compByTile.get(ty * width + tx);
        if (!hit) continue;
        const dx = tx + 0.5 - wx;
        const dy = ty + 0.5 - wy;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
            bestD2 = d2;
            axis = hit;
        }
    }

    const arc = wx * axis.bux + wy * axis.buy;
    const step = 0.15;
    const maxReach = 2.4;
    const edgeThresh = 0.48;
    const march = (sign) => {
        let prevD = 0;
        let prevV = sampleMembership(tiles, width, height, wx, wy, isRoadOrBridgeTile);
        if (prevV < edgeThresh) return 0;
        for (let d = step; d <= maxReach; d += step) {
            const v = sampleMembership(tiles, width, height, wx + axis.bnx * sign * d, wy + axis.bny * sign * d, isRoadOrBridgeTile);
            if (v < edgeThresh) {
                const frac = (prevV - edgeThresh) / Math.max(1e-5, prevV - v);
                return prevD + clamp(frac, 0, 1) * step;
            }
            prevD = d;
            prevV = v;
        }
        return maxReach;
    };
    const dLeft = march(-1);
    const dRight = march(1);
    return {
        arc,
        corridorW: dLeft + dRight,
        offset: (dRight - dLeft) * 0.5
    };
}

/**
 * Detect open road ends in the padded chunk window and return grouped runout anchors
 * `{ ex, ey, ox, oy, halfW }` so each open end tapers into a 3-tile dirt track.
 */
export function findOpenRoadEnds(tiles, width, height, rect, margin = ROAD_MARGIN_TILES, pitSet = new Set()) {
    const x0 = Math.max(0, rect.x0 - margin);
    const y0 = Math.max(0, rect.y0 - margin);
    const x1 = Math.min(width - 1, rect.x0 + rect.width + margin - 1);
    const y1 = Math.min(height - 1, rect.y0 + rect.height + margin - 1);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const isPassableGround = (tx, ty) => {
        if (tx < 0 || ty < 0 || tx >= width || ty >= height) return false;
        if (pitSet.has(`${tx},${ty}`)) return false;
        const t = tiles[ty * width + tx];
        return t === TERRAIN.GROUND || t === TERRAIN.EARTH || t === TERRAIN.SHORE || t === TERRAIN.TREES;
    };

    const tips = [];
    for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
            if (tiles[ty * width + tx] !== TERRAIN.ROAD) continue;
            for (const [ox, oy] of dirs) {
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
    const used = new Uint8Array(tips.length);
    const ends = [];
    for (let i = 0; i < tips.length; i++) {
        if (used[i]) continue;
        used[i] = 1;
        const group = [tips[i]];
        const queue = [tips[i]];
        const { ox, oy } = tips[i];
        while (queue.length > 0) {
            const cur = queue.pop();
            for (let j = 0; j < tips.length; j++) {
                if (used[j] || tips[j].ox !== ox || tips[j].oy !== oy) continue;
                const dist = Math.hypot(tips[j].tx - cur.tx, tips[j].ty - cur.ty);
                if (dist <= 1.5) {
                    used[j] = 1;
                    group.push(tips[j]);
                    queue.push(tips[j]);
                }
            }
        }
        // Only treat compact groups (<= 4 tiles wide) as true open road ends, not long straight edges
        if (group.length > 4) continue;
        let sx = 0;
        let sy = 0;
        for (const t of group) {
            sx += t.tx + 0.5 + ox * 0.5;
            sy += t.ty + 0.5 + oy * 0.5;
        }
        const ex = sx / group.length;
        const ey = sy / group.length;
        const halfW = Math.max(0.55, group.length * 0.5);
        const latX = -oy;
        const latY = ox;

        // 1. Require a clean 2-deep x 3-wide open box ahead and passable ground at step=1, lat=0
        let aheadBlocked = false;
        for (const step of [1, 2]) {
            for (const lat of [-1, 0, 1]) {
                const ax = Math.floor(ex + ox * (step - 0.5) + latX * lat);
                const ay = Math.floor(ey + oy * (step - 0.5) + latY * lat);
                if (isRoadOrBridgeTile(sampleTileKind(tiles, width, height, ax, ay))) {
                    aheadBlocked = true;
                    break;
                }
            }
            if (aheadBlocked) break;
        }
        const g1x = Math.floor(ex + ox * 0.5);
        const g1y = Math.floor(ey + oy * 0.5);
        if (aheadBlocked || !isPassableGround(g1x, g1y)) continue;

        // 2. Reject side jogs/edges of perpendicular through-roads
        const hasRoadAt = (wx, wy) => isRoadOrBridgeTile(sampleTileKind(tiles, width, height, Math.floor(wx), Math.floor(wy)));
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
        if (Math.abs(backInfo.ux * ox + backInfo.uy * oy) < 0.68) continue;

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
    const { tiles, width: mapW, height: mapH } = grid;
    const xMin = Math.max(0, rect.x0 - ROAD_MARGIN_TILES);
    const yMin = Math.max(0, rect.y0 - ROAD_MARGIN_TILES);
    const xMax = Math.min(mapW, rect.x0 + rect.width + ROAD_MARGIN_TILES);
    const yMax = Math.min(mapH, rect.y0 + rect.height + ROAD_MARGIN_TILES);

    let anyRoad = false;
    let anyBridge = false;
    for (let ty = yMin; ty < yMax; ty++) {
        const row = ty * mapW;
        for (let tx = xMin; tx < xMax; tx++) {
            const t = tiles[row + tx];
            if (t === TERRAIN.ROAD) anyRoad = true;
            else if (t === TERRAIN.BRIDGE) {
                anyRoad = true;
                anyBridge = true;
            }
        }
    }
    if (!anyRoad) return null;

    const palette = ROAD_CLIMATE_PALETTES[biome] || ROAD_CLIMATE_PALETTES.temperate;
    const pitSet = buildPitSet(grid.stripMines);
    const pxW = rect.width * tileSize;
    const pxH = rect.height * tileSize;
    const groundPixels = new Uint8ClampedArray(pxW * pxH * 4);
    const bridgePixels = anyBridge ? new Uint8ClampedArray(pxW * pxH * 4) : null;
    const bridgeComps = anyBridge ? buildBridgeComponents(tiles, mapW, mapH, xMin, yMin, xMax, yMax) : null;
    const openEnds = findOpenRoadEnds(tiles, mapW, mapH, rect, ROAD_MARGIN_TILES, pitSet);

    // Precompute coarse world-aligned sub-grid of road tangent/width info (exact across chunk seams)
    const sgW = rect.width * SUB_GRID + 1;
    const sgH = rect.height * SUB_GRID + 1;
    const sgData = new Array(sgW * sgH);
    for (let sy = 0; sy < sgH; sy++) {
        const wy = rect.y0 + sy / SUB_GRID;
        for (let sx = 0; sx < sgW; sx++) {
            const wx = rect.x0 + sx / SUB_GRID;
            const i = sy * sgW + sx;
            sgData[i] = analyzeLocalRoad(tiles, mapW, mapH, wx, wy, false);
        }
    }

    const interpInfo = (arr, fx, fy) => {
        const ix = Math.min(sgW - 2, Math.max(0, Math.floor(fx)));
        const iy = Math.min(sgH - 2, Math.max(0, Math.floor(fy)));
        const u = clamp(fx - ix, 0, 1);
        const v = clamp(fy - iy, 0, 1);
        const a = arr[iy * sgW + ix];
        const b = arr[iy * sgW + ix + 1];
        const c = arr[(iy + 1) * sgW + ix];
        const d = arr[(iy + 1) * sgW + ix + 1];
        // Align tangent signs before interpolating AND flip signed centerline offset
        // by the same sign so vertical roads near atan2's ±π/2 cut never twist into loops.
        const flipB = (a.ux * b.ux + a.uy * b.uy) < 0 ? -1 : 1;
        const flipC = (a.ux * c.ux + a.uy * c.uy) < 0 ? -1 : 1;
        const flipD = (a.ux * d.ux + a.uy * d.uy) < 0 ? -1 : 1;
        const bx = b.ux * flipB;
        const by = b.uy * flipB;
        const cx = c.ux * flipC;
        const cy = c.uy * flipC;
        const dx = d.ux * flipD;
        const dy = d.uy * flipD;
        const bilerpVal = (va, vb, vc, vd) => {
            const top = va + (vb - va) * u;
            const bot = vc + (vd - vc) * u;
            return top + (bot - top) * v;
        };
        let ux = bilerpVal(a.ux, bx, cx, dx);
        let uy = bilerpVal(a.uy, by, cy, dy);
        const len = Math.hypot(ux, uy) || 1;
        ux /= len;
        uy /= len;
        const bilerp = (k) => bilerpVal(a[k], b[k], c[k], d[k]);
        // Pick nearest sub-grid node's arm anchors so junctions stay stable in world space
        const nu = u < 0.5 ? 0 : 1;
        const nv = v < 0.5 ? 0 : 1;
        const nearest = arr[(iy + nv) * sgW + (ix + nu)];
        return {
            ux,
            uy,
            corridorW: bilerp("corridorW"),
            offset: bilerpVal(a.offset, b.offset * flipB, c.offset * flipC, d.offset * flipD),
            barX: bilerp("barX"),
            barY: bilerp("barY"),
            junction: bilerp("junction"),
            arms: nearest.arms
        };
    };

    const isBridgeTile = (t) => t === TERRAIN.BRIDGE;
    const eps = 0.14;
    let hasGround = false;
    let hasBridge = false;

    for (let ly = 0; ly < pxH; ly++) {
        const wy = rect.y0 + (ly + 0.5) / tileSize;
        const ty = Math.floor(wy);
        const fy = ((ly + 0.5) / tileSize) * SUB_GRID;
        for (let lx = 0; lx < pxW; lx++) {
            const wx = rect.x0 + (lx + 0.5) / tileSize;
            const tx = Math.floor(wx);
            const fx = ((lx + 0.5) / tileSize) * SUB_GRID;
            const curTile = sampleTileKind(tiles, mapW, mapH, tx, ty);
            if (curTile === TERRAIN.CLIFF || pitSet.has(`${tx},${ty}`)) continue;

            const pIdx = (ly * pxW + lx) * 4;
            const m = sampleRoadField(tiles, mapW, mapH, wx, wy);

            // 1. Roadbed, two pairs of wheel tracks, raised verge & roadside ditch (ground layer)
            if (curTile !== TERRAIN.WATER && m > 0.008) {
                const info = interpInfo(sgData, fx, fy);
                const macroGrain = fbm2D(wx * 4.5, wy * 4.5, 101);
                const fineGrain = fbm2D(wx * 14.0, wy * 14.0, 157);
                // 2px+ pebble flecks per terrain-art-spec.md §1
                const pebble = hash2D(Math.floor(wx * 22), Math.floor(wy * 22), 199);

                if (m >= 0.44) {
                    const edgeDist = (m - 0.44) / 0.56;
                    const crown = smooth(edgeDist * 1.6);
                    let r = palette.surface[0] + (palette.crown[0] - palette.surface[0]) * crown;
                    let g = palette.surface[1] + (palette.crown[1] - palette.surface[1]) * crown;
                    let b = palette.surface[2] + (palette.crown[2] - palette.surface[2]) * crown;

                    const grainDelta = (macroGrain - 0.5) * 14 + (fineGrain - 0.5) * 8 + (pebble > 0.89 ? 9 : pebble < 0.10 ? -8 : 0);
                    r += grainDelta;
                    g += grainDelta;
                    b += grainDelta * 0.90;

                    // Wheel tracks aligned along road tangent (two pairs when corridorW >= 1.65)
                    const wobble = (fbm2D(wx * 1.4, wy * 1.4, 53) - 0.5) * 0.04;
                    let { rut, lip } = rutIntensityAt(info.offset, info.corridorW, wx, wy, wobble);

                    if (info.junction > 0.05 && info.arms.length >= 3) {
                        const baseWeight = 1 - info.junction * 0.85;
                        let jRut = rut * baseWeight;
                        let jLip = lip * baseWeight;
                        for (const arm of info.arms) {
                            const ax = Math.cos(arm.ang);
                            const ay = Math.sin(arm.ang);
                            const sArm = -(wx - arm.cx) * ay + (wy - arm.cy) * ax;
                            const alongArm = (wx - info.barX) * ax + (wy - info.barY) * ay;
                            const reach = smooth((alongArm + 0.65) / 1.30);
                            if (reach <= 0.01) continue;
                            const armHit = rutIntensityAt(sArm, Math.max(2.0, info.corridorW), wx, wy, wobble);
                            jRut = Math.max(jRut, armHit.rut * reach * info.junction);
                            jLip = Math.max(jLip, armHit.lip * reach * info.junction * 0.72);
                        }
                        rut = jRut;
                        lip = jLip;
                    }

                    // Keep ruts subtle near outer gravel shoulder
                    const rutFade = smooth((edgeDist + 0.08) * 3.0);
                    rut *= rutFade;
                    lip *= rutFade;

                    r += (palette.rutLip[0] - r) * lip * 0.55;
                    g += (palette.rutLip[1] - g) * lip * 0.55;
                    b += (palette.rutLip[2] - b) * lip * 0.55;
                    r += (palette.rut[0] - r) * rut * 0.86;
                    g += (palette.rut[1] - g) * rut * 0.86;
                    b += (palette.rut[2] - b) * rut * 0.86;

                    const alpha = smooth((m - 0.44) / 0.10);
                    blendOverPixel(groundPixels, pIdx, r, g, b, alpha);
                    hasGround = true;
                } else {
                    // Raised verge (0.22 <= m < 0.44) and shaded roadside ditch (0.018 <= m < 0.22)
                    const gx = sampleMembership(tiles, mapW, mapH, wx + eps, wy, isRoadOrBridgeTile)
                        - sampleMembership(tiles, mapW, mapH, wx - eps, wy, isRoadOrBridgeTile);
                    const gy = sampleMembership(tiles, mapW, mapH, wx, wy + eps, isRoadOrBridgeTile)
                        - sampleMembership(tiles, mapW, mapH, wx, wy - eps, isRoadOrBridgeTile);
                    const gLen = Math.hypot(gx, gy) || 1;
                    // Outward normal points down the gradient of M
                    const outX = -gx / gLen;
                    const outY = -gy / gLen;
                    const sunDot = outX * SUN_X + outY * SUN_Y;
                    const speck = pebble > 0.91 ? 8 : pebble < 0.08 ? -7 : 0;

                    if (m >= 0.22) {
                        const t = (m - 0.22) / 0.22;
                        const bankBell = Math.sin(t * Math.PI);
                        const shadeCol = sunDot >= 0 ? palette.vergeLight : palette.vergeShade;
                        const mix = clamp(Math.abs(sunDot) * 0.62, 0, 0.62);
                        const r = palette.vergeBase[0] + (shadeCol[0] - palette.vergeBase[0]) * mix + (macroGrain - 0.5) * 12 + speck;
                        const g = palette.vergeBase[1] + (shadeCol[1] - palette.vergeBase[1]) * mix + (macroGrain - 0.5) * 12 + speck;
                        const b = palette.vergeBase[2] + (shadeCol[2] - palette.vergeBase[2]) * mix + (macroGrain - 0.5) * 10 + speck * 0.85;
                        blendOverPixel(groundPixels, pIdx, r, g, b, bankBell * 0.56);
                        hasGround = true;
                    } else if (m >= 0.018) {
                        const t = (m - 0.018) / 0.202;
                        const ditchBell = Math.sin(t * Math.PI);
                        const r = palette.ditch[0] + (macroGrain - 0.5) * 9 + speck * 0.5;
                        const g = palette.ditch[1] + (macroGrain - 0.5) * 9 + speck * 0.5;
                        const b = palette.ditch[2] + (macroGrain - 0.5) * 8 + speck * 0.4;
                        blendOverPixel(groundPixels, pIdx, r, g, b, ditchBell * 0.46);
                        hasGround = true;
                    }
                }
            }

            // 2. Three-tile dirt-track runout at open road ends
            if (curTile !== TERRAIN.WATER && curTile !== TERRAIN.BRIDGE && openEnds.length > 0 && m < 0.52) {
                for (const end of openEnds) {
                    const rx = wx - end.ex;
                    const ry = wy - end.ey;
                    const along = rx * end.ox + ry * end.oy;
                    if (along < -0.35 || along > 3.05) continue;
                    const across = -rx * end.oy + ry * end.ox;
                    if (Math.abs(across) > end.halfW + 0.35) continue;

                    const wobble = (fbm2D(wx * 2.1, wy * 2.1, 149) - 0.5) * 0.08;
                    const alongNorm = clamp(along / 3.0, 0, 1);
                    const fade = Math.pow(1 - alongNorm, 1.35);
                    const gravelTaper = clamp(1 - along / 1.1, 0, 1);

                    // Gravel crown fading over the first tile past the end
                    const span = Math.max(0.45, end.halfW * (1 - alongNorm * 0.45));
                    const body = gravelTaper > 0 ? (1 - smooth((Math.abs(across + wobble) - span * 0.55) / 0.45)) * gravelTaper * 0.72 : 0;
                    if (body > 0.01) {
                        blendOverPixel(groundPixels, pIdx, palette.dirtEdge[0], palette.dirtEdge[1], palette.dirtEdge[2], body * (1 - m * 0.8));
                        hasGround = true;
                    }

                    // Twin worn earth wheel ruts running 3 tiles into open ground
                    const rutSpacing = end.halfW >= 1.15 ? [-0.52, -0.22, 0.22, 0.52] : [-0.22, 0.22];
                    let trackAlpha = 0;
                    for (let ri = 0; ri < rutSpacing.length; ri++) {
                        // Outer lane pair fades sooner (at ~1.6 tiles) while inner pair runs the full 3 tiles
                        const pairFade = (rutSpacing.length === 4 && (ri === 0 || ri === 3))
                            ? Math.pow(clamp(1 - along / 1.85, 0, 1), 1.3)
                            : fade;
                        const d = Math.abs((across + wobble) - rutSpacing[ri]);
                        if (d < 0.14) {
                            trackAlpha = Math.max(trackAlpha, (1 - smooth(d / 0.14)) * pairFade * 0.78);
                        }
                    }
                    if (trackAlpha > 0.01) {
                        const grain = (fbm2D(wx * 5.0, wy * 5.0, 211) - 0.5) * 12;
                        blendOverPixel(
                            groundPixels,
                            pIdx,
                            palette.dirtTrack[0] + grain,
                            palette.dirtTrack[1] + grain,
                            palette.dirtTrack[2] + grain * 0.9,
                            trackAlpha * (1 - smooth((m - 0.42) / 0.12))
                        );
                        hasGround = true;
                    }
                }
            }

            // 3. Oriented bridge deck, wheel tracks, stone abutments, parapet rails & SE water shadow
            if (bridgePixels) {
                const mRoad = sampleMembership(tiles, mapW, mapH, wx, wy, isRoadOrBridgeTile);
                const mBridge = sampleMembership(tiles, mapW, mapH, wx, wy, isBridgeTile);
                const shRoad = sampleMembership(tiles, mapW, mapH, wx - 0.30, wy - 0.34, isRoadOrBridgeTile);
                const shBridge = sampleMembership(tiles, mapW, mapH, wx - 0.30, wy - 0.34, isBridgeTile);

                // SE drop shadow onto water/shore beside and under the bridge span
                if ((mRoad < 0.34 || mBridge < 0.08) && shRoad >= 0.34 && shBridge >= 0.20) {
                    if (curTile === TERRAIN.WATER || curTile === TERRAIN.SHORE || curTile === TERRAIN.BRIDGE) {
                        const sa = smooth((shBridge - 0.20) / 0.25) * smooth((shRoad - 0.34) / 0.16) * 0.48;
                        blendOverPixel(bridgePixels, pIdx, palette.bridgeShadow[0], palette.bridgeShadow[1], palette.bridgeShadow[2], sa);
                        hasBridge = true;
                    }
                }

                // Bridge body uses continuous mRoad and per-component quantized span axis
                if (mRoad >= 0.28 && mBridge >= 0.10) {
                    const bInfo = sampleBridgeSpanAt(tiles, mapW, mapH, bridgeComps, wx, wy);
                    const arc = bInfo.arc;
                    const noise = (fbm2D(wx * 5.0, wy * 5.0, 313) - 0.5) * 10;
                    const fine = (fbm2D(wx * 14.0, wy * 14.0, 353) - 0.5) * 6;

                    if (mRoad < 0.47) {
                        // Lateral sides: parapets along the span, masonry wing-walls at bank ends
                        if (mBridge >= 0.34 && mRoad >= 0.30) {
                            const gx = sampleMembership(tiles, mapW, mapH, wx + eps, wy, isRoadOrBridgeTile)
                                - sampleMembership(tiles, mapW, mapH, wx - eps, wy, isRoadOrBridgeTile);
                            const gy = sampleMembership(tiles, mapW, mapH, wx, wy + eps, isRoadOrBridgeTile)
                                - sampleMembership(tiles, mapW, mapH, wx, wy - eps, isRoadOrBridgeTile);
                            const gLen = Math.hypot(gx, gy) || 1;
                            const outX = -gx / gLen;
                            const outY = -gy / gLen;
                            const isLightSide = (outX * SUN_X + outY * SUN_Y) >= 0;

                            // Raised square parapet posts every 0.75 tiles along the bridge span
                            const postCycle = (((arc / 0.75) % 1) + 1) % 1;
                            const isPost = postCycle < 0.20 || postCycle > 0.80;
                            const isPostShade = postCycle > 0.72 && postCycle <= 0.80;
                            const isOuterFace = mRoad < 0.37;
                            const isInnerLip = mRoad >= 0.445;

                            const col = isOuterFace
                                ? palette.bridgeRail
                                : (isLightSide ? palette.bridgeStone : palette.bridgeRail);
                            let r = col[0] + noise * 0.4;
                            let g = col[1] + noise * 0.4;
                            let b = col[2] + noise * 0.4;
                            if (isPost) {
                                const lift = isOuterFace ? 6 : 24;
                                r = palette.bridgeStone[0] + lift + noise * 0.3;
                                g = palette.bridgeStone[1] + lift + noise * 0.3;
                                b = palette.bridgeStone[2] + lift + noise * 0.3;
                            } else if (isPostShade || isInnerLip) {
                                r += (palette.bridgeJoint[0] - r) * 0.65;
                                g += (palette.bridgeJoint[1] - g) * 0.65;
                                b += (palette.bridgeJoint[2] - b) * 0.65;
                            }
                            const alpha = smooth((mRoad - 0.30) / 0.05);
                            blendOverPixel(bridgePixels, pIdx, r, g, b, alpha);
                            hasBridge = true;
                        } else if (mBridge < 0.34) {
                            const stoneBlock = hash2D(Math.floor(wx * 6), Math.floor(wy * 6), 401);
                            const r = palette.bridgeStone[0] + noise * 0.8 + (stoneBlock - 0.5) * 14;
                            const g = palette.bridgeStone[1] + noise * 0.8 + (stoneBlock - 0.5) * 14;
                            const b = palette.bridgeStone[2] + noise * 0.7 + (stoneBlock - 0.5) * 12;
                            const alpha = smooth((mRoad - 0.28) / 0.07) * smooth((mBridge - 0.10) / 0.14);
                            blendOverPixel(bridgePixels, pIdx, r, g, b, alpha);
                            hasBridge = true;
                        }
                    } else if (mBridge >= 0.16) {
                        // Bridge carriageway deck with straight joints & continuous parallel wheel tracks
                        let r = palette.bridgeDeck[0] + noise + fine;
                        let g = palette.bridgeDeck[1] + noise + fine;
                        let b = palette.bridgeDeck[2] + (noise + fine) * 0.90;

                        // Subtle inner parapet cast shadow along deck kerb
                        const kerbShadow = 1 - smooth((mRoad - 0.47) / 0.07);
                        if (kerbShadow > 0.01) {
                            r += (palette.bridgeJoint[0] - r) * kerbShadow * 0.30;
                            g += (palette.bridgeJoint[1] - g) * kerbShadow * 0.30;
                            b += (palette.bridgeJoint[2] - b) * kerbShadow * 0.30;
                        }

                        const joint = Math.abs(((arc * 2.0) % 1 + 1) % 1 - 0.5);
                        if (joint > 0.45) {
                            r += (palette.bridgeJoint[0] - r) * 0.38;
                            g += (palette.bridgeJoint[1] - g) * 0.38;
                            b += (palette.bridgeJoint[2] - b) * 0.38;
                        }

                        // Transverse bank expansion joint where road meets deck
                        if (mBridge >= 0.28 && mBridge < 0.36) {
                            const expJ = 0.55 * Math.sin(((mBridge - 0.28) / 0.08) * Math.PI);
                            r += (palette.bridgeJoint[0] - r) * expJ;
                            g += (palette.bridgeJoint[1] - g) * expJ;
                            b += (palette.bridgeJoint[2] - b) * expJ;
                        }

                        const { rut, lip } = rutIntensityAt(bInfo.offset, Math.max(2.0, bInfo.corridorW), wx, wy, 0);
                        r += (palette.rutLip[0] - r) * lip * 0.35;
                        g += (palette.rutLip[1] - g) * lip * 0.35;
                        b += (palette.rutLip[2] - b) * lip * 0.35;
                        r += (palette.rut[0] - r) * rut * 0.76;
                        g += (palette.rut[1] - g) * rut * 0.76;
                        b += (palette.rut[2] - b) * rut * 0.76;

                        const alpha = smooth((mBridge - 0.16) / 0.16);
                        blendOverPixel(bridgePixels, pIdx, r, g, b, alpha);
                        hasBridge = true;
                    }
                }
            }
        }
    }

    if (!hasGround && !hasBridge) return null;
    return { hasGround, groundPixels, hasBridge, bridgePixels, width: pxW, height: pxH };
}

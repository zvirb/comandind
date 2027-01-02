/**
 * Paint dirt roads on the ground (M104): a bed that runs out softly into the land, and in each lane one pair of broad,
 * shallow wheel tracks with a paler crown between them. Everything follows the smooth lines of `roadLines.js`, so tracks
 * turn in curves, cross at crossings and thin out where a road ends. All noise is taken from the place on the map, so
 * that the pictures of two chunks fit.
 */

import { TERRAIN } from "../map/TileMap.js";
import { roadPlanOf } from "./roadLines.js";

const NODES = 6; // for each tile; between them the distance to a line is close to straight
const FAR = 99;
const MEETS = 1000;
const EDGE = 0.6; // tiles over which the road runs out into the ground
const PAST_END = 1.6; // tiles a road thins out beyond its last tile
const REACH = 2.1 + 1.4 + PAST_END; // widest half road, its edge and ditch, and the way past an end
const WHEEL = 0.24; // half the width of a wheel track, with its soft sides
const GAUGE = 0.33; // from the middle of a lane to its wheel tracks
const TWO_LANES = 1.25; // half widths from here on have a lane each way

const YARD = 3.5; // tiles of trodden ground round a start that a road runs into (M106)

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };

function hash(x, y, salt) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(salt | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function noise(x, y, salt) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const u = x - ix, v = y - iy;
    const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    const a = hash(ix, iy, salt), b = hash(ix + 1, iy, salt), c = hash(ix, iy + 1, salt), d = hash(ix + 1, iy + 1, salt);
    return a + (b - a) * su + (c - a + (a - b - c + d) * su) * sv;
}

const GRAIN = 256; // dots; a picture of fine grain that repeats, so no noise has to be worked out for each dot
let grain = null;
/** Two grains: fine (sand) and coarse (tufts and clods), each 0 to 1. */
function grainOf() {
    if (grain) return grain;
    const fine = new Float32Array(GRAIN * GRAIN);
    const coarse = new Float32Array(GRAIN * GRAIN);
    const octave = (x, y, cell, salt) => {
        const n = GRAIN / cell;
        const fx = x / cell, fy = y / cell;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        const su = ease(fx - ix), sv = ease(fy - iy);
        const at = (a, b) => hash(a % n, b % n, salt);
        const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * su;
        const low = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * su;
        return top + (low - top) * sv;
    };
    for (let y = 0; y < GRAIN; y++) {
        for (let x = 0; x < GRAIN; x++) {
            const i = y * GRAIN + x;
            fine[i] = octave(x, y, 2, 5) * 0.6 + octave(x, y, 4, 6) * 0.4;
            coarse[i] = octave(x, y, 16, 7) * 0.3 + octave(x, y, 8, 8) * 0.3 + octave(x, y, 4, 9) * 0.25 + octave(x, y, 2, 10) * 0.15;
        }
    }
    grain = { fine, coarse };
    return grain;
}

/** For one line at each node of the chunk: how far it is, on which side, half the width there and the way to the next end. Null if far away. */
function fieldOf(line, rect, cols, rows) {
    const { x, y, half, openStart, openEnd, closed } = line;
    const last = x.length - 1;
    let u = null;
    let side = null;
    let wide = null;
    let end = null;
    let before = 0;
    let total = 0;
    for (let i = 1; i <= last; i++) total += Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
    for (let i = 1; i <= last; i++) {
        const ax = x[i - 1], ay = y[i - 1];
        const dx = x[i] - ax, dy = y[i] - ay;
        const len = Math.hypot(dx, dy);
        if (len < 1e-6) continue;
        const x0 = Math.max(0, Math.ceil((Math.min(ax, x[i]) - REACH - rect.x0) * NODES));
        const x1 = Math.min(cols - 1, Math.floor((Math.max(ax, x[i]) + REACH - rect.x0) * NODES));
        const y0 = Math.max(0, Math.ceil((Math.min(ay, y[i]) - REACH - rect.y0) * NODES));
        const y1 = Math.min(rows - 1, Math.floor((Math.max(ay, y[i]) + REACH - rect.y0) * NODES));
        if (x0 <= x1 && y0 <= y1) {
            if (!u) {
                u = new Float32Array(cols * rows).fill(FAR);
                side = new Int8Array(cols * rows);
                wide = new Float32Array(cols * rows);
                end = new Float32Array(cols * rows);
            }
            const low = i === 1 && openStart ? -PAST_END / len : 0;
            const high = i === last && openEnd ? 1 + PAST_END / len : 1;
            for (let ny = y0; ny <= y1; ny++) {
                const py = rect.y0 + ny / NODES - ay;
                for (let nx = x0; nx <= x1; nx++) {
                    const px = rect.x0 + nx / NODES - ax;
                    const along = (px * dx + py * dy) / (len * len);
                    const t = along < low ? low : along > high ? high : along;
                    const d = Math.hypot(px - dx * t, py - dy * t);
                    const n = ny * cols + nx;
                    if (d >= u[n]) continue;
                    u[n] = d;
                    side[n] = dx * py - dy * px < 0 ? -1 : 1;
                    wide[n] = half[i - 1] + (half[i] - half[i - 1]) * clamp01(t);
                    const s = before + t * len;
                    const open = Math.min(openStart ? s : FAR, openEnd ? total - s : FAR);
                    const meet = closed ? FAR : Math.min(openStart ? FAR : s, openEnd ? FAR : total - s);
                    // Where it meets another road only its tracks end: those values lie above 1000
                    end[n] = closed ? FAR : meet < 2.5 && meet < open ? MEETS + meet : open;
                }
            }
        }
        before += len;
    }
    const usual = Float32Array.from(half).sort()[half.length >> 1];
    return u && { u, side, wide, end, lanes: usual >= TWO_LANES ? 2 : 1 };
}

/**
 * @param {object} grid the map (`tiles`, `width`, `height`)
 * @param {{x0: number, y0: number, width: number, height: number}} rect the chunk in tiles
 * @param {{ palette: object, tileSize: number, skip: (tx: number, ty: number) => boolean }} options `skip` names tiles
 * with no road picture (water, cliffs, pits)
 * @returns {Uint8ClampedArray | null}
 */
export function paintRoadGround(grid, rect, { palette, tileSize, skip }) {
    const cols = rect.width * NODES + 1;
    const rows = rect.height * NODES + 1;
    const fields = [];
    const { lines, yards: allYards } = roadPlanOf(grid);
    const yards = allYards.filter((yard) => yard.x > rect.x0 - YARD - 1 && yard.x < rect.x0 + rect.width + YARD + 1
        && yard.y > rect.y0 - YARD - 1 && yard.y < rect.y0 + rect.height + YARD + 1);
    for (const line of lines) {
        const field = fieldOf(line, rect, cols, rows);
        if (field) fields.push(field);
    }
    if (fields.length === 0 && yards.length === 0) return null;
    const { tiles, width: mapW, height: mapH } = grid;
    const roadAt = (tx, ty) => tx >= 0 && ty >= 0 && tx < mapW && ty < mapH
        && (tiles[ty * mapW + tx] === TERRAIN.ROAD || tiles[ty * mapW + tx] === TERRAIN.BRIDGE) ? 1 : 0;
    const { fine, coarse } = grainOf();
    const wander = new Float32Array(cols * rows); // where the edge runs
    const wear = new Float32Array(cols * rows); // how deep the tracks are
    const crownAt = new Float32Array(cols * rows); // where the land comes back between the wheels
    for (let ny = 0; ny < rows; ny++) {
        for (let nx = 0; nx < cols; nx++) {
            const x = rect.x0 + nx / NODES, y = rect.y0 + ny / NODES;
            const n = ny * cols + nx;
            wander[n] = (noise(x * 0.55, y * 0.55, 41) - 0.5) * 0.42 + (noise(x * 1.9, y * 1.9, 43) - 0.5) * 0.26;
            wear[n] = clamp01((noise(x * 0.42, y * 0.42, 53) * 0.65 + noise(x * 1.1, y * 1.1, 59) * 0.35 - 0.3) * 2.4);
            crownAt[n] = ease((noise(x * 0.5, y * 0.5, 61) - 0.45) * 3);
        }
    }

    const pxW = rect.width * tileSize;
    const pixels = new Uint8ClampedArray(pxW * rect.height * tileSize * 4);
    const dots = 48 / tileSize; // the grain keeps its size when the picture has fewer dots
    const { surface, crown, rut, dirtEdge, vergeLight, ditch } = palette;
    const near = [];
    const corner = new Float32Array(9);
    let painted = false;
    for (let lty = 0; lty < rect.height; lty++) {
        const ty = rect.y0 + lty;
        for (let ltx = 0; ltx < rect.width; ltx++) {
            const tx = rect.x0 + ltx;
            if (skip(tx, ty)) continue;
            near.length = 0;
            for (const field of fields) {
                let least = FAR;
                for (let ny = 0; ny <= NODES; ny += 2) {
                    for (let nx = 0; nx <= NODES; nx += 2) least = Math.min(least, field.u[(lty * NODES + ny) * cols + ltx * NODES + nx] - field.wide[(lty * NODES + ny) * cols + ltx * NODES + nx]);
                }
                if (least < 1.2) near.push(field);
            }
            let tilesOfRoad = 0;
            for (let k = 0; k < 9; k++) tilesOfRoad += corner[k] = roadAt(tx - 1 + (k % 3), ty - 1 + Math.floor(k / 3));
            const yard = yards.find(({ x, y }) => Math.hypot(tx + 0.5 - x, ty + 0.5 - y) < YARD + 1.5);
            if (near.length === 0 && tilesOfRoad === 0 && !yard) continue;

            for (let ply = 0; ply < tileSize; ply++) {
                const fy = (ply + 0.5) / tileSize;
                const gy = fy * NODES;
                const iy = Math.min(NODES - 1, Math.floor(gy));
                const v = gy - iy;
                const row = (lty * NODES + iy) * cols + ltx * NODES;
                const by = fy < 0.5 ? 0 : 3;
                const bv = ease(fy < 0.5 ? fy + 0.5 : fy - 0.5);
                for (let plx = 0; plx < tileSize; plx++) {
                    const fx = (plx + 0.5) / tileSize;
                    const gx = fx * NODES;
                    const ix = Math.min(NODES - 1, Math.floor(gx));
                    const h = gx - ix;
                    const n = row + ix;
                    const w00 = (1 - h) * (1 - v), w10 = h * (1 - v), w01 = (1 - h) * v, w11 = h * v;
                    const mix = (a) => a[n] * w00 + a[n + 1] * w10 + a[n + cols] * w01 + a[n + cols + 1] * w11;
                    const spot = ((((ty * tileSize + ply) * dots) | 0) & (GRAIN - 1)) * GRAIN + ((((tx * tileSize + plx) * dots) | 0) & (GRAIN - 1));
                    const clod = coarse[spot];
                    const bend = mix(wander);

                    let bed = 0; // how much road there is
                    let track = 0;
                    let middle = 0;
                    let ditchHere = 0;
                    for (const field of near) {
                        const across = mix(field.u);
                        if (across > 4) continue;
                        const ends = field.end;
                        const far = Math.max(ends[n], ends[n + 1], ends[n + cols], ends[n + cols + 1]);
                        const low = Math.min(ends[n], ends[n + 1], ends[n + cols], ends[n + cols + 1]);
                        // The ways to two kinds of end can't be mixed
                        const end = low < FAR === far < FAR || low >= MEETS ? mix(ends) : ends[n + (h > 0.5 ? 1 : 0) + (v > 0.5 ? cols : 0)];
                        const open = end < FAR ? ease((end + PAST_END) / (PAST_END + 1.6)) : 1;
                        const wide = mix(field.wide) * (0.55 + 0.45 * open);
                        const room = wide + bend - across;
                        const here = ease((room / EDGE + 0.5) + (clod - 0.5) * 0.9) * (open < 1 ? ease(open * 1.5 + (clod - 0.5) * 0.8) : 1);
                        if (here > bed) bed = here;
                        // A ditch only here and there, on one side
                        const side = wander[n] * 2.3 - 0.42;
                        if (side > 0 && field.side[n] > 0 && open === 1) ditchHere = Math.max(ditchHere, side * 2.2 * (1 - Math.min(1, Math.abs(across - wide - 0.5) / 0.28)));
                        if (across > wide + 0.1) continue;
                        const meets = end >= MEETS ? ease((end - MEETS - 0.3) / 1.8) : 1;
                        const lane = field.lanes === 2 ? Math.abs(across - Math.max(0.58, wide * 0.47)) : across;
                        const off = Math.abs(lane - GAUGE - (bend * 0.18)) / WHEEL;
                        if (off < 1) track = Math.max(track, ease(1 - off) * meets * ease(open * 1.3));
                        middle = Math.max(middle, (1 - Math.min(1, lane / GAUGE)) * meets);
                    }

                    // Road tiles beside the line, where a road is wider than its lanes: trodden ground
                    const bx = by + (fx < 0.5 ? 0 : 1);
                    const bu = ease(fx < 0.5 ? fx + 0.5 : fx - 0.5);
                    const top = corner[bx] + (corner[bx + 1] - corner[bx]) * bu;
                    const low = corner[bx + 3] + (corner[bx + 4] - corner[bx + 3]) * bu;
                    let trodden = ease((top + (low - top) * bv) * 1.3 + (clod - 0.5) * 0.8 + bend - 0.35) * 0.42;
                    if (yard) {
                        const room = YARD - Math.hypot(tx + fx - yard.x, ty + fy - yard.y) + bend * 3;
                        trodden = Math.max(trodden, ease(room / 1.8 + (clod - 0.5) * 0.9) * (0.5 + 0.18 * mix(wear)));
                    }
                    if (bed < 0.01 && trodden < 0.01 && ditchHere <= 0) continue;

                    const sand = (fine[spot] - 0.5) * 20 + (clod - 0.5) * 12;
                    let r = surface[0], g = surface[1], b = surface[2];
                    let alpha = yard ? Math.max(bed, trodden) : bed;
                    if (bed < trodden) {
                        r = dirtEdge[0]; g = dirtEdge[1]; b = dirtEdge[2];
                        alpha = trodden;
                    } else {
                        const pale = middle * 0.75;
                        r += (crown[0] - r) * pale; g += (crown[1] - g) * pale; b += (crown[2] - b) * pale;
                        const land = middle * mix(crownAt) * ease((clod - 0.42) * 4) * 0.5;
                        r += (vergeLight[0] - r) * land; g += (vergeLight[1] - g) * land; b += (vergeLight[2] - b) * land;
                        const deep = track * (0.12 + 0.5 * mix(wear));
                        r += (rut[0] - r) * deep; g += (rut[1] - g) * deep; b += (rut[2] - b) * deep;
                    }
                    let light = sand * (1 - track * 0.5);
                    // A few stones, most of them between the wheels
                    if (bed > 0.6 && track < 0.3) {
                        const sx = Math.floor((tx + fx) * 9), sy = Math.floor((ty + fy) * 9);
                        const stone = hash(sx, sy, 199);
                        if (stone > 0.965 - middle * 0.02) {
                            const ox = (tx + fx) * 9 - sx - 0.5, oy = (ty + fy) * 9 - sy - 0.5;
                            const size = 0.18 + (hash(sx, sy, 200) * 0.22);
                            const d = Math.hypot(ox, oy);
                            if (d < size) light += ox + oy < 0 ? 26 : 8;
                            else if (d < size + 0.16 && ox + oy > 0) light -= 24;
                        }
                    }
                    if (ditchHere > 0 && ditchHere * 0.4 > alpha) {
                        r = ditch[0]; g = ditch[1]; b = ditch[2];
                        alpha = Math.min(0.34, ditchHere * 0.4);
                    }
                    const p = ((lty * tileSize + ply) * pxW + ltx * tileSize + plx) * 4;
                    pixels[p] = r + light;
                    pixels[p + 1] = g + light;
                    pixels[p + 2] = b + light * 0.9;
                    pixels[p + 3] = alpha * 255;
                    painted = true;
                }
            }
        }
    }
    return painted ? pixels : null;
}

export const SLAB_MARGIN = 2; // tiles of picture round a building

/**
 * Trodden ground round a building that stands on or beside a road (B51): it lies over the road, so the wheel tracks end
 * at the slab and don't run on below it.
 * @param {{ x: number, y: number, width: number, height: number }} place the tiles of the building
 * @returns {{ pixels: Uint8ClampedArray, width: number, height: number } | null} null where no road comes near
 */
export function paintSlabEdge(grid, place, { palette, tileSize }) {
    const { lines } = roadPlanOf(grid);
    const x0 = place.x - SLAB_MARGIN, y0 = place.y - SLAB_MARGIN;
    const cols = place.width + SLAB_MARGIN * 2, rows = place.height + SLAB_MARGIN * 2;
    const near = [];
    for (const { x, y, half } of lines) {
        for (let i = 0; i < x.length; i++) {
            if (x[i] > x0 - 2 && x[i] < x0 + cols + 2 && y[i] > y0 - 2 && y[i] < y0 + rows + 2) near.push([x[i], y[i], half[i]]);
        }
    }
    if (near.length === 0) return null;
    // At each corner of a tile quarter: how close the road is, 1 on it
    const STEPS = 4;
    const across = cols * STEPS + 1;
    const road = new Float32Array(across * (rows * STEPS + 1));
    for (let ny = 0; ny <= rows * STEPS; ny++) {
        for (let nx = 0; nx < across; nx++) {
            const px = x0 + nx / STEPS, py = y0 + ny / STEPS;
            let room = -FAR;
            for (const [x, y, half] of near) room = Math.max(room, half - Math.hypot(px - x, py - y));
            road[ny * across + nx] = ease((room + 1) / 1.2);
        }
    }
    const { fine, coarse } = grainOf();
    const dots = 48 / tileSize;
    const width = cols * tileSize, height = rows * tileSize;
    const pixels = new Uint8ClampedArray(width * height * 4);
    const { dirtEdge, surface, rut } = palette;
    const base = [0, 1, 2].map((k) => dirtEdge[k] * 0.45 + surface[k] * 0.55);
    let painted = false;
    for (let py = 0; py < height; py++) {
        const y = y0 + (py + 0.5) / tileSize;
        const ty = Math.floor(y);
        for (let px = 0; px < width; px++) {
            const x = x0 + (px + 0.5) / tileSize;
            const tx = Math.floor(x);
            if (tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height) continue;
            const t = grid.tiles[ty * grid.width + tx];
            if (t === TERRAIN.WATER || t === TERRAIN.CLIFF || t === TERRAIN.BRIDGE) continue;
            const ox = Math.max(place.x - x, x - place.x - place.width, 0);
            const oy = Math.max(place.y - y, y - place.y - place.height, 0);
            const away = Math.hypot(ox, oy);
            if (away > SLAB_MARGIN - 0.1) continue;
            const gx = (x - x0) * STEPS, gy = (y - y0) * STEPS;
            const n = Math.floor(gy) * across + Math.floor(gx);
            const u = gx % 1, v = gy % 1;
            const top = road[n] + (road[n + 1] - road[n]) * u;
            const low = road[n + across] + (road[n + across + 1] - road[n + across]) * u;
            const here = top + (low - top) * v;
            if (here < 0.01) continue;
            const spot = (((py + y0 * tileSize) * dots | 0) & (GRAIN - 1)) * GRAIN + (((px + x0 * tileSize) * dots | 0) & (GRAIN - 1));
            const clod = coarse[spot];
            const reach = 0.95 + (noise(x * 0.9, y * 0.9, 71) - 0.5) * 1.1;
            const alpha = ease((reach - away) / 0.8 + 0.3 + (clod - 0.5) * 0.9) * ease((1.95 - away) * 2) * here;
            if (alpha < 0.01) continue;
            const light = (fine[spot] - 0.5) * 20 + (clod - 0.5) * 16;
            const worn = ease((noise(x * 2.1, y * 2.1, 73) - 0.5) * 3) * 0.3; // darker where wheels turn
            const p = (py * width + px) * 4;
            for (let k = 0; k < 3; k++) pixels[p + k] = base[k] + (rut[k] - base[k]) * worn + light;
            pixels[p + 3] = alpha * 245;
            painted = true;
        }
    }
    return painted ? { pixels, width, height } : null;
}

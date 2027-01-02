/**
 * Skirmish land without a mirror (M41).
 *
 * One seed plans the whole map first: on which sides the starts lie, where the
 * hills run, which way the rivers flow, where seams and crystal lie, and which
 * way the roads take over that land. Then the plan is drawn. Every start gets
 * the same kinds of seams at the same distances, but in its own directions, so
 * starts are fair without being copies. `mapFairness.js` measures the finished
 * map, and the generator draws the next one if the starts differ too much.
 *
 * Only plain arithmetic and square roots decide where things go, no sines or
 * cosines: those may differ in the last digit between browsers, and players in
 * one match must get the same map from the same seed.
 */

import { createRngFn } from "../core/seededRandom.js";
import { CLIMATES } from "./SkirmishTerrain.js";

const { sqrt, abs, max, min, floor, round } = Math;

/** How a random map is laid out: land drawn as a whole, or one wedge mirrored round the middle. */
export const MAP_LAYOUTS = Object.freeze(["natural", "mirrored"]);
export const MAP_LAYOUT_LABELS = Object.freeze({ natural: "Natural", mirrored: "Mirrored (tournament)" });
export const normalizeMapLayout = (layout) => (MAP_LAYOUTS.includes(layout) ? layout : MAP_LAYOUTS[0]);

/** Smallest side, in tiles, of a map drawn this way; smaller ones are mirrored. */
export const MIN_NATURAL_SIZE = 192;

const HALF = sqrt(0.5);
/** One step round the map from start to start, as [cosine, sine], by player count. */
const STEPS = {
    2: [-1, 0],
    3: [-0.5, sqrt(3) / 2],
    4: [0, 1],
    5: [(sqrt(5) - 1) / 4, sqrt(10 + 2 * sqrt(5)) / 4],
    6: [0.5, sqrt(3) / 2],
    7: [0.6234898018587336, 0.7818314824680298],
    8: [HALF, HALF]
};
/** Least distance between two starts, as a share of the map's shorter side. */
const LEAST_APART = { 2: 0.62, 3: 0.52, 4: 0.44, 5: 0.36, 6: 0.31, 7: 0.27, 8: 0.24 };

/** What every start gets besides the mines and crystal at its door: distances in tiles on a map of 256. */
const PER_START = [
    { kind: "copper", role: "copper-near", from: 33, to: 35, room: 12 },
    { kind: "green", from: 29, to: 33, radius: 3, room: 8 },
    { kind: "green", from: 52, to: 64, radius: 3, room: 8 },
    { kind: "copper", role: "copper-exp", from: 54, to: 66, room: 15 },
    { kind: "blue", from: 56, to: 68, radius: 2, room: 11 }
];

const ROAD = 1.3;
const LANE = 3.5;
const BRIDGE = 1.6; // straight over the water, as wide as the road and the largest vehicle
const SLANTING_BRIDGE = 2.2; // where no straight way fits, that vehicle needs more room

const dist = (ax, ay, bx, by) => sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));
const clamp01 = (v) => max(0, min(1, v));
/** 0 at `near` and below, 1 at `far` and beyond, smooth in between. */
const fade = (v, near, far) => {
    const t = clamp01((v - near) / (far - near));
    return t * t * (3 - 2 * t);
};
const layered = (f, x, y, scale) => (f(x / scale, y / scale) + 0.5 * f(2 * x / scale, 2 * y / scale + 50)) / 1.5;

/** A random direction as a unit vector. */
function randomDirection(rng) {
    for (;;) {
        const x = rng() * 2 - 1;
        const y = rng() * 2 - 1;
        const r = sqrt(x * x + y * y);
        if (r > 0.1 && r <= 1) return [x / r, y / r];
    }
}

/** Where the starts lie: round the middle, but on sides and at distances the seed decides. */
function placeStarts(rng, width, height, playerCount, scale) {
    const size = min(width, height);
    const edge = round(40 * scale);
    const step = STEPS[playerCount];
    const apart = LEAST_APART[playerCount] * size;
    const loose = playerCount <= 4 ? 0.28 : 0.1;
    let best = null;
    let bestApart = -1;
    for (let tries = 0; tries < 60; tries++) {
        let [c, s] = randomDirection(rng);
        const starts = [];
        for (let i = 0; i < playerCount; i++) {
            const turn = (rng() * 2 - 1) * loose;
            const dx = c - s * turn;
            const dy = s + c * turn;
            // Towards a corner there is more room than towards an edge
            const reach = min(width / 2 / max(abs(dx), 0.001), height / 2 / max(abs(dy), 0.001)) - edge;
            const r = min(reach, size * (0.34 + rng() * 0.09)) / sqrt(dx * dx + dy * dy);
            starts.push({
                x: max(edge, min(width - 1 - edge, round(width / 2 + dx * r))),
                y: max(edge, min(height - 1 - edge, round(height / 2 + dy * r)))
            });
            [c, s] = [c * step[0] - s * step[1], s * step[0] + c * step[1]];
        }
        let nearest = Infinity;
        for (let i = 0; i < starts.length; i++) {
            for (let j = 0; j < i; j++) nearest = min(nearest, dist(starts[i].x, starts[i].y, starts[j].x, starts[j].y));
        }
        if (nearest > bestApart) {
            bestApart = nearest;
            best = starts;
        }
        if (nearest >= apart) break;
    }
    // Each base turns another way, by quarter turns of one direction, so the pits and crystal at its door lie equally far
    const [fx, fy] = randomDirection(rng);
    return best.map((start, i) => {
        const quarter = floor(rng() * 4);
        const facing = [[fx, fy], [-fy, fx], [-fx, -fy], [fy, -fx]][quarter];
        return { playerId: i, x: start.x, y: start.y, team: i % 2, facing: { x: facing[0], y: facing[1] } };
    });
}

/** The pits, crystal, oil and herd at a start's door: round spots that roads and rivers keep out of. */
function doorstep(start, scale) {
    const { x: fx, y: fy } = start.facing;
    const at = (along, aside, radius) => ({ x: start.x + fx * along - fy * aside, y: start.y + fy * along + fx * aside, radius });
    const far = max(0.6, scale);
    return [at(0, 16 * far, 10 * far), at(0, -16 * far, 10 * far), at(-14 * far, 0, 5), at(-12.5 * far, 10 * far, 4), at(-8.5 * far, -7 * far, 4)];
}

/** Put seams and crystal fields on the land: the same kinds equally far from every start, and some that nobody is near. */
function placeSites(rng, plan, landAt) {
    const { width, height, starts, scale } = plan;
    const sites = [];
    const near80 = 84 * scale;
    const wet = (x, y, r) => {
        let bad = 0;
        for (let k = 0; k < 9; k++) {
            const px = x + ((k % 3) - 1) * r * 0.8;
            const py = y + (floor(k / 3) - 1) * r * 0.8;
            const { lake, ridge } = landAt(px, py);
            if (lake > 0) bad += 1;
            if (ridge > 0.1) bad += 0.5;
        }
        return bad / 9;
    };
    /** How badly a place suits: under 1 is fine, and Infinity is not allowed. */
    const badness = (x, y, room, owner) => {
        const edge = room + 3;
        if (x < edge || y < edge || x > width - 1 - edge || y > height - 1 - edge) return Infinity;
        let bad = wet(x, y, room);
        for (const other of sites) {
            const gap = dist(x, y, other.x, other.y) - room - other.room;
            if (gap < 2) return Infinity;
            if (gap < 12) bad += (12 - gap) / 24;
        }
        starts.forEach((start, i) => {
            const away = dist(x, y, start.x, start.y);
            if (away < (26 + room) * scale && i !== owner) bad += 100;
            else if (i !== owner && away < near80) bad += 2;
        });
        return bad;
    };
    for (const want of PER_START) {
        const away = (want.from + rng() * (want.to - want.from)) * scale;
        const room = max(5, want.room * max(0.7, scale));
        starts.forEach((start, owner) => {
            let best = null;
            for (let k = 0; k < 40; k++) {
                const [dx, dy] = randomDirection(rng);
                const x = round(start.x + dx * away);
                const y = round(start.y + dy * away);
                if (plan.doors[owner].some((d) => dist(x, y, d.x, d.y) < d.radius + room + 1)) continue;
                const bad = badness(x, y, room, owner);
                if (bad < Infinity && (!best || bad < best.bad)) best = { bad, x, y };
                if (best && best.bad < 0.15) break;
            }
            if (best) sites.push({ ...want, room, owner, x: best.x, y: best.y });
        });
    }
    // The prize in the middle: rich crystal about equally far from everyone
    let prize = null;
    for (let k = 0; k < 60; k++) {
        const x = round(width / 2 + (rng() * 2 - 1) * width * 0.16);
        const y = round(height / 2 + (rng() * 2 - 1) * height * 0.16);
        const ways = starts.map((s) => dist(x, y, s.x, s.y));
        const uneven = (max(...ways) - min(...ways)) / max(...ways);
        const bad = badness(x, y, 11, -1) + uneven * 8;
        if (bad < Infinity && (!prize || bad < prize.bad)) prize = { bad, x, y };
    }
    if (prize) sites.push({ kind: "blue", radius: 2, room: 11, owner: -1, x: prize.x, y: prize.y });
    // Far from everyone, for those who go out for it
    const spare = floor((width * height) / (128 * 128)) - starts.length;
    for (let n = 0; n < spare; n++) {
        const copper = n % 2 === 0;
        const room = copper ? 17 : 8;
        let best = null;
        for (let k = 0; k < 24; k++) {
            const x = round(rng() * width);
            const y = round(rng() * height);
            const bad = badness(x, y, room, -1);
            if (bad < 1 && (!best || bad < best.bad)) best = { bad, x, y };
        }
        if (!best) continue;
        sites.push(copper
            ? { kind: "copper", role: "copper-outer", room, owner: -1, x: best.x, y: best.y }
            : { kind: "green", radius: 3, room, owner: -1, x: best.x, y: best.y });
    }
    return sites;
}

/**
 * Cheapest ways over a coarse grid: `from` and `cost` are cells, `done(cell)`
 * ends the search. Returns the cells from the start to the end, or null.
 */
function cheapestWay(grid, from, cost, done) {
    const { cols, rows } = grid;
    const n = cols * rows;
    const best = new Float64Array(n).fill(Infinity);
    const back = new Int32Array(n).fill(-1);
    const heap = [from];
    const key = [0];
    best[from] = 0;
    const swap = (a, b) => {
        [heap[a], heap[b]] = [heap[b], heap[a]];
        [key[a], key[b]] = [key[b], key[a]];
    };
    const before = (a, b) => key[a] < key[b] || (key[a] === key[b] && heap[a] < heap[b]);
    while (heap.length > 0) {
        const cell = heap[0];
        const k = key[0];
        const lastCell = heap.pop();
        const lastKey = key.pop();
        if (heap.length > 0) {
            heap[0] = lastCell;
            key[0] = lastKey;
            for (let i = 0; ;) {
                let least = i;
                if (2 * i + 1 < heap.length && before(2 * i + 1, least)) least = 2 * i + 1;
                if (2 * i + 2 < heap.length && before(2 * i + 2, least)) least = 2 * i + 2;
                if (least === i) break;
                swap(i, least);
                i = least;
            }
        }
        if (k > best[cell]) continue;
        if (done(cell)) {
            const way = [];
            for (let at = cell; at >= 0; at = back[at]) way.push(at);
            return way.reverse();
        }
        const cx = cell % cols;
        const cy = (cell - cx) / cols;
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const nx = cx + dx;
                const ny = cy + dy;
                if ((dx === 0 && dy === 0) || nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
                const next = ny * cols + nx;
                const total = k + cost[next] * (dx && dy ? 1.4142135623730951 : 1);
                if (total >= best[next]) continue;
                best[next] = total;
                back[next] = cell;
                let i = heap.push(next) - 1;
                key.push(total);
                while (i > 0 && before(i, (i - 1) >> 1)) {
                    swap(i, (i - 1) >> 1);
                    i = (i - 1) >> 1;
                }
            }
        }
    }
    return null;
}

/** Grid steps to a line that bends gently, its two ends unmoved. */
function smoothWay(grid, cells, rounds) {
    let line = cells.map((cell) => {
        const cx = cell % grid.cols;
        return [(cx + 0.5) * grid.step, ((cell - cx) / grid.cols + 0.5) * grid.step];
    });
    for (let k = 0; k < rounds; k++) {
        line = line.map(([x, y], i) => (i === 0 || i === line.length - 1
            ? [x, y]
            : [(line[i - 1][0] + 2 * x + line[i + 1][0]) / 4, (line[i - 1][1] + 2 * y + line[i + 1][1]) / 4]));
    }
    return line;
}

/** Ease the bends of a line again, leaving the points in `fixed` where they are. */
function easeLine(line, fixed, rounds) {
    for (let k = 0; k < rounds; k++) {
        const old = line.map((p) => [...p]);
        for (let i = 1; i < line.length - 1; i++) {
            if (fixed[i]) continue;
            for (const a of [0, 1]) line[i][a] = (old[i - 1][a] + 2 * old[i][a] + old[i + 1][a]) / 4;
        }
    }
}

/**
 * Bridges run straight from bank to bank, due east or due south: the road bends
 * on dry land. Roads that cross near the same place share one bridge. Changes
 * the line and marks the points on a straight bridge in the returned array.
 */
function straightenCrossings(line, wetAt, bridges) {
    const fixed = new Uint8Array(line.length);
    const wet = line.map(([x, y]) => wetAt(x, y));
    for (let i = 1; i < line.length - 1; i++) {
        if (!wet[i] || fixed[i]) continue;
        let last = i;
        for (let k = i; k < line.length - 1 && k - last <= 3; k++) if (wet[k]) last = k;
        let a = max(1, i - 2);
        let b = min(line.length - 2, last + 2);
        const [ax, ay] = line[a];
        const [bx, by] = line[b];
        const near = bridges.find((o) => min(ax, bx) <= o.x1 + 4 && max(ax, bx) >= o.x0 - 4 && min(ay, by) <= o.y1 + 4 && max(ay, by) >= o.y0 - 4);
        const across = near ? near.across : abs(bx - ax) >= abs(by - ay) ? 1 : 0; // the coordinate that stays the same
        let at = 0;
        for (let k = a; k <= b; k++) at += line[k][across];
        at = near ? near.at : round(at / (b - a + 1));
        if (abs(line[a][across] - at) > 10 || abs(line[b][across] - at) > 10) {
            i = last;
            continue;
        }
        const moved = (k) => (across === 1 ? [line[k][0], at] : [at, line[k][1]]);
        // On until the whole width of the road is ashore, and one step further
        const ashore = (k) => {
            const [x, y] = moved(k);
            return [-1, 0, 1].every((side) => !(across === 1 ? wetAt(x, y + side) : wetAt(x + side, y)));
        };
        for (let k = 0; k < 9 && a > 1 && !(ashore(a) && ashore(a + 1)); k++) a--;
        for (let k = 0; k < 9 && b < line.length - 2 && !(ashore(b) && ashore(b - 1)); k++) b++;
        for (let k = a; k <= b; k++) {
            line[k] = moved(k);
            fixed[k] = 1;
        }
        if (!near) {
            bridges.push({
                across, at,
                x0: min(line[a][0], line[b][0]), x1: max(line[a][0], line[b][0]),
                y0: min(line[a][1], line[b][1]), y1: max(line[a][1], line[b][1])
            });
        }
        i = b;
    }
    easeLine(line, fixed, 4);
    return fixed;
}

/** Call `visit(index, distance, along)` for every tile within `reach(along)` of a line; `along` runs from 0 to 1. */
function alongLine(line, width, height, reach, visit) {
    for (let i = 1; i < line.length; i++) {
        const [ax, ay] = line[i - 1];
        const [bx, by] = line[i];
        const along = i / (line.length - 1);
        const r = reach(along);
        const lx = bx - ax;
        const ly = by - ay;
        const length2 = lx * lx + ly * ly || 1;
        for (let y = max(0, floor(min(ay, by) - r)); y <= min(height - 1, max(ay, by) + r); y++) {
            for (let x = max(0, floor(min(ax, bx) - r)); x <= min(width - 1, max(ax, bx) + r); x++) {
                const t = clamp01(((x - ax) * lx + (y - ay) * ly) / length2);
                const d = dist(x, y, ax + lx * t, ay + ly * t);
                if (d <= r) visit(y * width + x, d, along);
            }
        }
    }
}

/**
 * Plan a map: starts, hills, lakes, rivers, seams, crystal and roads.
 * `attempt` asks for another map from the same seed.
 */
export function planNaturalMap({ width, height, playerCount, climate, seed, attempt = 1, noise }) {
    const rng = createRngFn((Math.imul(seed >>> 0, 31) + attempt * 7919 + 4001) >>> 0);
    const size = min(width, height);
    const scale = min(1, size / 256);
    const look = CLIMATES[climate] || CLIMATES.temperate;
    const ox = attempt * 613;
    const oy = attempt * 977;
    const starts = placeStarts(rng, width, height, playerCount, scale);
    const plan = { width, height, size, scale, climate, look, starts, doors: starts.map((s) => doorstep(s, scale)) };

    const quiet = (x, y, near, far) => {
        let q = 1;
        for (const s of starts) q = min(q, fade(dist(x, y, s.x, s.y), near * scale, far * scale));
        return q;
    };
    const broad = max(70, size / 3.2);
    /** Lakes where `lake` is above 0, and ranges of hills where `ridge` is above 0. */
    const landAt = (x, y) => {
        const u = x + ox;
        const v = y + oy;
        // A range is a line where one broad noise passes through zero, and it runs out where the other is low
        const crest = 1 - abs(noise.moisture(u / broad, v / broad)) * 4.5;
        const range = clamp01(crest) * clamp01(noise.moisture(u / broad + 71, v / broad - 29) * 1.6 + 0.55);
        const ridge = range * quiet(x, y, 34, 52) + layered(noise.elevation, u + 700, v - 400, 40) * 0.12 * range;
        // Lakes gather in the lower half of the country instead of lying everywhere alike
        const low = noise.elevation(u / (broad * 1.6) - 33, v / (broad * 1.6) + 47) * 0.3;
        const lake = layered(noise.elevation, u, v, 78) + low - look.water - 0.1 - ridge - (1 - quiet(x, y, 24, 40));
        return { ridge, lake };
    };
    plan.landAt = landAt;
    plan.sites = placeSites(rng, plan, landAt);

    const clear = [
        ...starts.map((s) => ({ x: s.x, y: s.y, radius: 18 * max(0.7, scale) })),
        ...plan.sites.map((s) => ({ x: s.x, y: s.y, radius: s.room }))
    ];
    plan.clear = clear;

    const step = size >= 512 ? 4 : 2;
    const grid = { step, cols: Math.ceil(width / step), rows: Math.ceil(height / step) };
    const cells = grid.cols * grid.rows;
    const cellAt = (x, y) => min(grid.rows - 1, max(0, floor(y / step))) * grid.cols + min(grid.cols - 1, max(0, floor(x / step)));
    const ridges = new Float32Array(cells);
    const water = new Uint8Array(cells);
    for (let c = 0; c < cells; c++) {
        const cx = c % grid.cols;
        const land = landAt((cx + 0.5) * step, ((c - cx) / grid.cols + 0.5) * step);
        ridges[c] = land.ridge;
        water[c] = land.lake > 0 ? 1 : 0;
    }
    const around = (spot, extra, visit) => {
        const r = spot.radius + extra;
        for (let cy = max(0, floor((spot.y - r) / step)); cy <= min(grid.rows - 1, (spot.y + r) / step); cy++) {
            for (let cx = max(0, floor((spot.x - r) / step)); cx <= min(grid.cols - 1, (spot.x + r) / step); cx++) {
                const d = dist((cx + 0.5) * step, (cy + 0.5) * step, spot.x, spot.y);
                if (d <= r) visit(cy * grid.cols + cx, d);
            }
        }
    };

    // Rivers: from a spring in the hills, by the lowest land, out over the map's edge
    const riverCount = climate === "desert" ? (rng() < 0.5 ? 1 : 0) : max(1, round((width * height) / (300 * 300)));
    const riverCost = new Float32Array(cells);
    for (let c = 0; c < cells; c++) {
        const cx = c % grid.cols;
        const cy = (c - cx) / grid.cols;
        const x = (cx + 0.5) * step;
        const y = (cy + 0.5) * step;
        riverCost[c] = 1 + 5 * max(0, ridges[c]) + 3.5 * abs(noise.detail((x + ox) / 34, (y + oy) / 34)) - (water[c] ? 0.5 : 0);
    }
    for (const spot of clear) around(spot, 7, (c) => { riverCost[c] += 60; });
    for (const s of starts) around({ x: s.x, y: s.y, radius: 36 * scale }, 0, (c) => { riverCost[c] += 25; });
    plan.rivers = [];
    for (let k = 0; k < riverCount; k++) {
        let spring = null;
        for (let t = 0; t < 40; t++) {
            const x = width * (0.18 + rng() * 0.64);
            const y = height * (0.18 + rng() * 0.64);
            const c = cellAt(x, y);
            if (riverCost[c] > 20) continue;
            const good = ridges[c] + rng() * 0.2;
            if (!spring || good > spring.good) spring = { c, good, x, y };
        }
        if (!spring) continue;
        const least = size * 0.55;
        const way = cheapestWay(grid, spring.c, riverCost, (c) => {
            const cx = c % grid.cols;
            const cy = (c - cx) / grid.cols;
            return (cx === 0 || cy === 0 || cx === grid.cols - 1 || cy === grid.rows - 1)
                && dist((cx + 0.5) * step, (cy + 0.5) * step, spring.x, spring.y) >= least;
        });
        if (!way) continue;
        const line = smoothWay(grid, way, 4);
        // Out past the last tile, so the water runs off the map
        const [ex, ey] = line[line.length - 1];
        line.push([ex < 4 ? -4 : ex > width - 5 ? width + 3 : ex, ey < 4 ? -4 : ey > height - 5 ? height + 3 : ey]);
        const mouth = 3 + min(2, size / 320) + (climate === "wetland" ? 0.8 : 0) - (climate === "desert" ? 1.2 : 0);
        const fords = [0.3 + rng() * 0.12, 0.66 + rng() * 0.12];
        plan.rivers.push({ line, half: (along) => 1.3 + (mouth - 1.3) * sqrt(along), fords });
        // The next river keeps its distance, or joins this one
        for (const cell of way) riverCost[cell] = 0.2;
    }
    plan.riverHalf = new Float32Array(width * height).fill(99); // how far beyond the bank; below 0 is water
    plan.ford = new Uint8Array(width * height);
    for (const river of plan.rivers) {
        alongLine(river.line, width, height, (along) => river.half(along) + 6, (i, d, along) => {
            plan.riverHalf[i] = min(plan.riverHalf[i], d - river.half(along));
        });
    }
    // Shallows, to cross without a bridge: five tiles of bank to bank gravel, straight across the stream
    for (const { line, half, fords } of plan.rivers) {
        for (const along of fords) {
            const k = min(line.length - 3, max(2, round(along * (line.length - 1))));
            const [x, y] = line[k];
            const flow = dist(...line[k - 2], ...line[k + 2]) || 1;
            const fx = (line[k + 2][0] - line[k - 2][0]) / flow;
            const fy = (line[k + 2][1] - line[k - 2][1]) / flow;
            if (landAt(x, y).lake > -0.06) continue;
            const r = half(along) + 3;
            for (let ty = max(0, floor(y - r)); ty <= min(height - 1, y + r); ty++) {
                for (let tx = max(0, floor(x - r)); tx <= min(width - 1, x + r); tx++) {
                    if (dist(tx, ty, x, y) <= r && abs((tx - x) * fx + (ty - y) * fy) <= 2.5) plan.ford[ty * width + tx] = 1;
                }
            }
        }
    }
    for (let c = 0; c < cells; c++) {
        const cx = c % grid.cols;
        const x = min(width - 1, floor((cx + 0.5) * step));
        const y = min(height - 1, floor(((c - cx) / grid.cols + 0.5) * step));
        if (plan.riverHalf[y * width + x] < 0.7) water[c] = 1;
    }

    // Roads: the cheapest way over the land; a road that is there already is cheaper than a new one
    const roadCost = new Float32Array(cells);
    for (let c = 0; c < cells; c++) {
        const cx = c % grid.cols;
        const cy = (c - cx) / grid.cols;
        const side = min(cx, cy, grid.cols - 1 - cx, grid.rows - 1 - cy) * step;
        const x = (cx + 0.5) * step;
        const y = (cy + 0.5) * step;
        roadCost[c] = 1 + 9 * max(0, ridges[c]) + (water[c] ? 14 : 0) + (side < 8 ? 12 : 0)
            + 1.2 * abs(noise.detail((x - oy) / 26, (y + ox) / 26));
    }
    // Keep a few tiles off the bank, so a road crosses water or stays clear of it
    const banks = new Set();
    for (let c = 0; c < cells; c++) {
        if (!water[c]) continue;
        const cx = c % grid.cols;
        around({ x: (cx + 0.5) * step, y: ((c - cx) / grid.cols + 0.5) * step, radius: 5.7 }, 0, (k) => { if (!water[k]) banks.add(k); });
    }
    for (const c of banks) roadCost[c] += 5;
    for (const door of plan.doors) for (const spot of door) around(spot, 2.5, (c) => { roadCost[c] += 40; });
    for (const site of plan.sites) {
        around({ x: site.x, y: site.y, radius: site.kind === "blue" ? site.room + 4 : site.room }, 1, (c) => { roadCost[c] += 40; });
    }
    plan.roads = [];
    const bridges = [];
    const wetAt = (x, y) => {
        const tx = min(width - 1, max(0, round(x)));
        const ty = min(height - 1, max(0, round(y)));
        if (clear.some((c) => dist(tx, ty, c.x, c.y) < c.radius)) return false;
        return plan.riverHalf[ty * width + tx] < 0.5 || landAt(tx, ty).lake > 0;
    };
    const isRoad = new Uint8Array(cells);
    const lay = (from, done) => {
        const way = cheapestWay(grid, from, roadCost, done);
        if (!way || way.length < 2) return;
        const line = smoothWay(grid, way, 3);
        plan.roads.push({ line, fixed: straightenCrossings(line, wetAt, bridges) });
        for (const c of way) {
            if (!isRoad[c]) roadCost[c] *= 0.3;
            isRoad[c] = 1;
        }
    };
    // Starts first: each to its neighbour round the map, and with four or more also across it
    const pairs = [];
    for (let i = 1; i < starts.length; i++) pairs.push([i - 1, i]);
    if (starts.length > 2) pairs.push([starts.length - 1, 0]);
    if (starts.length > 3) pairs.push([0, starts.length >> 1]);
    for (const [a, b] of pairs) {
        const goal = cellAt(starts[b].x, starts[b].y);
        lay(cellAt(starts[a].x, starts[a].y), (c) => c === goal);
    }
    // Then every copper pit, by the shortest way to a road
    for (const site of plan.sites) {
        if (site.kind !== "copper") continue;
        // Begin beside the pit: on the side of the nearest start
        const near = starts.reduce((a, b) => (dist(site.x, site.y, a.x, a.y) <= dist(site.x, site.y, b.x, b.y) ? a : b));
        const away = dist(site.x, site.y, near.x, near.y) || 1;
        const out = site.room + 2;
        lay(cellAt(site.x + (near.x - site.x) / away * out, site.y + (near.y - site.y) / away * out), (c) => isRoad[c] === 1);
    }
    // And out of the map on two sides, to the rest of the country
    for (let k = 0; k < 2; k++) {
        const [dx, dy] = randomDirection(rng);
        const r = min(width / 2 / max(abs(dx), 0.001), height / 2 / max(abs(dy), 0.001)) - 1;
        lay(cellAt(width / 2 + dx * r, height / 2 + dy * r), (c) => isRoad[c] === 1);
    }
    plan.roadDist = new Float32Array(width * height).fill(99);
    plan.bridgeDist = new Float32Array(width * height).fill(99); // below 0 a tile of water carries the road
    for (const { line, fixed } of plan.roads) {
        const last = line.length - 1;
        alongLine(line, width, height, () => LANE + 1, (i, d, along) => {
            const k = round(along * last);
            const straight = fixed[k] && fixed[k - 1];
            plan.roadDist[i] = min(plan.roadDist[i], d);
            plan.bridgeDist[i] = min(plan.bridgeDist[i], d - (straight ? BRIDGE : SLANTING_BRIDGE));
        });
    }
    return plan;
}

/** Draw a planned map as rows of tile ids. */
export function drawNaturalTerrain(plan, { noise, onRow = () => {} }) {
    const { width, height, look, clear, starts, scale } = plan;
    const n = width * height;
    const terrain = [];
    const wood = new Float32Array(n).fill(-9); // how far above the line for trees
    plan.ridge = new Float32Array(n);
    for (let y = 0; y < height; y++) {
        const row = new Array(width);
        for (let x = 0; x < width; x++) {
            const i = y * width + x;
            const { ridge, lake } = plan.landAt(x, y);
            plan.ridge[i] = ridge;
            const open = clear.some((c) => (x - c.x) * (x - c.x) + (y - c.y) * (y - c.y) < c.radius * c.radius);
            const river = plan.riverHalf[i];
            const bank = min(river, -lake * 22);
            const road = plan.roadDist[i];
            const wet = !open && bank < 0 && !(plan.ford[i] && lake <= 0);
            if (wet && plan.bridgeDist[i] < 0) row[x] = "bridge-1";
            else if (road < ROAD) row[x] = "road-1";
            else if (wet) row[x] = "water-1";
            else if (!open && bank < 1.6) row[x] = "shore-1";
            else {
                // Woods stand at the foot of the hills and along the water
                const foot = ridge > 0.02 && ridge < 0.3 ? 0.16 : 0;
                const damp = bank < 9 ? 0.14 * (1 - bank / 9) : 0;
                const deep = noise.temperature(x / 130 - 60, y / 130 + 80) * 0.34;
                const trees = layered(noise.temperature, x, y, 34) * 0.8 + deep + foot + damp - look.trees - 0.03;
                if (!open && road >= LANE && ridge < 0.34) wood[i] = trees;
                row[x] = wood[i] > 0
                    ? "tree-1"
                    : layered(noise.temperature, x + 900, y, 40) > 0.15 ? look.earth : look.ground;
            }
        }
        terrain.push(row);
        onRow((y + 1) / height);
    }
    evenOutWoods(terrain, wood, starts, scale, look.ground);
    dropCrumbs(terrain, look.ground);
    return terrain;
}

/** Real land has no puddle of three tiles, no lone tree and no beach without water: patches that small become ground. */
function dropCrumbs(terrain, ground) {
    const width = terrain[0].length;
    const height = terrain.length;
    const kindAt = (i) => terrain[(i - (i % width)) / width][i % width];
    const patches = (kinds, least) => {
        const seen = new Uint8Array(width * height);
        for (let from = 0; from < width * height; from++) {
            if (seen[from] || !kinds.includes(kindAt(from))) continue;
            const patch = [from];
            let edge = false;
            seen[from] = 1;
            for (let k = 0; k < patch.length; k++) {
                const i = patch[k];
                const x = i % width;
                if (x === 0 || x === width - 1 || i < width || i >= width * (height - 1)) edge = true;
                for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
                    if (j < 0 || j >= width * height || seen[j] || !kinds.includes(kindAt(j))) continue;
                    seen[j] = 1;
                    patch.push(j);
                }
            }
            if (patch.length >= least || edge || patch.some((i) => kindAt(i) === "bridge-1")) continue;
            for (const i of patch) terrain[(i - (i % width)) / width][i % width] = ground;
        }
    };
    patches(["water-1", "bridge-1"], 14);
    patches(["tree-1"], 5);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (terrain[y][x] !== "shore-1") continue;
            let byWater = false;
            for (let dy = -3; dy <= 3 && !byWater; dy++) {
                for (let dx = -3; dx <= 3; dx++) {
                    const near = terrain[y + dy]?.[x + dx];
                    if (near === "water-1" || near === "bridge-1") byWater = true;
                }
            }
            if (!byWater) terrain[y][x] = ground;
        }
    }
    // No water without a shore, also where a clearing cuts into a lake
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (!/^(sand|dirt)-/.test(terrain[y][x])) continue;
            if ([terrain[y - 1]?.[x], terrain[y + 1]?.[x], terrain[y][x - 1], terrain[y][x + 1]].includes("water-1")) terrain[y][x] = "shore-1";
        }
    }
}

/**
 * The same open ground round every start: where one has more trees and water
 * than the start with the least, its thinnest woods make way.
 */
function evenOutWoods(terrain, wood, starts, scale, ground) {
    const width = terrain[0].length;
    const height = terrain.length;
    for (const [from, to] of [[0, 26], [26, 35]]) {
        const zones = starts.map((s) => {
            const r = to * scale;
            const trees = [];
            let shut = 0;
            for (let y = max(0, floor(s.y - r)); y <= min(height - 1, s.y + r); y++) {
                for (let x = max(0, floor(s.x - r)); x <= min(width - 1, s.x + r); x++) {
                    const d = dist(x, y, s.x, s.y);
                    if (d > r || d <= from * scale) continue;
                    const kind = terrain[y][x];
                    if (kind === "tree-1") trees.push([wood[y * width + x], x, y]);
                    if (kind === "tree-1" || kind === "water-1") shut++;
                }
            }
            trees.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1]);
            return { trees, shut };
        });
        const least = min(...zones.map((z) => z.shut));
        for (const { trees, shut } of zones) {
            for (const [, x, y] of trees.slice(0, shut - least)) terrain[y][x] = ground;
        }
    }
}

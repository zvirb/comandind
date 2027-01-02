/**
 * Roads as lines (M104). On the map a road is a band of tiles, so a road that runs at an angle goes in steps. Here the
 * band is thinned to its middle, the middles are joined through bends and crossings and smoothed, and the picture of a
 * road follows those lines: `roadSurface.js` paints edges and wheel tracks by the distance to them.
 * Everything comes from the tiles alone, so each worker and each chunk sees the same lines.
 */

import { TERRAIN } from "../map/TileMap.js";

const STEP = 0.5; // tiles between two points of a line
const MIN_HALF = 0.55;
const MAX_HALF = 2.1; // wider places are open trodden ground beside the road
const TURN_COS = -0.77; // two ways go on through a crossing if they meet at 140 degrees or more

const isRoad = (t) => t === TERRAIN.ROAD || t === TERRAIN.BRIDGE;
const N8X = [0, 1, 1, 1, 0, -1, -1, -1]; // clockwise from the north
const N8Y = [-1, -1, 0, 1, 1, 1, 0, -1];

const cache = new WeakMap(); // tiles -> { sum, lines }

/** The lines of all roads of a map, worked out again only when a road tile changed. */
export const roadLinesOf = (grid) => roadPlanOf(grid).lines;

/** `lines`: all roads of a map. `yards`: the starts that a road runs into, each `{ x, y }` (M106). */
export function roadPlanOf(grid) {
    const { tiles, width, height, startingPositions: starts = [] } = grid;
    let sum = 2166136261;
    for (let i = 0; i < tiles.length; i++) if (isRoad(tiles[i])) sum = Math.imul(sum ^ i, 16777619);
    for (const start of starts) sum = Math.imul(sum ^ (Math.trunc(start.y) * width + Math.trunc(start.x)), 16777619);
    const known = cache.get(tiles);
    if (known && known.sum === sum && known.width === width) return known.plan;
    const lines = traceRoadLines(tiles, width, height);
    const plan = { lines, yards: runIntoStarts(lines, starts) };
    cache.set(tiles, { sum, width, plan });
    return plan;
}

const START_REACH = 7; // tiles; the map maker clears 3.5 around each start, which cuts the roads there
const PAST_START = 1.6;
const PASSES = 6.5;

/** Roads that end beside a start run on into it. Only the picture: on the map that ground stays free to build on. */
function runIntoStarts(lines, starts) {
    const yards = [];
    for (const start of starts) {
        const cx = Math.trunc(start.x) + 0.5, cy = Math.trunc(start.y) + 0.5;
        let joined = false;
        const passes = [];
        for (const line of lines) {
            let runsIn = false;
            for (const atEnd of [false, true]) {
                if (!(atEnd ? line.openEnd : line.openStart)) continue;
                const n = line.x.length;
                const last = atEnd ? n - 1 : 0;
                const back = atEnd ? Math.max(0, n - 7) : Math.min(n - 1, 6);
                const x = line.x[last], y = line.y[last];
                const away = Math.hypot(cx - x, cy - y);
                const len = Math.hypot(x - line.x[back], y - line.y[back]);
                if (away > START_REACH || away < 0.5 || len < 0.1) continue;
                const dx = (x - line.x[back]) / len, dy = (y - line.y[back]) / len;
                if (dx * (cx - x) + dy * (cy - y) < away * 0.35) continue; // it leads past the start
                const px = x + dx * away * 0.45, py = y + dy * away * 0.45;
                const more = [];
                const steps = Math.max(2, Math.round(away / STEP));
                for (let k = 1; k <= steps; k++) {
                    const t = k / steps, r = 1 - t;
                    more.push([r * r * x + 2 * r * t * px + t * t * cx, r * r * y + 2 * r * t * py + t * t * cy]);
                }
                const ex = cx - px, ey = cy - py, el = Math.hypot(ex, ey) || 1;
                for (let d = STEP; d <= PAST_START; d += STEP) more.push([cx + ex / el * d, cy + ey / el * d]);
                const width = line.half[back];
                const add = (old, values) => Float32Array.from(atEnd ? [...old, ...values] : [...values.reverse(), ...old]);
                line.x = add(line.x, more.map((p) => p[0]));
                line.y = add(line.y, more.map((p) => p[1]));
                line.half = add(line.half, more.map(() => width));
                runsIn = joined = true;
            }
            if (runsIn) continue;
            // A road that passes close by gets a short way in
            let least = PASSES;
            let k = -1;
            for (let i = 0; i < line.x.length; i++) {
                const d = Math.hypot(cx - line.x[i], cy - line.y[i]);
                if (d < least) { least = d; k = i; }
            }
            if (k >= 0) passes.push({ line, k, least });
        }
        const ways = [];
        for (const { line, k, least } of passes.sort((a, b) => a.least - b.least)) {
            joined = true;
            const x = line.x[k], y = line.y[k];
            // One way in is enough for roads that lie side by side
            if (least < 1.5 || ways.some((way) => Math.hypot(way.x[0] - x, way.y[0] - y) < 4)) continue;
            const dx = (cx - x) / least, dy = (cy - y) / least;
            const steps = Math.ceil((least + PAST_START) / STEP);
            const along = Array.from({ length: steps + 1 }, (_, i) => i / steps * (least + PAST_START));
            ways.push({
                x: Float32Array.from(along, (d) => x + dx * d),
                y: Float32Array.from(along, (d) => y + dy * d),
                half: new Float32Array(steps + 1).fill(Math.min(1.1, line.half[k])),
                closed: false, openStart: false, openEnd: true
            });
        }
        lines.push(...ways);
        if (joined) yards.push({ x: cx, y: cy });
    }
    return yards;
}

/** Zhang-Suen thinning: the middle of each band, one tile wide. */
function thin(mask, w, cells) {
    const skel = Uint8Array.from(mask);
    const at = (i, k) => skel[i + N8X[k] + N8Y[k] * w];
    let alive = cells;
    for (let round = 0, changed = true; changed && round < 64; round++) {
        changed = false;
        for (let half = 0; half < 2; half++) {
            const off = [];
            for (const i of alive) {
                let count = 0;
                let turns = 0;
                for (let k = 0; k < 8; k++) {
                    const v = at(i, k);
                    count += v;
                    if (!v && at(i, (k + 1) & 7)) turns++;
                }
                if (count < 2 || count > 6 || turns !== 1) continue;
                const n = at(i, 0), e = at(i, 2), s = at(i, 4), west = at(i, 6);
                if (half === 0 ? (n && e && s) || (e && s && west) : (n && e && west) || (n && s && west)) continue;
                off.push(i);
            }
            for (const i of off) skel[i] = 0;
            if (off.length > 0) {
                changed = true;
                alive = alive.filter((i) => skel[i]);
            }
        }
    }
    return { skel, alive };
}

/** Neighbours along the line. A diagonal counts only where no straight step leads round the corner. */
function linked(skel, w, i) {
    const out = [];
    for (let k = 0; k < 8; k++) {
        const j = i + N8X[k] + N8Y[k] * w;
        if (!skel[j]) continue;
        if ((k & 1) && (skel[i + N8X[k]] || skel[i + N8Y[k] * w])) continue;
        out.push(j);
    }
    return out;
}

/** How far the road reaches from a point in one direction, in tiles. */
function reach(inside, x, y, dx, dy, most) {
    for (let d = 0.25; d <= most; d += 0.25) if (!inside(x + dx * d, y + dy * d)) return d - 0.125;
    return most;
}

const lengthOf = (pts) => {
    let sum = 0;
    for (let i = 1; i < pts.length; i++) sum += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return sum;
};

/** Each value as the mean of those around it. The ends of an open line keep their place. */
function blur(values, span, closed) {
    const n = values.length;
    return values.map((_, i) => {
        const r = closed ? span : Math.min(span, i, n - 1 - i);
        let sum = 0;
        let weight = 0;
        for (let k = -r; k <= r; k++) {
            const w = r + 1 - Math.abs(k);
            sum += values[(i + k + n) % n] * w;
            weight += w;
        }
        return sum / weight;
    });
}

function resample(pts, closed) {
    const all = closed ? [...pts, pts[0]] : pts;
    const total = lengthOf(all);
    const count = Math.max(1, Math.round(total / STEP));
    const out = [];
    let seg = 1;
    let before = 0;
    for (let i = 0; i <= count; i++) {
        const want = (total * i) / count;
        let len = Math.hypot(all[seg][0] - all[seg - 1][0], all[seg][1] - all[seg - 1][1]);
        while (seg < all.length - 1 && before + len < want) {
            before += len;
            seg++;
            len = Math.hypot(all[seg][0] - all[seg - 1][0], all[seg][1] - all[seg - 1][1]);
        }
        const t = len > 0 ? Math.min(1, (want - before) / len) : 0;
        out.push([all[seg - 1][0] + (all[seg][0] - all[seg - 1][0]) * t, all[seg - 1][1] + (all[seg][1] - all[seg - 1][1]) * t]);
    }
    if (closed) out.pop();
    return out;
}

/** The direction of a line at point `i`, over a few points so that single steps don't show. */
function tangent(pts, i, closed, span = 2) {
    const n = pts.length;
    const a = pts[closed ? (i - span + n * span) % n : Math.max(0, i - span)];
    const b = pts[closed ? (i + span) % n : Math.min(n - 1, i + span)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
}

/**
 * @returns {Array<{ x: Float32Array, y: Float32Array, half: Float32Array, closed: boolean, openStart: boolean, openEnd: boolean }>}
 * points in tiles, half the width of the road at each, and which ends lie in open country (the others meet a road)
 */
export function traceRoadLines(tiles, width, height) {
    const w = width + 2; // a rim of nothing, so that no neighbour needs a check
    const h = height + 2;
    const mask = new Uint8Array(w * h);
    const cells = [];
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (!isRoad(tiles[y * width + x])) continue;
            const i = (y + 1) * w + x + 1;
            mask[i] = 1;
            cells.push(i);
        }
    }
    if (cells.length === 0) return [];
    const inside = (x, y) => x >= 0 && y >= 0 && x < width && y < height && mask[(Math.floor(y) + 1) * w + Math.floor(x) + 1] === 1;
    const { skel, alive } = thin(mask, w, cells);
    const place = (i) => [(i % w) - 0.5, Math.floor(i / w) - 0.5];
    const halfAt = (x, y) => {
        let least = Infinity;
        for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) / 4;
            const dx = Math.cos(a), dy = Math.sin(a);
            least = Math.min(least, (reach(inside, x, y, dx, dy, 6) + reach(inside, x, y, -dx, -dy, 6)) / 2);
        }
        return least;
    };

    // Ways between the places where lines meet or end
    const links = new Map(alive.map((i) => [i, linked(skel, w, i)]));
    const node = new Map(); // tile -> number of its meeting place
    const nodes = []; // { x, y, ways }
    for (const i of alive) {
        if (links.get(i).length === 2) continue;
        const [x, y] = place(i);
        node.set(i, nodes.length);
        nodes.push({ x, y });
    }
    let ways = [];
    const used = new Set();
    const walk = (from, next) => {
        const pts = [place(from)];
        let prev = from;
        let cur = next;
        used.add(`${from}>${next}`);
        while (cur !== from && !node.has(cur)) {
            pts.push(place(cur));
            used.add(cur);
            const on = links.get(cur).find((j) => j !== prev);
            if (on === undefined) break;
            prev = cur;
            cur = on;
        }
        pts.push(place(cur));
        used.add(`${cur}>${prev}`);
        return { pts, a: node.get(from), b: node.get(cur) };
    };
    for (const i of alive) {
        if (!node.has(i)) continue;
        if (links.get(i).length === 0) ways.push({ pts: [place(i), place(i)], a: node.get(i), b: node.get(i), dot: true });
        for (const j of links.get(i)) if (!used.has(`${i}>${j}`)) ways.push(walk(i, j));
    }
    const rings = [];
    for (const i of alive) {
        if (node.has(i) || used.has(i)) continue;
        const ring = walk(i, links.get(i)[0]);
        ring.pts.pop();
        used.add(i);
        rings.push(ring.pts);
    }

    // Meeting places so close together that the road between them is only their common middle become one
    const into = nodes.map((_, n) => n);
    const root = (n) => { while (into[n] !== n) n = into[n]; return n; };
    const degree = () => {
        const d = new Map();
        for (const way of ways) for (const n of [root(way.a), root(way.b)]) d.set(n, (d.get(n) ?? 0) + 1);
        return d;
    };
    const join = () => {
        const d = degree();
        ways = ways.filter((way) => {
            const a = root(way.a), b = root(way.b);
            if (a === b) return way.dot || lengthOf(way.pts) > 4;
            if (d.get(a) < 3 || d.get(b) < 3) return true;
            const near = Math.max(1.5, halfAt(nodes[a].x, nodes[a].y));
            if (lengthOf(way.pts) > near * 1.5) return true;
            into[b] = a;
            nodes[a].x = (nodes[a].x + nodes[b].x) / 2;
            nodes[a].y = (nodes[a].y + nodes[b].y) / 2;
            return false;
        });
    };
    join();
    // Short twigs that only reach into a corner of the band are no ways of their own
    for (let round = 0; round < 3; round++) {
        const d = degree();
        ways = ways.filter((way) => {
            if (way.dot) return true;
            const a = root(way.a), b = root(way.b);
            const open = d.get(a) === 1 ? a : d.get(b) === 1 ? b : -1;
            const meet = open === a ? b : a;
            if (open < 0 || d.get(meet) < 3) return true;
            if (lengthOf(way.pts) >= halfAt(nodes[meet].x, nodes[meet].y) * 1.6 + 1) return true;
            d.set(meet, d.get(meet) - 1);
            return false;
        });
        join();
    }

    // At each meeting place the two ways that lie most nearly in one line go on as one
    const ends = new Map();
    ways.forEach((way, k) => {
        if (way.dot) return;
        const aim = (pts) => {
            const far = pts[Math.min(pts.length - 1, 5)];
            const len = Math.hypot(far[0] - pts[0][0], far[1] - pts[0][1]) || 1;
            return [(far[0] - pts[0][0]) / len, (far[1] - pts[0][1]) / len];
        };
        for (const [n, tail, dir] of [[root(way.a), 0, aim(way.pts)], [root(way.b), 1, aim([...way.pts].reverse())]]) {
            if (!ends.has(n)) ends.set(n, []);
            ends.get(n).push({ k, tail, dir });
        }
    });
    const mate = new Map(); // "way:tail" -> "way:tail" it goes on with
    for (const list of ends.values()) {
        const pairs = [];
        for (let i = 0; i < list.length; i++) {
            for (let j = i + 1; j < list.length; j++) {
                const dot = list[i].dir[0] * list[j].dir[0] + list[i].dir[1] * list[j].dir[1];
                if (list.length === 2 || dot < TURN_COS) pairs.push([dot, list[i], list[j]]);
            }
        }
        pairs.sort((p, q) => p[0] - q[0]);
        for (const [, p, q] of pairs) {
            const a = `${p.k}:${p.tail}`, b = `${q.k}:${q.tail}`;
            if (mate.has(a) || mate.has(b) || a === b) continue;
            mate.set(a, b);
            mate.set(b, a);
        }
    }
    const raw = rings.map((pts) => ({ pts, closed: true, openStart: false, openEnd: false }));
    const seen = new Set();
    const midOf = (n) => [nodes[root(n)].x, nodes[root(n)].y];
    const pinned = (way) => way.pts.map((p, i) => (i === 0 ? midOf(way.a) : i === way.pts.length - 1 ? midOf(way.b) : p));
    ways.forEach((_, k) => {
        if (seen.has(k)) return;
        // Back to where this chain of ways begins, then along it
        let cur = k;
        let tail = 0;
        const start = new Set([k]);
        while (mate.has(`${cur}:${tail}`)) {
            const [next, side] = mate.get(`${cur}:${tail}`).split(":").map(Number);
            if (start.has(next)) break;
            start.add(next);
            cur = next;
            tail = 1 - side;
        }
        const closed = mate.has(`${cur}:${tail}`);
        const first = { way: ways[cur], tail };
        const pts = [];
        let last = null;
        for (;;) {
            seen.add(cur);
            const way = ways[cur];
            const part = tail === 0 ? pinned(way) : pinned(way).reverse();
            pts.push(...(pts.length > 0 ? part.slice(1) : part));
            last = { way, tail: 1 - tail };
            const on = mate.get(`${cur}:${1 - tail}`);
            if (!on) break;
            const [next, side] = on.split(":").map(Number);
            if (seen.has(next)) break;
            cur = next;
            tail = side;
        }
        const isOpen = ({ way, tail: side }) => (ends.get(root(side === 0 ? way.a : way.b))?.length ?? 1) <= 1;
        if (closed) pts.pop();
        raw.push({ pts, closed, openStart: !closed && isOpen(first), openEnd: !closed && isOpen(last) });
    });

    return raw.map((line) => finishLine(line, inside)).filter(Boolean);
}

/** From a chain of tiles to a smooth line in the middle of the road, with its width. */
function finishLine({ pts, closed, openStart, openEnd }, inside) {
    if (lengthOf(pts) < 0.5) {
        const [[x, y]] = pts;
        if (!openStart && !openEnd) return null;
        pts = [[x - 0.3, y], [x + 0.3, y]];
    }
    let line = resample(pts, closed);
    const smooth = (span) => {
        const xs = blur(line.map((p) => p[0]), span, closed);
        const ys = blur(line.map((p) => p[1]), span, closed);
        line = xs.map((x, i) => [x, ys[i]]);
    };
    const measure = () => line.map(([x, y], i) => {
        const [tx, ty] = tangent(line, i, closed);
        return [reach(inside, x, y, -ty, tx, 5), reach(inside, x, y, ty, -tx, 5), tx, ty];
    });
    smooth(5);
    for (let round = 0; round < 2; round++) {
        // To the middle between both edges. At crossings one side is open: there the line keeps its way
        line = measure().map(([left, right, tx, ty], i) => {
            const shift = left + right < 6 ? (left - right) / 2 : 0;
            const pin = !closed && ((i < 4 && !openStart) || (i > line.length - 5 && !openEnd));
            const move = pin ? 0 : Math.max(-0.75, Math.min(0.75, shift));
            return [line[i][0] - ty * move, line[i][1] + tx * move];
        });
        smooth(7);
    }
    // Thinning ends half a road width before the real end
    const grow = (from, back) => {
        const [x, y] = line[from];
        const [bx, by] = line[back];
        const len = Math.hypot(x - bx, y - by) || 1;
        const dx = (x - bx) / len, dy = (y - by) / len;
        const more = [];
        for (let d = STEP; d <= 4 && inside(x + dx * d, y + dy * d); d += STEP) more.push([x + dx * d, y + dy * d]);
        return more;
    };
    if (openStart) line = [...grow(0, Math.min(3, line.length - 1)).reverse(), ...line];
    if (openEnd) line = [...line, ...grow(line.length - 1, Math.max(0, line.length - 4))];
    smooth(4);

    let widths = measure().map(([left, right]) => (left + right < 7 ? (left + right) / 2 : NaN));
    const known = widths.filter((v) => !Number.isNaN(v)).sort((a, b) => a - b);
    const usual = known.length > 0 ? known[known.length >> 1] : 1.5;
    widths = blur(widths.map((v) => Math.max(MIN_HALF, Math.min(MAX_HALF, Number.isNaN(v) ? usual : v))), 6, closed);
    if (closed) {
        line.push(line[0]);
        widths.push(widths[0]);
    }
    return {
        x: Float32Array.from(line, (p) => p[0]),
        y: Float32Array.from(line, (p) => p[1]),
        half: Float32Array.from(widths),
        closed, openStart, openEnd
    };
}

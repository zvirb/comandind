/**
 * Crystal grows along cracks in the ground (M93): a main crack that bends, side
 * cracks that leave it at sharp angles, knots where they meet, gaps, and a few
 * loose crystals beside them. Rich crystal stands in a broken ring or a star of
 * cracks round the place of impact.
 *
 * Pure: the same seed and place give the same seam. Only +, -, *, / and square
 * roots, so that every browser draws the same one.
 */
import { createRngFn, deriveSeed } from "../core/seededRandom.js";

/** How many shapes are tried for one place before the best of them is taken. */
const TRIES = 40;
/** The largest difference in way to a start, as a share of today's way, that counts as the same. */
const WAY_TOLERANCE = 0.015;
/** More tiles than this for each full one, and a seam would be a meadow of sprouts. */
const MOST_TILES = 1.3; // and up to half a tile more, by chance
/** A field this near belongs to a start, and its way is matched closely. */
const NEAR = 24;
/** A crystal tile never starts smaller than this share of a full one. */
const SMALLEST = 0.2;
/** How much of the strongest turn the direction of a crack changes from one place of a map to the next. */
const STRIKE_CELL = 72;

/** A shape nearer to a full disc (1) than this is a block and not a crack. */
const MOST_ROUND = 0.72;

/** How near a shape is to a full block: 1 for a disc, 0.95 for a square or a diamond, and less the longer and looser it is. */
export function roundness(tiles) {
    const mx = tiles.reduce((a, { x }) => a + x, 0) / tiles.length;
    const my = tiles.reduce((a, { y }) => a + y, 0) / tiles.length;
    const spread = tiles.reduce((a, { x, y }) => a + (x - mx) * (x - mx) + (y - my) * (y - my), 0) / tiles.length;
    return tiles.length / (6.2832 * spread);
}

/** One text for a shape, the same when it is moved, turned or mirrored. */
export function shapeKey(tiles) {
    let best = null;
    for (let turn = 0; turn < 8; turn++) {
        const turned = tiles.map(({ x, y }) => {
            let [u, v] = turn & 1 ? [-x, y] : [x, y];
            if (turn & 2) v = -v;
            return turn & 4 ? [v, u] : [u, v];
        });
        const minU = Math.min(...turned.map(([u]) => u));
        const minV = Math.min(...turned.map(([, v]) => v));
        const key = turned.map(([u, v]) => (v - minV) * 4096 + (u - minU)).sort((a, b) => a - b).join();
        if (best === null || key < best) best = key;
    }
    return best;
}

const unit = (x, y) => {
    const d = Math.sqrt(x * x + y * y) || 1;
    return { x: x / d, y: y / d };
};
/** Turn a direction to one side; `by` is the tangent of the angle. */
const turned = (d, by) => unit(d.x - d.y * by, d.y + d.x * by);

/**
 * The way the cracks of a map run at a place: one direction for the whole map,
 * which changes slowly across it.
 */
export function strikeAt(seed, x, y) {
    const t = createRngFn(deriveSeed(seed, 9301))() * 2 - 1;
    const wide = 1 + t * t;
    const bend = (cx, cy) => createRngFn(deriveSeed(deriveSeed(seed, 9302 + cx), 77 + cy))() * 2 - 1;
    const gx = x / STRIKE_CELL;
    const gy = y / STRIKE_CELL;
    const cx = Math.floor(gx);
    const cy = Math.floor(gy);
    const fx = gx - cx;
    const fy = gy - cy;
    const top = bend(cx, cy) * (1 - fx) + bend(cx + 1, cy) * fx;
    const low = bend(cx, cy + 1) * (1 - fx) + bend(cx + 1, cy + 1) * fx;
    return turned({ x: (1 - t * t) / wide, y: 2 * t / wide }, (top * (1 - fy) + low * fy) * 0.5);
}

/** The tiles round the middle that can be reached from it over ground where crystal may grow. */
function groundFrom(x, y, reach, canGrow) {
    const size = 2 * reach + 1;
    const open = new Uint8Array(size * size);
    const first = [];
    // The very middle may lie under something: then the nearest free tile is where the ground is entered
    for (let r = 0; r <= 2 && first.length === 0; r++) {
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            if (first.length === 0 && Math.max(Math.abs(dx), Math.abs(dy)) === r && canGrow(x + dx, y + dy)) first.push([dx, dy]);
        }
    }
    const queue = first;
    for (const [dx, dy] of queue) open[(dy + reach) * size + dx + reach] = 1;
    for (let q = 0; q < queue.length; q++) {
        const [cx, cy] = queue[q];
        for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const dx = cx + sx;
            const dy = cy + sy;
            if (dx * dx + dy * dy > reach * reach) continue;
            const i = (dy + reach) * size + dx + reach;
            if (open[i] || !canGrow(x + dx, y + dy)) continue;
            open[i] = 1;
            queue.push([dx, dy]);
        }
    }
    return { count: queue.length, has: (dx, dy) => Math.abs(dx) <= reach && Math.abs(dy) <= reach && open[(dy + reach) * size + dx + reach] === 1 };
}

/** Whether a seam of `total` full tiles has room round `(x, y)`. */
const hasRoom = ({ x, y, total, reach, canGrow }) => groundFrom(x, y, reach, canGrow).count >= total * 1.6;

/**
 * The nearest place to `(x, y)` with room for a seam, as far from each start as
 * it was where that can be, or `null` within `far` tiles.
 */
export function placeWithRoom({ x, y, total, reach, canGrow, starts = [], far = 24 }) {
    if (hasRoom({ x, y, total, reach, canGrow })) return { x, y };
    const wayTo = (px, py, s) => Math.sqrt((px - s.x) * (px - s.x) + (py - s.y) * (py - s.y));
    /** The largest change of a start's way to the field, as a share of it. */
    const change = (px, py) => starts.reduce((most, s) => Math.max(most, Math.abs(wayTo(px, py, s) / (wayTo(x, y, s) || 1) - 1)), 0);
    const places = [];
    for (let dy = -far; dy <= far; dy += 2) {
        for (let dx = -far; dx <= far; dx += 2) {
            const moved = Math.sqrt(dx * dx + dy * dy);
            if (moved > 0 && moved <= far) places.push({ x: x + dx, y: y + dy, cost: moved + 200 * change(x + dx, y + dy) });
        }
    }
    places.sort((a, b) => a.cost - b.cost || a.y - b.y || a.x - b.x);
    return places.find((place) => canGrow(place.x, place.y) && hasRoom({ ...place, total, reach, canGrow })) ?? null;
}

/** A crack as points half a tile apart, each with its half width and how large its crystals are. */
function walkCrack(rng, { x, y, dir, length, width, from, to, bend }) {
    const points = [];
    const steps = Math.max(2, Math.round(length * 2));
    let drift = 0;
    for (let i = 0; i <= steps; i++) {
        const along = i / steps;
        // Thin at the ends, and wider and narrower in between
        const ends = Math.min(1, Math.min(along, 1 - along) * 4 + 0.25);
        points.push({ x, y, dir, half: 0.35 + width * ends * (0.35 + rng() * 0.65), size: from + (to - from) * along });
        drift = drift * 0.72 + (rng() - 0.5) * bend;
        dir = turned(dir, drift);
        x += dir.x * 0.5;
        y += dir.y * 0.5;
    }
    return points;
}

function veinCracks(rng, strike, total, reach) {
    const length = Math.min(2 * reach - 1, 8 + Math.sqrt(total) * (0.9 + rng() * 1.1));
    const dir = turned(strike, (rng() - 0.5) * 0.36);
    const lean = (rng() - 0.5) * 2;
    const main = walkCrack(rng, {
        x: -dir.x * length / 2 - dir.y * lean, y: -dir.y * length / 2 + dir.x * lean,
        dir, length, width: 0.5 + rng() * 0.6, from: 0.75, to: 0.75, bend: 0.3
    });
    const last = main.length - 1;
    for (let i = 0; i <= last; i++) main[i].size = 0.3 + 0.5 * Math.min(1, Math.min(i, last - i) / (last * 0.3));
    const cracks = [main];
    const knots = [];
    const sides = 1 + Math.floor(rng() * 3);
    let side = rng() < 0.5 ? 1 : -1;
    for (let s = 0; s < sides; s++) {
        const at = main[Math.round(last * (0.15 + 0.7 * (s + 0.2 + rng() * 0.6) / sides))];
        const back = rng() < 0.4 ? -1 : 1;
        cracks.push(walkCrack(rng, {
            x: at.x, y: at.y, dir: turned({ x: at.dir.x * back, y: at.dir.y * back }, side * (0.7 + rng() * 0.9)),
            length: 3 + rng() * (1.5 + length * 0.32), width: 0.15 + rng() * 0.35, from: 0.85, to: 0.25, bend: 0.34
        }));
        knots.push({ x: at.x, y: at.y, half: 0.9 + rng() * 0.8 });
        side = rng() < 0.75 ? -side : side;
    }
    return { cracks, knots };
}

function impactCracks(rng, reach) {
    const cracks = [];
    const knots = [{ x: (rng() - 0.5) * 0.8, y: (rng() - 0.5) * 0.8, half: 0.7 + rng() * 0.3 }];
    const t = rng() * 2 - 1;
    let dir = unit(1 - t * t, 2 * t);
    if (rng() < 0.5) {
        // A star: arms of different length round the middle
        const arms = 3 + Math.floor(rng() * 3);
        for (let a = 0; a < arms; a++) {
            const length = reach * (0.55 + rng() * 0.5);
            cracks.push(walkCrack(rng, { x: 0, y: 0, dir, length, width: 0.2 + rng() * 0.3, from: 1, to: 0.35, bend: 0.3 }));
            const step = (a % 2 ? 1.1 : 1.9) + rng() * 0.8;
            dir = turned(dir, step);
            if (rng() < 0.45) dir = { x: -dir.y, y: dir.x };
        }
    } else {
        // A ring with gaps: an arc that follows its middle, and one splinter out of it
        const round = reach * (0.62 + rng() * 0.2);
        const points = [];
        const gapAt = 0.2 + rng() * 0.6;
        const parts = 28;
        let p = dir;
        for (let i = 0; i <= parts; i++) {
            const along = i / parts;
            p = turned(p, 0.2);
            if (Math.abs(along - gapAt) < 0.07 || along > 0.93) continue;
            const r = round * (0.86 + rng() * 0.28);
            points.push({ x: p.x * r, y: p.y * r, dir: { x: -p.y, y: p.x }, half: 0.35 + rng() * 0.4, size: 0.45 + rng() * 0.45 });
        }
        cracks.push(points);
        cracks.push(walkCrack(rng, { x: 0, y: 0, dir, length: round, width: 0.2, from: 0.9, to: 0.5, bend: 0.3 }));
    }
    return { cracks, knots };
}

/** One shape: tiles round the middle with the share of a full crystal each holds, `total` in all. */
function drawShape(rng, { total, reach, rich, strike, ground }) {
    const { cracks, knots } = rich ? impactCracks(rng, reach) : veinCracks(rng, strike, total, reach);
    const tiles = new Map();
    const fits = (dx, dy) => dx * dx + dy * dy <= reach * reach && ground.has(dx, dy);
    const put = (dx, dy, size, weight) => {
        if (!fits(dx, dy)) return;
        const key = dy * 64 + dx;
        const old = tiles.get(key);
        if (!old) tiles.set(key, { dx, dy, size, weight });
        else {
            old.size = Math.max(old.size, size);
            old.weight = Math.max(old.weight, weight);
        }
    };
    const stamp = (point, half, size, weight) => {
        for (let dy = Math.floor(point.y - half); dy <= point.y + half + 1; dy++) {
            for (let dx = Math.floor(point.x - half); dx <= point.x + half + 1; dx++) {
                const d = Math.sqrt((dx - point.x) * (dx - point.x) + (dy - point.y) * (dy - point.y));
                if (d > Math.max(half, 0.71)) continue;
                put(dx, dy, size * (1 - 0.3 * d / (half + 0.7)), weight - d * 0.1);
            }
        }
    };
    cracks.forEach((points, c) => {
        // A gap of a tile or two, not where a side crack leaves
        const gap = points.length > 10 && rng() < 0.6 ? Math.floor(points.length * (0.15 + rng() * 0.7)) : -9;
        points.forEach((point, i) => {
            if (Math.abs(i - gap) <= 1) return;
            stamp(point, point.half, point.size * (0.8 + rng() * 0.35), c === 0 ? 2 : 1);
        });
    });
    for (const knot of knots) stamp(knot, knot.half, 1, 3);
    const veins = [...tiles.values()];
    if (veins.length === 0) return null;
    const loose = 2 + Math.floor(rng() * 3);
    for (let l = 0; l < loose; l++) {
        const from = veins[Math.floor(rng() * veins.length)];
        const dx = from.dx + Math.round((rng() * 2 - 1) * 3);
        const dy = from.dy + Math.round((rng() * 2 - 1) * 3);
        if (!tiles.has(dy * 64 + dx)) put(dx, dy, SMALLEST + rng() * 0.3, 0.5);
    }
    return settle([...tiles.values()], tiles, total, rng, fits);
}

/** Make the sizes add up to `total`: crystals grow or shrink, and where that is not enough the cracks get thicker or shorter. */
function settle(list, tiles, total, rng, fits) {
    const sum = () => list.reduce((all, tile) => all + tile.size, 0);
    const most = (size) => Math.min(1, size);
    const limit = total * (MOST_TILES + rng() * 0.5);
    for (const tile of list) tile.size = Math.max(SMALLEST, most(tile.size));
    while (sum() * 1.18 < total) {
        const edge = [];
        for (const { dx, dy, size, weight } of list) {
            if (weight < 1) continue;
            for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nx = dx + sx;
                const ny = dy + sy;
                if (!tiles.has(ny * 64 + nx) && fits(nx, ny)) edge.push({ dx: nx, dy: ny, size: Math.max(SMALLEST, size * 0.75), weight: weight - 0.2 });
            }
        }
        if (edge.length === 0) break;
        const next = edge[Math.floor(rng() * edge.length)];
        tiles.set(next.dy * 64 + next.dx, next);
        list.push(next);
    }
    while ((sum() * 0.72 > total || list.length > limit) && list.length > 3) {
        // The thinnest go first, so that the crack gets narrower and not shorter
        let thin = 0;
        for (let i = 1; i < list.length; i++) if (list[i].weight * list[i].size < list[thin].weight * list[thin].size) thin = i;
        list.splice(thin, 1);
    }
    for (let round = 0; round < 12; round++) {
        const scale = total / sum();
        if (Math.abs(scale - 1) < 1e-4) break;
        for (const tile of list) tile.size = Math.max(SMALLEST, most(tile.size * scale));
    }
    return Math.abs(sum() - total) < 0.02 * total ? list : null;
}

/** The mean way from `start` to a field, each tile counted by what it holds. */
export function wayToField(tiles, start) {
    let way = 0;
    let all = 0;
    for (const { x, y, size = 1 } of tiles) {
        way += size * Math.sqrt((x - start.x) * (x - start.x) + (y - start.y) * (y - start.y));
        all += size;
    }
    return all > 0 ? way / all : 0;
}

/**
 * Let crystals on the near side grow larger and those on the far side smaller,
 * or the other way round, until the mean way to `start` is `way`.
 */
function evenOut(list, start, way, total) {
    const far = (tile) => Math.sqrt((tile.x - start.x) * (tile.x - start.x) + (tile.y - start.y) * (tile.y - start.y));
    for (let round = 0; round < 6; round++) {
        const now = wayToField(list, start);
        if (Math.abs(now - way) < 0.05) return;
        let spread = 0;
        for (const tile of list) spread += tile.size * (far(tile) - now) * (far(tile) - now);
        if (spread === 0) return;
        const tilt = (way - now) * total / spread;
        for (const tile of list) tile.size = Math.min(1, Math.max(SMALLEST, tile.size * (1 + tilt * (far(tile) - now))));
        const scale = total / list.reduce((all, tile) => all + tile.size, 0);
        for (const tile of list) tile.size = Math.min(1, Math.max(SMALLEST, tile.size * scale));
    }
}

/**
 * A seam round `(x, y)` worth `total` full tiles.
 *
 * `canGrow(x, y)` says where crystal may stand; `before` are the tiles whose
 * mean way from each of `starts` must be kept; `used` are the shape keys of the
 * other fields of the map, and gets the new one.
 * Returns `[{ x, y, size }]` with `size` from 0.2 to 1, or `null` where there
 * is no room for it.
 */
export function growSeam({ seed = 1, x, y, total, reach = 9, rich = false, canGrow = () => true, starts = [], before = [], used = new Set() }) {
    const ground = groundFrom(x, y, reach, canGrow);
    if (ground.count < total * 1.3) return null;
    const strike = strikeAt(seed, x, y);
    const aims = starts.map((start) => ({ start, way: before.length > 0 ? wayToField(before, start) : 0 })).filter(({ way }) => way > 0);
    let best = null;
    let bestOff = Infinity;
    for (let attempt = 0; attempt < TRIES && bestOff > WAY_TOLERANCE; attempt++) {
        const rng = createRngFn(deriveSeed(deriveSeed(seed, x * 8191 + y), 9303 + attempt));
        const shape = drawShape(rng, { total, reach, rich, strike, ground });
        if (!shape) continue;
        // Moved as a whole so that its weight lies on the middle of the field
        const list = shape.map(({ dx, dy, size }) => ({ x: x + dx, y: y + dy, size }));
        if (used.has(shapeKey(list))) continue;
        for (const { start, way } of aims) if (way < NEAR && Math.abs(wayToField(list, start) - way) < 2) evenOut(list, start, way, total);
        let off = 0;
        for (const { start, way } of aims) off = Math.max(off, Math.abs(wayToField(list, start) - way) / way * (way < NEAR ? 3 : 1));
        if (roundness(list) > MOST_ROUND) off += 0.5;
        if (rich) {
            const xs = list.map((tile) => tile.x);
            const ys = list.map((tile) => tile.y);
            // A crater is dug round the middle of its crystals
            if (Math.round((Math.min(...xs) + Math.max(...xs)) / 2) !== x || Math.round((Math.min(...ys) + Math.max(...ys)) / 2) !== y) off += 1;
        }
        if (off < bestOff) {
            best = list;
            bestOff = off;
        }
    }
    if (!best) return null;
    used.add(shapeKey(best));
    return best.sort((a, b) => a.y - b.y || a.x - b.x);
}

/** What a harvester takes at once. A crystal that holds 30 would cost it two goes for little more than one. */
const ONE_GO = 25;

/**
 * The size that each tile of a seam gets as whole numbers of crystal: `perTile`
 * for a full one, only what fills a harvester's goes, and exactly
 * `total * perTile` together.
 */
export function seamAmounts(tiles, total, perTile) {
    const go = perTile % ONE_GO === 0 ? ONE_GO : perTile / 4;
    const amounts = tiles.map(({ size }) => Math.max(go, Math.round(size * perTile / go) * go));
    let left = total * perTile - amounts.reduce((a, b) => a + b, 0);
    while (left !== 0) {
        // Where the rounding changed the most, the other way
        const step = left > 0 ? go : -go;
        let best = -1;
        let most = -Infinity;
        amounts.forEach((amount, i) => {
            const gain = (tiles[i].size * perTile - amount) * Math.sign(step);
            if (amount + step >= go && amount + step <= perTile && gain > most) {
                most = gain;
                best = i;
            }
        });
        if (best < 0) break;
        amounts[best] += step;
        left -= step;
    }
    return amounts;
}

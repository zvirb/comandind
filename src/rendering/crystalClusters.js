/**
 * Where the crystals of a tile stand (M94): one large and up to four small
 * ones, anywhere on the tile and over its edge, leaning along their seam. And
 * the cracks in the ground that join the tiles of a seam.
 *
 * Pure: the same tile and seed give the same crystals.
 */
import { createRngFn, deriveSeed } from "../core/seededRandom.js";

/** From this growth step on the large crystal is full, and small ones come up round it. */
const GROWN_STAGE = 5;
/** The smallest size of the large crystal of a tile and of the small ones beside it, and how much larger they may be. */
const SIZES = [[0.78, 0.5], [0.67, 0.1], [0.47, 0.08], [0.56, 0.1], [0.38, 0.08]];
/** Tiles less than this far apart never have crystals of the same size, so that no picture shows twice. */
const APART = 4;
/** How far the roots of a spore tree reach, and how close to its middle a crystal may grow, in tiles. */
const ROOTS = 1.6;
const TRUNK = 0.48;
const AROUND = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

/** The way the seam runs through a tile, always pointing up the screen, or `null` for a lone crystal. */
export function seamAxis(tx, ty, isCrystal) {
    // Twice the angle, so that neighbours on both sides add up instead of cancelling out
    let c = 0;
    let s = 0;
    for (const [dx, dy] of AROUND) {
        if (!isCrystal(tx + dx, ty + dy)) continue;
        const d = dx * dx + dy * dy;
        c += (dx * dx - dy * dy) / d;
        s += 2 * dx * dy / d;
    }
    const length = Math.sqrt(c * c + s * s);
    if (length < 0.5) return null;
    c /= length;
    // Back to the single angle
    const x = Math.sqrt(Math.max(0, (1 + c) / 2));
    const y = Math.sqrt(Math.max(0, (1 - c) / 2)) * (s < 0 ? -1 : 1);
    return y > 0 ? { x: -x, y: -y } : { x, y };
}

let mixed = { seed: null, orders: [] };

/** The numbers 0 to 15 in an order that each map mixes anew. */
function mixedSteps(seed, i) {
    if (mixed.seed !== seed) mixed = { seed, orders: [] };
    if (mixed.orders[i]) return mixed.orders[i];
    const rng = createRngFn(deriveSeed(seed, 940 + i));
    const steps = Array.from({ length: APART * APART }, (_, k) => k);
    for (let k = steps.length - 1; k > 0; k--) {
        const other = Math.floor(rng() * (k + 1));
        [steps[k], steps[other]] = [steps[other], steps[k]];
    }
    mixed.orders[i] = steps;
    return steps;
}

/** A number from 0 to 15 that no other tile within three tiles has. */
const sizeStep = (tx, ty, seed, i) => mixedSteps(seed, i)[(ty % APART) * APART + tx % APART];

/** The middle of the large crystal of a tile, in tiles from the tile's corner. The cracks run through it. */
export function crystalSpot(tx, ty, seed = 0) {
    const rng = createRngFn(deriveSeed(seed, ty * 65537 + tx));
    return { x: 0.5 + (rng() - 0.5) * 0.78, y: 0.5 + (rng() - 0.5) * 0.7 };
}

/**
 * The crystals of one tile: `[{ frame, x, y, scale, rotation, mirror, shade }]`,
 * the large one first, `x` and `y` in tiles from the tile's corner.
 *
 * `stage` is 0 to 11: of a harvested tile the small ones go first, then the
 * large one shrinks. `neighbours` is how many of the 8 tiles round it have
 * crystal: in a knot the crystals tower, at the ends of a seam they stay low.
 */
export function crystalCluster({ tx, ty, seed = 0, stage = 11, frames = 12, axis = null, neighbours = 4, canMirror = true }) {
    const spot = crystalSpot(tx, ty, seed);
    const rng = createRngFn(deriveSeed(seed, 31 * (ty * 65537 + tx) + 5));
    const last = frames - 1;
    const lean = axis ? axis.x * 0.3 : 0;
    const grown = Math.min(1, (stage + 1) / (GROWN_STAGE + 1));
    const look = (i, frame, x, y) => ({
        frame: Math.max(0, Math.min(last, Math.round(frame))),
        x,
        y,
        scale: SIZES[i][0] + SIZES[i][1] * (sizeStep(tx, ty, seed, i) + rng() * 0.6) / (APART * APART),
        rotation: lean + (rng() - 0.5) * 0.26,
        mirror: canMirror && rng() < 0.5,
        shade: 0.84 + rng() * 0.16
    });
    const large = look(0, (last - rng() * 4) * grown, spot.x, spot.y);
    large.scale *= 0.8 + 0.05 * neighbours;
    const list = [large];
    const room = 1 + Math.floor(rng() * 4);
    const small = Math.round(room * Math.max(0, stage - GROWN_STAGE) / (last - GROWN_STAGE));
    for (let i = 0; i < small; i++) {
        // On alternate sides of the large one, most of them along the seam
        const way = (i % 2 ? -1 : 1) * (0.34 + rng() * 0.3);
        const aside = (rng() - 0.5) * 0.5;
        const dir = axis ?? { x: 0.8, y: -0.6 };
        const piece = look(
            i + 1,
            3 + rng() * 6,
            spot.x + dir.x * way - dir.y * aside,
            spot.y + (dir.y * way + dir.x * aside) * 0.85
        );
        piece.rotation += (piece.x - spot.x) * 0.5; // away from the large one, as they push out of one root
        list.push(piece);
    }
    return list;
}

/**
 * Where a crystal at `x, y` stands when spore trees are near: off the trunk,
 * and behind the tree if it grows among the roots, so that no crystal hides the
 * tree. `sortY` is the height on the screen that it is sorted by. All in tiles.
 */
export function besideTrunk(x, y, trees) {
    let sortY = y;
    for (const tree of trees) {
        let dx = x - tree.x;
        const dy = y - tree.y;
        if (dx * dx + dy * dy > ROOTS * ROOTS) continue;
        if (Math.abs(dx) < TRUNK && dy > -0.3) {
            dx = dx < 0 ? -TRUNK : TRUNK;
            x = tree.x + dx;
        }
        sortY = Math.min(sortY, tree.y - 0.04);
    }
    return { x, y, sortY };
}

/** How many of the 8 tiles round a tile have crystal. */
export function crystalNeighbours(tx, ty, isCrystal) {
    return AROUND.reduce((count, [dx, dy]) => count + (isCrystal(tx + dx, ty + dy) ? 1 : 0), 0);
}

/**
 * Splinters that come up out of the cracks of a tile, between its crystals and
 * the next: the same kind of list as `crystalCluster`. The more crystal is left
 * (`stage`), the more of them.
 */
export function crystalSplinters({ tx, ty, seed = 0, stage = 11, frames = 12, isCrystal, canMirror = true }) {
    const rng = createRngFn(deriveSeed(seed, 43 * (ty * 65537 + tx) + 11));
    const list = [];
    for (const line of cracksFrom(tx, ty, isCrystal, seed)) {
        for (let i = 1; i + 1 < line.length; i++) {
            const isThere = rng() < 0.45 * (stage + 1) / frames;
            const aside = (rng() - 0.5) * 0.16;
            const size = rng();
            const turn = (rng() - 0.5) * 0.7;
            const frame = 1 + Math.floor(rng() * 6);
            const mirror = canMirror && rng() < 0.5;
            const shade = 0.72 + rng() * 0.22;
            if (!isThere) continue;
            const scale = (0.2 + 0.2 * size * size) * (0.6 + 0.4 * line[i].width);
            list.push({ frame, x: line[i].x - tx + aside, y: line[i].y - ty + aside * 0.5, scale, rotation: turn, mirror, shade });
        }
    }
    return list;
}

/**
 * The cracks that start at a tile, as lines through the spots of the crystals:
 * `[[{ x, y, width }]]` in tiles of the map, `width` from 0 to 1. Two tiles of
 * a seam are joined once, and the crack runs out past its last crystal.
 */
export function cracksFrom(tx, ty, isCrystal, seed = 0) {
    const from = crystalSpot(tx, ty, seed);
    const start = { x: tx + from.x, y: ty + from.y };
    const rng = createRngFn(deriveSeed(seed, 17 * (ty * 65537 + tx) + 3));
    const lines = [];
    /** A jagged line from a to b, wide at the crystals and thin between them, with a splinter now and then. */
    const bent = (a, b, wa, wb) => {
        const nx = a.y - b.y;
        const ny = b.x - a.x;
        const steps = 6;
        const bow = (rng() - 0.5) * 0.6;
        const points = [{ ...a, width: wa }];
        for (let i = 1; i < steps; i++) {
            const along = (i + (rng() - 0.5) * 0.6) / steps;
            const off = bow * 4 * along * (1 - along) + (rng() - 0.5) * 0.2;
            const point = {
                x: a.x + (b.x - a.x) * along + nx * off,
                y: a.y + (b.y - a.y) * along + ny * off,
                width: (wa + (wb - wa) * along) * (1 - 2.2 * along * (1 - along)) * (0.55 + rng() * 0.7)
            };
            points.push(point);
            if (rng() < 0.2) {
                const side = rng() < 0.5 ? -1 : 1;
                const length = 0.25 + rng() * 0.4;
                const mid = {
                    x: point.x + (nx * side + (b.x - a.x) * (rng() - 0.3)) * length * 0.5,
                    y: point.y + (ny * side + (b.y - a.y) * (rng() - 0.3)) * length * 0.5,
                    width: point.width * 0.5
                };
                lines.push([point, mid, {
                    x: mid.x + (nx * side + (b.x - a.x) * (rng() - 0.5)) * length * 0.5,
                    y: mid.y + (ny * side + (b.y - a.y) * (rng() - 0.5)) * length * 0.5,
                    width: 0
                }]);
            }
        }
        points.push({ ...b, width: wb });
        return points;
    };
    /** Wide in the knots, thin where a seam runs out. */
    const widthAt = (x, y) => Math.min(1, 0.5 + 0.1 * crystalNeighbours(x, y, isCrystal));
    const here = widthAt(tx, ty);
    let count = 0;
    let sumX = 0;
    let sumY = 0;
    AROUND.forEach(([dx, dy], d) => {
        if (!isCrystal(tx + dx, ty + dy)) return;
        count++;
        sumX += dx;
        sumY += dy;
        if (d > 3) return; // the neighbour draws that one
        const to = crystalSpot(tx + dx, ty + dy, seed);
        const end = { x: tx + dx + to.x, y: ty + dy + to.y };
        // No crack where a detour over a third crystal is made of two shorter ones: so a seam branches like a tree, without rungs
        const far = (end.x - start.x) ** 2 + (end.y - start.y) ** 2;
        for (const [ax, ay] of AROUND) {
            if (Math.max(Math.abs(ax - dx), Math.abs(ay - dy)) !== 1 || !isCrystal(tx + ax, ty + ay)) continue;
            const third = crystalSpot(tx + ax, ty + ay, seed);
            const px = tx + ax + third.x;
            const py = ty + ay + third.y;
            if ((px - start.x) ** 2 + (py - start.y) ** 2 < far && (px - end.x) ** 2 + (py - end.y) ** 2 < far) return;
        }
        lines.push(bent(start, end, here, widthAt(tx + dx, ty + dy)));
    });
    if (count <= 2) {
        const length = Math.sqrt(sumX * sumX + sumY * sumY);
        const out = length > 0 ? { x: -sumX / length, y: -sumY / length } : { x: rng() - 0.5, y: rng() - 0.5 };
        const reach = count === 0 ? 0.7 : 1 + rng() * 0.7;
        lines.push(bent(start, {
            x: start.x + (out.x + (rng() - 0.5) * 0.6) * reach,
            y: start.y + (out.y + (rng() - 0.5) * 0.6) * reach
        }, here, 0));
    }
    return lines;
}

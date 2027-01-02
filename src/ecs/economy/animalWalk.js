/**
 * How an animal finds its way: over ground a soldier can walk on, round
 * buildings, and through a fence only at its gate. Tiles, no PIXI or DOM.
 */

import { TERRAIN } from "../../map/TileMap.js";

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** An animal gives up on a place that takes a longer search than this. */
const MAX_TILES = 1500;

/**
 * The fences on the map. A pen is `{ tiles, gate: { inside, outside } }` with
 * tile indexes; `penOf` says in which pen a tile lies.
 */
export class Fences {
    constructor(pens = []) {
        this.penOf = new Map();
        for (const pen of pens) for (const tile of pen.tiles) this.penOf.set(tile, pen);
    }

    /** Whether a fence stands between two tiles that touch. */
    between(a, b) {
        const from = this.penOf.get(a);
        const to = this.penOf.get(b);
        if (from === to) return false;
        const isGate = (pen, inside, outside) => !pen || (pen.gate?.inside === inside && pen.gate.outside === outside);
        return !isGate(from, a, b) || !isGate(to, b, a);
    }
}

export function isWalkable(map, tx, ty) {
    if (!map.inBounds(tx, ty)) return false;
    const h = typeof map.getHeight === "function" ? map.getHeight(tx, ty) : 0;
    if (h < 0) return false;
    const t = typeof map.getTerrain === "function" ? map.getTerrain(tx, ty) : TERRAIN.GROUND;
    if (t === TERRAIN.WATER || t === TERRAIN.CLIFF || t === TERRAIN.CRYSTAL) return false;
    return Number.isFinite(map.getMovementCost(tx, ty, "infantry")) && !map.getBuildingAt(tx, ty);
}

/** Whether an animal can go from one tile to one that touches it. */
export function canStep(map, fences, ax, ay, bx, by) {
    if (!isWalkable(map, bx, by)) return false;
    // Whoever stands where a building went up may leave
    if (!isWalkable(map, ax, ay)) return true;
    const open = (x1, y1, x2, y2) => isWalkable(map, x2, y2) && !map.isCliffEdge(x1, y1, x2, y2)
        && !fences.between(map.index(x1, y1), map.index(x2, y2));
    if (ax === bx || ay === by) return open(ax, ay, bx, by);
    // Slantwise only where both corners are open
    return open(ax, ay, bx, ay) && open(bx, ay, bx, by) && open(ax, ay, ax, by) && open(ax, by, bx, by);
}

/** Whether an animal can walk in a straight line between two points in pixels. */
export function isClearLine(map, fences, from, to) {
    const { tileSize } = map;
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (tileSize / 4));
    let [tx, ty] = [Math.floor(from.x / tileSize), Math.floor(from.y / tileSize)];
    for (let i = 1; i <= steps; i++) {
        const nx = Math.floor((from.x + ((to.x - from.x) * i) / steps) / tileSize);
        const ny = Math.floor((from.y + ((to.y - from.y) * i) / steps) / tileSize);
        if (nx === tx && ny === ty) continue;
        if (!canStep(map, fences, tx, ty, nx, ny)) return false;
        [tx, ty] = [nx, ny];
    }
    return true;
}

/** The points to walk through to reach a place, the place itself last, or null when there is no way. */
export function findWalk(map, fences, from, to) {
    const { tileSize, width } = map;
    const sx = Math.floor(from.x / tileSize);
    const sy = Math.floor(from.y / tileSize);
    const gx = Math.floor(to.x / tileSize);
    const gy = Math.floor(to.y / tileSize);
    if (!isWalkable(map, gx, gy)) return null;
    if (!map.inBounds(sx, sy)) return null;
    if (isClearLine(map, fences, from, to)) return [{ x: to.x, y: to.y }];
    const start = map.index(sx, sy);
    const goal = map.index(gx, gy);
    const cameFrom = new Map([[start, start]]);
    const open = [start];
    for (let i = 0; i < open.length && !cameFrom.has(goal) && open.length < MAX_TILES; i++) {
        const x = open[i] % width;
        const y = Math.floor(open[i] / width);
        for (const [dx, dy] of STEPS) {
            if (!map.inBounds(x + dx, y + dy)) continue;
            const next = map.index(x + dx, y + dy);
            if (cameFrom.has(next) || !canStep(map, fences, x, y, x + dx, y + dy)) continue;
            cameFrom.set(next, open[i]);
            open.push(next);
        }
    }
    if (!cameFrom.has(goal)) return null;

    const tiles = [];
    for (let at = goal; at !== start; at = cameFrom.get(at)) tiles.unshift(at);
    const points = tiles.map((at) => ({ x: ((at % width) + 0.5) * tileSize, y: (Math.floor(at / width) + 0.5) * tileSize }));
    points[points.length - 1] = { x: to.x, y: to.y };
    // Leave out every point that the one after it can be reached without
    const path = [];
    let last = from;
    points.forEach((point, i) => {
        const after = points[i + 1];
        if (after && isClearLine(map, fences, last, after)) return;
        path.push(point);
        last = point;
    });
    return path;
}

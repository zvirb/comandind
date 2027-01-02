import { BucketQueue, DIR_X, DIR_Y, OPPOSITE, navClassOf } from "./NavMap.js";

/** How far a unit looks for a way round, in tiles to each side: at first, and when that found nothing. */
const NEAR = 12;
const FAR = 40;
const SIZE = 2 * FAR + 1;
/** How far a unit can have been pushed off the ground that is wide enough for it, in tiles. */
const PUSHED = 2;

/**
 * Short way around units that stand on a route (U06). Searches the tiles
 * around the unit and joins its route again as far along as it can see.
 */
export class Detour {
    constructor(nav) {
        this.nav = nav;
        this.dist = new Int32Array(SIZE * SIZE);
        this.dir = new Int8Array(SIZE * SIZE);
        this.blocked = new Uint8Array(SIZE * SIZE);
        this.queue = new BucketQueue(1024);
    }

    /**
     * `obstacles`: [{ x, y, r }] in pixels. Returns the new path, or null when
     * there is no way round or it would lead no further than the unit is now.
     */
    find({ movement, x, y, r, obstacles, wide }) {
        const { nav, blocked, dist, dir, queue } = this;
        const { tileSize } = nav.map;
        const layer = nav.layer(navClassOf(movement), movement.navWidth);
        const half = layer.width / 2;
        const reach = wide ? FAR : NEAR;
        const ax = x / tileSize - half;
        const ay = y / tileSize - half;
        const isFree = (tx, ty) => obstacles.every((other) => {
            const dx = (tx + half) * tileSize - other.x;
            const dy = (ty + half) * tileSize - other.y;
            return dx * dx + dy * dy >= (r + other.r) * (r + other.r);
        });
        // From a tile that one of them covers it would only push against that one
        const start = this.firstTile(layer, ax, ay, isFree) ?? this.firstTile(layer, ax, ay)
            ?? (wide ? this.nearestTile(layer, ax, ay, movement) : null);
        if (!start) return null;
        const left = start.x - reach;
        const top = start.y - reach;
        const span = 2 * reach + 1;

        blocked.fill(0);
        for (const other of obstacles) {
            const room = (r + other.r) / tileSize;
            const ox = other.x / tileSize - half - left;
            const oy = other.y / tileSize - half - top;
            for (let ty = Math.max(0, Math.ceil(oy - room)); ty <= Math.min(span - 1, oy + room); ty++) {
                for (let tx = Math.max(0, Math.ceil(ox - room)); tx <= Math.min(span - 1, ox + room); tx++) {
                    if ((tx - ox) * (tx - ox) + (ty - oy) * (ty - oy) < room * room) blocked[ty * SIZE + tx] = 1;
                }
            }
        }

        const joins = this.joins(movement, { x, y }, layer, left, top, span);
        if (joins.size === 0) return null;

        dist.fill(-1);
        queue.reset();
        const from = reach * SIZE + reach;
        dist[from] = 0;
        queue.push(0, from);
        let best = null;
        while (queue.size > 0) {
            const node = queue.pop();
            const cost = dist[node];
            if (cost !== queue.key) continue;
            const join = joins.get(node);
            if (join && (!best || join.along > best.along)) {
                best = { ...join, node };
                if (join.last) break;
            }
            const nx = node % SIZE;
            const ny = (node - nx) / SIZE;
            for (let d = 0; d < 8; d++) {
                const tx = nx + DIR_X[d];
                const ty = ny + DIR_Y[d];
                if (tx < 0 || ty < 0 || tx >= span || ty >= span) continue;
                const next = ty * SIZE + tx;
                if (blocked[next] || !layer.canStep(left + nx, top + ny, d)) continue;
                // Cutting the corner of a parked unit would drive into it
                if (d > 3 && (blocked[ny * SIZE + tx] || blocked[ty * SIZE + nx])) continue;
                const a = (top + ny) * layer.mapWidth + left + nx;
                const total = cost + layer.stepCost(a, a + layer.delta[d], d);
                if (dist[next] >= 0 && dist[next] <= total) continue;
                dist[next] = total;
                dir[next] = OPPOSITE[d];
                queue.push(total, next);
            }
        }
        if (!best || best.along < 1) return null;

        const toPixels = (node) => ({
            x: (left + (node % SIZE) + half) * tileSize,
            y: (top + Math.floor(node / SIZE) + half) * tileSize,
            around: true // cutting this corner could lead back into the units it goes round
        });
        const points = [];
        let last = -1;
        for (let node = best.node; node !== from;) {
            const d = dir[node];
            if (d !== last) points.push(toPixels(node));
            last = d;
            node += DIR_Y[d] * SIZE + DIR_X[d];
        }
        points.push(toPixels(from));
        points.reverse();
        return [...points, ...movement.path.slice(best.index)];
    }

    /** The tile to start from: one that the unit can reach in a straight line. */
    firstTile(layer, ax, ay, isFree = () => true) {
        const x0 = Math.floor(ax);
        const y0 = Math.floor(ay);
        let best = null;
        for (const [x, y] of [[x0, y0], [x0 + 1, y0], [x0, y0 + 1], [x0 + 1, y0 + 1]]) {
            const distance = (x - ax) * (x - ax) + (y - ay) * (y - ay);
            if (best && best.distance <= distance) continue;
            if (layer.fits(x, y) && layer.lineCost(ax, ay, x, y) > 0 && isFree(x, y)) best = { x, y, distance };
        }
        return best;
    }

    /** For a unit that was pushed onto ground too narrow for it: the nearest tile where it fits, with no wall between. */
    nearestTile(layer, ax, ay, movement) {
        const middle = this.nav.layer(navClassOf(movement), 1);
        const half = layer.width / 2;
        const isOpen = (x, y) => { // from the middle of the unit to where its middle would be
            for (let i = 0; i <= 8; i++) {
                if (!middle.fits(Math.floor(ax + half + ((x - ax) * i) / 8), Math.floor(ay + half + ((y - ay) * i) / 8))) return false;
            }
            return true;
        };
        let best = null;
        for (let y = Math.ceil(ay - PUSHED); y <= ay + PUSHED; y++) {
            for (let x = Math.ceil(ax - PUSHED); x <= ax + PUSHED; x++) {
                const distance = (x - ax) * (x - ax) + (y - ay) * (y - ay);
                if ((best && distance >= best.distance) || !layer.fits(x, y)) continue;
                if (isOpen(x, y)) best = { x, y, distance };
            }
        }
        return best;
    }

    /**
     * Free tiles on the rest of the route inside the window, by window tile:
     * how far along the route they are, and which path point comes next.
     */
    joins(movement, from, layer, left, top, span) {
        const { tileSize } = this.nav.map;
        const half = layer.width / 2;
        const found = new Map();
        let along = 0;
        let at = from;
        let lastNode = -1;
        for (let index = movement.pathIndex; index < movement.path.length; index++) {
            const to = movement.path[index];
            const length = Math.sqrt((to.x - at.x) * (to.x - at.x) + (to.y - at.y) * (to.y - at.y)) / tileSize;
            const steps = Math.max(1, Math.ceil(length));
            for (let i = 1; i <= steps; i++) {
                const px = (at.x + ((to.x - at.x) * i) / steps) / tileSize - half;
                const py = (at.y + ((to.y - at.y) * i) / steps) / tileSize - half;
                const tx = Math.round(px) - left;
                const ty = Math.round(py) - top;
                if (tx < 0 || ty < 0 || tx >= span || ty >= span) return this.markLast(found, lastNode);
                const node = ty * SIZE + tx;
                if (this.blocked[node] || !layer.fits(left + tx, top + ty)) continue;
                // From this tile the unit must be able to drive straight to the next path point
                if (layer.lineCost(left + tx, top + ty, to.x / tileSize - half, to.y / tileSize - half) === 0) continue;
                found.set(node, { along: along + (length * i) / steps, index, last: false });
                lastNode = node;
            }
            along += length;
            at = to;
        }
        return this.markLast(found, lastNode);
    }

    markLast(found, node) {
        if (node >= 0) found.get(node).last = true;
        return found;
    }
}

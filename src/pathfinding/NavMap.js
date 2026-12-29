/**
 * Navigation data built from a TileMap (U03).
 *
 * A vehicle `width` tiles wide is steered by its *anchor*: the top-left tile of
 * the square it covers. `clear[tile]` is the size of the largest free square
 * whose top-left is that tile, so "does it fit here" is one comparison and a
 * wide vehicle can never be routed through a gap narrower than itself.
 *
 * Each (movement class, width) pair gets a NavLayer, cut into 16x16 sectors.
 * Sector borders are crossed at portals, and the portal graph is what makes
 * routes on 1024x1024 maps cheap: see RoutePlanner.
 *
 * Pure integer logic: no PIXI, DOM, clocks or Math.random.
 */
import { TERRAIN_COST, TILE_FLAGS } from "../map/TileMap.js";

export const SECTOR = 16;
export const MAX_WIDTH = 8;

const COST_SCALE = 10;
const EDGE_E = 1; // a cliff between this tile and the one to its east
const EDGE_S = 2;

/** N, E, S, W, NE, SE, SW, NW. The opposite of `d` is OPPOSITE[d]. */
export const DIR_X = [0, 1, 0, -1, 1, 1, -1, -1];
export const DIR_Y = [-1, 0, 1, 0, -1, 1, 1, -1];
export const OPPOSITE = [2, 3, 0, 1, 6, 7, 4, 5];

/** Cost of a diagonal step whose straight step would cost `straight` (x 1.414, integer). */
const diagonal = (straight) => (straight * 181) >> 7;

/** Cheapest possible cost between two tiles `dx`, `dy` apart, at `straight` per step. */
export function octile(dx, dy, straight) {
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    const low = Math.min(ax, ay);
    return low * diagonal(straight) + (Math.max(ax, ay) - low) * straight;
}

/** Monotone bucket queue for small integer steps; ties come out newest first. */
export class BucketQueue {
    constructor(span = 256) {
        this.mask = span - 1; // span is a power of two, larger than any one step
        this.heads = new Int32Array(span);
        this.next = new Int32Array(1024);
        this.values = new Int32Array(1024);
        this.keys = new Int32Array(1024);
        this.reset();
    }

    reset() {
        this.heads.fill(-1);
        this.free = -1;
        this.used = 0;
        this.size = 0;
        this.key = -1;
    }

    push(key, value) {
        let slot = this.free;
        if (slot >= 0) {
            this.free = this.next[slot];
        } else {
            slot = this.used++;
            if (slot === this.next.length) this.grow();
        }
        if (this.key < 0) this.key = key;
        this.keys[slot] = key;
        this.values[slot] = value;
        this.next[slot] = this.heads[key & this.mask];
        this.heads[key & this.mask] = slot;
        this.size++;
    }

    /** Remove the lowest key. Its key is left in `this.key`. */
    pop() {
        while (this.heads[this.key & this.mask] < 0) this.key++;
        const bucket = this.key & this.mask;
        const slot = this.heads[bucket];
        this.heads[bucket] = this.next[slot];
        this.next[slot] = this.free;
        this.free = slot;
        this.size--;
        return this.values[slot];
    }

    grow() {
        for (const name of ["next", "values", "keys"]) {
            const bigger = new Int32Array(this[name].length * 2);
            bigger.set(this[name]);
            this[name] = bigger;
        }
    }
}

/** Cost, clearance and cliff edges for one movement class. */
class ClassGrid {
    constructor(nav, movementClass) {
        const { map } = nav;
        const size = map.width * map.height;
        this.nav = nav;
        this.movementClass = movementClass;
        this.air = movementClass === "air";
        this.naval = movementClass === "naval";
        this.terrainCost = new Uint8Array(256);
        this.minCost = 255;
        for (const [terrain, cost] of Object.entries(TERRAIN_COST[movementClass])) {
            if (!Number.isFinite(cost)) continue;
            this.terrainCost[terrain] = Math.round(cost * COST_SCALE);
            this.minCost = Math.min(this.minCost, this.terrainCost[terrain]);
        }
        this.cost = new Uint8Array(size);
        this.clear = new Uint8Array(size);
        this.refresh(0, 0, map.width - 1, map.height - 1);
    }

    /** Recompute a tile rectangle; clearance also changes up to MAX_WIDTH - 1 tiles up and left. */
    refresh(x0, y0, x1, y1) {
        const { map, edges } = this.nav;
        const { width, height } = map;
        const { cost, clear } = this;
        for (let y = y0; y <= y1; y++) {
            for (let i = y * width + x0, end = y * width + x1; i <= end; i++) {
                const tx = i - y * width;
                const isDeck = !this.air && !this.naval && (map.flags[i] & TILE_FLAGS.DECK) !== 0;
                const blocked = !this.air && ((map.flags[i] & TILE_FLAGS.IMPASSABLE) !== 0
                    || (map.buildingGrid[i] !== 0 && !isDeck)
                    || (map.reserved.size > 0 && map.isReserved(tx, y)));
                if (blocked) {
                    cost[i] = 0;
                    continue;
                }
                const raw = isDeck ? Math.round(1.0 * COST_SCALE) : this.terrainCost[map.terrain[i]];
                if (raw === 0) {
                    cost[i] = 0;
                    continue;
                }
                const mult = !this.air && !this.naval && typeof map.getGroundSpeedMultiplier === "function"
                    ? map.getGroundSpeedMultiplier(tx, y, this.movementClass)
                    : 1;
                cost[i] = mult >= 0.999 ? raw : Math.min(254, Math.max(1, Math.round(raw / Math.max(0.15, mult))));
            }
        }
        const left = Math.max(0, x0 - MAX_WIDTH + 1);
        const top = Math.max(0, y0 - MAX_WIDTH + 1);
        for (let y = y1; y >= top; y--) {
            for (let x = x1; x >= left; x--) {
                const i = y * width + x;
                if (cost[i] === 0) {
                    clear[i] = 0;
                } else if (x === width - 1 || y === height - 1 || (!this.air && edges[i] !== 0)) {
                    clear[i] = 1;
                } else {
                    clear[i] = 1 + Math.min(MAX_WIDTH - 1, clear[i + 1], clear[i + width], clear[i + width + 1]);
                }
            }
        }
        return { left, top };
    }

    /** Recompute soft-ground traversal costs only (passability & clearance stay untouched, M20). */
    refreshCosts(x0, y0, x1, y1) {
        if (this.air || this.naval) return;
        const { map } = this.nav;
        const { width } = map;
        const { cost } = this;
        for (let y = y0; y <= y1; y++) {
            for (let i = y * width + x0, end = y * width + x1; i <= end; i++) {
                if (cost[i] === 0) continue;
                const tx = i - y * width;
                const isDeck = (map.flags[i] & TILE_FLAGS.DECK) !== 0;
                const raw = isDeck ? Math.round(1.0 * COST_SCALE) : this.terrainCost[map.terrain[i]];
                if (raw === 0) continue;
                const mult = typeof map.getGroundSpeedMultiplier === "function"
                    ? map.getGroundSpeedMultiplier(tx, y, this.movementClass)
                    : 1;
                cost[i] = mult >= 0.999 ? raw : Math.min(254, Math.max(1, Math.round(raw / Math.max(0.15, mult))));
            }
        }
    }
}

/** Sectors, portals and connectivity for vehicles of one class and width. */
export class NavLayer {
    constructor(nav, grid, width) {
        const { map } = nav;
        this.nav = nav;
        this.width = width;
        this.mapWidth = map.width;
        this.mapHeight = map.height;
        this.clear = grid.clear;
        this.cost = grid.cost;
        this.minCost = grid.minCost;
        this.edges = grid.air ? null : nav.edges;
        // Terrain is charged for the tile under the middle of the vehicle
        this.centre = ((width - 1) >> 1) * (map.width + 1);
        this.delta = DIR_X.map((dx, d) => DIR_Y[d] * map.width + dx);

        this.cols = Math.ceil(map.width / SECTOR);
        this.rows = Math.ceil(map.height / SECTOR);
        const count = this.cols * this.rows;
        this.labels = new Uint8Array(map.width * map.height); // region inside its sector, 0 = does not fit
        this.regionCount = new Uint8Array(count);
        this.regionBase = new Int32Array(count);
        this.component = new Int32Array(0);
        this.right = new Array(count); // portals to the east neighbour, as [tile, tile, ...] pairs
        this.below = new Array(count);
        this.sectors = new Array(count); // { nodes, links, dist }

        this.localDist = new Int32Array(SECTOR * SECTOR);
        this.localQueue = new BucketQueue(256);
        this.stack = new Int32Array(SECTOR * SECTOR);

        const all = Array.from({ length: count }, (_, s) => s);
        this.rebuild(all, all, all);
    }

    sectorOf(tile) {
        const x = tile % this.mapWidth;
        const y = (tile - x) / this.mapWidth;
        return ((y / SECTOR) | 0) * this.cols + ((x / SECTOR) | 0);
    }

    fits(x, y) {
        return x >= 0 && y >= 0 && x < this.mapWidth && y < this.mapHeight
            && this.clear[y * this.mapWidth + x] >= this.width;
    }

    /** Can the vehicle move one tile in direction `d` from anchor (x, y), where it fits? */
    canStep(x, y, d) {
        const dx = DIR_X[d];
        const dy = DIR_Y[d];
        if (!this.fits(x + dx, y + dy)) return false;
        if (d < 4) return this.width > 1 || !this.cliffBetween(x, y, d);
        // Diagonals sweep both corners, so both must be free too
        if (!this.fits(x + dx, y) || !this.fits(x, y + dy)) return false;
        if (this.width > 1) return true;
        const h = dx > 0 ? 1 : 3;
        const v = dy > 0 ? 2 : 0;
        return !this.cliffBetween(x, y, h) && !this.cliffBetween(x, y, v)
            && !this.cliffBetween(x + dx, y, v) && !this.cliffBetween(x, y + dy, h);
    }

    /** Only one-tile units need this: wider ones have it in their clearance. */
    cliffBetween(x, y, d) {
        if (!this.edges) return false;
        const i = y * this.mapWidth + x;
        if (d === 1) return (this.edges[i] & EDGE_E) !== 0;
        if (d === 2) return (this.edges[i] & EDGE_S) !== 0;
        if (d === 3) return (this.edges[i - 1] & EDGE_E) !== 0;
        return (this.edges[i - this.mapWidth] & EDGE_S) !== 0;
    }

    /** Integer cost of a step between two neighbouring anchors. The same both ways. */
    stepCost(a, b, d) {
        const straight = this.cost[a + this.centre] + this.cost[b + this.centre];
        return d < 4 ? straight : diagonal(straight);
    }

    /** Number of the connected area an anchor belongs to, or -1 where the vehicle does not fit. */
    componentOf(tile) {
        const label = this.labels[tile];
        return label === 0 ? -1 : this.component[this.regionOf(tile)];
    }

    regionOf(tile) {
        return this.regionBase[this.sectorOf(tile)] + this.labels[tile] - 1;
    }

    // ------------------------------------------------------------ building
    /** Tiles x0..x1, y0..y1 changed: rebuild only the sectors that can notice. */
    refresh(x0, y0, x1, y1) {
        const relabel = new Set();
        for (let sy = (y0 / SECTOR) | 0; sy <= ((y1 / SECTOR) | 0); sy++) {
            for (let sx = (x0 / SECTOR) | 0; sx <= ((x1 / SECTOR) | 0); sx++) relabel.add(sy * this.cols + sx);
        }
        const borders = new Set(relabel);
        const nodes = new Set(relabel);
        for (const s of relabel) {
            const sx = s % this.cols;
            if (sx > 0) borders.add(s - 1);
            if (s >= this.cols) borders.add(s - this.cols);
            if (sx > 0) nodes.add(s - 1);
            if (sx < this.cols - 1) nodes.add(s + 1);
            if (s >= this.cols) nodes.add(s - this.cols);
            if (s + this.cols < this.sectors.length) nodes.add(s + this.cols);
        }
        this.rebuild(relabel, borders, nodes);
    }

    /** Rebuild internal portal distances only for sectors touching x0..x1, y0..y1 (soft-ground cost updates, M20). */
    refreshCosts(x0, y0, x1, y1) {
        const sy0 = (y0 / SECTOR) | 0;
        const sy1 = (y1 / SECTOR) | 0;
        const sx0 = (x0 / SECTOR) | 0;
        const sx1 = (x1 / SECTOR) | 0;
        for (let sy = sy0; sy <= sy1; sy++) {
            for (let sx = sx0; sx <= sx1; sx++) {
                this.linkSector(sy * this.cols + sx);
            }
        }
    }

    rebuild(relabel, borders, nodes) {
        for (const s of relabel) this.labelSector(s);
        for (const s of borders) this.findPortals(s);
        for (const s of nodes) this.linkSector(s);
        this.connect();
    }

    bounds(s) {
        const x0 = (s % this.cols) * SECTOR;
        const y0 = ((s / this.cols) | 0) * SECTOR;
        return {
            x0, y0,
            x1: Math.min(x0 + SECTOR, this.mapWidth) - 1,
            y1: Math.min(y0 + SECTOR, this.mapHeight) - 1
        };
    }

    labelSector(s) {
        const { x0, y0, x1, y1 } = this.bounds(s);
        const { labels, clear, mapWidth, stack, width } = this;
        for (let y = y0; y <= y1; y++) labels.fill(0, y * mapWidth + x0, y * mapWidth + x1 + 1);
        if (this.isOpen(s)) {
            for (let y = y0; y <= y1; y++) labels.fill(1, y * mapWidth + x0, y * mapWidth + x1 + 1);
            this.regionCount[s] = 1;
            return;
        }
        let count = 0;
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
                const seed = y * mapWidth + x;
                if (labels[seed] !== 0 || clear[seed] < width) continue;
                labels[seed] = ++count;
                stack[0] = seed;
                let top = 1;
                while (top > 0) {
                    const tile = stack[--top];
                    const tx = tile % mapWidth;
                    const ty = (tile - tx) / mapWidth;
                    for (let d = 0; d < 4; d++) {
                        const nx = tx + DIR_X[d];
                        const ny = ty + DIR_Y[d];
                        if (nx < x0 || nx > x1 || ny < y0 || ny > y1) continue;
                        const next = tile + this.delta[d];
                        if (labels[next] !== 0 || !this.canStep(tx, ty, d)) continue;
                        labels[next] = count;
                        stack[top++] = next;
                    }
                }
            }
        }
        this.regionCount[s] = count;
    }

    /** One portal in the middle of every unbroken stretch of the east and south borders. */
    findPortals(s) {
        const { x0, y0, x1, y1 } = this.bounds(s);
        const scan = (start, length, along, across) => {
            const pairs = [];
            let runStart = -1;
            for (let k = 0; k <= length; k++) {
                const tile = start + k * this.delta[along];
                const x = tile % this.mapWidth;
                const y = (tile - x) / this.mapWidth;
                const open = k < length && this.fits(x, y) && this.canStep(x, y, across);
                if (open && runStart < 0) runStart = k;
                if (runStart < 0) continue;
                // A run goes on while both sides can also move along the border
                const goesOn = open && k + 1 < length
                    && this.canStep(x, y, along)
                    && this.canStep(x + DIR_X[across], y + DIR_Y[across], along)
                    && this.canStep(x + DIR_X[along], y + DIR_Y[along], across);
                if (goesOn) continue;
                const middle = start + ((runStart + k) >> 1) * this.delta[along];
                pairs.push(middle, middle + this.delta[across]);
                runStart = -1;
            }
            return pairs;
        };
        const w = this.mapWidth;
        this.right[s] = x1 + 1 < w ? scan(y0 * w + x1, y1 - y0 + 1, 2, 1) : [];
        this.below[s] = y1 + 1 < this.mapHeight ? scan(y1 * w + x0, x1 - x0 + 1, 1, 2) : [];
    }

    /** Collect a sector's portals and the cost of walking between each two of them. */
    linkSector(s) {
        const links = new Map(); // portal tile -> tiles on the other side
        const add = (pairs, own) => {
            for (let k = 0; k < pairs.length; k += 2) {
                const tile = pairs[k + own];
                if (!links.has(tile)) links.set(tile, []);
                links.get(tile).push(pairs[k + 1 - own]);
            }
        };
        const sx = s % this.cols;
        add(this.right[s], 0);
        add(this.below[s], 0);
        if (sx > 0) add(this.right[s - 1], 1);
        if (s >= this.cols) add(this.below[s - this.cols], 1);

        const nodes = [...links.keys()];
        const n = nodes.length;
        const dist = new Int32Array(n * n).fill(-1);
        const uniform = this.uniformCost(s);
        for (let a = 0; a < n; a++) {
            if (uniform === 0) this.flood(s, nodes[a]);
            for (let b = 0; b < n; b++) {
                dist[a * n + b] = uniform === 0
                    ? this.localDist[this.localIndex(nodes[b])]
                    : this.octileBetween(nodes[a], nodes[b], uniform * 2);
            }
        }
        this.sectors[s] = { nodes, links: nodes.map((tile) => links.get(tile)), dist };
    }

    /** True when the vehicle fits everywhere in the sector and no cliff edge crosses it. */
    isOpen(s) {
        const { x0, y0, x1, y1 } = this.bounds(s);
        for (let y = y0; y <= y1; y++) {
            for (let i = y * this.mapWidth + x0, end = i + x1 - x0; i <= end; i++) {
                if (this.clear[i] < this.width) return false;
                if (this.width === 1 && this.edges && this.edges[i] !== 0) return false;
            }
        }
        return true;
    }

    /** The one terrain cost of a sector with nothing in the way, or 0. */
    uniformCost(s) {
        const { x0, y0, x1, y1 } = this.bounds(s);
        if (!this.isOpen(s)) return 0;
        const first = this.cost[y0 * this.mapWidth + x0 + this.centre];
        for (let y = y0; y <= y1; y++) {
            for (let i = y * this.mapWidth + x0, end = i + x1 - x0; i <= end; i++) {
                if (this.cost[i + this.centre] !== first) return 0;
            }
        }
        return first;
    }

    octileBetween(a, b, straight) {
        const w = this.mapWidth;
        return octile((a % w) - (b % w), ((a / w) | 0) - ((b / w) | 0), straight);
    }

    localIndex(tile) {
        const x = tile % this.mapWidth;
        const y = (tile - x) / this.mapWidth;
        return (y % SECTOR) * SECTOR + (x % SECTOR);
    }

    /** Walking cost from `from` to every tile of sector `s` without leaving it, in `localDist` (-1 = none). */
    flood(s, from) {
        const { x0, y0, x1, y1 } = this.bounds(s);
        const { localDist: dist, localQueue: queue, mapWidth } = this;
        dist.fill(-1);
        queue.reset();
        dist[this.localIndex(from)] = 0;
        queue.push(0, from);
        while (queue.size > 0) {
            const tile = queue.pop();
            const x = tile % mapWidth;
            const y = (tile - x) / mapWidth;
            const here = dist[(y - y0) * SECTOR + x - x0];
            if (here !== queue.key) continue;
            for (let d = 0; d < 8; d++) {
                const nx = x + DIR_X[d];
                const ny = y + DIR_Y[d];
                if (nx < x0 || nx > x1 || ny < y0 || ny > y1 || !this.canStep(x, y, d)) continue;
                const next = tile + this.delta[d];
                const cost = here + this.stepCost(tile, next, d);
                const local = (ny - y0) * SECTOR + nx - x0;
                if (dist[local] >= 0 && dist[local] <= cost) continue;
                dist[local] = cost;
                queue.push(cost, next);
            }
        }
    }

    /** Join the regions of all sectors into connected areas. */
    connect() {
        let total = 0;
        for (let s = 0; s < this.regionCount.length; s++) {
            this.regionBase[s] = total;
            total += this.regionCount[s];
        }
        const parent = Int32Array.from({ length: total }, (_, r) => r);
        const find = (r) => {
            while (parent[r] !== r) {
                parent[r] = parent[parent[r]];
                r = parent[r];
            }
            return r;
        };
        for (const borders of [this.right, this.below]) {
            for (const pairs of borders) {
                for (let k = 0; k < pairs.length; k += 2) {
                    const a = find(this.regionOf(pairs[k]));
                    const b = find(this.regionOf(pairs[k + 1]));
                    if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
                }
            }
        }
        for (let r = 0; r < total; r++) parent[r] = find(r);
        this.component = parent;
    }

    // ------------------------------------------------------------ queries
    /**
     * Nearest anchor to (x, y) where the vehicle fits, or -1. With `component`,
     * only anchors in that connected area count.
     */
    nearestFit(x, y, component = -1, maxRadius = Math.max(this.mapWidth, this.mapHeight)) {
        const cx = Math.max(0, Math.min(this.mapWidth - 1, x));
        const cy = Math.max(0, Math.min(this.mapHeight - 1, y));
        let best = -1;
        let bestDistance = Infinity;
        for (let r = 0; r <= maxRadius && r * r < bestDistance; r++) {
            for (let ty = Math.max(0, cy - r); ty <= Math.min(this.mapHeight - 1, cy + r); ty++) {
                const wholeRow = ty === cy - r || ty === cy + r;
                for (let tx = cx - r; tx <= cx + r; tx += wholeRow || r === 0 ? 1 : 2 * r) {
                    if (!this.fits(tx, ty)) continue;
                    const distance = (tx - cx) * (tx - cx) + (ty - cy) * (ty - cy);
                    if (distance >= bestDistance) continue;
                    const tile = ty * this.mapWidth + tx;
                    if (component >= 0 && this.componentOf(tile) !== component) continue;
                    best = tile;
                    bestDistance = distance;
                }
            }
        }
        return best;
    }

    /**
     * Highest terrain cost on the straight line between two anchor positions
     * (tiles, may be fractional), or 0 if the vehicle would touch anything it
     * can't cross on the way.
     */
    lineCost(x0, y0, x1, y1) {
        const eps = 1e-6;
        if (x0 > x1) {
            [x0, x1] = [x1, x0];
            [y0, y1] = [y1, y0];
        }
        const slope = x1 - x0 > eps ? (y1 - y0) / (x1 - x0) : 0;
        const firstCol = Math.floor(x0 + eps);
        const lastCol = Math.max(firstCol, Math.ceil(x1 - eps) - 1);
        let worst = 0;
        for (let col = firstCol; col <= lastCol; col++) {
            // The part of the line between anchor columns `col` and `col + 1`
            let ya = y0;
            let yb = y1;
            if (slope !== 0) {
                ya = y0 + (Math.max(x0, col) - x0) * slope;
                yb = y0 + (Math.min(x1, col + 1) - x0) * slope;
            }
            const top = Math.floor(Math.min(ya, yb) + eps);
            const bottom = Math.ceil(Math.max(ya, yb) - eps);
            const lastX = x1 - col > eps ? col + 1 : col;
            for (let y = top; y <= Math.max(top, bottom); y++) {
                for (let x = col; x <= lastX; x++) {
                    if (!this.fits(x, y)) return 0;
                    if (this.width === 1 && this.edges) {
                        if (x > col && this.cliffBetween(x, y, 3)) return 0;
                        if (y > top && this.cliffBetween(x, y, 0)) return 0;
                    }
                    const cost = this.cost[y * this.mapWidth + x + this.centre];
                    if (cost > worst) worst = cost;
                }
            }
        }
        return worst;
    }
}

export class NavMap {
    constructor(map) {
        this.map = map;
        this.version = 0; // goes up whenever ground opens or closes
        this.grids = new Map();
        this.layers = new Map();
        this.edges = new Uint8Array(map.width * map.height);
        this.refreshEdges(0, 0, map.width - 1, map.height - 1);
    }

    layer(movementClass, width = 1) {
        const size = Math.max(1, Math.min(MAX_WIDTH, Math.ceil(width)));
        const key = `${movementClass}:${size}`;
        if (!this.layers.has(key)) {
            if (!this.grids.has(movementClass)) this.grids.set(movementClass, new ClassGrid(this, movementClass));
            this.layers.set(key, new NavLayer(this, this.grids.get(movementClass), size));
        }
        return this.layers.get(key);
    }

    refreshEdges(x0, y0, x1, y1) {
        const { map } = this;
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
                let bits = 0;
                if (x + 1 < map.width && map.isCliffEdge(x, y, x + 1, y)) bits |= EDGE_E;
                if (y + 1 < map.height && map.isCliffEdge(x, y, x, y + 1)) bits |= EDGE_S;
                this.edges[y * map.width + x] = bits;
            }
        }
    }

    /** Call after terrain or buildings changed inside this tile rectangle. */
    refresh(x0, y0, x1, y1) {
        const { width, height } = this.map;
        const left = Math.max(0, x0 - 1);
        const top = Math.max(0, y0 - 1);
        const right = Math.min(width - 1, x1);
        const bottom = Math.min(height - 1, y1);
        if (left > right || top > bottom) return;
        this.version++;
        this.refreshEdges(left, top, right, bottom);
        let reach = { left, top };
        for (const grid of this.grids.values()) reach = grid.refresh(left, top, right, bottom);
        for (const layer of this.layers.values()) layer.refresh(reach.left, reach.top, right, bottom);
    }

    /**
     * Refresh traversal costs only (e.g. ground turned wet/muddy or dried, M20)
     * without bumping `this.version`, so existing moving routes are not all replanned.
     */
    refreshCosts(x0, y0, x1, y1) {
        const { width, height } = this.map;
        const left = Math.max(0, x0);
        const top = Math.max(0, y0);
        const right = Math.min(width - 1, x1);
        const bottom = Math.min(height - 1, y1);
        if (left > right || top > bottom) return;
        for (const grid of this.grids.values()) grid.refreshCosts(left, top, right, bottom);
        for (const layer of this.layers.values()) layer.refreshCosts(left, top, right, bottom);
    }
}

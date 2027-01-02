/**
 * Plans routes over a NavMap, a bounded amount of work per tick (U03).
 *
 * Every order becomes a request: one goal, any number of units of the same
 * movement class and width. A request runs in three steps:
 *
 *  1. Sectors: search the portal graph from the goal to find which 16x16
 *     sectors the routes pass through.
 *  2. Field: one search from the goal over the tiles of those sectors. It
 *     leaves a direction to the goal on every tile it reaches, so a group of
 *     100 costs one search, not 100. With a single unit it is plain A*.
 *  3. Routes: each unit follows the directions once and gets a short list of
 *     straight legs that its full width can drive.
 *
 * Work is counted in search steps, never in milliseconds, so every computer in
 * a match finishes a route on the same tick.
 */
import { BucketQueue, COST_SCALE, DIR_X, DIR_Y, OPPOSITE, octile } from "./NavMap.js";

/** Search steps per 15 Hz tick: about 6 ms, measured in Node on a 1024x1024 map. */
export const STEPS_PER_TICK = 16000;

const PORTAL_STEP = 8; // looking at one portal costs about this many tile steps
const SECTOR_STEP = 100; // and following the ground of one sector this many
/** What each tile of a place to avoid costs extra: a way round of about 250 tiles is still better. */
const AVOID_COST = 1000;
const AVOID_PASS = 5000; // the same for going through such a place from one sector border to the next
const PLAIN_TILE = 2 * COST_SCALE; // what a tile of open ground costs
const MAX_LOOKAHEAD = 12; // corners ahead that a route tries to cut straight to

const isInside = ({ x, y, r }, tx, ty) => (tx - x) * (tx - x) + (ty - y) * (ty - y) < r * r;

const costInside = (avoid, x, y) => {
    let most = 0;
    for (const spot of avoid) if (spot.cost > most && isInside(spot, x, y)) most = spot.cost;
    return most;
};

/** Binary heap of tiles by key; equal keys come out lowest tile first. */
export class TileHeap {
    constructor() {
        this.keys = [];
        this.tiles = [];
    }

    get size() {
        return this.tiles.length;
    }

    clear() {
        this.keys.length = 0;
        this.tiles.length = 0;
    }

    before(a, b) {
        return this.keys[a] < this.keys[b] || (this.keys[a] === this.keys[b] && this.tiles[a] < this.tiles[b]);
    }

    swap(a, b) {
        [this.keys[a], this.keys[b]] = [this.keys[b], this.keys[a]];
        [this.tiles[a], this.tiles[b]] = [this.tiles[b], this.tiles[a]];
    }

    push(key, tile) {
        let i = this.tiles.length;
        this.keys.push(key);
        this.tiles.push(tile);
        while (i > 0) {
            const up = (i - 1) >> 1;
            if (!this.before(i, up)) break;
            this.swap(i, up);
            i = up;
        }
    }

    pop() {
        const top = { key: this.keys[0], tile: this.tiles[0] };
        const last = this.tiles.length - 1;
        this.swap(0, last);
        this.keys.pop();
        this.tiles.pop();
        for (let i = 0; ;) {
            const l = 2 * i + 1;
            const r = l + 1;
            let least = i;
            if (l < last && this.before(l, least)) least = l;
            if (r < last && this.before(r, least)) least = r;
            if (least === i) break;
            this.swap(i, least);
            i = least;
        }
        return top;
    }
}

/** Per-tile search results that can be thrown away in one step. */
class Field {
    constructor(size) {
        this.dist = new Int32Array(size);
        this.dir = new Uint8Array(size); // step towards the goal
        this.stamp = new Uint32Array(size);
        this.round = 0;
        this.queue = new BucketQueue(2048); // more than any step costs, also with AVOID_COST
    }

    begin(goal) {
        if (++this.round > 0xffffffff) {
            this.stamp.fill(0);
            this.round = 1;
        }
        this.queue.reset();
        this.stamp[goal] = this.round;
        this.dist[goal] = 0;
    }

    has(tile) {
        return this.stamp[tile] === this.round;
    }
}

export class RoutePlanner {
    constructor(nav) {
        this.nav = nav;
        this.requests = [];
        this.active = null;
        const size = nav.map.width * nav.map.height;
        this.field = new Field(size);
        this.parking = new Field(size);
        this.heap = new TileHeap();
        this.stats = { steps: 0, routes: 0, requests: 0 };
    }

    /**
     * Queue one order.
     * `units`: [{ x, y, slotX, slotY, onRoute }] in world pixels; `slot` is
     * where that unit wants to end up, near the goal. `onRoute(points)` gets
     * the legs to drive as [{ x, y }], or null when there is no ground the
     * unit fits on. `cancelled()` lets a unit drop out after a newer order.
     * `avoid`: [{ x, y, r }] in world pixels, places to go round unless there is no other way. With `detour` only if
     * the way round is no more than that many pixels longer.
     */
    request({ movementClass, width = 1, goalX, goalY, avoid = [], units }) {
        this.requests.push({ movementClass, width, goalX, goalY, avoid, units });
    }

    get busy() {
        return this.active !== null || this.requests.length > 0;
    }

    /** Work on the queue until `budget` search steps are spent. Returns the steps used. */
    update(budget = STEPS_PER_TICK) {
        let used = 0;
        while (used < budget && this.busy) {
            // Ground opened or closed under a search: start that search again
            if (this.active && this.active.version !== this.nav.version) this.restart();
            if (!this.active) used += this.startNext();
            if (this.active) used += this.advance(this.active, budget - used);
        }
        this.stats.steps = used;
        return used;
    }

    restart() {
        const { request, units } = this.active;
        this.active = null;
        this.requests.unshift({ ...request, units: units.map(({ unit }) => unit) });
    }

    // ------------------------------------------------------------ 0. set up
    /** Returns the steps used. */
    startNext() {
        const request = this.requests.shift();
        const layer = this.nav.layer(request.movementClass, request.width);
        const { tileSize } = this.nav.map;
        const half = layer.width / 2;
        const units = [];
        for (const unit of request.units) {
            if (unit.cancelled && unit.cancelled()) continue;
            const ax = unit.x / tileSize - half;
            const ay = unit.y / tileSize - half;
            const start = layer.nearestFit(Math.round(ax), Math.round(ay));
            if (start < 0) unit.onRoute(null);
            else units.push({ unit, ax, ay, start, component: layer.componentOf(start) });
        }
        if (units.length === 0) return 1;

        // Units on separate islands can't share a goal: the rest wait their turn
        const { component } = units[0];
        const others = units.filter((u) => u.component !== component);
        if (others.length > 0) this.requests.unshift({ ...request, units: others.map(({ unit }) => unit) });
        const mine = units.filter((u) => u.component === component);

        const gx = Math.round(request.goalX / tileSize - half);
        const gy = Math.round(request.goalY / tileSize - half);
        const goal = layer.nearestFit(gx, gy, component);
        const avoid = request.avoid.map(({ x, y, r, detour }) => {
            const pass = detour === undefined ? AVOID_PASS : Math.round(detour / tileSize * PLAIN_TILE);
            return { x: x / tileSize - half, y: y / tileSize - half, r: r / tileSize, pass, cost: detour === undefined ? AVOID_COST : Math.ceil(pass * tileSize / r / 2) };
        });
        this.active = { request, layer, units: mine, goal, avoid, version: this.nav.version, phase: "sectors" };
        this.stats.requests++;
        return this.beginSectors(this.active);
    }

    advance(job, budget) {
        if (job.phase === "sectors") return this.searchSectors(job, budget);
        if (job.phase === "field") return this.searchField(job, budget);
        return this.traceNext(job);
    }

    /** Lowest possible cost from a tile to the nearest unit that still needs a route. */
    estimate(job, tile) {
        const w = job.layer.mapWidth;
        const x = tile % w;
        const y = (tile - x) / w;
        const { box } = job;
        const dx = x < box.x0 ? box.x0 - x : Math.max(0, x - box.x1);
        const dy = y < box.y0 ? box.y0 - y : Math.max(0, y - box.y1);
        return octile(dx, dy, job.layer.minCost * 2);
    }

    // ------------------------------------------------------------ 1. sectors
    beginSectors(job) {
        const { layer, goal, units } = job;
        const w = layer.mapWidth;
        const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        for (const { start } of units) {
            const x = start % w;
            const y = (start - x) / w;
            box.x0 = Math.min(box.x0, x);
            box.x1 = Math.max(box.x1, x);
            box.y0 = Math.min(box.y0, y);
            box.y1 = Math.max(box.y1, y);
        }
        job.box = box;
        job.corridor = new Uint8Array(layer.sectors.length);
        job.dist = new Map([[goal, 0]]);
        job.from = new Map();
        job.done = new Set();

        // One start per region is enough: the field covers the whole sector
        job.targets = new Map(); // portal tile -> [{ region, cost }]
        job.best = new Map(); // region -> { cost, tile }
        const goalRegion = layer.regionOf(goal);
        for (const { start } of units) {
            const region = layer.regionOf(start);
            const sector = layer.sectorOf(start);
            this.openAround(job, sector);
            if (region === goalRegion || job.best.has(region)) continue;
            job.best.set(region, { cost: Infinity, tile: -1 });
            const { nodes } = layer.sectors[sector];
            layer.flood(sector, start);
            for (const tile of nodes) {
                let cost = layer.localDist[layer.localIndex(tile)];
                if (cost < 0) continue;
                cost += this.avoidPass(job, tile, start);
                if (!job.targets.has(tile)) job.targets.set(tile, []);
                job.targets.get(tile).push({ region, cost });
            }
        }

        const goalSector = layer.sectorOf(goal);
        this.openAround(job, goalSector);
        this.heap.clear();
        if (job.best.size === 0) return 1;
        layer.flood(goalSector, goal);
        for (const tile of layer.sectors[goalSector].nodes) {
            const cost = layer.localDist[layer.localIndex(tile)];
            if (cost >= 0) this.reach(job, goal, tile, cost + this.avoidPass(job, goal, tile));
        }
        return (job.best.size + 1) * SECTOR_STEP;
    }

    /** Extra cost between two tiles of a sector when the straight line leads through a place to avoid. */
    avoidPass(job, a, b) {
        if (job.avoid.length === 0) return 0;
        const w = job.layer.mapWidth;
        const [from, to] = [{ x: a % w, y: (a / w) | 0 }, { x: b % w, y: (b / w) | 0 }];
        let most = 0;
        for (const spot of job.avoid) if (spot.pass > most && this.crosses(spot, from, to)) most = spot.pass;
        return most;
    }

    crossesAvoided({ avoid }, a, b) {
        return avoid.some((spot) => this.crosses(spot, a, b));
    }

    crosses({ x, y, r }, a, b) {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
        const px = a.x + dx * t - x;
        const py = a.y + dy * t - y;
        return px * px + py * py < r * r;
    }

    /** Let the field use a sector and the ones around it, so short ways round stay possible. */
    openAround(job, sector) {
        const { cols, rows } = job.layer;
        const sx = sector % cols;
        const sy = (sector - sx) / cols;
        for (let y = Math.max(0, sy - 1); y <= Math.min(rows - 1, sy + 1); y++) {
            for (let x = Math.max(0, sx - 1); x <= Math.min(cols - 1, sx + 1); x++) job.corridor[y * cols + x] = 1;
        }
    }

    reach(job, from, tile, cost) {
        const known = job.dist.get(tile);
        if (known !== undefined && known <= cost) return;
        job.dist.set(tile, cost);
        job.from.set(tile, from);
        this.heap.push(cost + this.estimate(job, tile), tile);
    }

    searchSectors(job, budget) {
        const { layer, dist, done, targets, best } = job;
        let used = 0;
        let open = 0;
        for (const { cost } of best.values()) if (cost === Infinity) open++;
        while (this.heap.size > 0 && used < budget) {
            const { key, tile } = this.heap.pop();
            if (done.has(tile)) continue;
            // Nothing still queued can beat what every start already has
            if (open === 0 && [...best.values()].every(({ cost }) => key >= cost)) {
                this.heap.clear();
                break;
            }
            done.add(tile);
            used += PORTAL_STEP;
            const here = dist.get(tile);
            for (const { region, cost } of targets.get(tile) || []) {
                const entry = best.get(region);
                if (here + cost >= entry.cost) continue;
                if (entry.cost === Infinity) open--;
                entry.cost = here + cost;
                entry.tile = tile;
            }
            const { nodes, links, dist: between } = layer.sectors[layer.sectorOf(tile)];
            const n = nodes.length;
            const a = nodes.indexOf(tile);
            for (let b = 0; b < n; b++) {
                const cost = between[a * n + b];
                if (b !== a && cost >= 0 && !done.has(nodes[b])) this.reach(job, tile, nodes[b], here + cost + this.avoidPass(job, tile, nodes[b]));
            }
            for (const other of links[a]) {
                if (!done.has(other)) this.reach(job, tile, other, here + layer.stepCost(tile, other, 0));
            }
        }
        if (this.heap.size === 0) {
            for (const { tile } of best.values()) {
                for (let at = tile; at !== undefined && at >= 0; at = job.from.get(at)) {
                    job.corridor[layer.sectorOf(at)] = 1;
                }
            }
            this.beginField(job);
        }
        return Math.max(1, used);
    }

    // ------------------------------------------------------------ 2. field
    beginField(job) {
        job.phase = "field";
        job.dist = job.from = job.done = job.targets = job.best = null;
        job.waiting = new Set(job.units.map(({ start }) => start));
        this.field.begin(job.goal);
        this.field.queue.push(this.estimate(job, job.goal), job.goal);
    }

    searchField(job, budget) {
        const { layer, waiting, corridor, avoid } = job;
        const { field } = this;
        const { queue } = field;
        const w = layer.mapWidth;
        let used = 0;
        while (queue.size > 0 && waiting.size > 0 && used < budget) {
            const tile = queue.pop();
            const cost = field.dist[tile];
            // An older entry of a tile that was reached more cheaply since
            if (cost + this.estimate(job, tile) !== queue.key) continue;
            used++;
            waiting.delete(tile);
            const x = tile % w;
            const y = (tile - x) / w;
            const steps = layer.stepsFrom(x, y);
            for (let d = 0; d < 8; d++) {
                if ((steps >> d & 1) === 0) continue;
                const next = tile + layer.delta[d];
                let total = cost + layer.stepCost(tile, next, d);
                const known = field.has(next);
                if (known && field.dist[next] <= total) continue;
                if (corridor[layer.sectorOf(next)] === 0) continue;
                if (avoid.length > 0) {
                    total += costInside(avoid, x + DIR_X[d], y + DIR_Y[d]);
                    if (known && field.dist[next] <= total) continue;
                }
                field.stamp[next] = field.round;
                field.dist[next] = total;
                field.dir[next] = OPPOSITE[d];
                queue.push(total + this.estimate(job, next), next);
            }
        }
        if (waiting.size === 0 || queue.size === 0) {
            job.phase = "routes";
            this.findParking(job);
        }
        return Math.max(1, used);
    }

    /**
     * Pick where each unit stops: its own slot when that is close to the goal
     * on foot, not just on the map, or else the nearest free tile that is.
     */
    findParking(job) {
        const { layer, goal, units } = job;
        const { parking } = this;
        const { tileSize } = this.nav.map;
        const w = layer.mapWidth;
        const half = layer.width / 2;
        parking.begin(goal);
        job.order = [goal];
        const crowd = units.some(({ unit }) => unit.slotX !== undefined);
        if (!crowd) return;

        const spread = Math.max(4, 3 * Math.ceil(Math.sqrt(units.length)) * layer.width);
        const limit = spread * layer.minCost * 4;
        parking.queue.push(0, goal);
        job.order = [];
        while (parking.queue.size > 0) {
            const tile = parking.queue.pop();
            const cost = parking.dist[tile];
            if (cost !== parking.queue.key) continue;
            job.order.push(tile);
            const x = tile % w;
            const y = (tile - x) / w;
            const steps = layer.stepsFrom(x, y);
            for (let d = 0; d < 8; d++) {
                if ((steps >> d & 1) === 0) continue;
                const next = tile + layer.delta[d];
                const total = cost + layer.stepCost(tile, next, d);
                if (total > limit || (parking.has(next) && parking.dist[next] <= total)) continue;
                parking.stamp[next] = parking.round;
                parking.dist[next] = total;
                parking.dir[next] = OPPOSITE[d];
                parking.queue.push(total, next);
            }
        }

        // Nobody takes a place among crystals unless the whole group was sent there (U87)
        const crystals = job.request.movementClass === "infantry" ? this.nav.map.crystalMask : null;
        const isInCrystals = (tile) => crystals?.[tile + layer.centre] === 1;
        const isGoalInCrystals = isInCrystals(goal);
        const taken = new Set();
        const homeless = [];
        for (const entry of units) {
            const { slotX, slotY } = entry.unit;
            if (slotX === undefined) {
                entry.end = goal;
                continue;
            }
            const sx = Math.round(slotX / tileSize - half);
            const sy = Math.round(slotY / tileSize - half);
            const tile = sy * w + sx;
            if (layer.fits(sx, sy) && parking.has(tile) && (isGoalInCrystals || !isInCrystals(tile))) {
                entry.end = tile;
                entry.exact = { x: slotX / tileSize - half, y: slotY / tileSize - half };
                taken.add(tile);
            } else {
                homeless.push(entry);
            }
        }
        let k = 0;
        for (const entry of homeless) {
            while (k < job.order.length - 1 && this.overlaps(job, job.order[k], taken)) k++;
            entry.end = job.order[k];
            taken.add(entry.end);
        }
    }

    /** Would a vehicle on `tile` stand on one parked at a tile in `taken`? */
    overlaps({ layer }, tile, taken) {
        const reach = layer.width - 1;
        for (let dy = -reach; dy <= reach; dy++) {
            for (let dx = -reach; dx <= reach; dx++) {
                if (taken.has(tile + dy * layer.mapWidth + dx)) return true;
            }
        }
        return false;
    }

    // ------------------------------------------------------------ 3. routes
    traceNext(job) {
        const entry = job.units.shift();
        if (!entry) {
            this.active = null;
            return 1;
        }
        const { unit, start } = entry;
        if (unit.cancelled && unit.cancelled()) return 1;
        if (!this.field.has(start)) {
            unit.onRoute(null);
            return 1;
        }
        const { points, length } = this.trace(job, entry);
        const { tileSize } = this.nav.map;
        const half = job.layer.width / 2;
        unit.onRoute(points.map(({ x, y }) => ({ x: (x + half) * tileSize, y: (y + half) * tileSize })));
        this.stats.routes++;
        return 1 + length;
    }

    /** Anchor positions to drive through, and how many tiles were read to find them. */
    trace(job, entry) {
        const { layer, goal } = job;
        const { field, parking } = this;
        const w = layer.mapWidth;
        const xy = (tile) => ({ x: tile % w, y: (tile / w) | 0 });

        // Corners of the tile route: start, every change of direction, goal, parking place
        const corners = [{ tile: entry.start, cost: 0 }];
        const total = field.dist[entry.start];
        let length = 0;
        let last = -1;
        for (let tile = entry.start; tile !== goal; length++) {
            const d = field.dir[tile];
            if (last >= 0 && d !== last) corners.push({ tile, cost: total - field.dist[tile] });
            last = d;
            tile += layer.delta[d];
        }
        if (entry.start !== goal) corners.push({ tile: goal, cost: total });
        const end = entry.end ?? goal;
        if (end !== goal) {
            // Parking directions lead to the goal, so walk them back to front
            const out = [];
            last = -1;
            for (let tile = end; tile !== goal; length++) {
                const d = parking.dir[tile];
                if (d !== last) out.push({ tile, cost: total + parking.dist[tile] });
                last = d;
                tile += layer.delta[d];
            }
            corners.push(...out.reverse());
        }
        const nodes = corners.map(({ tile, cost }) => ({ ...xy(tile), cost }));

        // Set off from where the unit really stands if it fits there
        const here = { x: entry.ax, y: entry.ay, cost: 0 };
        const points = [];
        let at = nodes[0];
        if (layer.lineCost(here.x, here.y, at.x, at.y) > 0) at = here;
        else points.push(at);

        for (let i = 0; i < nodes.length - 1;) {
            let to = i + 1;
            for (let j = Math.min(nodes.length - 1, i + MAX_LOOKAHEAD); j > i + 1; j--) {
                if (this.straightIsAsGood(layer, at, nodes[j]) && !(job.avoid.length > 0 && this.crossesAvoided(job, at, nodes[j]))) {
                    to = j;
                    break;
                }
            }
            // The first leg may not be drivable from an off-centre start
            if (at === here && to === 1 && layer.lineCost(here.x, here.y, nodes[1].x, nodes[1].y) === 0) {
                points.push(nodes[0]);
            }
            at = nodes[to];
            points.push(at);
            i = to;
        }

        // Finish on the exact spot that was asked for, if the unit fits there
        const exact = entry.exact ?? this.clickedSpot(job);
        const lastNode = nodes[nodes.length - 1];
        const near = Math.abs(exact.x - lastNode.x) <= 0.5 && Math.abs(exact.y - lastNode.y) <= 0.5;
        if (near && layer.lineCost(lastNode.x, lastNode.y, exact.x, exact.y) > 0) {
            const before = points.length > 1 ? points[points.length - 2] : here;
            const direct = layer.lineCost(before.x, before.y, exact.x, exact.y) > 0;
            if (direct && points.length > 0) points.pop();
            points.push(exact);
        } else if (points.length === 0) {
            points.push(lastNode);
        }
        return { points: points.map(({ x, y }) => ({ x, y })), length };
    }

    clickedSpot({ request, layer }) {
        const { tileSize } = this.nav.map;
        return { x: request.goalX / tileSize - layer.width / 2, y: request.goalY / tileSize - layer.width / 2 };
    }

    /** Is the straight line drivable, and no dearer than the route it replaces? */
    straightIsAsGood(layer, a, b) {
        const worst = layer.lineCost(a.x, a.y, b.x, b.y);
        if (worst === 0) return false;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        return Math.sqrt(dx * dx + dy * dy) * worst * 2 <= (b.cost - a.cost) * 1.02 + layer.minCost;
    }

    /** Can a vehicle still drive this leg (world pixels)? Used after the ground changed. */
    legIsClear(movementClass, width, from, to) {
        const layer = this.nav.layer(movementClass, width);
        const { tileSize } = this.nav.map;
        const half = layer.width / 2;
        return layer.lineCost(
            from.x / tileSize - half, from.y / tileSize - half,
            to.x / tileSize - half, to.y / tileSize - half
        ) > 0;
    }
}


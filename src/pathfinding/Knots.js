/**
 * Unties groups of one side that block each other (U64).
 *
 * The Crowd lets each unit slide past, ask others aside and look for a way
 * round. When everybody is on the way somewhere and nobody has room, each of
 * them waits for the next. This looks at such a knot as a whole:
 *
 *  1. Units that want to go on, touch each other and have hardly moved for
 *     STUCK_TIME are a knot, if they pull different ways.
 *  2. Those who pull the same way are a stream. One stream goes first: the one
 *     for which the others have the shortest way out.
 *  3. The others drive to the nearest place beside its route, wait there, and
 *     go on with their own order once it has passed.
 *
 * Nobody's order changes: a unit that makes way keeps its target, and one that
 * gets a new order in the meantime follows that at once.
 *
 * Only plain arithmetic and square roots, and units in order of their ids, so
 * every computer in a match gets the same answer.
 */
import { BucketQueue, OPPOSITE } from "./NavMap.js";

/** Seconds between two looks at the traffic. */
const LOOK_EVERY = 0.5;
/** It waits this long for a step in which few routes are planned, so that the two don't make one long step together. */
const LOOK_LATER = 0.3;
const MANY_STEPS = 1500;
/** Seconds without getting on, within ROAM tiles of the same place, before a unit counts as stuck. */
const STUCK_TIME = 3;
const ROAM = 2.5;
/** Seconds after which units of one group, all on the same way, no longer sort it out among themselves. */
const WEDGED = 8;
/** Seconds until a knot that had no way out is looked at again. */
const RETRY = 5;
/** Seconds after which a knot is given up, and in which units may still join the stream that goes first. */
const LONGEST = 75;
const JOIN_TIME = 15;
/** Seconds the stream that goes first may stand still before another one gets its turn. */
const STALLED = 9;
/** This share of a group has to be stuck before it is a knot. */
const MOST = 0.6;
/** Pixels between two units that count as touching, and that are left free beside the route. */
const TOUCH = 24;
const MARGIN = 26;
/** So many tiles ahead of the stream others keep clear. Further away they would wait for nothing. */
const AHEAD = 24;
/** How far ahead a route is looked at, and how many tiles are searched for a place to wait. */
const ROUTE_TILES = 70;
const MOST_TILES = 6000;
/**
 * Tiles searched for one knot: after the first number no further stream is tried for going first, and at the second the
 * knot is left for later. Counted in tiles, never in time, so that every computer stops at the same point.
 */
const ENOUGH_TILES = 3000;
const TILES_PER_KNOT = 12000;
/** Units pull the same way if the cosine between their directions is above this. */
const SAME_WAY = 0.35;
/** In front of units that wait or stand, as an order given first would be. */
const FIRST = -2e6;
const SECOND = -1e6;

/** What the other units are to those who look for a place to wait: how many of each kind cover a tile, in one number. */
const COUNT = 1023;
const STANDS = 1;
const FIXED = 1 << 10; // stands, and can't step aside either
const FELLOW = 1 << 20; // looks for a place too
/** Side of the squares into which places already taken are sorted, in tiles. */
const PLACE_CELL = 4;

/** Places that were given away, to ask quickly whether a unit would stand on one of them. */
class Places {
    constructor(tileSize) {
        this.size = PLACE_CELL * tileSize;
        this.cells = new Map();
        this.widest = 0;
    }

    add(x, y, r) {
        if (r > this.widest) this.widest = r;
        const key = Math.floor(x / this.size) * 65536 + Math.floor(y / this.size);
        const cell = this.cells.get(key);
        if (cell) cell.push({ x, y, r });
        else this.cells.set(key, [{ x, y, r }]);
    }

    isTaken(x, y, r, gap) {
        if (this.cells.size === 0) return false;
        const reach = r + this.widest + gap;
        const x1 = Math.floor((x + reach) / this.size);
        const y1 = Math.floor((y + reach) / this.size);
        for (let cx = Math.floor((x - reach) / this.size); cx <= x1; cx++) {
            for (let cy = Math.floor((y - reach) / this.size); cy <= y1; cy++) {
                const cell = this.cells.get(cx * 65536 + cy);
                if (!cell) continue;
                for (const place of cell) {
                    const room = r + place.r + gap;
                    if (squareTo(place.x, place.y, x, y) < room * room) return true;
                }
            }
        }
        return false;
    }
}

/** Who stands or drives where, as those see it who look for a place to wait. */
class Surroundings {
    constructor(knots, stream, fellows) {
        this.size = knots.tileSize;
        this.roles = new Map();
        for (const body of knots.crowd.list) {
            if (!body.air && (!body.moving || !body.free) && !knots.members.has(body.id)) this.roles.set(body, body.free ? STANDS : STANDS + FIXED);
        }
        for (const body of fellows) this.roles.set(body, (this.roles.get(body) ?? 0) + FELLOW);
        this.ways = new Map(stream.map((body) => [body, knots.wayOf(body)]));
        this.maps = new Map();
    }

    /** For units of this size: tile -> the roles of all who would touch a unit there, and tile -> who of the stream would. */
    for(r, layer) {
        const key = r * 16 + layer.width;
        let maps = this.maps.get(key);
        if (maps) return maps;
        maps = { roles: new Map(), coming: new Map() };
        this.maps.set(key, maps);
        for (const [body, role] of this.roles) {
            this.cover(body, r, layer, (tile) => maps.roles.set(tile, (maps.roles.get(tile) ?? 0) + role));
        }
        for (const body of this.ways.keys()) {
            this.cover(body, r, layer, (tile) => {
                const there = maps.coming.get(tile);
                if (there) there.push(body);
                else maps.coming.set(tile, [body]);
            });
        }
        return maps;
    }

    cover(body, r, layer, visit) {
        const { size } = this;
        const half = layer.width / 2;
        const room = r + body.r;
        const x1 = Math.min(layer.mapWidth - 1, Math.floor((body.x + room) / size - half));
        const y1 = Math.min(layer.mapHeight - 1, Math.floor((body.y + room) / size - half));
        for (let ty = Math.max(0, Math.ceil((body.y - room) / size - half)); ty <= y1; ty++) {
            for (let tx = Math.max(0, Math.ceil((body.x - room) / size - half)); tx <= x1; tx++) {
                if (squareTo(body.x, body.y, (tx + half) * size, (ty + half) * size) < room * room) visit(ty * layer.mapWidth + tx);
            }
        }
    }

    /** Does one of them drive towards `body` at this point? Those of the stream who come this way are in the way, those who drive off are not. */
    isMet(stream, body, x, y) {
        for (const other of stream) {
            if (squareTo(other.x, other.y, x, y) >= squareTo(other.x, other.y, body.x, body.y)) continue;
            const way = this.ways.get(other);
            if (way.x * (body.x - other.x) + way.y * (body.y - other.y) > 0) return true;
        }
        return false;
    }
}

/** Results of a search over the tiles of the map that are forgotten in one step. */
class Reached {
    constructor(size) {
        this.cost = new Int32Array(size);
        this.dir = new Uint8Array(size);
        this.round = new Uint32Array(size);
        this.now = 0;
        this.size = 0;
    }

    begin() {
        if (++this.now > 0xffffffff) {
            this.round.fill(0);
            this.now = 1;
        }
        this.size = 0;
    }

    has(tile) {
        return this.round[tile] === this.now;
    }

    set(tile, cost, dir) {
        if (this.round[tile] !== this.now) {
            this.round[tile] = this.now;
            this.size++;
        }
        this.cost[tile] = cost;
        this.dir[tile] = dir;
    }
}

export class Knots {
    /** `plans`: the routes of PathfindingSystem by entity id. */
    constructor(nav, crowd, plans) {
        this.crowd = crowd;
        this.plans = plans;
        this.knots = [];
        this.members = new Map(); // entity id -> { knot, id, first, path, waiting, gate }
        this.anchors = new Map(); // entity id -> { x, y, left, time }: where it was when it last got on, and how far it had to go
        this.lost = new Map(); // entity id -> clock until which its stream doesn't go first again
        this.clock = 0;
        this.nextLook = LOOK_EVERY;
        this.tangle = null; // the knot that is being looked at, see `consider`
        this.searched = 0; // tiles, since the last search for places began
        this.stats = { knots: 0, madeWay: 0 };
        this.setNav(nav);
    }

    setNav(nav) {
        this.nav = nav;
        this.tileSize = nav ? nav.map.tileSize : 48;
        this.queue = new BucketQueue(128); // more than the dearest step, 14 + 20 + 30
        this.reached = null; // made when the first knot needs it
    }

    /** The map grew. Whoever makes way plans its own route again. */
    shiftPosition() {
        for (const knot of [...this.knots]) this.end(knot);
        this.tangle = null;
        this.anchors.clear();
    }

    remove(id) {
        this.leave(id);
        this.anchors.delete(id);
        this.lost.delete(id);
    }

    /** Has the unit not got on for a while, though it wants to? */
    isStuck(id) {
        return this.stuckFor(id) >= STUCK_TIME;
    }

    /** Seconds since the unit last got on, 0 if it doesn't want to. */
    stuckFor(id) {
        const anchor = this.anchors.get(id);
        return anchor ? Math.max(0, this.clock - anchor.time) : 0;
    }

    /** Who stands in the way of a unit that is stuck? Its id, or null. */
    blockerOf(id) {
        return this.isStuck(id) ? this.crowd.bodies.get(id)?.blocker?.id ?? null : null;
    }

    has(id) {
        return this.members.has(id);
    }

    isMakingWay(id) {
        const member = this.members.get(id);
        return Boolean(member && !member.first);
    }

    isWaiting(id) {
        return Boolean(this.members.get(id)?.waiting);
    }

    /** The unit reached the place where it lets the others pass. */
    wait(id) {
        const member = this.members.get(id);
        if (member) member.waiting = true;
    }

    /** What to add to the number of a unit's order while it is part of a knot. */
    rankShift(id) {
        const member = this.members.get(id);
        if (!member) return 0;
        return member.first ? FIRST : SECOND;
    }

    /** The unit found its way back to its route after it was pushed off. */
    rerouted(id, path) {
        const member = this.members.get(id);
        if (member && !member.first) member.path = path;
    }

    /** Circles around the units of a side that are untying a knot, so that its factories send nobody else into it. */
    zones(side) {
        return [...this.members.keys()]
            .map((id) => this.crowd.bodies.get(id))
            .filter((body) => body && (body.faction === side || body.unit?.faction === side))
            .map(({ x, y, r }) => ({ x, y, r: r + this.tileSize }));
    }

    // ------------------------------------------------------------ looking
    /** `planned`: search steps that went into routes in this step. */
    update(deltaTime, planned = 0) {
        if (!this.nav) return;
        this.clock += deltaTime;
        if (this.tangle) {
            this.goOnUntying();
            return;
        }
        if (this.clock < this.nextLook || (planned > MANY_STEPS && this.clock < this.nextLook + LOOK_LATER)) return;
        this.nextLook = this.clock + LOOK_EVERY;
        const stuck = this.findStuck();
        for (const knot of [...this.knots]) this.check(knot);
        const knot = this.findKnot(new Set(stuck.filter((body) => !this.members.has(body.id) && this.anchors.has(body.id))));
        if (knot) this.consider(knot);
    }

    findStuck() {
        const stuck = [];
        for (const body of this.crowd.list) {
            if (!this.wantsOn(body)) {
                this.anchors.delete(body.id);
                continue;
            }
            // Units in a knot shuffle back and forth: only the way still to go tells whether one gets on
            const anchor = this.anchors.get(body.id);
            const step = Math.min(this.tileSize * 0.5, body.pace * 0.6);
            const roam = this.tileSize * ROAM;
            if (!anchor || body.left < anchor.left - step
                || squareTo(anchor.x, anchor.y, body.x, body.y) > roam * roam) {
                this.anchors.set(body.id, { x: body.x, y: body.y, left: body.left, time: this.clock });
            } else if (this.clock - anchor.time >= STUCK_TIME) {
                stuck.push(body);
            }
        }
        return stuck.sort((a, b) => a.id - b.id);
    }

    wantsOn(body) {
        return body.free && !body.air && body.faction !== null && body.entity.active
            && body.movement.isMoving && body.movement.path.length > 0 && this.plans.has(body.id);
    }

    /** The first group of touching units, most of them stuck, that pull different ways, or null. */
    findKnot(stuck) {
        if (stuck.size === 0) return null;
        // Some in a knot still shuffle about, so they count too
        const going = new Map(); // body -> its place in the list, as who is asked first counts
        this.crowd.list.forEach((body, order) => {
            if (!this.members.has(body.id) && this.wantsOn(body)) going.set(body, order);
        });
        const seen = new Set();
        for (const start of stuck) {
            if (seen.has(start)) continue;
            seen.add(start);
            const group = [start];
            for (const body of group) {
                const touching = [];
                this.crowd.near(body, TOUCH, (other) => {
                    const room = body.r + other.r + TOUCH;
                    if (squareTo(body.x, body.y, other.x, other.y) >= room * room) return;
                    if (going.has(other) && !seen.has(other) && this.crowd.isFriend(start, other)) touching.push(other);
                });
                for (const other of touching.sort((a, b) => going.get(a) - going.get(b))) {
                    seen.add(other);
                    group.push(other);
                }
            }
            if (group.filter((body) => stuck.has(body)).length < group.length * MOST) continue;
            const streams = this.streams(group);
            if (streams.length > 1) return streams;
            const wedge = this.findWedge(group);
            if (wedge) return wedge;
        }
        return null;
    }

    /**
     * All pull the same way, but got wedged, as at a corner where the way gets
     * narrow. The one with the least way to go is let out: [[it], those in its way].
     */
    findWedge(group) {
        const wedged = group.filter((body) => this.stuckFor(body.id) >= WEDGED);
        if (wedged.length === 0) return null;
        const [front] = wedged.sort((a, b) => a.left - b.left || a.id - b.id);
        const lane = this.laneOf([front], 3);
        const inTheWay = group.filter((body) => body !== front && this.onLane(lane, body.x, body.y, body.r, 0)
            && dot(this.wayOf(front), { x: body.x - front.x, y: body.y - front.y }) > 0);
        return inTheWay.length > 0 ? Object.assign([[front], inTheWay], { isWedge: true }) : null;
    }

    /** Split a group into streams: neighbours that pull the same way belong together. Largest first. */
    streams(group) {
        const left = [...group].sort((a, b) => a.id - b.id);
        const ways = new Map(left.map((body) => [body.id, this.wayOf(body)]));
        const streams = [];
        while (left.length > 0) {
            const stream = [left.shift()];
            for (const body of stream) {
                for (let i = 0; i < left.length; i++) {
                    const other = left[i];
                    const room = body.r + other.r + this.tileSize;
                    if (squareTo(body.x, body.y, other.x, other.y) >= room * room
                        || (!this.isTogether(body, other) && dot(ways.get(body.id), ways.get(other.id)) <= SAME_WAY)) continue;
                    stream.push(other);
                    left.splice(i--, 1);
                }
            }
            streams.push(stream);
        }
        return streams.sort((a, b) => b.length - a.length || a[0].id - b[0].id);
    }

    /** Direction in which a unit's route leads over the next two tiles. */
    wayOf(body) {
        let end = { x: body.x, y: body.y };
        this.walk(body, 2, (x, y) => {
            end = { x, y };
        });
        const x = end.x - body.x;
        const y = end.y - body.y;
        const length = Math.sqrt(x * x + y * y) || 1;
        return { x: x / length, y: y / length };
    }

    /**
     * The way a unit was sent, and the next point on it. One that is trying to
     * get round a knot may be driving back, but that is not where it wants to go.
     */
    routeOf(body) {
        const { path, pathIndex } = body.movement;
        const route = this.plans.get(body.id)?.route;
        if (!route || route === path || route.length === 0) return { path, index: pathIndex };
        let index = 0;
        let least = squareTo(route[0].x, route[0].y, body.x, body.y);
        for (let i = 1; i < route.length; i++) {
            const [a, b] = [route[i - 1], route[i]];
            const x = b.x - a.x;
            const y = b.y - a.y;
            const t = ((body.x - a.x) * x + (body.y - a.y) * y) / (x * x + y * y || 1);
            const at = Math.max(0, Math.min(1, t));
            const far = squareTo(a.x + x * at, a.y + y * at, body.x, body.y);
            if (far < least) {
                least = far;
                index = i;
            }
        }
        return { path: route, index };
    }

    /** Visit a point about every tile along the rest of the way a unit was sent. Stops when `visit` returns true. */
    walk(body, tiles, visit) {
        const { path, index } = this.routeOf(body);
        let { x, y } = body;
        let left = tiles;
        for (let i = index; i < path.length && left > 0; i++) {
            const dx = path[i].x - x;
            const dy = path[i].y - y;
            const length = Math.sqrt(dx * dx + dy * dy) / this.tileSize;
            const steps = Math.max(1, Math.ceil(length));
            for (let s = 1; s <= steps; s++) {
                if (visit(x + (dx * s) / steps, y + (dy * s) / steps, dx, dy)) return;
                left -= length / steps;
                if (left <= 0) return;
            }
            ({ x, y } = path[i]);
        }
    }

    // ------------------------------------------------------------ untying
    /** Look for the best way to untie a knot: one stream in each step, since a knot of a hundred units takes a while. */
    consider(streams) {
        this.tangle = { // plain data, as it may get into a save
            streams: streams.map((stream) => stream.map(({ id }) => id)),
            isWedge: Boolean(streams.isWedge),
            next: 0,
            searched: 0,
            best: null
        };
    }

    /** Those of these units that are still stuck in the knot that is being looked at. */
    stillThere(ids) {
        return ids.map((id) => this.crowd.bodies.get(id))
            .filter((body) => body && !this.members.has(body.id) && this.wantsOn(body));
    }

    goOnUntying() {
        const { tangle } = this;
        const core = this.stillThere(tangle.streams[tangle.next++]);
        this.searched = 0;
        if (core.length > 0) this.tryStream(core, this.stillThere(tangle.streams.flat()));
        tangle.searched += this.searched;
        const most = tangle.isWedge ? 1 : Math.min(4, tangle.streams.length);
        if (tangle.next < most && !(tangle.best && tangle.searched >= ENOUGH_TILES)) return;
        this.tangle = null;
        this.untie(tangle);
    }

    /** What would it take if this stream went first? */
    tryStream(core, all) {
        const { tangle } = this;
        const inCore = new Set(core);
        const sent = this.groupsOf(core);
        const stream = tangle.isWedge ? core : all.filter((body) => inCore.has(body) || this.goesAlong(body, core, sent));
        const going = new Set(stream);
        const others = all.filter((body) => !going.has(body));
        if (others.length === 0) return;
        const places = this.findPlaces(others, this.laneOf(stream), stream);
        if (!places) return;
        let cost = places.reduce((sum, place) => sum + place.cost, 0);
        if (stream.some((body) => (this.lost.get(body.id) ?? 0) > this.clock)) cost += 1e6;
        const rank = Math.min(...stream.map((body) => body.rank));
        const { best } = tangle;
        if (best && (cost > best.cost || (cost === best.cost && rank >= best.rank))) return;
        tangle.best = {
            stream: stream.map(({ id }) => id),
            places: places.map(({ body, points, gate }) => ({ id: body.id, points, gate })),
            cost,
            rank
        };
    }

    untie({ streams, best }) {
        const stream = best ? this.stillThere(best.stream) : [];
        const places = best ? best.places.filter(({ id }) => this.stillThere([id]).length > 0) : [];
        if (stream.length === 0 || places.length === 0) {
            for (const id of streams.flat()) {
                const anchor = this.anchors.get(id);
                if (anchor) anchor.time = this.clock + RETRY - STUCK_TIME;
            }
            return;
        }
        const knot = { start: this.clock, moved: this.clock };
        this.knots.push(knot);
        this.stats.knots++;
        for (const body of stream) this.goFirst(knot, body);
        for (const { id, points, gate } of places) this.makeWay(knot, { body: this.crowd.bodies.get(id), points, gate });
    }

    /** One group lets another one pass before they meet (U66). False if somebody finds no place to wait. */
    letPass(stream, others) {
        this.searched = 0;
        const places = this.findPlaces(others, this.laneOf(stream), stream);
        if (!places) return false;
        const knot = { start: this.clock, moved: this.clock };
        this.knots.push(knot);
        for (const body of stream) this.goFirst(knot, body);
        for (const place of places) this.makeWay(knot, place);
        return true;
    }

    goFirst(knot, body) {
        this.members.set(body.id, { knot, id: body.id, first: true, path: null, waiting: false, gate: null });
        this.clearTries(body);
        const { route } = this.plans.get(body.id);
        if (route && route !== body.movement.path) this.goOn(body); // no need to go round any more
    }

    makeWay(knot, { body, points, gate }) {
        const plan = this.plans.get(body.id);
        plan.speedCap = null;
        plan.path = body.movement.path = points;
        body.movement.pathIndex = 0;
        body.movement.pathPlanned = true;
        body.movement.makingWay = true;
        this.members.set(body.id, { knot, id: body.id, first: false, path: points, waiting: false, gate });
        this.clearTries(body);
        this.anchors.delete(body.id);
        this.stats.madeWay++;
    }

    clearTries(body) {
        body.slow = body.tries = body.calm = body.circling = 0;
        body.held = body.strayed = false;
        body.closest = Infinity;
        body.yieldTime = 0;
    }

    /** The ground that a stream is going to use: tile -> widest unit on it. */
    laneOf(stream, tiles = ROUTE_TILES) {
        const lane = new Map();
        lane.widest = 0;
        lane.known = new Map(); // see isOnLane
        lane.box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        const add = (x, y, r) => {
            const { box } = lane;
            if (r > lane.widest) lane.widest = r;
            if (x < box.x0) box.x0 = x;
            if (x > box.x1) box.x1 = x;
            if (y < box.y0) box.y0 = y;
            if (y > box.y1) box.y1 = y;
            const key = this.keyOf(x, y);
            if (!(lane.get(key)?.r >= r)) lane.set(key, { x, y, r });
        };
        for (const body of stream) {
            add(body.x, body.y, body.r);
            this.walk(body, tiles, (x, y) => add(x, y, body.r));
        }
        return lane;
    }

    keyOf(x, y) {
        return Math.floor(x / this.tileSize) * 65536 + Math.floor(y / this.tileSize);
    }

    /** Would a unit of radius `r` at this point be in the way of those who use the lane? */
    onLane(lane, x, y, r, margin = MARGIN) {
        const most = r + lane.widest + margin;
        if (!isNear(lane.box, x, y, most)) return false;
        const reach = Math.ceil(most / this.tileSize);
        const cx = Math.floor(x / this.tileSize);
        const cy = Math.floor(y / this.tileSize);
        for (let tx = cx - reach; tx <= cx + reach; tx++) {
            for (let ty = cy - reach; ty <= cy + reach; ty++) {
                const at = lane.get(tx * 65536 + ty);
                if (!at) continue;
                const room = at.r + r + margin;
                if (squareTo(at.x, at.y, x, y) < room * room) return true;
            }
        }
        return false;
    }

    /** `onLane` for the tiles that a vehicle of this width is steered by: many units ask for the same ones. */
    isOnLane(lane, node, x, y, r, width) {
        const size = r * 16 + width;
        let known = lane.known.get(size);
        if (!known) lane.known.set(size, known = new Map());
        let is = known.get(node);
        if (is === undefined) known.set(node, is = this.onLane(lane, x, y, r));
        return is;
    }

    /** A place to wait for each of these units, or null if one of them finds none. */
    findPlaces(bodies, lane, stream) {
        const taken = new Places(this.tileSize);
        const around = new Surroundings(this, stream, bodies);
        let x = 0;
        let y = 0;
        for (const body of stream) {
            x += body.x / stream.length;
            y += body.y / stream.length;
        }
        // The one furthest from the stream is the first one out
        const order = bodies.map((body) => ({ body, far: squareTo(body.x, body.y, x, y) }))
            .sort((a, b) => b.far - a.far || a.body.id - b.body.id);
        const places = [];
        for (const { body } of order) {
            const place = this.findPlace(body, lane, taken, around);
            if (!place || this.searched > TILES_PER_KNOT) return null;
            taken.add(place.x, place.y, body.r);
            places.push(place);
        }
        return places;
    }

    /**
     * The nearest place beside the lane where nobody stands. The way there may
     * lead past other units, but not through the `stream` that goes first.
     */
    findPlace(body, lane, taken, around) {
        const { movement } = body;
        const layer = this.nav.layer(movement.movementClass, movement.navWidth);
        const half = layer.width / 2;
        const size = this.tileSize;
        const start = this.tileOf(layer, body);
        if (!start) return null;
        const { mapWidth } = layer;
        const first = start.y * mapWidth + start.x; // it stands there already, whoever is next to it
        const { queue } = this;
        const reached = this.reached ??= new Reached(mapWidth * layer.mapHeight);
        reached.begin();
        reached.set(first, 0, 0);
        queue.reset();
        queue.push(0, first);

        const { roles, coming } = around.for(body.r, layer);
        const own = around.roles.get(body) ?? 0;

        while (queue.size > 0 && reached.size < MOST_TILES) {
            const node = queue.pop();
            const cost = reached.cost[node];
            if (cost !== queue.key) continue;
            const nx = node % mapWidth;
            const ny = (node - nx) / mapWidth;
            const x = (nx + half) * size;
            const y = (ny + half) * size;
            let met = roles.get(node) ?? 0;
            if (own !== 0 && squareTo(body.x, body.y, x, y) < (2 * body.r) ** 2) met -= own; // it is not in its own way
            const parked = (met & COUNT) !== 0;
            if (!parked && !taken.isTaken(x, y, body.r, 4) && !this.isOnLane(lane, node, x, y, body.r, layer.width)) {
                this.searched += reached.size;
                return this.wayTo(body, node, { layer, half, dir: reached.dir, start, cost, lane });
            }
            if (node !== first) {
                if ((met & (COUNT * FIXED)) !== 0) continue;
                const stream = coming.get(node);
                if (stream && around.isMet(stream, body, x, y)) continue;
            }
            // Those who stand there have to step aside first, and the others look for a place too
            const extra = (parked ? 20 : 0) + (met >= FELLOW ? 30 : 0);
            let steps = layer.stepsFrom(nx, ny);
            for (let d = 0; steps !== 0; d++, steps >>= 1) {
                if ((steps & 1) === 0) continue;
                const next = node + layer.delta[d];
                const total = cost + (d < 4 ? 10 : 14) + extra;
                if (reached.has(next) && reached.cost[next] <= total) continue;
                reached.set(next, total, OPPOSITE[d]);
                queue.push(total, next);
            }
        }
        this.searched += reached.size;
        return null;
    }

    /** The tile to start from: the nearest one where the unit fits. */
    tileOf(layer, body) {
        const x = body.x / this.tileSize - layer.width / 2;
        const y = body.y / this.tileSize - layer.width / 2;
        const x0 = Math.floor(x);
        const y0 = Math.floor(y);
        let best = null;
        for (const [tx, ty] of [[x0, y0], [x0 + 1, y0], [x0, y0 + 1], [x0 + 1, y0 + 1]]) {
            const far = squareTo(tx, ty, x, y);
            if (layer.fits(tx, ty) && (!best || far < best.far)) best = { x: tx, y: ty, far };
        }
        return best;
    }

    wayTo(body, end, { layer, half, dir, start, cost, lane }) {
        const { mapWidth } = layer;
        const from = start.y * mapWidth + start.x;
        const toPixels = (node) => ({
            x: ((node % mapWidth) + half) * this.tileSize,
            y: (Math.floor(node / mapWidth) + half) * this.tileSize
        });
        const points = [];
        let gate = null; // where it leaves the lane: the stream has passed once it is past this
        let last = -1;
        for (let node = end; node !== from;) {
            const point = toPixels(node);
            if (!gate && this.onLane(lane, point.x, point.y, body.r)) gate = point;
            const d = dir[node];
            if (d !== last) points.push(point);
            last = d;
            node += layer.delta[d];
        }
        points.reverse();
        if (points.length === 0) points.push(toPixels(from));
        // It waits outside: until they are past the point where it would have met them
        if (!gate) {
            gate = { x: body.x, y: body.y };
            this.walk(body, 8, (x, y) => {
                if (!this.onLane(lane, x, y, body.r)) return false;
                gate = { x, y };
                return true;
            });
        }
        return { body, points, gate, cost, ...toPixels(end) };
    }

    // ------------------------------------------------------------ until it is untied
    check(knot) {
        const first = [];
        const others = [];
        for (const member of [...this.members.values()]) {
            if (member.knot !== knot) continue;
            const body = this.crowd.bodies.get(member.id);
            if (!body || !this.wantsOn(body) || (!member.first && body.movement.path !== member.path)) {
                this.leave(member.id);
                continue;
            }
            (member.first ? first : others).push(body);
        }
        const waiting = others.filter((body) => {
            const { gate } = this.members.get(body.id);
            if (first.some((other) => this.hasToPass(other, gate))) return true;
            this.leave(body.id);
            return false;
        });
        const coming = first.filter((body) => {
            if (waiting.some((other) => this.hasToPass(body, this.members.get(other.id).gate))) return true;
            this.leave(body.id);
            return false;
        });
        if (coming.length === 0 || waiting.length === 0 || this.clock - knot.start > LONGEST) {
            this.end(knot);
            return;
        }
        if ([...coming, ...waiting].some((body) => this.anchors.get(body.id)?.time > this.clock - 2 * LOOK_EVERY)) knot.moved = this.clock;
        if (this.clock - knot.moved > STALLED) {
            for (const body of coming) this.lost.set(body.id, this.clock + LONGEST);
            this.end(knot);
            return;
        }
        this.letJoin(knot, coming, waiting);
    }

    /** Does the next part of a unit's route lead past this point? */
    hasToPass(body, gate) {
        const near = (x, y) => squareTo(gate.x, gate.y, x, y) < (1.5 * this.tileSize) ** 2;
        if (near(body.x, body.y)) return true;
        let found = false;
        this.walk(body, AHEAD, (x, y) => {
            found = near(x, y);
            return found;
        });
        return found;
    }

    /** Units that come driving into a knot go with the stream, or wait outside. */
    letJoin(knot, first, others) {
        const lane = this.laneOf(first, AHEAD);
        const [leader] = first;
        const sent = this.groupsOf(first);
        const comers = [];
        for (const body of this.crowd.list) {
            if (!isNear(lane.box, body.x, body.y, 8 * this.tileSize + lane.widest + body.r)) continue;
            if (this.members.has(body.id) || !this.wantsOn(body) || !this.crowd.isFriend(leader, body)) continue;
            // In the lane now, or within the next tiles?
            let meets = this.onLane(lane, body.x, body.y, body.r, 0);
            if (!meets) {
                this.walk(body, 4, (x, y) => {
                    meets = this.onLane(lane, x, y, body.r, 0);
                    return meets;
                });
            }
            if (!meets) continue;
            if (this.goesAlong(body, first, sent)) {
                if (this.clock - knot.start < JOIN_TIME) this.goFirst(knot, body);
            } else {
                comers.push(body);
            }
        }
        const taken = new Places(this.tileSize);
        for (const body of others) {
            const { path } = body.movement;
            const end = path[path.length - 1];
            // Its place turned out to be in the way of someone who joined later
            if (this.onLane(lane, end.x, end.y, body.r, MARGIN / 2)) comers.push(body);
            else taken.add(end.x, end.y, body.r);
        }
        comers.sort((a, b) => a.id - b.id);
        for (const body of comers) {
            const place = this.findPlace(body, lane, taken, new Surroundings(this, first, others));
            if (!place) continue;
            taken.add(place.x, place.y, body.r);
            this.makeWay(knot, place);
        }
    }

    /** Units sent together have the same way to go, so they make way for each other only if they are wedged. */
    isTogether(a, b) {
        const group = this.plans.get(a.id)?.group;
        if (!group || group !== this.plans.get(b.id)?.group) return false;
        return Math.min(this.stuckFor(a.id), this.stuckFor(b.id)) < WEDGED;
    }

    /** The groups in which units of a stream were sent: group -> whether one of them has got on lately (see isTogether). */
    groupsOf(stream) {
        const groups = new Map();
        for (const { id } of stream) {
            const group = this.plans.get(id)?.group;
            if (group) groups.set(group, groups.get(group) || this.stuckFor(id) < WEDGED);
        }
        return groups;
    }

    /** Does this unit pull the same way as the stream does where it stands? `sent`: groupsOf(stream) */
    goesAlong(body, stream, sent) {
        const group = this.plans.get(body.id)?.group;
        if (group && sent.has(group) && (sent.get(group) || this.stuckFor(body.id) < WEDGED)) return true;
        const nearest = stream.reduce((a, b) => (
            squareTo(b.x, b.y, body.x, body.y) < squareTo(a.x, a.y, body.x, body.y) ? b : a));
        return dot(this.wayOf(body), this.wayAt(nearest, body)) > SAME_WAY;
    }

    /** Which way does the route of `body` lead where it comes nearest to `other`? */
    wayAt(body, other) {
        let least = squareTo(body.x, body.y, other.x, other.y);
        let way = this.wayOf(body);
        this.walk(body, ROUTE_TILES, (x, y, dx, dy) => {
            const distance = squareTo(x, y, other.x, other.y);
            if (distance >= least) return false;
            least = distance;
            const length = Math.sqrt(dx * dx + dy * dy) || 1;
            way = { x: dx / length, y: dy / length };
            return false;
        });
        return way;
    }

    end(knot) {
        this.knots.splice(this.knots.indexOf(knot), 1);
        for (const member of [...this.members.values()]) {
            if (member.knot === knot) this.leave(member.id);
        }
    }

    /** Back to its own order. It stands until its route is there, normally in the next step. */
    goOn(body) {
        const plan = this.plans.get(body.id);
        plan.path = body.movement.path = [];
        body.movement.pathIndex = 0;
        body.movement.pathPlanned = false;
        plan.stale = true;
    }

    /** The unit is no longer part of a knot. One that made way goes on with its order. */
    leave(id) {
        const member = this.members.get(id);
        if (!member) return;
        this.members.delete(id);
        const body = this.crowd.bodies.get(id);
        const plan = this.plans.get(id);
        if (!body) return;
        body.movement.makingWay = false;
        this.clearTries(body);
        this.anchors.delete(id);
        if (member.first || !plan || plan.path !== member.path || body.movement.path !== member.path) return;
        this.goOn(body);
    }

    // ------------------------------------------------------------ saving
    toJSON() {
        return {
            clock: this.clock,
            nextLook: this.nextLook,
            stats: { ...this.stats },
            knots: this.knots.map(({ start, moved }) => ({ start, moved })),
            members: [...this.members.values()].map(({ knot, id, first, waiting, gate }) => ({
                knot: this.knots.indexOf(knot), id, first, waiting, gate: gate ? { x: gate.x, y: gate.y } : null
            })),
            anchors: [...this.anchors].map(([id, { x, y, left, time }]) => ({ id, x, y, left, time })),
            lost: [...this.lost].map(([id, until]) => ({ id, until })),
            tangle: this.tangle ? JSON.parse(JSON.stringify(this.tangle)) : null
        };
    }

    restoreFromJSON(snapshot) {
        this.knots = [];
        this.members.clear();
        this.anchors.clear();
        this.lost.clear();
        this.clock = snapshot?.clock ?? 0;
        this.nextLook = snapshot?.nextLook ?? LOOK_EVERY;
        this.tangle = snapshot?.tangle ? JSON.parse(JSON.stringify(snapshot.tangle)) : null;
        if (!snapshot) return;
        Object.assign(this.stats, snapshot.stats);
        this.knots = (snapshot.knots ?? []).map(({ start, moved }) => ({ start, moved }));
        for (const { id, x, y, left, time } of snapshot.anchors ?? []) this.anchors.set(id, { x, y, left, time });
        for (const { id, until } of snapshot.lost ?? []) this.lost.set(id, until);
        for (const { knot, id, first, waiting, gate } of snapshot.members ?? []) {
            const body = this.crowd.bodies.get(id);
            if (!body || !this.knots[knot]) continue;
            body.movement.makingWay = !first;
            this.members.set(id, {
                knot: this.knots[knot], id, first, waiting, gate, path: first ? null : body.movement.path
            });
        }
    }
}

function dot(a, b) {
    return a.x * b.x + a.y * b.y;
}

function squareTo(ax, ay, bx, by) {
    return (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
}

function isNear({ x0, y0, x1, y1 }, x, y, distance) {
    return x > x0 - distance && x < x1 + distance && y > y0 - distance && y < y1 + distance;
}

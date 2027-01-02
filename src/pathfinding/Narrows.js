import { navClassOf } from "./NavMap.js";
/**
 * Groups of one side that are going to meet in a narrow place sort it out before they get there (U66).
 *
 * Once a second this looks along the routes of all groups. Where two of them would meet head-on between walls:
 *
 *  1. If there is room for two lanes, each keeps to its right.
 *  2. Otherwise one of them goes another way, if that costs less time than waiting.
 *  3. Otherwise it waits outside until the others are through. Knots finds the places to wait.
 *
 * Knots still unties whatever jams in spite of this. Only plain arithmetic, and groups and units in order of their
 * ids, so every computer in a match gets the same answer.
 */

/** Seconds between two looks. */
const LOOK_EVERY = 1;
/** So many tiles along its route a group looks ahead. */
const AHEAD = 45;
/** A place is narrow if at most so many tiles lie between its walls, and it is so many tiles long. */
const NARROW = 4;
const LEAST_LENGTH = 3;
/** Seconds by which two groups have to miss each other. */
const SLACK = 4;
/** Who can't avoid the others waits this many tiles before the narrow place. */
const WAIT_BEFORE = 4;
/** A group goes over to its side from so many tiles before it. Until then it marches as it did. */
const KEEP_RIGHT_FROM = 12;
/** Tiles before and after the narrow place on which a group already keeps to its right. */
const RUN_IN = 2;
/** Whoever is so many tiles past the narrow place drives like all others again. */
const OUT = 4;
/** Seconds for which it stays settled who of two groups goes first. */
const ASKED_FOR = 60;
/** Pixels around the narrow place that another way keeps clear of. */
const CLEAR = 20;

export class Narrows {
    constructor(nav, crowd, knots, plans) {
        this.crowd = crowd;
        this.knots = knots;
        this.plans = plans;
        this.asked = new Map(); // "group:group" -> { first, until, hasWaited }: who goes first, and the clock until which that counts
        this.clock = 0;
        this.nextLook = LOOK_EVERY;
        this.stats = { lanes: 0, detours: 0, waits: 0 };
        this.setNav(nav);
    }

    setNav(nav) {
        this.nav = nav;
        this.measured = new Map(); // layer -> tile and direction -> cross-section
        this.version = nav?.version;
        this.tileSize = nav ? nav.map.tileSize : 48;
    }

    /** The map grew, so all tiles have new numbers. At the next look everybody is given a side again. */
    shiftPosition() {
        for (const plan of this.plans.values()) plan.pass = plan.fence = null;
    }

    update(deltaTime) {
        if (!this.nav) return;
        this.clock += deltaTime;
        if (this.clock < this.nextLook) return;
        this.nextLook = this.clock + LOOK_EVERY;
        for (const [pair, { until }] of this.asked) if (until <= this.clock) this.asked.delete(pair);
        for (const body of this.crowd.list) this.letGo(body);
        for (const { a, b, shared } of this.findMeetings(this.collectGroups())) this.settle(a, b, shared);
    }

    // ------------------------------------------------------------ looking ahead
    /** All groups on the way: { id, bodies, front, last, width, pace, sections }. */
    collectGroups() {
        const groups = new Map();
        for (const body of this.crowd.list) {
            const group = this.plans.get(body.id)?.group;
            if (!group || !this.knots.wantsOn(body)) continue;
            if (!groups.has(group.id)) groups.set(group.id, { id: group.id, bodies: [] });
            groups.get(group.id).bodies.push(body);
        }
        const list = [...groups.values()].filter(({ bodies }) => bodies.length > 1).sort((a, b) => a.id - b.id);
        if (list.length < 2) return [];
        for (const group of list) {
            const { bodies } = group;
            bodies.sort((a, b) => a.left - b.left || a.id - b.id);
            [group.front] = bodies;
            group.last = bodies[bodies.length - 1];
            group.width = Math.max(...bodies.map(({ movement }) => movement.navWidth));
            group.pace = Math.max(1, Math.min(...bodies.map(({ movement }) => movement.speed)));
            group.sections = new Map();
            for (const body of bodies) this.addSections(group.sections, body);
        }
        return list;
    }

    /** Add the narrow cross-sections that a unit is going to drive through: key -> section. */
    addSections(sections, body) {
        const layer = this.nav.layer(navClassOf(body.movement), 1);
        let far = 0;
        let last = body;
        this.knots.walk(body, AHEAD, (x, y, dx, dy) => {
            far += Math.sqrt((x - last.x) * (x - last.x) + (y - last.y) * (y - last.y));
            last = { x, y };
            const section = this.sectionAt(layer, x, y, dx, dy);
            if (!section) return;
            const known = sections.get(section.key);
            if (!known) sections.set(section.key, { ...section, far });
            else if (far < known.far) known.far = far;
        });
    }

    /** The cross-section of free tiles from wall to wall where a route passes, or null where there is more room. */
    sectionAt(layer, x, y, dx, dy) {
        const alongX = Math.abs(dx) >= Math.abs(dy);
        const tx = Math.floor(x / this.tileSize);
        const ty = Math.floor(y / this.tileSize);
        const place = this.measure(layer, tx, ty, alongX);
        return place && { ...place, sign: (alongX ? dx : dy) > 0 ? 1 : -1 };
    }

    /** From which tile to which the free ground reaches across the way. Remembered until the map changes. */
    measure(layer, tx, ty, alongX) {
        if (this.version !== this.nav.version) {
            this.version = this.nav.version;
            this.measured.clear();
        }
        if (!this.measured.has(layer)) this.measured.set(layer, new Map());
        const known = this.measured.get(layer);
        const tile = (tx * 65536 + ty) * 2 + (alongX ? 1 : 0);
        if (known.has(tile)) return known.get(tile);
        const isFree = (i) => (alongX ? layer.fits(tx, i) : layer.fits(i, ty));
        const at = alongX ? ty : tx;
        let [from, to] = [at, at];
        let place = null;
        if (isFree(at)) {
            while (to - from < NARROW && isFree(from - 1)) from--;
            while (to - from < NARROW && isFree(to + 1)) to++;
            const along = alongX ? tx : ty;
            if (to - from < NARROW) place = { key: `${alongX ? "x" : "y"}${along},${from}`, alongX, along, from, to };
        }
        known.set(tile, place);
        return place;
    }

    /** Pairs of friendly groups that would be in the same narrow place at the same time, from opposite sides. */
    findMeetings(groups) {
        const meetings = [];
        groups.forEach((a, i) => {
            if (a.sections.size < LEAST_LENGTH) return;
            for (const b of groups.slice(i + 1)) {
                if (b.sections.size < LEAST_LENGTH || !this.crowd.isFriend(a.front, b.front)) continue;
                const shared = [...a.sections.values()].filter(({ key, sign }) => b.sections.has(key) && b.sections.get(key).sign !== sign);
                if (shared.length < LEAST_LENGTH) continue;
                for (const group of [a, b]) {
                    const far = shared.map(({ key }) => group.sections.get(key).far);
                    group.in = Math.min(...far);
                    group.from = group.in / group.pace;
                    group.until = (Math.max(...far) + this.tileSize + group.last.left - group.front.left) / group.pace;
                }
                if (a.from < b.until + SLACK && b.from < a.until + SLACK) meetings.push({ a: { ...a }, b: { ...b }, shared });
            }
        });
        return meetings;
    }

    // ------------------------------------------------------------ settling it
    settle(a, b, shared) {
        if ([...a.bodies, ...b.bodies].some(({ id }) => this.knots.has(id))) return;
        const width = Math.min(...shared.map(({ from, to }) => to - from + 1));
        if (width >= 2 * Math.max(a.width, b.width)) {
            const keys = shared.map(({ key }) => key);
            for (const group of [a, b].filter((each) => each.in < KEEP_RIGHT_FROM * this.tileSize)) group.bodies.forEach((body, place) => {
                const plan = this.plans.get(body.id);
                if (plan.pass) return;
                plan.pass = { place, keys };
                this.keepRight(body, plan);
                if (plan.fence) this.stats.lanes++;
            });
            return;
        }
        // Who is nearer goes first, the older order if both are as near. That stays so until they are through
        const pair = `${a.id}:${b.id}`;
        if (!this.asked.has(pair)) {
            const [first, second] = a.from <= b.from ? [a, b] : [b, a];
            this.asked.set(pair, { first: first.id, until: this.clock + ASKED_FOR, hasWaited: false });
            if (second.from > 0) this.askRound(first, second);
            return;
        }
        const asked = this.asked.get(pair);
        const [first, second] = asked.first === a.id ? [a, b] : [b, a];
        if (asked.hasWaited || second.in > WAIT_BEFORE * this.tileSize) return;
        asked.hasWaited = this.knots.letPass(first.bodies, second.bodies);
        if (asked.hasWaited) this.stats.waits++;
    }

    /** Let a unit drive on the right-hand side of the narrow place. `place`: its place in the group. */
    keepRight(body, plan) {
        const { place, keys } = plan.pass;
        plan.pass = plan.fence = null; // unless its way leads there
        const { movement } = body;
        const layer = this.nav.layer(navClassOf(movement), 1);
        const wide = movement.navWidth;
        const size = this.tileSize;
        const { path, pathIndex } = movement;
        // The narrow part of its route: on which leg it begins and ends, and where it drives there
        let first = null;
        let last = null;
        const middle = [];
        const fence = [];
        let { x, y } = body;
        for (let i = pathIndex; i < path.length; i++) {
            const dx = path[i].x - x;
            const dy = path[i].y - y;
            const steps = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / size * 2));
            for (let s = 0; s <= steps; s++) {
                const section = this.sectionAt(layer, x + (dx * s) / steps, y + (dy * s) / steps, dx, dy);
                if (!section || !keys.includes(section.key)) continue;
                const { alongX, along, from, to, sign } = section;
                const files = Math.max(1, Math.floor((to - from + 1) / 2 / wide));
                const out = ((place % files) + 0.5) * wide; // tiles from the wall on its right
                const across = (alongX ? sign > 0 : sign < 0) ? to + 1 - out : from + out;
                const point = { along: (along + 0.5) * size, across: across * size, alongX, sign };
                if (first === null) first = i;
                last = i;
                const before = middle[middle.length - 1];
                if (!before || before.along !== point.along || before.alongX !== alongX) {
                    middle.push(point);
                    fence.push({ alongX, along, from, to, middle: (from + to + 1) / 2 * size, side: (alongX ? sign : -sign), sign });
                }
            }
            ({ x, y } = path[i]);
        }
        if (first === null) return;
        const toPoint = ({ along, across, alongX }) => (alongX ? { x: along, y: across } : { x: across, y: along });
        const points = middle.map(toPoint);
        const reach = (point, by) => toPoint({ ...point, along: point.along + by * point.sign * size });
        const end = middle[middle.length - 1];
        const [firstPoint, lastPoint] = [points[0], points[points.length - 1]];
        for (let by = RUN_IN; by > 0; by--) {
            const point = reach(middle[0], -by);
            if (!this.canDrive(movement, point, firstPoint)) continue;
            points.unshift(point);
            break;
        }
        let runOut = RUN_IN;
        while (runOut > 0 && !this.canDrive(movement, lastPoint, reach(end, runOut))) runOut--;
        if (runOut > 0) points.push(reach(end, runOut));
        const isPast = (point, { along, alongX, sign }) => ((alongX ? point.x : point.y) - along) * sign > 0;
        // Whoever is in there already goes over to its side from where it is
        while (points.length > 1 && isPast(body, { ...middle[0], along: middle[0].alongX ? points[0].x : points[0].y })) points.shift();
        const way = [...path.slice(pathIndex, first), ...points, ...path.slice(last).filter((point, i, rest) => (
            i === rest.length - 1 || isPast(point, { ...end, along: end.along + runOut * end.sign * size })))];
        const straight = this.straighten(movement, body, way);
        if (!straight) return;
        plan.path = plan.route = movement.path = straight;
        plan.fence = fence;
        plan.pass = { place, keys };
        movement.pathIndex = 0;
    }

    /** Would this step take a unit over the middle of a place where it keeps to its right? */
    crossesMiddle(body, x, y) {
        const fence = this.plans.get(body.id)?.fence;
        if (!fence || this.knots.has(body.id)) return false;
        const sectionOf = (px, py) => {
            const [tx, ty] = [Math.floor(px / this.tileSize), Math.floor(py / this.tileSize)];
            return fence.find(({ alongX, along, from, to }) => (alongX ? tx === along && ty >= from && ty <= to : ty === along && tx >= from && tx <= to));
        };
        const isOver = ({ alongX, middle, side }, px, py) => (alongX ? py : px) * side - body.r < middle * side - 1;
        const next = sectionOf(x, y);
        if (!next || !isOver(next, x, y)) return false;
        // Whoever is over it already may drive on, but not further over
        const now = sectionOf(body.x, body.y);
        if (!now || !isOver(now, body.x, body.y)) return true;
        return ((next.alongX ? y - body.y : x - body.x) * next.side) < -0.01;
    }

    /** Would a unit get in on the wrong side if it drove straight to this point? */
    cutsIn(body, { x, y }) {
        const fence = this.plans.get(body.id)?.fence;
        if (!fence) return false;
        const [{ alongX, along, middle, side, sign }] = fence;
        const edge = (along + (sign > 0 ? 0 : 1)) * this.tileSize;
        const [from, to] = alongX ? [body.x, x] : [body.y, y];
        if ((edge - from) * sign <= 0 || (to - edge) * sign <= 0) return false;
        const share = (edge - from) / (to - from);
        const across = alongX ? body.y + (y - body.y) * share : body.x + (x - body.x) * share;
        return across * side - body.r < middle * side - 1;
    }

    isPassing(id) {
        return Boolean(this.plans.get(id)?.pass);
    }

    /** Is the first one in the narrow place or just out of it, while the second one still waits to get in? */
    comesOutTo(body, other) {
        return this.isIn(body) && this.isPassing(other.id) && !this.isIn(other);
    }

    isIn(body) {
        const fence = this.plans.get(body.id)?.fence;
        if (!fence) return false;
        const [{ alongX, along, sign }] = fence;
        return ((alongX ? body.x : body.y) / this.tileSize - along - 0.5) * sign > -0.5;
    }

    /** Whoever is through drives like all others again. */
    letGo(body) {
        const plan = this.plans.get(body.id);
        if (!plan?.fence) return;
        const { alongX, along, sign } = plan.fence[plan.fence.length - 1];
        if (((alongX ? body.x : body.y) / this.tileSize - along - 0.5) * sign > OUT) plan.pass = plan.fence = null;
    }

    canDrive(movement, from, to) {
        const { navWidth } = movement;
        const at = (pixels) => Math.round((pixels / this.tileSize - navWidth / 2) * 1000) / 1000;
        return this.nav.layer(navClassOf(movement), navWidth).lineCost(at(from.x), at(from.y), at(to.x), at(to.y)) > 0;
    }

    /** The same way without the points that lie on a straight line, or null if a wall is between two of them. */
    straighten(movement, from, points) {
        const way = [];
        let before = from;
        for (let i = 0; i < points.length; i++) {
            const point = points[i];
            if (!this.canDrive(movement, before, point)) return null;
            const next = points[i + 1];
            if (next && Math.abs((point.x - before.x) * (next.y - point.y) - (point.y - before.y) * (next.x - point.x)) < 1
                && (point.x - before.x) * (next.x - point.x) + (point.y - before.y) * (next.y - point.y) >= 0) continue;
            way.push({ x: point.x, y: point.y });
            before = point;
        }
        return way;
    }

    /** Ask a group to go round the narrow place, unless that takes longer than waiting for the others. */
    askRound(first, second) {
        const size = this.tileSize;
        const wait = first.until - second.from;
        if (wait <= 0) return;
        const until = (this.crowd.world?.simTimeMs ?? 0) + (wait + ASKED_FOR) * 1000;
        const spots = [...first.sections.values()].map(({ alongX, along, from, to }) => {
            const across = (from + to + 1) / 2 * size;
            const on = (along + 0.5) * size;
            return { x: alongX ? on : across, y: alongX ? across : on, r: (to - from) * size / 2 + CLEAR, detour: wait * second.pace, until };
        });
        for (const body of second.bodies) {
            body.movement.avoid = [...body.movement.avoid, ...spots];
            this.plans.get(body.id).stale = true;
        }
        this.stats.detours++;
    }

    // ------------------------------------------------------------ saving
    toJSON() {
        return { clock: this.clock, nextLook: this.nextLook, stats: { ...this.stats }, asked: [...this.asked].map(([pair, asked]) => [pair, { ...asked }]) };
    }

    restoreFromJSON(snapshot) {
        this.clock = snapshot?.clock ?? 0;
        this.nextLook = snapshot?.nextLook ?? LOOK_EVERY;
        this.asked = new Map((snapshot?.asked ?? []).map(([pair, asked]) => [pair, { ...asked }]));
        Object.assign(this.stats, snapshot?.stats);
    }
}

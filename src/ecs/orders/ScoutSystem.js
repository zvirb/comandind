/**
 * Scouting (U50, docs/gameplay/teams-and-parade.md): units in pairs look at all the ground of an area, first what
 * their side has never seen, then what it saw longest ago, and meet again where they began.
 *
 * The area is cut into squares of a few tiles. A square is done once every tile of it was in sight since the order, or
 * a pair stood in it. They shoot only at who shot at them (`stanceOf`), keep away from guns that they see, and go round
 * them (`WorkDangerSystem.zonesFor`). They know only what their side sees. All state is in `match.scouting`.
 */

import { AIComponent, CombatComponent, CommandComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { areSidesEnemies, sideOf } from "../combat/targeting.js";
import { isWorkVehicle } from "../economy/workVehicleRules.js";
import { FuelComponent } from "../supply/fuel.js";
import { TERRAIN } from "../../map/TileMap.js";
import { drivesItself, isAlive, isAwaited, isInGroupOrder } from "./groupOrders.js";
import { navClassOf } from "../../pathfinding/NavMap.js";

export const SCOUT_COMMAND = "scout";

/** Distances in tiles. `rules.json` has the same numbers under `scouting`. */
export const SCOUT_DEFAULTS = Object.freeze({
    radiusTiles: 16,
    keepAwayTiles: 2,
    awaySeconds: 6,
    stuckSeconds: 20,
    waitForMateTiles: 6,
    waitForMateSeconds: 8,
    findsSeconds: 120
});

/** Why an area isn't scouted. */
export const SCOUT_REASONS = Object.freeze({ IN_SIGHT: "all_in_sight", NO_WAY: "no_way_there" });

/** Side of a square in tiles: 25 tiles fit into the bits of a whole number. */
export const SQUARE = 5;
/** What a side saw when is kept for bigger squares, every few seconds. */
const MEMORY_SQUARE = 8;
const MEMORY_STEPS = 60;
const LOOK_STEPS = 3;
/** So far from a square that can't be entered a unit looks for a place to see it from, in tiles. */
const LOOK_FROM_TILES = 5;
const ARRIVED_TILES = 1.5;
const AWAY_ANGLES = [0, 0.5, -0.5, 1, -1, 1.5, -1.5].map((angle) => [Math.cos, Math.sin].map((of) => Math.round(of(angle) * 4096) / 4096));
const TODO = 0;
const SEEN = 1;
const SKIPPED = 2;

const at = (entity) => entity.getComponent(TransformComponent);
const far = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);

export const scoutingOf = (match) => (match ? (match.scouting ??= { nextId: 1, list: [], finds: {} }) : { nextId: 1, list: [], finds: {} });
export const canScout = (entity) => drivesItself(entity) && !isWorkVehicle(entity) && !entity.getComponent(UnitComponent)?.isBuilder;

/** Twos of about the same speed, the fastest first. With an odd number the last one makes a three. */
export function pairUp(entities) {
    const speed = (entity) => entity.getComponent(MovementComponent).speed;
    const sorted = [...entities].sort((a, b) => speed(b) - speed(a) || a.id - b.id).map(({ id }) => id);
    const pairs = [];
    for (let i = 0; i < sorted.length; i += 2) pairs.push(sorted.slice(i, i + 2));
    if (pairs.length > 1 && pairs[pairs.length - 1].length === 1) pairs[pairs.length - 2].push(...pairs.pop());
    return pairs;
}

/**
 * @param {{x?: number, y?: number, endX?: number, endY?: number, groupId?: number}} payload - a place, or two corners
 * @param {{world: World, match: object, side: string, entities: Entity[], rules?: object}} context
 */
export function orderScouting({ x, y, endX, endY, groupId = null }, { world, match, side, entities, rules = world.scoutSystem?.rules ?? SCOUT_DEFAULTS }) {
    const scouting = scoutingOf(match);
    const units = entities.filter(canScout);
    const ids = units.map(({ id }) => id).sort((a, b) => a - b);
    if (units.length === 0) return { ok: false, affectedIds: [], reason: "nobody_can_scout" };
    const tileMap = world.scoutSystem?.map ?? world.tileMap;
    if (!tileMap) return { ok: false, affectedIds: [], reason: "no_map" };
    if (groupId !== null) {
        const party = scouting.list.find(({ id }) => id === groupId);
        if (!party || party.side !== side) return { ok: false, affectedIds: [], reason: "no_party" };
        for (const entity of units) enrol(entity, party);
        for (const ids of pairUp(units)) party.pairs.push(newPair(ids));
        return { ok: true, affectedIds: ids, groupId };
    }
    const { tileSize, width, height } = tileMap;
    const isBox = Number.isFinite(endX) && Number.isFinite(endY) && (Math.abs(endX - x) >= tileSize || Math.abs(endY - y) >= tileSize);
    const radius = rules.radiusTiles * tileSize;
    const [left, right] = isBox ? [Math.min(x, endX), Math.max(x, endX)] : [x - radius, x + radius];
    const [top, bottom] = isBox ? [Math.min(y, endY), Math.max(y, endY)] : [y - radius, y + radius];
    const tile = (pixels, size) => Math.min(size - 1, Math.max(0, Math.floor(pixels / tileSize)));
    const box = { x0: tile(left, width), y0: tile(top, height), x1: tile(right, width), y1: tile(bottom, height) };
    const round = isBox ? null : { x: x / tileSize, y: y / tileSize, r: rules.radiusTiles };
    const centre = { x: units.reduce((sum, entity) => sum + at(entity).x, 0) / units.length, y: units.reduce((sum, entity) => sum + at(entity).y, 0) / units.length };
    const home = units.map((entity) => at(entity)).reduce((best, place) => (far(place, centre) < far(best, centre) ? place : best));
    const party = {
        id: scouting.nextId, side, box, round, home: { x: home.x, y: home.y }, startedMs: world.simTimeMs ?? 0,
        squares: cutUp(box, round), pairs: pairUp(units).map(newPair), danger: []
    };
    const reason = world.scoutSystem?.whyNot(party, units) ?? null;
    if (reason) return { ok: false, affectedIds: [], reason };
    scouting.nextId++;
    scouting.list.push(party);
    for (const entity of units) enrol(entity, party);
    return { ok: true, affectedIds: ids, groupId: party.id };
}

const newPair = (ids) => ({ ids, square: null, goal: null, state: "go", untilMs: null, tries: 0, left: null, stuckS: 0, waitS: 0 });

function enrol(entity, party) {
    const ai = entity.getComponent(AIComponent);
    if (ai) Object.assign(ai, { behaviorType: "guard", isOnOrders: false, escortTargetId: null, patrolLegs: null, trailId: null });
    const combat = entity.getComponent(CombatComponent);
    if (combat) combat.target = null;
    entity.getComponent(MovementComponent).stop();
    entity.getComponent(CommandComponent).issueCommand(SCOUT_COMMAND, { groupId: party.id });
}

/** The squares of an area: `all` has a bit for every tile that belongs to it, `seen` for those that were in sight. */
function cutUp({ x0, y0, x1, y1 }, round) {
    const squares = [];
    for (let cy = Math.floor(y0 / SQUARE); cy <= Math.floor(y1 / SQUARE); cy++) {
        for (let cx = Math.floor(x0 / SQUARE); cx <= Math.floor(x1 / SQUARE); cx++) {
            let all = 0;
            for (let i = 0; i < SQUARE * SQUARE; i++) {
                const [x, y] = [cx * SQUARE + (i % SQUARE), cy * SQUARE + Math.floor(i / SQUARE)];
                if (x < x0 || x > x1 || y < y0 || y > y1) continue;
                if (round && (x + 0.5 - round.x) ** 2 + (y + 0.5 - round.y) ** 2 > round.r ** 2) continue;
                all |= 1 << i;
            }
            if (all !== 0) squares.push({ cx, cy, all, seen: 0, state: TODO });
        }
    }
    return squares;
}

export class ScoutSystem extends System {
    constructor(world, { match, tileMap = null, rules = null } = {}) {
        super(world);
        this.priority = 2.956; // as ConvoySystem
        this.requiredComponents = [MovementComponent, TransformComponent, CommandComponent];
        this.match = match ?? {};
        this.tileMap = tileMap;
        this.rules = { ...SCOUT_DEFAULTS, ...rules };
        this.places = new Map(); // from where a square can be looked at, by square and kind of vehicle; worked out again after loading
        if (world) world.scoutSystem = this;
    }

    destroy() {
        if (this.world?.scoutSystem === this) delete this.world.scoutSystem;
        super.destroy();
    }

    get map() {
        return this.tileMap ?? this.world.tileMap;
    }

    get parties() {
        return this.match.scouting?.list ?? [];
    }

    shiftPosition(shift) {
        this.places.clear();
        if (this.match.seenWhen) this.match.seenWhen = {}; // its squares no longer fit the map
        for (const finds of Object.values(this.match.scouting?.finds ?? {})) for (const find of finds) Object.assign(find, shift.point(find));
        for (const party of this.parties) {
            const { dx = 0, dy = 0 } = shift;
            party.home = shift.point(party.home);
            party.danger = party.danger.map((gun) => ({ ...gun, ...shift.point(gun) }));
            party.box = { x0: party.box.x0 + dx, y0: party.box.y0 + dy, x1: party.box.x1 + dx, y1: party.box.y1 + dy };
            if (party.round) party.round = { ...party.round, x: party.round.x + dx, y: party.round.y + dy };
            const old = party.squares;
            party.squares = cutUp(party.box, party.round);
            // The new squares lie differently on the ground: what was seen is carried over tile by tile
            const seen = new Set();
            for (const { cx, cy, seen: bits, state, all } of old) {
                for (let i = 0; i < SQUARE * SQUARE; i++) if ((state === TODO ? bits : all) & (1 << i)) seen.add(`${cx * SQUARE + (i % SQUARE) + dx},${cy * SQUARE + Math.floor(i / SQUARE) + dy}`);
            }
            for (const square of party.squares) {
                for (let i = 0; i < SQUARE * SQUARE; i++) if (square.all & (1 << i) && seen.has(`${square.cx * SQUARE + (i % SQUARE)},${square.cy * SQUARE + Math.floor(i / SQUARE)}`)) square.seen |= 1 << i;
                if (square.seen === square.all) square.state = SEEN;
            }
            for (const pair of party.pairs) Object.assign(pair, { square: null, goal: null });
        }
    }

    // ------------------------------------------------------------ what the side sees and saw

    sees(side, tx, ty) {
        if (this.world.canSeeTile) return this.world.canSeeTile(side, tx, ty);
        const { tileSize } = this.map;
        return [...this.entities].some((entity) => entity.active && sideOf(entity) === side && far(at(entity), { x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize }) <= 5.5 * tileSize);
    }

    hasSeen(side, tx, ty) {
        return this.world.hasExploredTile ? this.world.hasExploredTile(side, tx, ty) : true;
    }

    /** When a side last had each big square in sight, in seconds of the match. */
    remember() {
        const grid = this.world.dayNight?.visibilityGrid;
        if (!grid || !this.map) return;
        const columns = Math.ceil(this.map.width / MEMORY_SQUARE);
        const now = Math.trunc((this.world.simTimeMs ?? 0) / 1000);
        const seenWhen = (this.match.seenWhen ??= {});
        for (const side of [...grid.layers.keys()].sort()) {
            if (side === "neutral") continue;
            const list = (seenWhen[side] ??= Array(columns * Math.ceil(this.map.height / MEMORY_SQUARE)).fill(0));
            for (let i = 0; i < list.length; i++) {
                const [x, y] = [(i % columns) * MEMORY_SQUARE + MEMORY_SQUARE / 2, Math.floor(i / columns) * MEMORY_SQUARE + MEMORY_SQUARE / 2];
                if (grid.isTileVisible(side, x, y)) list[i] = now;
            }
        }
    }

    /** Seconds since a side saw a tile. */
    agoOf(side, tx, ty) {
        const list = this.match.seenWhen?.[side];
        const now = (this.world.simTimeMs ?? 0) / 1000;
        return list ? now - (list[Math.floor(ty / MEMORY_SQUARE) * Math.ceil(this.map.width / MEMORY_SQUARE) + Math.floor(tx / MEMORY_SQUARE)] ?? 0) : 0;
    }

    // ------------------------------------------------------------ every look

    update(deltaTime) {
        const tick = this.world.tick ?? 0;
        if (tick % MEMORY_STEPS === 0) this.remember();
        if (tick % LOOK_STEPS !== 0 || !this.map) return;
        this.forgetFinds();
        if (this.parties.length === 0) {
            if (this.places.size > 0) this.places.clear();
            return;
        }
        const armed = [...this.world.entities]
            .filter((entity) => entity.active && isAlive(entity) && entity.hasComponent(CombatComponent) && entity.hasComponent(TransformComponent))
            .sort((a, b) => a.id - b.id);
        for (const party of [...this.parties]) this.lead(party, armed, LOOK_STEPS * deltaTime);
        this.match.scouting.list = this.parties.filter(({ isOver }) => !isOver);
    }

    unitsOf(party, pair) {
        return pair.ids.map((id) => this.world.getEntityById(id)).filter((entity) => entity && entity.active && isAlive(entity) && isInGroupOrder(entity, SCOUT_COMMAND, party.id));
    }

    lead(party, armed, seconds) {
        const now = this.world.simTimeMs ?? 0;
        for (const pair of party.pairs) {
            const units = this.unitsOf(party, pair);
            const able = units.filter((entity) => !entity.getComponent(FuelComponent)?.stranded && entity.getComponent(UnitComponent)?.canMove !== false);
            for (const entity of units) if (!able.includes(entity)) this.release(entity);
            pair.ids = able.map(({ id }) => id);
        }
        party.pairs = party.pairs.filter(({ ids }) => ids.length > 0);
        if (party.pairs.length === 0) {
            if (!isAwaited(this.world, SCOUT_COMMAND, party.id)) party.isOver = true;
            return;
        }
        this.look(party);
        this.watch(party, armed, now);
        for (const pair of party.pairs) this.move(party, pair, seconds, now);
        if (party.pairs.every(({ state }) => state === "done")) this.goHome(party);
    }

    /** Which squares are done: what the side has in sight now counts, whoever sees it. */
    look(party) {
        for (const square of party.squares) {
            if (square.state !== TODO) continue;
            for (let i = 0; i < SQUARE * SQUARE; i++) {
                const bit = 1 << i;
                if (square.all & bit && !(square.seen & bit) && this.sees(party.side, square.cx * SQUARE + (i % SQUARE), square.cy * SQUARE + Math.floor(i / SQUARE))) square.seen |= bit;
            }
            if (square.seen === square.all) square.state = SEEN;
        }
    }

    /** Why nobody has to set out: all of it is in sight now, or there is no way to the rest. */
    whyNot(party, units) {
        this.look(party);
        const left = party.squares.filter(({ state }) => state === TODO);
        if (left.length === 0) return SCOUT_REASONS.IN_SIGHT;
        return left.some((square) => units.some((entity) => this.placeFor(square, [entity]))) ? null : SCOUT_REASONS.NO_WAY;
    }

    /** Enemies in sight: where their guns reach, and what there is to report to the side. */
    watch(party, armed, now) {
        const { tileSize } = this.map;
        const { side } = party;
        party.danger = party.danger.filter(({ id, x, y }) => this.world.getEntityById(id)?.active || !this.sees(side, Math.floor(x / tileSize), Math.floor(y / tileSize)));
        for (const enemy of armed) {
            const owner = sideOf(enemy);
            if (owner === null || !areSidesEnemies(owner, side, this.world)) continue;
            if (this.world.canSeeEntity && !this.world.canSeeEntity(side, enemy)) continue;
            const { x, y } = at(enemy);
            if (!party.pairs.some(({ ids }) => ids.some((id) => far(at(this.world.getEntityById(id)), { x, y }) <= 16 * tileSize))) continue;
            const combat = enemy.getComponent(CombatComponent);
            const gun = { id: enemy.id, x, y, r: combat.range + this.rules.keepAwayTiles * tileSize };
            if (combat.damage > 0 || combat.weapon) party.danger = [...party.danger.filter(({ id }) => id !== enemy.id), gun];
            const type = enemy.getComponent(UnitComponent)?.unitType ?? "building";
            const finds = (this.match.scouting.finds[side] ??= []);
            const known = finds.find(({ id }) => id === enemy.id);
            if (known) Object.assign(known, { x, y, atMs: now });
            else finds.push({ id: enemy.id, type, x, y, atMs: now });
        }
    }

    forgetFinds() {
        const finds = this.match.scouting?.finds;
        if (!finds) return;
        const now = this.world.simTimeMs ?? 0;
        for (const side of Object.keys(finds)) {
            finds[side] = finds[side].filter(({ atMs }) => now - atMs < this.rules.findsSeconds * 1000);
            if (finds[side].length === 0) delete finds[side];
        }
    }

    // ------------------------------------------------------------ one pair

    move(party, pair, seconds, now) {
        const { tileSize } = this.map;
        const units = this.unitsOf(party, pair);
        const first = units[0];
        const gun = this.gunAt(party, units, now);
        if (gun && pair.state !== "away") {
            this.flee(party, pair, units, gun, now);
            return;
        }
        if (pair.state === "away") {
            if (now < pair.untilMs && units.some((entity) => entity.getComponent(MovementComponent).isMoving)) return;
            Object.assign(pair, { state: "go", untilMs: null, square: null, goal: null });
        }
        const square = pair.square === null ? null : party.squares[pair.square];
        if (!square || square.state !== TODO || this.isCovered(party, pair.goal)) {
            this.choose(party, pair, units);
            return;
        }
        const left = far(at(first), pair.goal);
        if (left <= ARRIVED_TILES * tileSize) {
            square.state = SEEN; // it stands there: more of it can't be seen
            this.choose(party, pair, units);
            return;
        }
        pair.stuckS = pair.left !== null && left > pair.left - 0.25 * tileSize ? pair.stuckS + seconds : 0;
        if (pair.stuckS === 0) pair.left = left;
        const wheels = first.getComponent(MovementComponent);
        if (pair.stuckS > this.rules.stuckSeconds || (!wheels.isMoving && pair.tries >= 3)) {
            square.state = SKIPPED;
            this.choose(party, pair, units);
            return;
        }
        if (!wheels.isMoving) this.send(pair, units);
        this.keepTogether(pair, units, seconds);
    }

    /** The first one drives at the pace of the others, and waits when one falls far behind. */
    keepTogether(pair, units, seconds) {
        const [first, ...others] = units;
        const { tileSize } = this.map;
        if (others.length === 0) return;
        const speed = (entity) => entity.getComponent(MovementComponent).speed * (this.world.getSpeedMultiplier?.(entity, entity.getComponent(MovementComponent), at(entity)) ?? 1);
        const isLate = others.some((entity) => far(at(entity), at(first)) > this.rules.waitForMateTiles * tileSize);
        pair.waitS = isLate ? pair.waitS + seconds : 0;
        const waits = isLate && pair.waitS < this.rules.waitForMateSeconds;
        if (waits) pair.stuckS = 0;
        first.getComponent(MovementComponent).escortCap = waits ? 0 : Math.min(...units.map(speed));
    }

    /** The next square: never seen before one seen long ago, near before far, and not where another pair goes. */
    choose(party, pair, units) {
        const { tileSize } = this.map;
        const here = at(units[0]);
        const taken = party.pairs.filter((other) => other !== pair && other.square !== null);
        let best = null;
        party.squares.forEach((square, i) => {
            if (square.state !== TODO || taken.some((other) => other.square === i)) return;
            const goal = this.placeFor(square, units);
            if (!goal || this.isCovered(party, goal)) return;
            const [tx, ty] = [square.cx * SQUARE + 2, square.cy * SQUARE + 2];
            const isNew = !this.hasSeen(party.side, tx, ty);
            const age = Math.min(40, Math.floor(this.agoOf(party.side, tx, ty) / 60));
            const crowd = taken.some((other) => far(other.goal, goal) < 10 * tileSize) ? 12 : 0;
            const score = far(here, goal) / tileSize + crowd + (isNew ? 0 : 10000 - age * 200);
            if (!best || score < best.score) best = { i, goal, score };
        });
        Object.assign(pair, { square: best?.i ?? null, goal: best?.goal ?? null, state: best ? "go" : "done", tries: 0, left: null, stuckS: 0, waitS: 0 });
        if (best) this.send(pair, units);
        else if (!taken.length) for (const square of party.squares) if (square.state === TODO) square.state = SKIPPED; // out of reach, or under enemy guns
        if (!best) for (const entity of units) entity.getComponent(MovementComponent).stop();
    }

    send(pair, units) {
        const { tileSize } = this.map;
        pair.tries++;
        units.forEach((entity, i) => {
            const spots = i === 0 ? [[0, 0]] : [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].slice(i - 1).concat([[0, 0]]);
            const [dx, dy] = spots.find(([x, y]) => this.reaches(entity, pair.goal.x + x * tileSize, pair.goal.y + y * tileSize)) ?? [0, 0];
            entity.getComponent(MovementComponent).setTarget(pair.goal.x + dx * tileSize, pair.goal.y + dy * tileSize);
        });
    }

    /** Whether a unit fits on a place and can drive there. */
    reaches(entity, x, y) {
        const nav = this.world.pathfindingSystem?.nav;
        const { tileSize } = this.map;
        if (!nav) return this.map.inBounds(Math.floor(x / tileSize), Math.floor(y / tileSize));
        const movement = entity.getComponent(MovementComponent);
        const { navWidth } = movement;
        const layer = nav.layer(navClassOf(movement), navWidth);
        const anchor = (pixels) => Math.round(pixels / tileSize - navWidth / 2);
        const from = layer.nearestFit(anchor(at(entity).x), anchor(at(entity).y));
        const [tx, ty] = [anchor(x), anchor(y)];
        return from >= 0 && layer.fits(tx, ty) && layer.componentOf(ty * layer.mapWidth + tx) === layer.componentOf(from);
    }

    /** Where a pair goes to look at a square: into it, beside trees or a cliff if there are any, or as near as it gets. */
    placeFor(square, units) {
        const { tileSize } = this.map;
        const { movementClass, navWidth } = units[0].getComponent(MovementComponent);
        const key = `${square.cx},${square.cy},${movementClass},${navWidth}`;
        if (this.places.has(key)) return this.places.get(key);
        const middle = { x: (square.cx * SQUARE + SQUARE / 2) * tileSize, y: (square.cy * SQUARE + SQUARE / 2) * tileSize };
        let best = null;
        const inside = (SQUARE - 1) / 2;
        const consider = (from, to) => {
            for (let dy = -to; dy <= to; dy++) {
                for (let dx = -to; dx <= to; dx++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) < from) continue;
                    const spot = { x: middle.x + dx * tileSize, y: middle.y + dy * tileSize };
                    if (!this.reaches(units[0], spot.x, spot.y)) continue;
                    const score = Math.sqrt(dx * dx + dy * dy) - (this.isBesideCover(Math.floor(spot.x / tileSize), Math.floor(spot.y / tileSize)) ? 2 : 0);
                    if (!best || score < best.score) best = { ...spot, score };
                }
            }
        };
        consider(0, inside);
        if (!best) consider(inside + 1, LOOK_FROM_TILES);
        const place = best && { x: best.x, y: best.y };
        this.places.set(key, place);
        return place;
    }

    isBesideCover(tx, ty) {
        return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => this.map.inBounds(tx + dx, ty + dy) && [TERRAIN.TREES, TERRAIN.CLIFF].includes(this.map.getTerrain(tx + dx, ty + dy)));
    }

    // ------------------------------------------------------------ enemies

    isCovered({ danger }, place) {
        return Boolean(place) && danger.some((gun) => far(gun, place) <= gun.r);
    }

    /** The guns that their way goes round, for PathfindingSystem. */
    zonesFor(entity, goal) {
        if (!isInGroupOrder(entity, SCOUT_COMMAND)) return [];
        const party = this.partyOf(entity);
        return (party?.danger ?? []).filter((gun) => far(gun, goal) > gun.r && far(gun, at(entity)) > gun.r).map(({ x, y, r }) => ({ x, y, r }));
    }

    /** The nearest gun that has one of them in reach, or that hit them. */
    gunAt(party, units, now) {
        let best = null;
        for (const entity of units) {
            const combat = entity.getComponent(CombatComponent);
            const wasHit = combat?.lastAttackerId && now - (combat.lastAttackedAtMs ?? -Infinity) < 1000;
            for (const gun of party.danger) {
                const off = far(at(entity), gun);
                if (off <= gun.r - this.map.tileSize && (!best || off < best.off)) best = { ...gun, off };
            }
            if (!best && wasHit) {
                const attacker = this.world.getEntityById(combat.lastAttackerId);
                if (attacker?.active) best = { id: attacker.id, ...at(entity), r: 4 * this.map.tileSize, off: 0 };
            }
        }
        return best;
    }

    flee(party, pair, units, gun, now) {
        const { tileSize } = this.map;
        const here = at(units[0]);
        const off = far(here, gun);
        const [ux, uy] = off > 1 ? [(here.x - gun.x) / off, (here.y - gun.y) / off] : [1, 0];
        const wanted = gun.r - off + 3 * tileSize;
        let goal = null;
        for (const share of [1, 0.6, 0.3]) {
            for (const [c, s] of AWAY_ANGLES) {
                const spot = { x: here.x + (ux * c - uy * s) * wanted * share, y: here.y + (ux * s + uy * c) * wanted * share };
                if (!goal && this.reaches(units[0], spot.x, spot.y) && !party.danger.some((other) => other.id !== gun.id && far(other, spot) <= other.r)) goal = spot;
            }
        }
        Object.assign(pair, { state: "away", untilMs: now + this.rules.awaySeconds * 1000, square: null, goal: goal ?? party.home, tries: 0 });
        for (const entity of units) entity.getComponent(MovementComponent).escortCap = null;
        this.send(pair, units);
    }

    // ------------------------------------------------------------ the end

    release(entity) {
        entity.getComponent(CommandComponent).clearCommands();
        entity.getComponent(MovementComponent).escortCap = null;
        entity.getComponent(MovementComponent).stop();
        entity.getComponent(AIComponent)?.setPost(at(entity));
    }

    /** Everything is seen: they meet where they began, with an order to move there like any other. */
    goHome(party) {
        const units = party.pairs.flatMap((pair) => this.unitsOf(party, pair)).sort((a, b) => a.id - b.id);
        party.isOver = true;
        const { x, y } = party.home;
        const paths = this.world.pathfindingSystem;
        const layout = units.length > 1 && paths?.calculateGroupMovement ? paths.calculateGroupMovement(units, x, y, {}) : null;
        const slots = new Map((layout?.slots ?? []).map((slot) => [slot.id, slot]));
        for (const entity of units) {
            const place = slots.get(entity.id) ?? { x, y };
            if (!layout) entity.getComponent(MovementComponent).setTarget(x, y);
            entity.getComponent(MovementComponent).escortCap = null;
            entity.getComponent(CommandComponent).issueCommand("move", { x: place.x, y: place.y });
            const ai = entity.getComponent(AIComponent);
            if (ai) ai.isOnOrders = true;
        }
    }

    // ------------------------------------------------------------ for the card, the map and the state hash

    partyOf(entity) {
        return isInGroupOrder(entity, SCOUT_COMMAND) ? this.parties.find(({ id }) => id === entity.getComponent(CommandComponent).commandTarget.groupId) ?? null : null;
    }

    /** Share of the area that is done, 0 to 1. */
    progressOf({ squares }) {
        return squares.length === 0 ? 1 : squares.filter(({ state }) => state !== TODO).length / squares.length;
    }

    hasActiveState() {
        return this.parties.length > 0;
    }

    hash() {
        const round = Math.trunc;
        return this.parties.map(({ id, squares, pairs, danger }) => [
            id, squares.map(({ state, seen }) => `${state}${seen}`).join("+"), pairs.map(({ ids, square, state }) => `${ids.join("-")}:${square ?? ""}:${state}`).join("+"),
            danger.map(({ id, x, y }) => `${id}:${round(x)}:${round(y)}`).join("+")
        ].join(",")).join("/");
    }
}

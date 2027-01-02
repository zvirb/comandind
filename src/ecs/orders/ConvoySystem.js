/**
 * Convoys (U50, docs/gameplay/teams-and-parade.md): trucks and guards drive in a column to a place, or round and round
 * between places, at the pace of the slowest.
 *
 * The first vehicle finds the way. The others follow the track that it leaves, each with its gap behind the one before,
 * so a column goes round bends and over bridges as one line. Whoever breaks down is left behind with a guard. An order
 * ends for a unit when it gets another one: `CommandComponent.currentCommand` says "convoy" as long as it belongs.
 * All state is in `match.convoys`, so saves and replays have it.
 */

import { AIComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { areSidesEnemies, sideOf } from "../combat/targeting.js";
import { isHunter } from "../economy/HerdSystem.js";
import { FuelComponent } from "../supply/fuel.js";
import { classifyMarchRole } from "../formationMath.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { drivesItself, isAlive, isAwaited, isInGroupOrder, standGuard } from "./groupOrders.js";

export const CONVOY_COMMAND = "convoy";

/** Distances in tiles. `rules.json` has the same numbers under `convoy`. */
export const CONVOY_DEFAULTS = Object.freeze({
    gapTiles: 2,
    airGapTiles: 4,
    airSeenSeconds: 60,
    lateTiles: 2.5,
    waitTiles: 6,
    breakdownSeconds: 12,
    contactSeconds: 15,
    underFireSeconds: 5,
    loopTiles: 3
});

const LOOK_STEPS = 3;
/** Who drives in front, best first. */
const FRONT_FIRST = { scout: 0, tank: 1, infantry: 2, gun: 3, truck: 4 };
const ARRIVED_TILES = 1.5;
/** One that stands this near to a place counts as there: something is in the way. */
const ALMOST_TILES = 4;
/** So often the first vehicle looks for a way to a place before it goes on to the next one. */
const MOST_TRIES = 3;
const REROUTE_MS = 1000;
/** So far from the track somebody has to find back to it on a way of their own. */
const OFF_TRACK_TILES = 4;

const at = (entity) => entity.getComponent(TransformComponent);
const far = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);

/** Guards in front, at the end and spread between the others, which are in the middle. */
export function lineUp(entities, tileSize = DEFAULT_TILE_SIZE) {
    const byId = [...entities].sort((a, b) => a.id - b.id);
    const role = (entity) => FRONT_FIRST[classifyMarchRole(entity, tileSize)] ?? 1;
    const guards = byId.filter(isHunter).sort((a, b) => role(a) - role(b) || a.id - b.id);
    const soft = byId.filter((entity) => !isHunter(entity));
    if (soft.length === 0 || guards.length === 0) return [...guards, ...soft];
    const line = [guards.shift()];
    const last = guards.shift();
    soft.forEach((entity, i) => {
        line.push(entity);
        // After so many of the soft ones, so many of the guards between them have their place
        const share = Math.floor(((i + 1) * (guards.length + 1)) / soft.length) - Math.floor((i * (guards.length + 1)) / soft.length);
        if (i < soft.length - 1) line.push(...guards.slice(0, share).map(() => null));
    });
    const between = [...guards];
    const filled = line.map((entity) => (entity === null ? between.shift() ?? null : entity)).filter(Boolean);
    return [...filled, ...between, ...(last ? [last] : [])];
}

export const convoysOf = (match) => (match ? (match.convoys ??= { nextId: 1, list: [] }) : { nextId: 1, list: [] });

/** Who can drive in a column: everything on the ground that moves. Ships only among themselves. */
export function columnUnits(entities) {
    const all = entities.filter(drivesItself);
    const ground = all.filter((entity) => entity.getComponent(MovementComponent).movementClass !== "naval");
    return ground.length > 0 ? ground : all;
}

/**
 * Begin a convoy, add a place to one, or let somebody back into it.
 * @param {{x?: number, y?: number, queued?: boolean, groupId?: number}} payload
 * @param {{world: World, match: object, side: string, entities: Entity[], rules?: object}} context
 */
export function orderConvoy({ x, y, queued = false, groupId = null, places = null }, { world, match, side, entities, rules = world.convoySystem?.rules ?? CONVOY_DEFAULTS }) {
    const convoys = convoysOf(match);
    const tileSize = world.convoySystem?.tileSize ?? world.tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
    const ids = (list) => list.map(({ id }) => id).sort((a, b) => a - b);
    const units = columnUnits(entities);
    if (units.length === 0) return { ok: false, affectedIds: [], reason: "nobody_can_drive" };
    if (groupId !== null) {
        const convoy = convoys.list.find(({ id }) => id === groupId);
        if (!convoy || convoy.side !== side) return { ok: false, affectedIds: [], reason: "no_convoy" };
        for (const entity of units) enrol(entity, convoy);
        convoy.order.push(...ids(units).filter((id) => !convoy.order.includes(id)));
        return { ok: true, affectedIds: ids(units), groupId };
    }
    const place = { x, y };
    if (queued) {
        const theirs = new Set(units.filter((entity) => isInGroupOrder(entity, CONVOY_COMMAND)).map((entity) => entity.getComponent(CommandComponent).commandTarget.groupId));
        const extended = convoys.list.filter((convoy) => theirs.has(convoy.id) && convoy.side === side && !convoy.isLoop);
        if (extended.length > 0) {
            for (const convoy of extended) addPlace(convoy, place, rules.loopTiles * tileSize);
            return { ok: true, affectedIds: ids(units), groupId: extended[0].id };
        }
    }
    const line = lineUp(units, tileSize);
    const start = at(line[0]);
    const convoy = {
        id: convoys.nextId++, side, order: line.map(({ id }) => id),
        places: [{ x: start.x, y: start.y }, place], index: 1, isLoop: false, tries: 0, triedMs: null,
        leaderId: null, trail: [], along: {}, // how far along the track each of them is, in px
        late: {}, spots: {}, behind: {}, contact: {}, health: {}, routes: {}, left: [], hitMs: null, airSeenMs: null, state: "gather"
    };
    for (const { x: laidX, y: laidY } of places?.slice(1) ?? []) {
        if (!convoy.isLoop) addPlace(convoy, { x: laidX, y: laidY }, rules.loopTiles * tileSize);
    }
    convoys.list.push(convoy);
    for (const entity of line) enrol(entity, convoy);
    return { ok: true, affectedIds: ids(line), groupId: convoy.id };
}

/** One more place. Back where it began, or at its first one, it goes round and round from now on. */
function addPlace(convoy, place, reach) {
    const again = convoy.places.slice(0, 2).findIndex((other) => far(other, place) <= reach);
    if (again >= 0 && convoy.places.length - again >= 2) Object.assign(convoy, { isLoop: true, places: convoy.places.slice(again), index: Math.max(0, convoy.index - again) });
    else convoy.places.push(place);
}

function enrol(entity, convoy) {
    const ai = entity.getComponent(AIComponent);
    if (ai) Object.assign(ai, { behaviorType: "guard", isOnOrders: false, escortTargetId: null, patrolLegs: null, trailId: null });
    entity.getComponent(MovementComponent).stop();
    entity.getComponent(CommandComponent).issueCommand(CONVOY_COMMAND, { groupId: convoy.id });
}

export class ConvoySystem extends System {
    constructor(world, { match, tileMap = null, rules = null } = {}) {
        super(world);
        this.priority = 2.955; // after EscortSystem has taken off its speed limits, before PathfindingSystem drives
        this.requiredComponents = [MovementComponent, TransformComponent, CommandComponent];
        this.match = match ?? {};
        this.tileMap = tileMap;
        this.rules = { ...CONVOY_DEFAULTS, ...rules };
        if (world) world.convoySystem = this;
    }

    destroy() {
        if (this.world?.convoySystem === this) delete this.world.convoySystem;
        super.destroy();
    }

    get tileSize() {
        return this.tileMap?.tileSize ?? this.world?.tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
    }

    get convoys() {
        return this.match.convoys?.list ?? [];
    }

    shiftPosition(shift) {
        for (const convoy of this.convoys) {
            convoy.places = convoy.places.map((place) => shift.point(place));
            convoy.trail = convoy.trail.map((point) => shift.point(point));
            convoy.spots = {};
        }
    }

    update(deltaTime) {
        if ((this.world.tick ?? 0) % LOOK_STEPS !== 0 || this.convoys.length === 0) return;
        for (const convoy of [...this.convoys]) this.drive(convoy, LOOK_STEPS * deltaTime);
        this.match.convoys.list = this.convoys.filter(({ state }) => state !== "over");
    }

    membersOf(convoy) {
        return convoy.order.map((id) => this.world.getEntityById(id)).filter((entity) => entity && entity.active && isAlive(entity) && isInGroupOrder(entity, CONVOY_COMMAND, convoy.id));
    }

    speedOf(entity) {
        const movement = entity.getComponent(MovementComponent);
        return movement.speed * (this.world.getSpeedMultiplier?.(entity, movement, at(entity)) ?? 1);
    }

    drive(convoy, seconds) {
        const now = this.world.simTimeMs ?? 0;
        const { tileSize, rules } = this;
        let members = this.membersOf(convoy);
        for (const entity of members) {
            const isBroken = entity.getComponent(FuelComponent)?.stranded || entity.getComponent(UnitComponent)?.canMove === false;
            if (isBroken || (convoy.late[entity.id] ?? 0) >= rules.breakdownSeconds) this.leaveBehind(convoy, entity, members);
        }
        members = this.membersOf(convoy);
        convoy.order = members.map(({ id }) => id);
        if (members.length === 0) {
            if (!isAwaited(this.world, CONVOY_COMMAND, convoy.id)) convoy.state = "over";
            return;
        }
        this.lookOut(convoy, members, now);
        const leader = members[0];
        if (convoy.leaderId !== leader.id) this.takeLead(convoy, leader);
        const isHit = convoy.hitMs !== null && now - convoy.hitMs < rules.underFireSeconds * 1000;
        const head = this.leaveTrack(convoy, leader);
        const fights = new Set(members.filter((entity) => this.fights(convoy, entity, entity === leader, isHit, seconds)).map(({ id }) => id));

        // One that can't move at all holds nobody up: it falls behind and counts as broken down
        const speeds = members.map((entity) => this.speedOf(entity)).filter((speed) => speed > 1);
        const pace = speeds.length > 0 ? Math.min(...speeds) : 0;
        let worst = 0;
        let isReady = true;
        let offset = 0;
        for (let i = 1; i < members.length; i++) {
            const [before, entity] = [members[i - 1], members[i]];
            const width = (before.getComponent(MovementComponent).navWidth + entity.getComponent(MovementComponent).navWidth) / 2;
            offset += (width + this.gapOf(convoy, now)) * tileSize;
            const behind = this.follow(convoy, entity, head - offset, head, { pace, now, seconds, fights });
            if (!fights.has(entity.id)) worst = Math.max(worst, behind);
            if (behind > 1) isReady = false;
        }

        const wheels = leader.getComponent(MovementComponent);
        const isThere = this.headOn(convoy, leader, fights.has(leader.id), now);
        if (isThere && (isReady || members.length === 1)) {
            this.finish(convoy, members);
            return;
        }
        // Under fire nobody waits for anybody
        if (fights.has(leader.id) || isThere) wheels.escortCap = 0;
        else if (isHit) wheels.escortCap = pace;
        else if (worst > rules.waitTiles) wheels.escortCap = 0;
        else wheels.escortCap = worst > rules.lateTiles ? pace / 2 : pace;
        convoy.state = isHit ? "fire" : fights.has(leader.id) ? "contact" : worst > rules.lateTiles ? "gather" : "drive";
        this.trimTrack(convoy, members);
    }

    // ------------------------------------------------------------ the first one

    takeLead(convoy, leader) {
        const along = convoy.along[leader.id];
        const here = at(leader);
        // The next one takes over where it is. Those further on wait there, those behind go on as before
        convoy.trail = convoy.leaderId !== null && along !== undefined ? convoy.trail.filter(({ d }) => d <= along) : [];
        if (convoy.trail.length === 0) {
            convoy.trail = [{ x: here.x, y: here.y, d: along ?? 0 }];
            if (along === undefined) convoy.along = {};
        }
        const end = convoy.trail[convoy.trail.length - 1].d;
        for (const id of Object.keys(convoy.along)) convoy.along[id] = Math.min(convoy.along[id], end);
        delete convoy.along[leader.id];
        delete convoy.late[leader.id];
        convoy.leaderId = leader.id;
        convoy.tries = 0;
        convoy.triedMs = null;
    }

    /** The track grows with the first vehicle. Returns how long it is now, in px. */
    leaveTrack(convoy, leader) {
        const last = convoy.trail[convoy.trail.length - 1];
        const { x, y } = at(leader);
        const on = far(last, { x, y });
        if (on < 0.4 * this.tileSize) return last.d + on;
        convoy.trail.push({ x, y, d: last.d + on });
        return last.d + on;
    }

    /** What lies behind the last one is of no use any more. */
    trimTrack(convoy, members) {
        const joined = members.slice(1).map(({ id }) => convoy.along[id]);
        if (joined.some((along) => along === undefined)) return;
        const keep = Math.min(convoy.trail[convoy.trail.length - 1].d, ...joined) - 3 * this.tileSize;
        const from = convoy.trail.findIndex(({ d }) => d >= keep);
        if (from > 20) convoy.trail = convoy.trail.slice(from);
    }

    /** Send the first vehicle to the next place. True once the last place is reached. */
    headOn(convoy, leader, isBusy, now) {
        const movement = leader.getComponent(MovementComponent);
        const { tileSize } = this;
        const place = convoy.places[convoy.index];
        if (!place) return true;
        const left = far(at(leader), place);
        const isStill = !movement.isMoving && !isBusy;
        const gaveUp = isStill && convoy.tries >= MOST_TRIES;
        if (left <= ARRIVED_TILES * tileSize || (isStill && convoy.tries > 0 && left <= ALMOST_TILES * tileSize) || gaveUp) {
            convoy.tries = 0;
            convoy.triedMs = null;
            convoy.index++;
            if (convoy.isLoop) {
                convoy.index %= convoy.places.length;
                // Nowhere to go at all
                convoy.missed = gaveUp ? (convoy.missed ?? 0) + 1 : 0;
                if (convoy.missed >= convoy.places.length) {
                    convoy.isLoop = false;
                    convoy.index = convoy.places.length;
                }
            }
            const next = convoy.places[convoy.index];
            if (next) this.send(convoy, leader, next, now);
            return !next;
        }
        const goal = { x: movement.targetX, y: movement.targetY };
        if ((isStill || (movement.isMoving && far(goal, place) > ALMOST_TILES * tileSize)) && (convoy.triedMs === null || now - convoy.triedMs >= 2000)) this.send(convoy, leader, place, now);
        return false;
    }

    send(convoy, leader, place, now) {
        leader.getComponent(MovementComponent).setTarget(place.x, place.y);
        convoy.tries++;
        convoy.triedMs = now;
    }

    // ------------------------------------------------------------ those behind it

    /** The point on the track `d` px along, and the way it goes there. */
    pointOn({ trail }, d, head, leader) {
        let i = trail.findIndex((point) => point.d >= d);
        if (i < 0) {
            const last = trail[trail.length - 1];
            return { x: leader.x, y: leader.y, last };
        }
        if (i === 0) return { ...trail[0] };
        const [a, b] = [trail[i - 1], trail[i]];
        const share = (d - a.d) / Math.max(1, b.d - a.d);
        return { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share };
    }

    /** The nearest place on the track between two distances. */
    nearestOn({ trail }, here, from, to) {
        let best = null;
        for (let i = 1; i < trail.length; i++) {
            const [a, b] = [trail[i - 1], trail[i]];
            if (b.d < from || a.d > to) continue;
            const size = Math.max(1, (b.x - a.x) ** 2 + (b.y - a.y) ** 2);
            const share = Math.min(1, Math.max(0, ((here.x - a.x) * (b.x - a.x) + (here.y - a.y) * (b.y - a.y)) / size));
            const spot = { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share };
            const off = far(here, spot);
            if (!best || off < best.off) best = { d: Math.min(to, Math.max(from, a.d + (b.d - a.d) * share)), off };
        }
        return best;
    }

    /** One that follows: keep it in its place on the track. Returns how many tiles it is behind. */
    follow(convoy, entity, place, head, { pace, now, seconds, fights }) {
        const { tileSize } = this;
        const { id } = entity;
        const here = at(entity);
        const movement = entity.getComponent(MovementComponent);
        const start = convoy.trail[0].d;
        const along = convoy.along[id];
        const spot = along === undefined
            ? this.nearestOn(convoy, here, start, Math.max(start, place + tileSize))
            : this.nearestOn(convoy, here, along - 2 * tileSize, along + 6 * tileSize);
        const reach = along === undefined ? 1.2 : OFF_TRACK_TILES;
        if (place >= start && spot && spot.off <= reach * tileSize) convoy.along[id] = spot.d;
        else delete convoy.along[id];
        const joined = convoy.along[id];

        if (fights.has(id)) {
            movement.escortCap = 0;
            delete convoy.late[id];
            return joined === undefined ? 0 : Math.max(0, (place - joined) / tileSize);
        }
        let behind;
        if (joined === undefined) {
            // Near the start it waits for its turn, or they would all crowd there
            const goal = place >= start ? this.pointOn(convoy, place, head, at(this.world.getEntityById(convoy.leaderId))) : convoy.trail[0];
            const off = far(here, goal);
            const waitsAt = place >= start ? 0 : start - place;
            behind = off / tileSize;
            movement.escortCap = null;
            if (place < start && off <= waitsAt + tileSize) {
                if (movement.isMoving) movement.stop();
                behind = 0;
            } else if (!movement.isMoving || far(goal, { x: movement.targetX, y: movement.targetY }) > 3 * tileSize) {
                if (now >= (convoy.routes[id]?.againMs ?? 0)) {
                    movement.setTarget(goal.x, goal.y);
                    convoy.routes[id] = { againMs: now + REROUTE_MS, end: null };
                }
            }
            if (place < start) behind = Math.max(0, (off - waitsAt) / tileSize - 1);
        } else {
            const early = joined - place;
            behind = Math.max(0, -early / tileSize);
            // Too far on it lets the others go ahead, in its place it keeps their pace, else it drives as fast as it can
            if (early > 0.5 * tileSize) movement.escortCap = 0;
            else if (early > -0.5 * tileSize) movement.escortCap = pace;
            else movement.escortCap = behind < 2 ? pace * 1.25 : null;
            this.keepOnTrack(convoy, entity, joined, place, head, now, fights);
        }
        this.countWait(convoy, entity, behind, seconds);
        return behind;
    }

    /** One that is late and stays on the spot for a while has broken down. */
    countWait(convoy, entity, behind, seconds) {
        const { id } = entity;
        const { x, y } = at(entity);
        const stood = convoy.spots[id];
        if (behind <= this.rules.lateTiles || !stood || far(stood, { x, y }) > this.tileSize) {
            convoy.spots[id] = { x, y };
            delete convoy.late[id];
        } else convoy.late[id] = (convoy.late[id] ?? 0) + seconds;
        convoy.behind[id] = behind;
    }

    /** Hand it the track up to the first vehicle, round whoever stands on it. It has to reach no further than its place. */
    keepOnTrack(convoy, entity, along, place, head, now, fights) {
        const movement = entity.getComponent(MovementComponent);
        const { tileSize } = this;
        const route = convoy.routes[entity.id];
        const end = route?.end ?? -Infinity;
        const isShort = end - along < 3 * tileSize && head - end > tileSize;
        if (movement.isMoving && !isShort) return;
        if (!movement.isMoving && place - along < 0.5 * tileSize) return;
        if (movement.isMoving && route?.end !== null && now < (route?.againMs ?? 0)) return;
        const points = [];
        const stands = [...convoy.left, ...fights].filter((id) => id !== entity.id).map((id) => this.world.getEntityById(id)).filter((other) => other?.active);
        for (const point of convoy.trail) {
            if (point.d <= along + 0.7 * tileSize) continue;
            const spot = this.pastOthers(entity, point, convoy, stands, points[points.length - 1] ?? at(entity));
            if (spot) points.push({ x: spot.x, y: spot.y });
        }
        if (points.length === 0) return;
        convoy.routes[entity.id] = { againMs: now + REROUTE_MS, end: convoy.trail[convoy.trail.length - 1].d };
        const paths = this.world.pathfindingSystem;
        if (paths?.takeRoute) paths.takeRoute(entity, points);
        else movement.setTarget(points[points.length - 1].x, points[points.length - 1].y);
    }

    pastOthers(entity, point, convoy, stands, from) {
        const { tileSize } = this;
        const movement = entity.getComponent(MovementComponent);
        const room = (other) => ((other.getComponent(MovementComponent)?.navWidth ?? 1) + movement.navWidth) / 2 + 0.4;
        const other = stands.find((one) => far(at(one), point) < room(one) * tileSize);
        if (!other) return point;
        const i = convoy.trail.indexOf(point);
        const [a, b] = [convoy.trail[Math.max(0, i - 1)], convoy.trail[Math.min(convoy.trail.length - 1, i + 1)]];
        const size = far(a, b) || 1;
        const [nx, ny] = [-(b.y - a.y) / size, (b.x - a.x) / size];
        const wide = (room(other) + 0.2) * tileSize;
        // Past it on the side where the track already goes, else on the other one
        const lean = (point.x - at(other).x) * nx + (point.y - at(other).y) * ny >= 0 ? 1 : -1;
        const paths = this.world.pathfindingSystem;
        const isClear = (spot) => !paths?.nav || (paths.canDrive(movement, spot, spot) && paths.canDrive(movement, from, spot));
        return [lean, -lean].map((side) => ({ x: at(other).x + nx * wide * side, y: at(other).y + ny * wide * side })).find(isClear) ?? null;
    }

    // ------------------------------------------------------------ danger

    gapOf(convoy, now) {
        const { gapTiles, airGapTiles, airSeenSeconds } = this.rules;
        const isSpread = convoy.airSeenMs !== null && now - convoy.airSeenMs < airSeenSeconds * 1000 && !this.isNight();
        return isSpread ? airGapTiles : gapTiles;
    }

    isNight() {
        const clock = this.world.dayNight?.getClock?.();
        return clock?.phase === "night";
    }

    /** Who was hit, and whether aircraft of an enemy are about that the side can see. */
    lookOut(convoy, members, now) {
        for (const entity of members) {
            const health = entity.getComponent(HealthComponent)?.currentHealth;
            if (health === undefined) continue;
            if (health < (convoy.health[entity.id] ?? health)) convoy.hitMs = now;
            convoy.health[entity.id] = health;
        }
        if (now % 1000 >= 200) return;
        for (const entity of this.entities) {
            if (entity.getComponent(MovementComponent).movementClass !== "air" || !entity.active) continue;
            if (!areSidesEnemies(convoy.side, sideOf(entity), this.world)) continue;
            if (this.world.canSeeEntity && !this.world.canSeeEntity(convoy.side, entity)) continue;
            convoy.airSeenMs = now;
            return;
        }
    }

    /**
     * Guards shoot while they drive. The first one stops for an enemy on the way, and the column with it; once the
     * column is hit, the others stop instead to cover it while it drives on. Nobody stays for ever.
     */
    fights(convoy, entity, isFirst, isHit, seconds) {
        const combat = entity.getComponent(CombatComponent);
        const target = combat?.target;
        const { id } = entity;
        const isLast = (convoy.behind[id] ?? 0) > this.rules.waitTiles + 2;
        if (!isHunter(entity) || !target?.active || isFirst === isHit || isLast) {
            if (!target?.active) convoy.contact[id] = Math.max(0, (convoy.contact[id] ?? 0) - seconds);
            return false;
        }
        convoy.contact[id] = (convoy.contact[id] ?? 0) + seconds;
        return convoy.contact[id] < this.rules.contactSeconds;
    }

    // ------------------------------------------------------------ the end

    /** It stays where it is. When it is one that can't defend itself, a guard stays with it. */
    leaveBehind(convoy, entity, members) {
        this.release(entity);
        convoy.left.push(entity.id);
        for (const list of [convoy.along, convoy.late, convoy.spots, convoy.behind, convoy.routes]) delete list[entity.id];
        if (isHunter(entity)) return;
        const guards = members.filter((other) => isHunter(other) && isInGroupOrder(other, CONVOY_COMMAND, convoy.id));
        if (guards.length < 2) return; // the last one stays with the others
        const near = guards.sort((a, b) => far(at(a), at(entity)) - far(at(b), at(entity)) || a.id - b.id);
        const guard = near.find(({ id }) => id !== convoy.leaderId) ?? near[0];
        this.release(guard);
        standGuard(guard, entity);
    }

    release(entity) {
        const movement = entity.getComponent(MovementComponent);
        movement.escortCap = null;
        movement.stop();
        entity.getComponent(CommandComponent).clearCommands();
        const ai = entity.getComponent(AIComponent);
        if (ai) {
            ai.behaviorType = "guard";
            ai.setPost(at(entity));
        }
    }

    finish(convoy, members) {
        for (const entity of members) this.release(entity);
        convoy.state = "over";
    }

    // ------------------------------------------------------------ for the card, the map and the state hash

    convoyOf(entity) {
        return isInGroupOrder(entity, CONVOY_COMMAND) ? this.convoys.find(({ id }) => id === entity.getComponent(CommandComponent).commandTarget.groupId) ?? null : null;
    }

    hasActiveState() {
        return this.convoys.length > 0;
    }

    hash() {
        const round = Math.trunc;
        return this.convoys.map(({ id, order, index, isLoop, places, along, trail, state }) => [
            id, order.join("+"), index, isLoop ? 1 : 0, places.map(({ x, y }) => `${round(x)}:${round(y)}`).join("+"),
            order.map((one) => round(along[one] ?? -1)).join("+"), trail.length, state
        ].join(",")).join("/");
    }
}

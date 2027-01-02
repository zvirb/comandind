/**
 * Leapfrog (U57, docs/gameplay/teams-and-parade.md): half of a team moves while the other half covers it.
 *
 * A side remembers for three minutes where its teams saw an armed enemy, and where somebody was hit without seeing by
 * whom. When the way of a team comes near such a place, it goes on in two halves: one stands on the way
 * (`MovementComponent.teamHold`), the other drives on until it is some tiles ahead of it, and then they swap. Both have
 * something against tanks if the team has two such, and those who carry somebody go with the half that stands first.
 *
 * In contact whoever has an enemy in range stands and shoots, and the others come up, if they would win that fight. If
 * not, all drive on. With an order to attack nobody waits any more then.
 */

import { AIComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent } from "../Component.js";
import { areSidesEnemies, hitOn, isInRange } from "../combat/targeting.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { TransportComponent } from "../transport/UnitTransportSystem.js";
import { remainingDistance } from "../../pathfinding/MarchOrder.js";
import { isStepping } from "./teamSteps.js";
import { killsTanks } from "./ShieldEachOther.js";
import { teamworkStateOf } from "./teamwork.js";

/** `rules.json` has the same numbers under `leapfrog`. */
export const LEAPFROG_DEFAULTS = Object.freeze({
    hopTiles: 6.5,
    depthTiles: 2,
    aheadTiles: 8,
    spareTiles: 4,
    rememberSeconds: 180,
    stuckSeconds: 2.5,
    wayShare: 0.4,
    standShare: 1.5,
    unseenEnemies: 2
});

/** What is remembered is kept in squares of so many tiles. */
const SQUARE_TILES = 6;
/** Each enemy is looked at every so many times that a team thinks. */
const LOOK_TURNS = 4;
/** While one half always stands they lose a little more than half of their time. */
const HALF_SLOWS = 0.6;
/** What nobody has seen shoots about so far, in tiles. */
const USUAL_REACH_TILES = 6;

const at = (entity) => entity.getComponent(TransformComponent);
const combatOf = (entity) => entity.getComponent(CombatComponent);
const movementOf = (entity) => entity.getComponent(MovementComponent);
const ordersOf = (entity) => entity.getComponent(CommandComponent);
const far = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
const isMarching = (entity) => movementOf(entity).isMoving && !isStepping(entity) && Boolean(ordersOf(entity)?.currentCommand);
const isLoaded = (entity) => (entity.getComponent(TransportComponent)?.passengerIds?.length ?? 0) > 0;
const leftOf = (entity) => remainingDistance(movementOf(entity), at(entity));

/**
 * Two halves that are as alike as can be: what kills tanks, the loaded ones and the fast ones are dealt out in turn.
 * @param {Array<{id, side: number, killsTanks: boolean, isLoaded: boolean}>} members `side` is how far right of the way
 * @returns {Object<number, 0|1>} the half of each id. 1 stands first, and has all the loaded ones
 */
export function halvesOf(members) {
    const halves = {};
    const count = [0, 0];
    const put = (one, half) => {
        halves[one.id] = half;
        count[half]++;
    };
    const inOrder = (list) => [...list].sort((a, b) => a.side - b.side || a.id - b.id);
    for (const one of members) if (one.isLoaded) put(one, 1);
    // Left and right, so that one half can pass the other
    const tankKillers = inOrder(members.filter((one) => one.killsTanks && !one.isLoaded));
    tankKillers.forEach((one, i) => put(one, i * 2 < tankKillers.length ? 0 : 1));
    for (const one of inOrder(members.filter((other) => halves[other.id] === undefined))) {
        const most = Math.ceil(members.length / 2);
        put(one, count[0] < most ? 0 : 1);
    }
    return halves;
}

export class Leapfrog {
    constructor(world, { eyes, tileMap = null, match = {}, rules = null } = {}) {
        this.id = "leapfrog";
        this.world = world;
        this.eyes = eyes;
        this.tileMap = tileMap;
        this.match = match;
        this.rules = { ...LEAPFROG_DEFAULTS, ...rules };
        this.lookedAt = {}; // a side looks once a step, however many teams it has
    }

    get tileSize() {
        return this.tileMap?.tileSize ?? this.world.tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
    }

    /** Notes where a side sees armed enemies, and where its own are hit by somebody whom it doesn't see. */
    remember({ side, now }) {
        const tick = this.world.tick ?? 0;
        if (this.lookedAt[side] === tick) return;
        this.lookedAt[side] = tick;
        const turn = Math.floor(tick / 7) % LOOK_TURNS;
        const places = (teamworkStateOf(this.match).dangers ??= {});
        const known = (places[side] ??= {});
        const note = ({ x, y }, reach) => {
            const size = SQUARE_TILES * this.tileSize;
            known[`${Math.floor(x / size)},${Math.floor(y / size)}`] = { x: Math.round(x), y: Math.round(y), reach: Math.round(reach), ms: now };
        };
        for (const { enemy, side: other, x, y, range } of this.eyes.armedNow()) {
            if (enemy.id % LOOK_TURNS !== turn) continue;
            if (other === side) {
                const { lastAttackedAtMs, lastAttackerId } = combatOf(enemy);
                if (!(now - lastAttackedAtMs < 2500)) continue;
                const attacker = this.world.getEntityById(lastAttackerId);
                if (!attacker?.active || this.sees(side, attacker)) continue;
                note({ x, y }, USUAL_REACH_TILES * this.tileSize);
            } else if (areSidesEnemies(other, side, this.world) && this.sees(side, enemy)) note({ x, y }, range);
        }
        for (const key of Object.keys(known)) if (now - known[key].ms > this.rules.rememberSeconds * 1000) delete known[key];
        if (Object.keys(known).length === 0) delete places[side];
    }

    sees(side, enemy) {
        return !this.world.canSeeEntity || this.world.canSeeEntity(side, enemy);
    }

    look(group) {
        this.remember(group);
        // In a convoy, while scouting and as a guard everybody has a place already
        const members = group.movers.filter((entity) => {
            const movement = movementOf(entity);
            return movement && movement.movementClass !== "air" && movement.movementClass !== "naval" && entity.hasComponent(HealthComponent) && isMarching(entity)
                && !["convoy", "scout", "retreat"].includes(ordersOf(entity).currentCommand) && !entity.getComponent(AIComponent)?.escortTargetId;
        });
        if (members.length < 2) return null;
        const places = Object.values(this.match.teamwork?.dangers?.[group.side] ?? {});
        if (places.length === 0) return null;
        const ways = members.map((entity) => this.wayAhead(entity));
        const isNear = places.some((place) => ways.some((points) => points.some((point) => far(point, place) <= place.reach + this.rules.spareTiles * this.tileSize)));
        return isNear ? { about: "way", members } : null;
    }

    /** Where somebody is now, and a few points of the next stretch of the way. */
    wayAhead(entity) {
        const { path, pathIndex } = movementOf(entity);
        let last = at(entity);
        let left = this.rules.aheadTiles * this.tileSize;
        const points = [{ x: last.x, y: last.y }];
        for (let i = pathIndex; i < path.length && left > 0; i++) {
            const way = far(last, path[i]);
            if (way > left) points.push({ x: last.x + (path[i].x - last.x) * left / way, y: last.y + (path[i].y - last.y) * left / way });
            else points.push({ x: path[i].x, y: path[i].y });
            left -= way;
            last = path[i];
        }
        return points;
    }

    act(group, { members }) {
        const { now, notes } = group;
        for (const entity of group.members) if (movementOf(entity) && !members.includes(entity)) movementOf(entity).teamHold = false;
        const fighting = members.filter((entity) => this.hasTarget(entity));
        if (fighting.length > 0) return this.contact(group, members, fighting);
        if (!notes.halves || !this.areBothThere(members, notes.halves)) {
            notes.halves = halvesOf(this.inPlaces(members));
            delete notes.hop;
        }
        const left = new Map(members.map((entity) => [entity.id, leftOf(entity)]));
        notes.untilMs ??= now + Math.round(Math.max(...members.map((entity) => left.get(entity.id) / movementOf(entity).speed)) * 1000 * this.rules.wayShare);
        if (now >= notes.untilMs) { // the rest of the time that they may lose is for a fight
            for (const entity of members) movementOf(entity).teamHold = false;
            return 0;
        }
        const isInHalf = (half) => (entity) => notes.halves[entity.id] === half;
        for (const { id } of members) notes.halves[id] ??= 1;
        let hop = notes.hop;
        if (!hop || this.isDone(members.filter(isInHalf(hop.half)), left, hop, now)) {
            const half = hop ? 1 - hop.half : 0;
            hop = notes.hop = this.nextHop(half, members.filter(isInHalf(half)), members.filter(isInHalf(1 - half)), left, now);
        }
        let held = 0;
        for (const entity of members) {
            const isGoing = notes.halves[entity.id] === hop.half && left.get(entity.id) > (hop.stops[entity.id] ?? 0);
            movementOf(entity).teamHold = !isGoing;
            if (!isGoing) held++;
        }
        return HALF_SLOWS;
    }

    /** Half a team that lost its other half begins anew. */
    areBothThere(members, halves) {
        return [0, 1].every((half) => members.some(({ id }) => halves[id] === half));
    }

    /** What the halves are made of. */
    inPlaces(members) {
        const first = members[0];
        const way = this.wayAhead(first);
        const [from, to] = [way[0], way[way.length - 1]];
        const long = Math.max(1, far(from, to));
        return members.map((entity) => ({
            id: entity.id, killsTanks: killsTanks(entity), isLoaded: isLoaded(entity),
            side: Math.round(((at(entity).y - from.y) * (to.x - from.x) - (at(entity).x - from.x) * (to.y - from.y)) / long)
        }));
    }

    /** One half goes until its first one is half a hop ahead of the first one of those who stand, in the order in which it drives now. */
    nextHop(half, going, standing, left, now) {
        const front = Math.min(...standing.map(({ id }) => left.get(id)));
        const first = Math.min(...going.map(({ id }) => left.get(id)));
        const line = Math.max(0, front - this.rules.hopTiles / 2 * this.tileSize);
        const stops = {};
        for (const { id } of going) stops[id] = line === 0 ? 0 : Math.round(line + Math.min(left.get(id) - first, this.rules.depthTiles * this.tileSize));
        return { half, stops, sum: Math.round(going.reduce((sum, { id }) => sum + left.get(id), 0)), ms: now };
    }

    /** All of them are where they should be, or don't get any further. */
    isDone(going, left, hop, now) {
        if (going.every(({ id }) => left.get(id) <= (hop.stops[id] ?? 0))) return true;
        const sum = Math.round(going.reduce((all, { id }) => all + left.get(id), 0));
        if (sum < hop.sum - this.tileSize / 2 || sum > hop.sum + this.tileSize) Object.assign(hop, { sum, ms: now });
        return now - hop.ms >= this.rules.stuckSeconds * 1000;
    }

    /** Whether they would win a fight against these here and some more: what each side does in a second times what it can take. */
    isStronger(members, enemies) {
        const armed = members.filter((entity) => combatOf(entity)?.damage > 0);
        if (enemies.length === 0 || armed.length === 0) return true;
        const power = (own, others) => {
            const health = own.reduce((sum, entity) => sum + entity.getComponent(HealthComponent).currentHealth, 0);
            const fire = own.reduce((sum, entity) => {
                const combat = combatOf(entity);
                return sum + others.reduce((all, other) => all + hitOn(combat, other, 1, entity), 0) / others.length * (combat.attackSpeed > 0 ? combat.attackSpeed : 1);
            }, 0);
            return health * fire;
        };
        const hidden = ((enemies.length + this.rules.unseenEnemies) / enemies.length) ** 2; // where one is, there are more
        return power(armed, enemies) >= power(enemies, armed) * hidden * this.rules.standShare;
    }

    /** Whether it can hit somebody from here who can fight. */
    hasTarget(entity) {
        const combat = combatOf(entity);
        const target = combat?.target;
        return Boolean(target?.active) && target.hasComponent(CombatComponent) && hitOn(combat, target, 1, entity) > 0 && isInRange(entity, target, this.tileMap);
    }

    contact(group, members, fighting) {
        delete group.notes.hop;
        const isStrong = this.isStronger(members, this.eyes.enemiesNear(group, members).filter((enemy) => movementOf(enemy)?.movementClass !== "air"));
        const isAttack = (entity) => ["attack", "attackMove"].includes(ordersOf(entity).currentCommand);
        let held = 0;
        for (const entity of members) {
            const stands = isStrong && !isAttack(entity) && fighting.includes(entity);
            movementOf(entity).teamHold = stands;
            if (stands) held++;
        }
        return held > 0 ? 1 : 0;
    }

    end(entities) {
        for (const entity of entities) if (movementOf(entity)) movementOf(entity).teamHold = false;
    }
}

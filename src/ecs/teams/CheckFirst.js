/**
 * Check first (U58, docs/gameplay/teams-and-parade.md): a tank between houses or trees sees little and is easy to burn.
 *
 * When the way of a team leads through houses, woods, a narrow pass or over a bridge where nobody of its side was in the
 * last minutes, the vehicles stop before it. Two to four soldiers go ahead, out of a carrier if nobody is on foot, and
 * look into the first houses and along both edges; over a bridge they cross with an engineer, who looks for mines. Then
 * the others come, over a bridge one by one. Without soldiers a light car goes, and with neither all drive more slowly
 * with their guns to both sides. What they find goes on the map of their side, and the vehicles shoot from the edge.
 *
 * Nobody checks near own buildings and in towns that trust the side, and no place takes longer than half a minute.
 */

import { AIComponent, BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { DEFAULT_TILE_SIZE, TERRAIN } from "../../map/TileMap.js";
import { getEffectiveTrust } from "../../game/townInfluence.js";
import { findFreeGround } from "../building/unitExit.js";
import { isArtilleryAttacker } from "../combat/artillerySpotting.js";
import { isMineClearerUnit, isMinePlowUnit } from "../combat/MineSystem.js";
import { areSidesEnemies, sideOf } from "../combat/targeting.js";
import { TransportComponent, bodiesAround, setDown } from "../transport/UnitTransportSystem.js";
import { remainingDistance } from "../../pathfinding/MarchOrder.js";
import { endStep, isStepping } from "./teamSteps.js";
import { teamworkStateOf } from "./teamwork.js";

/** `rules.json` has the same numbers under `check`. */
export const CHECK_DEFAULTS = Object.freeze({
    stopTiles: 6,
    aheadTiles: 12,
    sideTiles: 3,
    rememberSeconds: 180,
    limitSeconds: 30,
    lookSeconds: 1,
    mostSoldiers: 4,
    deepTiles: 5,
    findTiles: 9,
    quietSeconds: 3,
    boardSeconds: 8,
    slowShare: 0.85,
    trust: 50
});

/** Where somebody was is kept in squares of so many tiles. */
const SQUARE_TILES = 4;
/** Each unit is asked where it is every so many times that a team thinks. */
const LOOK_TURNS = 4;
/** How many of the front look at their way. */
const FRONT = 2;
const THERE_TILES = 0.8;
/** In a fight the vehicles come no nearer to the place than this. */
const EDGE_TILES = 2;
const MOST_TILES = { bridge: 16, other: 8 };
/** So many trees around, or so many tiles of trees or rock on each side, make a wood or a pass. */
const WOOD_TILES = 12;
const WOOD_SIDE_TILES = 3;
const PASS_SIDE_TILES = 2;
/** How far in and how far aside each soldier goes, as shares of `deepTiles` and `sideTiles`. */
const PLACES = [[0.4, 0.8], [0.4, -0.8], [1, 0.6], [1, -0.6]];

const at = (entity) => entity.getComponent(TransformComponent);
const combatOf = (entity) => entity.getComponent(CombatComponent);
const movementOf = (entity) => entity.getComponent(MovementComponent);
const ordersOf = (entity) => entity.getComponent(CommandComponent);
const unitOf = (entity) => entity.getComponent(UnitComponent);
const far = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
const isOnGround = (entity) => Boolean(movementOf(entity)) && !["air", "naval"].includes(movementOf(entity).movementClass);
const isOnFoot = (entity) => movementOf(entity)?.movementClass === "infantry";
const isVehicle = (entity) => isOnGround(entity) && !isOnFoot(entity);
const isArmed = (entity) => (combatOf(entity)?.damage ?? 0) > 0;
const isMarching = (entity) => movementOf(entity).isMoving && !isStepping(entity) && Boolean(ordersOf(entity)?.currentCommand);
const leftOf = (entity) => remainingDistance(movementOf(entity), at(entity));

export class CheckFirst {
    constructor(world, { eyes, pathfinding = null, match = {}, tileMap = null, rules = null } = {}) {
        this.id = "check";
        this.world = world;
        this.eyes = eyes; // enemies and where they are, once a step
        this.pathfinding = pathfinding;
        this.match = match;
        this.tileMap = tileMap;
        this.rules = { ...CHECK_DEFAULTS, ...rules };
        this.lookedAt = {}; // a side looks once a step, however many teams it has
    }

    get map() {
        return this.tileMap ?? this.world.tileMap ?? null;
    }

    get tileSize() {
        return this.map?.tileSize ?? DEFAULT_TILE_SIZE;
    }

    // ------------------------------------------------------------ where somebody was
    squareOf({ x, y }) {
        const size = SQUARE_TILES * this.tileSize;
        return `${Math.floor(x / size)},${Math.floor(y / size)}`;
    }

    remember({ side, now }) {
        const tick = this.world.tick ?? 0;
        if (this.lookedAt[side] === tick) return;
        this.lookedAt[side] = tick;
        const turn = Math.floor(tick / 7) % LOOK_TURNS;
        for (const { enemy, side: other, x, y } of this.eyes.armedNow()) {
            if (other === side && enemy.id % LOOK_TURNS === turn && this.isHardToSee(x, y)) this.wasAt(side, { x, y }, now);
        }
        const places = this.match.teamwork?.beenTo;
        if (!places?.[side]) return;
        for (const key of Object.keys(places[side])) if (now - places[side][key] > this.rules.rememberSeconds * 1000) delete places[side][key];
        if (Object.keys(places[side]).length === 0) delete places[side];
    }

    wasAt(side, place, now) {
        ((teamworkStateOf(this.match).beenTo ??= {})[side] ??= {})[this.squareOf(place)] = now;
    }

    /** Only what is near trees, rock, houses or a bridge is worth remembering. */
    isHardToSee(x, y) {
        for (const dx of [0, -2, 2]) {
            for (const dy of [0, -2, 2]) {
                const [tx, ty] = [Math.floor(x / this.tileSize) + dx, Math.floor(y / this.tileSize) + dy];
                if (!this.map?.inBounds(tx, ty)) continue;
                if ([TERRAIN.TREES, TERRAIN.BRIDGE, TERRAIN.CLIFF].includes(this.map.getTerrain(tx, ty)) || this.map.getBuildingAt(tx, ty)) return true;
            }
        }
        return false;
    }

    /** Somebody of the side was within a square of the first tiles of it. */
    isKnown(side, { x, y, ux, uy }) {
        const known = this.match.teamwork?.beenTo?.[side];
        if (!known) return false;
        const size = SQUARE_TILES * this.tileSize;
        const [cx, cy] = [Math.floor((x + ux * 2 * this.tileSize) / size), Math.floor((y + uy * 2 * this.tileSize) / size)];
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (known[`${cx + dx},${cy + dy}`] !== undefined) return true;
        return false;
    }

    // ------------------------------------------------------------ what lies on the way
    /** What kind of place this is for somebody who drives through it in the direction (ux, uy), or null. */
    kindAt({ x, y, ux, uy }, side) {
        const { map, tileSize } = this;
        const [tx, ty] = [Math.floor(x / tileSize), Math.floor(y / tileSize)];
        if (!map?.inBounds(tx, ty)) return null;
        const isBridge = map.getTerrain(tx, ty) === TERRAIN.BRIDGE;
        const reach = this.rules.sideTiles;
        const trees = [0, 0];
        const rocks = [0, 0];
        const houses = new Set();
        for (let dy = -reach; dy <= reach; dy++) {
            for (let dx = -reach; dx <= reach; dx++) {
                if (dx * dx + dy * dy > reach * reach || !map.inBounds(tx + dx, ty + dy)) continue;
                const terrain = map.getTerrain(tx + dx, ty + dy);
                const hand = ux * dy - uy * dx > 0 ? 1 : 0;
                if (terrain === TERRAIN.TREES) trees[hand]++;
                if (terrain === TERRAIN.CLIFF) rocks[hand]++;
                const id = map.getBuildingAt(tx + dx, ty + dy);
                if (id) houses.add(id);
            }
        }
        let others = 0;
        for (const id of houses) {
            const house = this.world.getEntityById(id);
            const building = house?.getComponent(BuildingComponent);
            if (!building) continue;
            const owner = sideOf(house);
            if (building.isCivilian) {
                if (this.isFriendly(building.townId, side)) return null;
                others++;
            } else if (owner !== null && !areSidesEnemies(owner, side, this.world)) return null; // its own base, or that of a friend
        }
        if (isBridge) return "bridge";
        if (others >= 2) return "town";
        if (trees[0] + trees[1] >= WOOD_TILES || Math.min(...trees) >= WOOD_SIDE_TILES) return "wood";
        return Math.min(...rocks) >= PASS_SIDE_TILES ? "pass" : null;
    }

    isFriendly(townId, side) {
        if (townId === null || townId === undefined) return false;
        const town = this.match.neutralTowns?.find(({ id }) => id === townId);
        return Boolean(town?.influenceState) && getEffectiveTrust(town, side) >= this.rules.trust;
    }

    /** The next stretch of somebody's way, a tile at a time: [{ x, y, ux, uy }]. */
    wayOf(entity, tiles) {
        const { path, pathIndex } = movementOf(entity);
        const points = [];
        let from = at(entity);
        let next = 0;
        for (let i = pathIndex; i < path.length && points.length <= tiles; i++) {
            const length = far(from, path[i]);
            if (length < 1) continue;
            const [ux, uy] = [(path[i].x - from.x) / length, (path[i].y - from.y) / length];
            let along = next;
            for (; along < length && points.length <= tiles; along += this.tileSize) points.push({ x: from.x + ux * along, y: from.y + uy * along, ux, uy });
            next = along - length;
            from = path[i];
        }
        return points;
    }

    /** The first place to check on somebody's way: { kind, x, y, ux, uy, length }, where it begins and how long it is in pixels. */
    placeOn(entity, side) {
        const way = this.wayOf(entity, this.rules.aheadTiles);
        let isOut = false; // whoever is in the middle of it doesn't stop any more
        for (const point of way) {
            const kind = this.kindAt(point, side);
            if (!kind) isOut = true;
            else if (isOut) {
                if (this.isKnown(side, point)) return null;
                const most = MOST_TILES[kind] ?? MOST_TILES.other;
                const whole = this.wayOf(entity, this.rules.aheadTiles + most);
                let length = 1;
                for (let i = way.indexOf(point) + 1; i < whole.length && length < most && this.kindAt(whole[i], side) === kind; i++) length++;
                return { kind, x: Math.round(point.x), y: Math.round(point.y), ux: point.ux, uy: point.uy, length: length * this.tileSize };
            }
        }
        return null;
    }

    look(group) {
        this.remember(group);
        const { notes, now } = group;
        if (notes) return notes.phase === "done" || this.isOver(notes, now) ? null : { about: notes.about };
        if (group.spareMs <= 0) return null; // they are late enough already
        const vehicles = group.movers.filter((entity) => isVehicle(entity) && isMarching(entity) && !["convoy", "scout", "retreat"].includes(ordersOf(entity).currentCommand)
            && !ordersOf(entity).commandTarget?.fast && !entity.getComponent(AIComponent)?.escortTargetId);
        if (vehicles.length === 0 || group.members.length < 2) return null;
        const left = new Map(vehicles.map((entity) => [entity, leftOf(entity)]));
        for (const entity of vehicles.sort((a, b) => left.get(a) - left.get(b) || a.id - b.id).slice(0, FRONT)) {
            const place = this.placeOn(entity, group.side);
            if (!place) continue;
            if (this.enemiesAt(group.side, place).length > 0) return null; // they know already who is there
            return { about: `${place.kind} ${this.squareOf(place)}`, place };
        }
        return null;
    }

    /** The vehicles wait no longer than the limit. Soldiers who set off before they stop have a head start. */
    isOver({ startMs, heldMs }, now) {
        const limit = this.rules.limitSeconds * 1000;
        return now - (heldMs ?? now) >= limit || now - startMs >= 2 * limit;
    }

    // ------------------------------------------------------------ the check
    act(group, { place }) {
        const { notes, now } = group;
        if (!notes.phase) this.start(group, place);
        const { x, y } = notes.place;
        const enemies = this.enemiesAt(group.side, notes.place);
        if (enemies.length > 0) this.report(group, enemies);
        if (notes.phase === "go") this.goAhead(group);
        if (notes.phase === "found" && now - notes.seenMs >= this.rules.quietSeconds * 1000) this.pass(group);
        if (notes.phase === "board") this.board(group);
        if (notes.phase === "cross" || notes.phase === "slow") {
            if (enemies.length === 0) return this.driveOn(group);
            notes.phase = "done"; // one by one is the worst way into a fight
        }
        // Once somebody is found they shoot from where they see them, and no vehicle goes in among them. A carrier that let
        // its soldiers out stays behind.
        const wasLeft = new Set(Object.values(notes.outOf));
        const isWaiting = ["go", "board", "found"].includes(notes.phase);
        for (const entity of group.members) {
            if (!isOnGround(entity)) continue;
            const isLooker = notes.lookers.some(({ id }) => id === entity.id);
            const along = this.alongOf(entity, notes.place);
            const isNear = far(at(entity), { x, y }) <= (this.rules.stopTiles + 0.5) * this.tileSize || along > 0;
            const stays = Boolean(combatOf(entity)?.target?.active) || wasLeft.has(entity.id) || (isVehicle(entity) && along > -EDGE_TILES * this.tileSize);
            movementOf(entity).teamHold = isWaiting && !isLooker && (notes.phase === "found" ? stays : isNear);
            if (movementOf(entity).teamHold && isVehicle(entity)) notes.heldMs ??= now;
        }
        return notes.phase === "done" ? 0 : 1;
    }

    start(group, place) {
        const { notes, now, side } = group;
        Object.assign(notes, { about: `${place.kind} ${this.squareOf(place)}`, place, startMs: now, heldMs: null, seenMs: null, lookMs: null, lookers: [], outOf: {} });
        // Whoever looks at it next comes too late for a check of its own
        for (let way = 0; way <= place.length; way += SQUARE_TILES * this.tileSize / 2) this.wasAt(side, { x: place.x + place.ux * way, y: place.y + place.uy * way }, now);
        const near = (a, b) => far(at(a), place) - far(at(b), place) || a.id - b.id;
        const walks = (entity) => isOnFoot(entity) && isArmed(entity) && !isStepping(entity) && !isMineClearerUnit(entity) && !isArtilleryAttacker(entity, this.tileSize);
        let soldiers = group.movers.filter(walks).sort(near).slice(0, this.rules.mostSoldiers);
        if (soldiers.length === 0) soldiers = this.letOut(group, walks);
        const spots = this.spotsIn(place);
        soldiers.forEach((soldier, i) => this.send(group, soldier, spots[i]));
        const engineer = place.kind === "bridge" ? group.movers.filter((entity) => isMineClearerUnit(entity) && !isStepping(entity)).sort((a, b) => isOnFoot(b) - isOnFoot(a) || near(a, b))[0] : null;
        if (engineer) this.send(group, engineer, { x: place.x + place.ux * place.length, y: place.y + place.uy * place.length });
        if (soldiers.length === 0 && place.kind !== "bridge") { // on a bridge a single car can't get away
            const car = this.lightestCar(group);
            const deep = Math.min(place.length, this.rules.deepTiles * this.tileSize);
            if (car) this.send(group, car, { x: place.x + place.ux * deep, y: place.y + place.uy * deep });
        }
        notes.phase = notes.lookers.length > 0 ? "go" : "slow";
    }

    /** Two near the way in and two further on, one on each side. Over a bridge they stand at the far end. */
    spotsIn({ kind, x, y, ux, uy, length }) {
        const wide = this.rules.sideTiles * this.tileSize;
        return PLACES.map(([deep, aside]) => {
            const way = kind === "bridge" ? length + (deep < 1 ? 1 : 2) * this.tileSize : Math.min(length, this.rules.deepTiles * this.tileSize) * deep;
            const side = kind === "pass" || kind === "bridge" ? aside / 2 : aside;
            return { x: x + ux * way - uy * side * wide, y: y + uy * way + ux * side * wide };
        });
    }

    send(group, entity, spot) {
        const { notes, now } = group;
        const movement = movementOf(entity);
        const nav = this.pathfinding?.nav;
        const free = nav ? findFreeGround({ nav, movement, x: spot.x, y: spot.y }) : spot;
        if (!free) return;
        const back = Number.isFinite(movement.targetX) && movement.isMoving ? { x: movement.targetX, y: movement.targetY } : null;
        notes.lookers.push({ id: entity.id, x: free.x, y: free.y, isThere: false, back });
        unitOf(entity).teamStep = { x: free.x, y: free.y, untilMs: now + 2 * this.rules.limitSeconds * 1000 };
        unitOf(entity).outOfReachReaction = null;
        movement.teamHold = false;
        movement.setTarget(free.x, free.y);
        entity.getComponent(AIComponent)?.setPost(free);
    }

    /** Soldiers who ride with the team get out, as many as are needed. */
    letOut(group, walks) {
        const { notes } = group;
        const nav = this.pathfinding?.nav;
        const out = [];
        for (const carrier of group.movers.filter((entity) => isVehicle(entity) && entity.hasComponent(TransportComponent))) {
            const transport = carrier.getComponent(TransportComponent);
            const taken = bodiesAround(this.world, carrier, this.tileSize);
            for (const id of [...transport.passengerIds]) {
                if (out.length >= this.rules.mostSoldiers) return out;
                const soldier = this.world.getEntityById(id);
                if (!soldier || !walks(soldier)) continue;
                const { x, y } = at(carrier);
                const spot = nav ? findFreeGround({ nav, movement: movementOf(soldier), x, y, taken }) : { x, y };
                if (!spot) continue;
                transport.passengerIds = transport.passengerIds.filter((one) => one !== id);
                setDown(this.world, soldier, spot);
                taken.push({ ...spot, r: this.tileSize / 4 });
                notes.outOf[id] = carrier.id;
                out.push(soldier);
            }
        }
        return out;
    }

    /** The lightest armed car that has at most half the health of the heaviest vehicle. */
    lightestCar(group) {
        const most = (entity) => entity.getComponent(HealthComponent)?.maxHealth ?? Infinity;
        const vehicles = group.movers.filter((entity) => isVehicle(entity) && !isStepping(entity));
        const car = vehicles.filter((entity) => isArmed(entity) && !(entity.getComponent(TransportComponent)?.passengerIds.length > 0))
            .sort((a, b) => most(a) - most(b) || a.id - b.id)[0];
        return car && vehicles.some((entity) => most(entity) >= 2 * most(car)) ? car : null;
    }

    goAhead(group) {
        const { notes, now, side } = group;
        notes.lookers = notes.lookers.filter(({ id }) => this.world.getEntityById(id)?.active);
        if (notes.lookers.length === 0) { // nobody came back: whoever did that is still there
            Object.assign(notes, { phase: "found", seenMs: now });
            return;
        }
        for (const looker of notes.lookers) {
            const entity = this.world.getEntityById(looker.id);
            const movement = movementOf(entity);
            const mine = notes.place.kind === "bridge" && isMineClearerUnit(entity) && !isMinePlowUnit(entity) ? this.mineOnBridge(notes.place, side) : null;
            unitOf(entity).laneMineId = mine?.id ?? null;
            if (mine) looker.isThere = false; // the mine system takes it there
            else if (!looker.isThere && far(at(entity), looker) <= THERE_TILES * this.tileSize) {
                looker.isThere = true;
                movement.stop();
            } else if (!looker.isThere && (!movement.isMoving || movement.targetX !== looker.x || movement.targetY !== looker.y)) movement.setTarget(looker.x, looker.y);
        }
        if (!notes.lookers.every(({ isThere }) => isThere)) notes.lookMs = null;
        else if (now - (notes.lookMs ??= now) >= this.rules.lookSeconds * 1000) this.pass(group);
    }

    mineOnBridge(place, side) {
        const { mineSystem, stealthSystem } = this.world;
        return mineSystem?.getActiveMines().find((mine) => areSidesEnemies(sideOf(mine), side, this.world) && stealthSystem?.canSideSeeTarget(side, mine)
            && Math.abs(this.asideOf(mine, place)) <= this.rules.sideTiles * this.tileSize && Math.abs(this.alongOf(mine, place) - place.length / 2) <= place.length / 2 + this.tileSize) ?? null;
    }

    /** How far somebody is along the way through the place, and how far beside it. */
    alongOf(entity, { x, y, ux, uy }) {
        return (at(entity).x - x) * ux + (at(entity).y - y) * uy;
    }

    asideOf(entity, { x, y, ux, uy }) {
        return (at(entity).y - y) * ux - (at(entity).x - x) * uy;
    }

    // ------------------------------------------------------------ what they find
    enemiesAt(side, { x, y, ux, uy, length }) {
        const middle = { x: x + ux * length / 2, y: y + uy * length / 2 };
        const reach = this.rules.findTiles * this.tileSize;
        return this.eyes.armedNow().filter(({ enemy, side: other, x: ex, y: ey }) => far({ x: ex, y: ey }, middle) <= reach && enemy.active && movementOf(enemy)?.movementClass !== "air"
            && areSidesEnemies(other, side, this.world) && (!this.world.canSeeEntity || this.world.canSeeEntity(side, enemy))).map(({ enemy }) => enemy);
    }

    /** On the map of the side, as what scouts find (U50). Then they fight. */
    report(group, enemies) {
        const { notes, now, side } = group;
        const scouting = (this.match.scouting ??= { nextId: 1, list: [], finds: {} });
        const finds = (scouting.finds[side] ??= []);
        for (const enemy of enemies) {
            const { x, y } = at(enemy);
            const known = finds.find(({ id }) => id === enemy.id);
            if (known) Object.assign(known, { x, y, atMs: now });
            else finds.push({ id: enemy.id, type: unitOf(enemy)?.unitType ?? "building", x, y, atMs: now });
        }
        notes.seenMs = now;
        if (notes.phase !== "go") return;
        notes.phase = "found";
        for (const { id } of notes.lookers) { // they stay where they are and shoot
            const entity = this.world.getEntityById(id);
            if (entity?.active) movementOf(entity).stop();
        }
    }

    // ------------------------------------------------------------ on
    /** The place is clear: whoever rode gets in again, and the others come. */
    pass(group) {
        const { notes, now } = group;
        for (const { id, back } of notes.lookers) {
            const entity = this.world.getEntityById(id);
            if (entity?.active) this.goBackTo(entity, back);
        }
        notes.lookers = [];
        const ids = Object.keys(notes.outOf);
        for (const id of ids) this.callIn(this.world.getEntityById(Number(id)), notes.outOf[id]);
        notes.boardMs = now;
        notes.phase = ids.length > 0 ? "board" : this.next(group);
    }

    callIn(soldier, carrierId) {
        const carrier = this.world.getEntityById(carrierId);
        if (!soldier?.active || !carrier?.active) return;
        ordersOf(soldier)?.issueCommand("load_transport", { targetId: carrier.id });
        movementOf(soldier).setTarget(at(carrier).x, at(carrier).y);
    }

    board(group) {
        const { notes, now } = group;
        const isOut = Object.keys(notes.outOf).some((id) => this.world.getEntityById(Number(id))?.active);
        if (isOut && now - notes.boardMs < this.rules.boardSeconds * 1000) return;
        notes.outOf = {}; // who is late runs after it
        notes.phase = this.next(group);
    }

    /** Over a bridge one by one, for as long again as a check may take. */
    next({ notes, now }) {
        if (notes.place.kind !== "bridge") return "done";
        Object.assign(notes, { startMs: now, heldMs: now });
        return "cross";
    }

    goBackTo(entity, back) {
        unitOf(entity).laneMineId = null;
        endStep(entity);
        if (back) movementOf(entity).setTarget(back.x, back.y);
    }

    /** Over a bridge one vehicle at a time, or slowly with guns to both sides where there was nobody to send ahead. */
    driveOn(group) {
        const { notes } = group;
        const { place, phase } = notes;
        const vehicles = group.members.filter((entity) => isVehicle(entity)).sort((a, b) => this.alongOf(b, place) - this.alongOf(a, place) || a.id - b.id);
        const before = vehicles.filter((entity) => this.alongOf(entity, place) < -this.tileSize && isMarching(entity));
        const isIn = (entity) => this.alongOf(entity, place) >= -this.tileSize && this.alongOf(entity, place) <= place.length + this.tileSize && Math.abs(this.asideOf(entity, place)) <= 2 * this.rules.sideTiles * this.tileSize;
        const inside = vehicles.filter((entity) => isIn(entity) && movementOf(entity).isMoving);
        if (before.length === 0 && (phase === "cross" || inside.length === 0)) {
            notes.phase = "done";
            return 0;
        }
        if (phase === "slow") {
            if (vehicles.some((entity) => far(at(entity), place) <= this.rules.stopTiles * this.tileSize)) notes.heldMs ??= group.now;
            vehicles.forEach((entity, i) => {
                movementOf(entity).teamCap = movementOf(entity).speed * this.rules.slowShare;
                if (combatOf(entity)) combatOf(entity).watchRad = i % 2 ? -Math.PI / 3 : Math.PI / 3;
            });
            return 1 - this.rules.slowShare;
        }
        // The next one sets off while the one before is on the last tiles, and gets to the bridge when that has left it
        const wait = 2 * EDGE_TILES * this.tileSize;
        const goes = this.world.getEntityById(notes.goes);
        if (!vehicles.includes(goes) || this.alongOf(goes, place) > place.length - wait + this.tileSize) notes.goes = before[0]?.id ?? null;
        for (const entity of group.members) {
            if (!movementOf(entity)) continue;
            movementOf(entity).teamHold = before.includes(entity) && entity.id !== notes.goes && this.alongOf(entity, place) >= -wait;
            movementOf(entity).teamFree = true; // or those who are over would stop right behind it and wait for the others
        }
        return 0.5;
    }

    end(entities) {
        const ids = new Set(entities.map(({ id }) => id));
        for (const { acting, notes } of Object.values(this.match.teamwork?.groups ?? {})) {
            if (!notes.check?.phase || !acting.check?.some((id) => ids.has(id))) continue;
            for (const { id, back } of notes.check.lookers) {
                const entity = this.world.getEntityById(id);
                if (entity?.active && (ids.has(id) || notes.check.outOf[id] !== undefined)) this.goBackTo(entity, back);
            }
            if (notes.check.phase !== "board") for (const [id, carrierId] of Object.entries(notes.check.outOf)) this.callIn(this.world.getEntityById(Number(id)), carrierId);
        }
        for (const entity of entities) {
            const movement = movementOf(entity);
            if (movement) Object.assign(movement, { teamHold: false, teamCap: null, teamFree: false });
            if (combatOf(entity)) combatOf(entity).watchRad = 0;
        }
    }
}

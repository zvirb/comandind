/**
 * Helicopters carry squads and vehicles (U23, docs/gameplay/helicopters-carry.md).
 *
 * Soldiers get in and out of a helicopter that stands on clear ground. One with
 * a hook (`transport.sling` in units.json) takes a vehicle up without landing and
 * puts it down where it has room. UnitTransportSystem keeps whoever is on board;
 * this system flies the helicopter there, lands it and lets them in and out.
 *
 * The order is the current command of the helicopter, so that any other order
 * ends the job. What it has done of it is `TransportComponent.lift`:
 * `{ job, phase, x, y, ms, hookId, isBlocked }`, plain values for saved matches.
 *
 * It also lands on order, by itself after a while without anything to do, and
 * when its fuel reaches no airfield (U83). One that stays on the ground has
 * `TransportComponent.landed`: `{ x, y, phase, ms, health }`.
 *
 * Deterministic: no DOM, PIXI, wall-clock timers or Math.random().
 */

import { AIComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, VelocityComponent } from "../Component.js";
import { System } from "../System.js";
import { bodyRadius } from "../../pathfinding/Crowd.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { STANCES, stanceOf } from "../combat/stances.js";
import { areSidesEnemies, sideOf } from "../combat/targeting.js";
import { OUT_OF_FUEL_RANGE } from "./AircraftFuel.js";
import { FuelComponent } from "../supply/fuel.js";
import { TransportComponent, boardPassenger, canCarryUnit, isSlungLoad, setDown } from "../transport/UnitTransportSystem.js";
import { LAND_COMMAND, LIFT_PHASES, PAD_LANDING } from "./fieldLanding.js";
import { navClassOf } from "../../pathfinding/NavMap.js";

/** The helicopter's own order while it fetches somebody; who waits for it has the order "load_transport". */
export const FETCH_COMMAND = "fetch_load";
const UNLOAD_COMMAND = "unload_transport";
const MOVE_COMMAND = "move"; // it stays the current one at the end of the way
const WAIT_COMMAND = "load_transport";
export const NO_LANDING_PLACE = "no-landing-place";

const { FLY, SINK, GROUND, HANG, START } = LIFT_PHASES;
const ORDER_OF_JOB = Object.freeze({ fetch: FETCH_COMMAND, unload: UNLOAD_COMMAND, land: LAND_COMMAND });
const SINK_MS = 1400;
const HOOK_MS = 2000;
/** The rotors need this long before it leaves the ground. */
const START_MS = 2000;
/** Without an order it lands by itself after this. */
const IDLE_MS = 20000;
/** World steps between two looks at helicopters without an order. */
const LOOK_STEPS = 15;
/** An enemy this near keeps it in the air. */
const ENEMY_TILES = 10;
/** With less than this share of its tank it lands anywhere when no airfield is in reach. */
const LAST_FUEL = 0.15;
/** One soldier after the other through the door. */
const DOOR_MS = 300;
/** So long it stands without anybody getting in before it gives up on the rest. */
const PATIENCE_MS = 45000;
/** A landing place that somebody stands on is looked at again after this. */
const LOOK_AGAIN_MS = 1000;
/** Clear ground that a helicopter needs, in tiles each way. */
const LANDING_TILES = 2;
/** It may come down this far from where it was sent, and from the soldiers that it fetches. */
const UNLOAD_SEARCH_TILES = 5;
const FETCH_SEARCH_TILES = 8;
const LAND_SEARCH_TILES = 12;
/** Soldiers get out this close to it. */
const DOOR_TILES = 3;
/** Who waits keeps this far off until it stands. */
const KEEP_OFF_TILES = 1.7;
const ARRIVED_TILES = 0.4;
/** Ground that vehicles can drive on is flat enough to land on. */
const LANDING_GROUND = "wheeled";

const isStanding = (entity) => Boolean(entity?.active) && !entity.destroyed && !entity.getComponent(HealthComponent)?.isDead;
const spotOf = (entity) => entity.getComponent(TransformComponent);
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * The clear ground nearest to a point: no water, cliff, wood or building under any part of it and
 * nobody in the way. `isFine(tx, ty)` may turn a place down.
 */
export function findClearGround({ nav, movementClass, size, x, y, taken = [], radius, withinTiles, isFine = null }) {
    const { tileSize } = nav.map;
    const layer = nav.layer(movementClass, size);
    const cx = Math.round(x / tileSize - size / 2);
    const cy = Math.round(y / tileSize - size / 2);
    let best = null;
    let nearest = (withinTiles * tileSize) ** 2;
    for (let ty = cy - withinTiles; ty <= cy + withinTiles; ty++) {
        for (let tx = cx - withinTiles; tx <= cx + withinTiles; tx++) {
            const spot = { x: (tx + size / 2) * tileSize, y: (ty + size / 2) * tileSize };
            const distance = (spot.x - x) ** 2 + (spot.y - y) ** 2;
            if (distance >= nearest && best !== null) continue;
            if (distance > nearest || !layer.fits(tx, ty)) continue;
            if (taken.some((body) => gap(body, spot) < body.r + radius)) continue;
            if (isFine && !isFine(tx, ty)) continue;
            best = spot;
            nearest = distance;
        }
    }
    return best;
}

export class AirLiftSystem extends System {
    constructor(world, { getNav, unitDefs = null, tileSize = DEFAULT_TILE_SIZE, onBlocked = null } = {}) {
        super(world);
        this.requiredComponents = [TransportComponent, TransformComponent, MovementComponent];
        this.priority = 3.54; // before UnitTransportSystem, which takes the dead off the lists
        Object.assign(this, { getNav, unitDefs, tileSize, onBlocked });
        world.airLiftSystem = this;
    }

    /** Aircraft that UnitMovementSystem flies; AircraftComponent planes load on their carrier or pad. */
    handles(entity) {
        return Boolean(entity?.hasComponent(TransportComponent)) && !entity.hasComponent("AircraftComponent")
            && entity.getComponent(MovementComponent)?.movementClass === "air" && Boolean(this.getNav());
    }

    // ------------------------------------------------------------ places
    /** Bodies on the ground, and the landing places that other helicopters are on their way to. */
    bodies(except = new Set()) {
        const taken = [];
        for (const entity of this.world.entities) {
            if (!isStanding(entity) || except.has(entity.id)) continue;
            const movement = entity.getComponent(MovementComponent);
            if (!movement || !entity.hasComponent(TransformComponent)) continue;
            const { lift = null, landed = null } = entity.getComponent(TransportComponent) ?? {};
            if (landed) taken.push({ x: landed.x, y: landed.y, r: this.landingRadius });
            if (lift && !lift.hookId) taken.push({ x: lift.x, y: lift.y, r: this.landingRadius });
            else if (movement.movementClass !== "air") taken.push({ ...this.pointOf(entity), r: bodyRadius(movement, this.tileSize) });
        }
        return taken;
    }

    pointOf(entity) {
        const { x, y } = spotOf(entity);
        return { x, y };
    }

    get landingRadius() {
        return (LANDING_TILES * this.tileSize) / 2;
    }

    /** Where it can come down near a point, or null. With a vehicle on its hook the vehicle needs the room, not the helicopter. */
    placeToUnload(entity, { x, y }, withinTiles = UNLOAD_SEARCH_TILES) {
        const nav = this.getNav();
        const load = this.loadOf(entity);
        const taken = this.bodies(new Set([entity.id]));
        if (load) {
            const movement = load.getComponent(MovementComponent);
            return findClearGround({
                nav, movementClass: movement.movementClass, size: Math.ceil(movement.navWidth), x, y, taken,
                radius: bodyRadius(movement, this.tileSize), withinTiles
            });
        }
        return findClearGround({ nav, movementClass: LANDING_GROUND, size: LANDING_TILES, x, y, taken, radius: this.landingRadius, withinTiles });
    }

    /** Where it can land so that the first of these soldiers can walk there. The middle of all that can is the best place. */
    placeToFetch(entity, soldiers, here = null) {
        const nav = this.getNav();
        const [first] = soldiers;
        const layer = nav.layer(navClassOf(first.getComponent(MovementComponent)), 1);
        const areaAt = (tx, ty) => layer.componentOf(ty * layer.mapWidth + tx);
        const areaOf = (soldier) => {
            const { x, y } = spotOf(soldier);
            return areaAt(Math.floor(x / this.tileSize), Math.floor(y / this.tileSize));
        };
        const area = areaOf(first);
        const together = soldiers.filter((soldier) => areaOf(soldier) === area);
        if (here && areaAt(Math.floor(here.x / this.tileSize), Math.floor(here.y / this.tileSize)) === area && gap(here, spotOf(first)) <= FETCH_SEARCH_TILES * this.tileSize) {
            return { place: here, together }; // it stands near them already
        }
        const middle = together.reduce((sum, soldier) => ({ x: sum.x + spotOf(soldier).x / together.length, y: sum.y + spotOf(soldier).y / together.length }), { x: 0, y: 0 });
        const place = findClearGround({
            nav, movementClass: LANDING_GROUND, size: LANDING_TILES, ...middle, taken: this.bodies(new Set([entity.id])),
            radius: this.landingRadius, withinTiles: FETCH_SEARCH_TILES, isFine: (tx, ty) => area < 0 || areaAt(tx, ty) === area
        });
        return place && { place, together };
    }

    /** Whether nobody has come to stand on the place meanwhile, and nothing was built on it. */
    isStillClear(entity, { x, y }, except) {
        const nav = this.getNav();
        const load = this.loadOf(entity);
        const movement = load?.getComponent(MovementComponent);
        const size = load ? Math.ceil(movement.navWidth) : LANDING_TILES;
        const radius = load ? bodyRadius(movement, this.tileSize) : this.landingRadius;
        const layer = nav.layer(load ? movement.movementClass : LANDING_GROUND, size);
        return layer.fits(Math.round(x / this.tileSize - size / 2), Math.round(y / this.tileSize - size / 2))
            && !this.bodies(except).some((body) => gap(body, { x, y }) < body.r + radius);
    }

    /** The vehicle on its hook, or null. */
    loadOf(entity) {
        const transport = entity.getComponent(TransportComponent);
        const first = transport.passengerIds.length === 1 ? this.world.getEntityById(transport.passengerIds[0]) : null;
        return isSlungLoad(transport, first, this.unitDefs) ? first : null;
    }

    // ------------------------------------------------------------ orders
    /**
     * Fetch these units, which CommandSystem found able to go with it. An order of the player ends what it did for its pad (U38).
     *
     * @returns {{ok:boolean, affectedIds:number[], reason?:string, refusedIds?:number[]}}
     */
    orderFetch(entity, units, { isErrand = false } = {}) {
        const transport = entity.getComponent(TransportComponent);
        const vehicle = units.find((unit) => isSlungLoad(transport, unit, this.unitDefs));
        let place;
        let fetched;
        if (vehicle) {
            place = this.pointOf(vehicle);
            fetched = [vehicle];
        } else {
            const found = this.placeToFetch(entity, units, this.standingPlace(entity));
            if (!found) return { ok: false, affectedIds: [], reason: NO_LANDING_PLACE };
            ({ place, together: fetched } = found);
        }
        const fuel = this.world.aircraftFuel?.accept(entity, place.x, place.y);
        if (fuel && !fuel.ok) return { ok: false, affectedIds: [], reason: fuel.reason, refusedIds: [entity.id] };
        if (!isErrand) transport.errand = null;
        // Soldiers that waited before go along; soldiers and a vehicle can't
        for (const unit of this.waitingFor(entity)) {
            if (vehicle || isSlungLoad(transport, unit, this.unitDefs)) this.letGo(unit);
        }
        for (const unit of fetched) {
            unit.getComponent(CommandComponent)?.issueCommand(WAIT_COMMAND, { targetId: entity.id });
            unit.getComponent(MovementComponent)?.stop();
        }
        entity.getComponent(CommandComponent).issueCommand(FETCH_COMMAND, place);
        this.begin(entity, "fetch", place, vehicle?.id ?? null);
        return { ok: true, affectedIds: fetched.map(({ id }) => id) };
    }

    /** Land, or put the vehicle down, near a point; without one right where it is. */
    orderUnload(entity, point = null, isQueued = false, { isErrand = false } = {}) {
        const command = entity.getComponent(CommandComponent);
        const goal = point ?? this.pointOf(entity);
        if (isQueued && command.currentCommand) {
            command.issueCommand(UNLOAD_COMMAND, goal, true);
            return { ok: true };
        }
        const here = this.standingPlace(entity);
        const place = here && gap(here, goal) <= LANDING_TILES * this.tileSize ? here : this.placeToUnload(entity, goal);
        if (!place) return { ok: false, reason: NO_LANDING_PLACE };
        if (!isErrand) entity.getComponent(TransportComponent).errand = null;
        command.issueCommand(UNLOAD_COMMAND, goal);
        this.begin(entity, "unload", place);
        return { ok: true };
    }

    /**
     * Land on the clear ground nearest to a point and stay there until the next order (U83).
     * A vehicle on its hook is put down there instead.
     */
    orderLand(entity, goal, isQueued = false) {
        const command = entity.getComponent(CommandComponent);
        if (isQueued && command.currentCommand) {
            command.issueCommand(LAND_COMMAND, goal, true);
            return { ok: true };
        }
        if (this.loadOf(entity)) return this.orderUnload(entity, goal);
        const place = this.placeToUnload(entity, goal, LAND_SEARCH_TILES);
        if (!place) return { ok: false, reason: NO_LANDING_PLACE };
        const fuel = entity.getComponent(FuelComponent);
        if (fuel && (gap(this.pointOf(entity), place) / this.tileSize) * fuel.burnScale > fuel.amount) return { ok: false, reason: OUT_OF_FUEL_RANGE };
        entity.getComponent(TransportComponent).errand = null;
        command.issueCommand(LAND_COMMAND, goal);
        this.begin(entity, "land", place);
        return { ok: true };
    }

    /** Where it stands on the ground away from any airfield, or null. */
    standingPlace(entity) {
        const { landed } = entity.getComponent(TransportComponent);
        return landed && { x: landed.x, y: landed.y };
    }

    begin(entity, job, { x, y }, hookId = null) {
        const transport = entity.getComponent(TransportComponent);
        if (hookId === null && transport.landed?.x === x && transport.landed.y === y) { // it is there already
            transport.landed = null;
            transport.lift = { job, phase: GROUND, x, y, ms: 0, hookId, isBlocked: false };
            return;
        }
        entity.getComponent(TransportComponent).lift = { job, phase: FLY, x, y, ms: 0, hookId, isBlocked: false };
        entity.getComponent(MovementComponent).setTarget(x, y);
    }

    /** Over, or something else came between. It goes on with what the player lined up. */
    end(entity, { isDone = true } = {}) {
        const transport = entity.getComponent(TransportComponent);
        const { job, phase } = transport.lift ?? {};
        transport.lift = null;
        if (isDone && phase === GROUND && !transport.errand) this.stay(entity, transport);
        if (job === "fetch") {
            for (const unit of this.waitingFor(entity)) this.letGo(unit);
        }
        if (!isDone) return;
        entity.getComponent(AIComponent)?.setPost(this.pointOf(entity)); // or it would fly back to where it stood before
        const command = entity.getComponent(CommandComponent);
        command.finishCommand(this.world);
        if (command.currentCommand && command.currentCommand !== UNLOAD_COMMAND && Number.isFinite(command.commandTarget?.x)) {
            entity.getComponent(MovementComponent).setTarget(command.commandTarget.x, command.commandTarget.y);
        }
    }

    /** It needn't wait any longer. */
    letGo(unit) {
        unit.getComponent(CommandComponent).clearCommands();
        unit.getComponent(MovementComponent)?.stop();
    }

    waitingFor(entity) {
        return [...this.world.entities].filter((unit) => {
            const command = isStanding(unit) ? unit.getComponent(CommandComponent) : null;
            return command?.currentCommand === WAIT_COMMAND && command.commandTarget?.targetId === entity.id;
        }).sort((a, b) => a.id - b.id);
    }

    // ------------------------------------------------------------ every step
    update(deltaTime) {
        const helicopters = [...this.entities].filter((entity) => isStanding(entity) && this.handles(entity)).sort((a, b) => a.id - b.id);
        for (const entity of helicopters) {
            const transport = entity.getComponent(TransportComponent);
            const command = entity.getComponent(CommandComponent)?.currentCommand;
            const { lift } = transport;
            if (lift?.job === PAD_LANDING) continue; // PadWorkSystem lands it
            if (lift && command !== ORDER_OF_JOB[lift.job]) this.end(entity, { isDone: false });
            if (!transport.lift && command === FETCH_COMMAND) entity.getComponent(CommandComponent).clearCommands();
            if (!transport.lift && command === UNLOAD_COMMAND) this.startQueued(entity);
            if (!transport.lift && command === LAND_COMMAND && !this.orderLand(entity, entity.getComponent(CommandComponent).commandTarget).ok) {
                this.end(entity);
                this.onBlocked?.(entity);
            }
            if (transport.landed) this.stand(entity, transport, deltaTime * 1000);
            else if (transport.lift) this.work(entity, transport, deltaTime * 1000);
            else this.waitInTheAir(entity, transport, deltaTime * 1000);
        }
    }

    // ------------------------------------------------------------ on the ground until the next order (U83)
    stay(entity, transport) {
        transport.landed = { ...this.pointOf(entity), phase: GROUND, ms: 0, health: entity.getComponent(HealthComponent)?.currentHealth ?? 0 };
        transport.idleMs = 0;
    }

    /** It takes off for an order, for an enemy to shoot at, and when it is hit, unless it was told to hold. */
    stand(entity, transport, ms) {
        const { landed } = transport;
        const movement = entity.getComponent(MovementComponent);
        const health = entity.getComponent(HealthComponent)?.currentHealth ?? 0;
        const isHit = health < landed.health && stanceOf(entity) !== STANCES.HOLD;
        landed.health = health;
        const hasOrder = Boolean(entity.getComponent(CommandComponent)?.currentCommand) || movement.isMoving || Boolean(entity.getComponent(CombatComponent)?.target);
        if (landed.phase === GROUND && (hasOrder || isHit)) Object.assign(landed, { phase: START, ms: 0 });
        const velocity = entity.getComponent(VelocityComponent);
        if (velocity) velocity.vx = velocity.vy = 0;
        if (landed.phase !== START) return;
        landed.ms += ms;
        if (landed.ms < START_MS) return;
        transport.landed = null;
        if (movement.isMoving) movement.setTarget(movement.path.at(-1)?.x ?? movement.targetX, movement.path.at(-1)?.y ?? movement.targetY);
    }

    /** One without anything to do lands by itself, at once over an airfield that has no place for it, or when its fuel reaches no airfield. */
    waitInTheAir(entity, transport, ms) {
        const { flight = null, amount = 0, capacity = 0, burnScale = 1 } = entity.getComponent(FuelComponent) ?? {};
        if (!flight || flight.isDown || transport.errand || this.loadOf(entity)) {
            transport.idleMs = 0;
            return;
        }
        const movement = entity.getComponent(MovementComponent);
        const command = entity.getComponent(CommandComponent)?.currentCommand ?? null;
        const isIdle = !movement.isMoving && (command === null || command === MOVE_COMMAND) && !entity.getComponent(CombatComponent)?.target;
        transport.idleMs = isIdle ? transport.idleMs + ms : 0;
        if ((this.world.tick ?? 0) % LOOK_STEPS !== 0) return;
        const here = this.pointOf(entity);
        const isLost = amount < capacity * LAST_FUEL
            && (flight.siteId === null || (Math.hypot(flight.siteX - here.x, flight.siteY - here.y) / this.tileSize) * burnScale > amount);
        const isTurnedAway = isIdle && this.world.aircraftFuel?.isOverFullField(entity);
        if (isLost || isTurnedAway || (transport.idleMs >= IDLE_MS && !this.isEnemyNear(entity))) this.orderLand(entity, here);
    }

    isEnemyNear(entity) {
        const side = sideOf(entity);
        const here = this.pointOf(entity);
        return [...this.world.entities].some((other) => isStanding(other) && other.hasComponent(CombatComponent)
            && gap(spotOf(other), here) <= ENEMY_TILES * this.tileSize && areSidesEnemies(side, sideOf(other), this.world));
    }

    /** An order to unload that the player lined up behind others has its turn. */
    startQueued(entity) {
        const goal = entity.getComponent(CommandComponent).commandTarget;
        const place = entity.getComponent(TransportComponent).passengerIds.length > 0 ? this.placeToUnload(entity, goal) : null;
        if (place) {
            this.begin(entity, "unload", place);
            return;
        }
        this.end(entity);
        this.onBlocked?.(entity);
    }

    work(entity, transport, ms) {
        const { lift } = transport;
        if (lift.isHeld) return; // guns reach the landing place (U38)
        lift.ms += ms;
        const isFetch = lift.job === "fetch";
        const waiting = isFetch ? this.waitingFor(entity).filter((unit) => canCarryUnit(entity, unit, this.unitDefs, this.world)) : [];
        if (lift.job === "land") {
            if (lift.phase === FLY) this.arrive(entity, lift, []);
            else if (lift.phase === SINK && lift.ms >= SINK_MS) {
                lift.phase = GROUND;
                this.end(entity);
            }
            return;
        }
        if (isFetch ? waiting.length === 0 : transport.passengerIds.length === 0) {
            this.end(entity);
            return;
        }
        if (isFetch && lift.hookId === null) this.gather(transport, waiting);
        if (lift.hookId !== null && !this.follow(entity, lift, waiting[0])) return;
        if (lift.phase === FLY) this.arrive(entity, lift, waiting);
        else if (lift.phase === SINK && lift.ms >= SINK_MS) Object.assign(lift, { phase: GROUND, ms: 0 });
        else if (lift.phase === GROUND && lift.ms >= DOOR_MS) this.door(entity, transport, waiting);
        else if (lift.phase === HANG && lift.ms >= HOOK_MS) this.hook(entity, transport, waiting[0]);
    }

    /** The soldiers walk to where it will stand, and keep clear of it until it does. */
    gather(transport, soldiers) {
        const { lift } = transport;
        for (const soldier of soldiers) {
            const movement = soldier.getComponent(MovementComponent);
            const distance = gap(spotOf(soldier), lift) / this.tileSize;
            if (distance <= KEEP_OFF_TILES) {
                if (movement.isMoving) movement.stop();
            } else if (movement.targetX !== lift.x || movement.targetY !== lift.y) {
                movement.setTarget(lift.x, lift.y);
            }
        }
    }

    /** Stay over the vehicle that it came for. It waits; where it is pushed or rolls on, the helicopter goes along. */
    follow(entity, lift, vehicle) {
        const movement = vehicle.getComponent(MovementComponent);
        if (movement?.isMoving) movement.stop();
        const { x, y } = spotOf(vehicle);
        if (gap(lift, { x, y }) <= this.tileSize * ARRIVED_TILES) return true;
        Object.assign(lift, { phase: FLY, x, y, ms: 0 });
        entity.getComponent(MovementComponent).setTarget(x, y);
        return false;
    }

    arrive(entity, lift, waiting) {
        const movement = entity.getComponent(MovementComponent);
        const away = gap(spotOf(entity), lift) / this.tileSize;
        if (away > ARRIVED_TILES) {
            if (!movement.isMoving) movement.setTarget(lift.x, lift.y);
            return;
        }
        if (lift.isBlocked && lift.ms < LOOK_AGAIN_MS) return;
        if (lift.hookId === null && !this.isStillClear(entity, lift, new Set([entity.id, ...waiting.map(({ id }) => id)]))) {
            this.lookElsewhere(entity, lift, waiting);
            return;
        }
        movement.stop();
        const velocity = entity.getComponent(VelocityComponent);
        if (velocity) velocity.vx = velocity.vy = 0;
        const isLow = lift.hookId !== null || this.loadOf(entity) !== null;
        Object.assign(lift, { phase: isLow ? HANG : SINK, ms: 0, isBlocked: false });
    }

    /** Somebody is in the way: another place near by, or wait over this one. */
    lookElsewhere(entity, lift, waiting) {
        const goal = entity.getComponent(CommandComponent).commandTarget;
        const place = lift.job === "fetch" ? this.placeToFetch(entity, waiting)?.place : this.placeToUnload(entity, goal, lift.job === "land" ? LAND_SEARCH_TILES : UNLOAD_SEARCH_TILES);
        if (place) {
            Object.assign(lift, place, { ms: 0, isBlocked: false });
            entity.getComponent(MovementComponent).setTarget(place.x, place.y);
            return;
        }
        if (!lift.isBlocked) this.onBlocked?.(entity);
        Object.assign(lift, { ms: 0, isBlocked: true });
    }

    /** One soldier in or out. */
    door(entity, transport, waiting) {
        const { lift } = transport;
        if (lift.job === "fetch") {
            const reach = transport.loadRadiusTiles * this.tileSize;
            const next = waiting.find((soldier) => gap(spotOf(soldier), lift) <= reach);
            if (next) {
                boardPassenger(this.world, entity, next, { unitDefs: this.unitDefs });
                lift.ms = 0;
            } else if (lift.ms >= PATIENCE_MS) {
                this.end(entity);
            }
            return;
        }
        const soldier = this.world.getEntityById(transport.passengerIds[0]);
        const spot = soldier && this.placeBeside(entity, soldier);
        if (soldier && !spot) return; // crowded: the next one gets out when there is room
        transport.passengerIds.shift();
        if (soldier) setDown(this.world, soldier, spot);
        lift.ms = 0;
    }

    /** Beside the helicopter, on the ground that it stands on and not behind a wall or cliff. */
    placeBeside(entity, soldier) {
        const nav = this.getNav();
        const { movementClass } = soldier.getComponent(MovementComponent);
        const layer = nav.layer(movementClass, 1);
        const areaAt = (tx, ty) => layer.componentOf(ty * layer.mapWidth + tx);
        const { x, y } = spotOf(entity);
        const area = areaAt(Math.floor(x / this.tileSize), Math.floor(y / this.tileSize));
        const taken = [...this.bodies(new Set([entity.id])), { x, y, r: this.tileSize }];
        return findClearGround({
            nav, movementClass, size: 1, x, y, taken, radius: bodyRadius(soldier.getComponent(MovementComponent), this.tileSize),
            withinTiles: DOOR_TILES, isFine: (tx, ty) => areaAt(tx, ty) === area
        });
    }

    /** The hook goes on or off. */
    hook(entity, transport, vehicle) {
        const { lift } = transport;
        if (vehicle) {
            boardPassenger(this.world, entity, vehicle, { unitDefs: this.unitDefs });
            this.end(entity);
            return;
        }
        if (!this.isStillClear(entity, lift, new Set([entity.id]))) {
            Object.assign(lift, { phase: FLY, ms: 0 });
            return;
        }
        const load = this.loadOf(entity);
        transport.passengerIds = [];
        setDown(this.world, load, lift);
        this.end(entity);
    }

    destroy() {
        if (this.world?.airLiftSystem === this) this.world.airLiftSystem = null;
        super.destroy();
    }
}

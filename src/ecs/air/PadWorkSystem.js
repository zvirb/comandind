/**
 * Helicopters bring people and goods by themselves (U38, docs/gameplay/helicopters-by-themselves.md).
 *
 * A transport helicopter that stands on its helipad with nothing to do takes up
 * the work of that pad (padWorks.js). AirLiftSystem lands it and lets soldiers
 * in and out; this system finds the work, the way round known flak and the way
 * home, where SupplySystem fills it up again.
 *
 * What it is doing is `TransportComponent.errand`, and crates on board that
 * belong to no base are `TransportComponent.crates`. Both are plain values for
 * saved matches. Any order of the player ends the errand. Crates stay on board
 * until it lands at a base of its side, and are lost with it.
 *
 * Deterministic: no DOM, PIXI, wall-clock timers or Math.random().
 */

import { BASE_REACH_TILES, STORED_IDS, atBase, baseAt, baseOfDepot, basesOf, deliverToBase } from "../../game/baseStocks.js";
import { planFlowWithTargets } from "../../game/lineOrders.js";
import { addFactionResource } from "../../game/matchState.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { isHelipad, ownerOfPad } from "../building/helipads.js";
import { applyRallyOrderToSpawnedUnit } from "../building/rallyPoints.js";
import { canWeaponHitAir, distanceToEdge, halfSize, sideOf } from "../combat/targeting.js";
import { FuelComponent, REFUEL_COMMAND } from "../supply/fuel.js";
import { TransportComponent, canCarryUnit } from "../transport/UnitTransportSystem.js";
import { LIFT_PHASES, PAD_LANDING } from "./fieldLanding.js";
import { PAD_WORKS, workOfPad } from "./padWorks.js";

/** The helicopter's own order while it flies for its pad. */
export const PAD_WORK_COMMAND = "pad_work";

export const DEFAULT_PAD_WORK_RULES = Object.freeze({
    smallCrate: 2,
    heavyCrate: 4,
    smallFuelCrate: 3,
    heavyFuelCrate: 6,
    badlyWounded: 0.35,
    brokenBelow: 0.5,
    mendUntil: 0.8,
    mendHealthPerSecond: 8,
    padHealPerSecond: 6,
    squadWaitSeconds: 30,
    unloadSeconds: 4
});

/** World steps between two looks for work. */
const LOOK_STEPS = 15;
/** It starts with this share of its tank and of its health at least. */
const START_FUEL = 0.6;
const START_HEALTH = 0.5;
/** Soldiers that a mechanic or medic has beside the building needn't be fetched. */
const NEAR_TILES = 6;
/** Wounded this far from each other get in at one landing. */
const TOGETHER_TILES = 8;
/** To a rally point nearer than this a squad walks. */
const SQUAD_TILES = 15;
/** New soldiers are looked for this near to their barracks, and this soon after they came out. */
const DOORSTEP_TILES = 10;
const NEW_MS = 20000;
/** Without a helicopter for this much longer than a squad gathers, they walk. */
const SQUAD_PATIENCE_MS = 30000;
const RALLY_SPREAD_TILES = 8;
/** It lands this near to where it was sent. */
const LANDING_SEARCH_TILES = 8;
const ARRIVED_TILES = 0.4;
const PASSING_TILES = 1.5;
const SINK_MS = 1400;
/** It waits this long for a landing place under fire to become quiet. */
const HOLD_MS = 30000;
/** A mechanic gives up after this, and after this long without getting anywhere, for want of materials. */
const MECHANIC_MS = 90000;
const NO_PARTS_MS = 15000;
/** Room that it leaves to the reach of known flak, and how much longer than the straight way the way round may be. */
const FLAK_ROOM_TILES = 2;
const LONGEST_WAY_ROUND = 2;
/** Medics at a pad without a hospital treat soldiers this near to it. */
const PAD_MEDIC_TILES = 4;

const { FLY, SINK, GROUND } = LIFT_PHASES;
const isAlive = (entity) => Boolean(entity?.active) && !entity.destroyed && !entity.getComponent(HealthComponent)?.isDead;
const at = (entity) => entity.getComponent(TransformComponent);
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const shareOf = (entity) => entity.getComponent(HealthComponent)?.getHealthPercentage() ?? 1;
const footingOf = (entity) => ({ x: at(entity).x, y: at(entity).y, ...halfSize(entity) });
const isGround = (entity) => ["tracked", "wheeled"].includes(entity.getComponent(MovementComponent)?.movementClass);

/** How near the line from `a` to `b` comes to a point. */
function distanceToLine(a, b, point) {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const long = dx * dx + dy * dy;
    const t = long === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / long));
    return gap({ x: a.x + t * dx, y: a.y + t * dy }, point);
}

/**
 * The way past these circles `{ x, y, r }`: the places to fly over before the goal, none when the straight
 * way is free, or null without a way. One that starts or ends inside a circle has none.
 */
export function wayRound(from, to, guns, room) {
    const isFree = (a, b) => guns.every((gun) => distanceToLine(a, b, gun) > gun.r);
    if (isFree(from, to)) return [];
    const straight = gap(from, to);
    if (straight === 0 || guns.some((gun) => gap(gun, from) <= gun.r || gap(gun, to) <= gun.r)) return null;
    const [nx, ny] = [-(to.y - from.y) / straight, (to.x - from.x) / straight];
    let best = null;
    let shortest = straight * LONGEST_WAY_ROUND;
    const offer = (via) => {
        const stops = [from, ...via, to];
        let way = 0;
        for (let i = 1; i < stops.length; i++) {
            if (!isFree(stops[i - 1], stops[i])) return;
            way += gap(stops[i - 1], stops[i]);
        }
        if (way < shortest) [best, shortest] = [via, way];
    };
    for (const gun of guns) {
        if (distanceToLine(from, to, gun) > gun.r) continue;
        const along = ((gun.x - from.x) * (to.x - from.x) + (gun.y - from.y) * (to.y - from.y)) / (straight * straight);
        for (const side of [1, -1]) {
            for (const wide of [1, 1.6, 2.4]) {
                const off = side * (gun.r + room) * wide;
                const place = (t) => ({ x: from.x + (to.x - from.x) * t + nx * off, y: from.y + (to.y - from.y) * t + ny * off });
                offer([place(along)]);
                const spread = (gun.r + room) / straight;
                offer([place(along - spread), place(along + spread)]);
            }
        }
    }
    return best;
}

export class PadWorkSystem extends System {
    /**
     * @param {object} options
     * @param {object} options.match
     * @param {object} [options.rules] - `padWork` of rules.json
     * @param {Map} options.buildingDefs
     * @param {Map} options.unitDefs
     * @param {object|null} [options.base] - BaseBuildingSystem, which knows what each base needs
     * @param {object|null} [options.transport] - TransportSystem, which knows what is on its way by rail
     * @param {object|null} [options.supply] - SupplySystem, which puts crates of fuel down
     * @param {() => object|null} [options.getNav]
     */
    constructor(world, {
        match, rules = null, buildingDefs, unitDefs, base = null, transport = null, supply = null, getNav = () => null, tileSize = DEFAULT_TILE_SIZE
    }) {
        super(world);
        this.requiredComponents = [TransportComponent, TransformComponent, MovementComponent];
        this.priority = 3.53; // before AirLiftSystem, which carries its landings out
        Object.assign(this, { match, buildingDefs, unitDefs, base, transport, supply, getNav, tileSize });
        this.rules = { ...DEFAULT_PAD_WORK_RULES, ...rules };
        world.padWorkSystem = this;
    }

    get lifts() {
        return this.world.airLiftSystem;
    }

    get now() {
        return this.world.simTimeMs ?? 0;
    }

    update(deltaTime) {
        const helicopters = [...this.entities].filter((entity) => isAlive(entity) && this.lifts?.handles(entity)).sort((a, b) => a.id - b.id);
        const isLook = (this.world.tick ?? 0) % LOOK_STEPS === 0;
        if (isLook) this.gatherSquads(helicopters);
        for (const entity of helicopters) {
            const transport = entity.getComponent(TransportComponent);
            if (transport.crates && !transport.errand) this.bringIn(entity, transport);
            if (transport.errand) this.step(entity, transport, deltaTime * 1000, isLook);
            else if (isLook && this.isIdle(entity, transport)) this.seek(entity);
        }
        if (isLook) this.treatAtPads();
    }

    // ------------------------------------------------------------ helicopters and pads
    /** The helipad that is the helicopter's home, or null. */
    padOf(entity) {
        const unit = entity.getComponent(UnitComponent);
        for (const id of [unit.airPlace?.partId, unit.parkedAirfieldId]) {
            const pad = (id ?? null) === null ? null : this.world.getEntityById(id);
            if (isAlive(pad) && isHelipad(pad, this.buildingDefs) && sideOf(pad) === sideOf(entity)) return pad;
        }
        return null;
    }

    isIdle(entity, transport) {
        const fuel = entity.getComponent(FuelComponent);
        return Boolean(fuel?.flight?.isDown) && fuel.level() >= START_FUEL && shareOf(entity) >= START_HEALTH
            && !entity.getComponent(CommandComponent)?.currentCommand && !entity.getComponent(MovementComponent).isMoving
            && transport.passengerIds.length === 0 && !transport.crates && !transport.lift;
    }

    seek(entity) {
        const pad = this.padOf(entity);
        if (!pad || pad.getComponent(BuildingComponent).constructing) return;
        switch (workOfPad(this.world, pad, this.buildingDefs)) {
        case PAD_WORKS.FREIGHT: this.seekFreight(entity, pad); break;
        case PAD_WORKS.SQUADS: this.seekSquad(entity, pad); break;
        case PAD_WORKS.WOUNDED: this.seekWounded(entity, pad); break;
        case PAD_WORKS.MECHANIC: this.seekBroken(entity, pad); break;
        case PAD_WORKS.FUEL: this.seekDry(entity, pad); break;
        default:
        }
    }

    /** Ids of soldiers and vehicles that another helicopter is on its way to. */
    taken() {
        const ids = new Set();
        for (const entity of this.entities) {
            const errand = isAlive(entity) && entity.getComponent(TransportComponent).errand;
            if (errand) for (const id of errand.targetIds) ids.add(id);
        }
        return ids;
    }

    isHeavy(entity) {
        return entity.getComponent(TransportComponent).sling !== null;
    }

    // ------------------------------------------------------------ danger
    /** What the side knows of that shoots at aircraft. A gun that fell without being seen still counts. */
    flakKnownTo(entity) {
        const guns = this.match?.knownGuns?.[sideOf(entity)] ?? [];
        return guns.filter((gun) => {
            if (gun.until !== null && this.now >= gun.until) return false;
            const combat = this.world.getEntityById(gun.id)?.getComponent(CombatComponent);
            return !combat || canWeaponHitAir(combat);
        });
    }

    /** Whether any known gun reaches a landing place. On the ground every one of them can hit it. */
    isUnderFire(entity, place) {
        return (this.match?.knownGuns?.[sideOf(entity)] ?? []).some((gun) => (gun.until === null || this.now < gun.until) && gap(gun, place) <= gun.r);
    }

    wayTo(entity, goal) {
        return wayRound(at(entity), goal, this.flakKnownTo(entity), FLAK_ROOM_TILES * this.tileSize);
    }

    /** Whether it may set out for a place: no flak on the way, no gun at the place, and fuel for both ways. */
    canGo(entity, place) {
        if (this.isUnderFire(entity, place) || this.wayTo(entity, place) === null) return false;
        const fuel = this.world.aircraftFuel?.check(entity, place.x, place.y);
        return !fuel || (fuel.ok && !fuel.isRisky);
    }

    // ------------------------------------------------------------ the way
    begin(entity, work, { x, y }, next, more = {}) {
        const transport = entity.getComponent(TransportComponent);
        transport.errand = {
            work, phase: "way", next, x, y, via: [], ms: 0, health: entity.getComponent(HealthComponent)?.currentHealth ?? 0, targetIds: [], toId: null, ...more
        };
        this.setOut(entity, transport.errand, { x, y }, next);
    }

    /** Fly to a place and do `next` there: land, fetch, unload or home. Without a safe way home it takes the straight one. */
    setOut(entity, errand, { x, y }, next) {
        const via = this.wayTo(entity, { x, y });
        if (via === null && next !== "home" && next !== "unload") {
            this.goHome(entity, errand);
            return;
        }
        entity.getComponent(TransportComponent).lift = null;
        Object.assign(errand, { phase: "way", next, x, y, via: via ?? [], ms: 0, isHeld: false });
        entity.getComponent(CommandComponent).issueCommand(PAD_WORK_COMMAND, { x, y });
        this.alongWay(entity, errand);
    }

    alongWay(entity, errand) {
        const movement = entity.getComponent(MovementComponent);
        if (errand.via.length > 0 && gap(at(entity), errand.via[0]) <= PASSING_TILES * this.tileSize) errand.via.shift();
        const [next] = errand.via;
        if (!next) {
            this.comeDown(entity, errand);
            return;
        }
        if (!movement.isMoving || movement.targetX !== next.x || movement.targetY !== next.y) movement.setTarget(next.x, next.y);
    }

    /** The last straight part of the way. */
    comeDown(entity, errand) {
        const { x, y } = errand;
        errand.ms = 0;
        if (errand.next === "home") {
            this.end(entity);
            entity.getComponent(CommandComponent).issueCommand(REFUEL_COMMAND);
            return;
        }
        if (errand.next === "fetch") {
            const units = errand.targetIds.map((id) => this.world.getEntityById(id)).filter((unit) => isAlive(unit) && canCarryUnit(entity, unit, this.unitDefs, this.world));
            const fetched = units.length > 0 && this.lifts.orderFetch(entity, units, { isErrand: true });
            if (fetched?.ok) errand.phase = "fetch";
            else this.goHome(entity, errand);
            return;
        }
        if (errand.next === "unload") {
            if (this.lifts.orderUnload(entity, { x, y }, false, { isErrand: true }).ok) errand.phase = "unload";
            else this.goHome(entity, errand);
            return;
        }
        const place = this.lifts.placeToUnload(entity, { x, y }, LANDING_SEARCH_TILES);
        if (!place) {
            this.goHome(entity, errand);
            return;
        }
        errand.phase = "land";
        entity.getComponent(TransportComponent).lift = { job: PAD_LANDING, phase: FLY, ...place, ms: 0, hookId: null, isBlocked: false };
        entity.getComponent(MovementComponent).setTarget(place.x, place.y);
    }

    /** Back to its pad. Whoever is on board gets out there. */
    goHome(entity, errand) {
        const transport = entity.getComponent(TransportComponent);
        transport.lift = null;
        errand.targetIds = [];
        const pad = this.padOf(entity);
        if (!pad) {
            this.end(entity);
            entity.getComponent(CommandComponent).issueCommand(REFUEL_COMMAND);
            return;
        }
        const { x, y } = at(pad);
        const hasPeople = transport.passengerIds.length > 0;
        if (hasPeople && errand.isTurnedBack && errand.next === "unload") { // it found no room there either
            this.end(entity);
            entity.getComponent(CommandComponent).issueCommand(REFUEL_COMMAND);
            return;
        }
        errand.isTurnedBack = true;
        this.setOut(entity, errand, { x, y }, hasPeople ? "unload" : "home");
    }

    end(entity) {
        const transport = entity.getComponent(TransportComponent);
        if (transport.lift?.job === PAD_LANDING) transport.lift = null;
        transport.errand = null;
    }

    // ------------------------------------------------------------ every step
    step(entity, transport, ms, isLook) {
        const { errand } = transport;
        const command = entity.getComponent(CommandComponent)?.currentCommand ?? null;
        const isLanding = transport.lift?.job === PAD_LANDING;
        errand.ms += ms;
        if (errand.phase === "way" || errand.phase === "land") {
            if (command !== PAD_WORK_COMMAND) { // the player has something else for it, or the fuel runs low
                this.end(entity);
                return;
            }
        } else if (!transport.lift) { // AirLiftSystem has done its part, or was stopped
            if (command !== null) this.end(entity);
            else this.goOn(entity, transport, errand);
            return;
        }
        const health = entity.getComponent(HealthComponent)?.currentHealth ?? 0;
        const isHit = health < errand.health;
        errand.health = health;
        if (isHit && !errand.isTurnedBack && errand.phase !== "unload" && errand.next !== "home") {
            if (transport.lift) this.lifts.end(entity, { isDone: false });
            this.goHome(entity, errand);
            return;
        }
        if (isLook && !this.isSafe(entity, transport, errand)) return;
        if (errand.phase === "way") {
            if (!errand.isHeld) this.alongWay(entity, errand);
        } else if (isLanding && !transport.lift.isHeld) this.land(entity, transport, errand, ms);
    }

    /** New flak on the way: round it, or home. Guns at the landing place: it waits, and goes home when they stay. */
    isSafe(entity, transport, errand) {
        if (errand.next === "home" || errand.isTurnedBack) return true;
        const { lift } = transport;
        if (lift && lift.phase !== FLY) return true;
        const goal = lift ?? errand;
        if (this.isUnderFire(entity, goal)) {
            errand.heldMs = (errand.heldMs ?? 0) + (LOOK_STEPS * 1000) / 15;
            if (errand.heldMs > HOLD_MS) {
                if (lift) this.lifts.end(entity, { isDone: false });
                this.goHome(entity, errand);
                return false;
            }
            entity.getComponent(MovementComponent).stop();
            (lift ?? errand).isHeld = true;
            return false;
        }
        errand.heldMs = 0;
        errand.isHeld = false;
        if (lift?.isHeld) {
            lift.isHeld = false;
            entity.getComponent(MovementComponent).setTarget(lift.x, lift.y);
        }
        const stops = [at(entity), ...errand.via, goal];
        const flak = this.flakKnownTo(entity);
        const isFree = flak.every((gun) => stops.slice(1).every((stop, i) => distanceToLine(stops[i], stop, gun) > gun.r));
        if (isFree) return true;
        if (lift && lift.job !== PAD_LANDING) this.lifts.end(entity, { isDone: false });
        this.setOut(entity, errand, { x: errand.x, y: errand.y }, errand.next);
        return false;
    }

    /** What AirLiftSystem did for it is over: on with the soldiers on board, or home. */
    goOn(entity, transport, errand) {
        if (errand.phase === "fetch" && transport.passengerIds.length > 0) {
            this.setOut(entity, errand, errand.goal, "unload");
            return;
        }
        this.goHome(entity, errand);
    }

    land(entity, transport, errand, ms) {
        const { lift } = transport;
        lift.ms += ms;
        const movement = entity.getComponent(MovementComponent);
        if (lift.phase === FLY) {
            if (gap(at(entity), lift) > ARRIVED_TILES * this.tileSize) {
                if (!movement.isMoving) movement.setTarget(lift.x, lift.y);
                return;
            }
            if (!this.lifts.isStillClear(entity, lift, new Set([entity.id]))) {
                this.comeDown(entity, errand);
                return;
            }
            movement.stop();
            Object.assign(lift, { phase: SINK, ms: 0 });
        } else if (lift.phase === SINK && lift.ms >= SINK_MS) {
            Object.assign(lift, { phase: GROUND, ms: 0 });
        } else if (lift.phase === GROUND && this.isDoneThere(entity, transport, errand, lift.ms)) {
            this.goHome(entity, errand);
        }
    }

    /** On the ground at the other end. */
    isDoneThere(entity, transport, errand, ms) {
        if (errand.work === PAD_WORKS.MECHANIC) { // RepairSystem mends while it stands there
            const vehicle = this.world.getEntityById(errand.targetIds[0]);
            if (!isAlive(vehicle)) return true;
            if (shareOf(vehicle) !== errand.seenShare) Object.assign(errand, { seenShare: shareOf(vehicle), seenMs: ms });
            if (ms - errand.seenMs >= NO_PARTS_MS) return true;
            return gap(at(vehicle), at(entity)) > NEAR_TILES * this.tileSize || shareOf(vehicle) >= this.rules.mendUntil || ms >= MECHANIC_MS;
        }
        if (ms < this.rules.unloadSeconds * 1000) return false;
        if (errand.work === PAD_WORKS.FUEL) {
            const stock = Object.values(transport.crates ?? {}).reduce((sum, amount) => sum + amount, 0);
            transport.crates = null;
            if (stock > 0) this.supply?.landCrate(sideOf(entity), at(entity).x, at(entity).y, { stock });
            return true;
        }
        this.unloadCrates(entity, transport);
        this.loadBack(entity, transport, errand);
        return true;
    }

    /** Back at a base with crates on board: they belong to it again. */
    bringIn(entity, transport) {
        if (!entity.getComponent(FuelComponent)?.flight?.isDown) return;
        this.unloadCrates(entity, transport);
    }

    unloadCrates(entity, transport) {
        if (!transport.crates) return;
        const side = sideOf(entity);
        const { x, y } = at(entity);
        const base = baseAt(this.match, side, x, y, BASE_REACH_TILES * this.tileSize);
        if (!base) return;
        const { overflow } = deliverToBase(this.match, side, base, transport.crates);
        transport.crates = Object.keys(overflow).length > 0 ? overflow : null;
    }

    // ------------------------------------------------------------ crates between bases
    /** Crates on their way to a base by air. */
    onTheWayTo(side, base) {
        const totals = {};
        for (const entity of this.entities) {
            const { crates, errand } = isAlive(entity) && sideOf(entity) === side ? entity.getComponent(TransportComponent) : {};
            if (!crates || errand?.work !== PAD_WORKS.FREIGHT || errand.phase === "fetch") continue;
            const goalId = errand.isTurnedBack || errand.next === "home" ? errand.fromId : errand.toId;
            if (baseOfDepot(this.match, side, goalId) !== base) continue;
            for (const [type, amount] of Object.entries(crates)) totals[type] = (totals[type] ?? 0) + amount;
        }
        return totals;
    }

    /** What should go from one base to another, by the rule for trains (EC22), the most pressing first. Below zero it is needed here. */
    flowsBetween(side, home, other) {
        const needs = [home, other].map((base) => this.base?.needOf(side, base) ?? {});
        const transit = [home, other].map((base) => {
            const byAir = this.onTheWayTo(side, base);
            const byRail = this.transport?.inTransitToBase?.(side, base) ?? {};
            return (type) => (byAir[type] ?? 0) + (byRail[type] ?? 0);
        });
        return STORED_IDS.map((type) => ({
            type,
            ...planFlowWithTargets({
                stock: { a: home.goods[type], b: other.goods[type] },
                need: { a: needs[0][type] ?? 0, b: needs[1][type] ?? 0 },
                inTransit: { a: transit[0](type), b: transit[1](type) }
            })
        })).filter(({ amount }) => Math.abs(amount) >= 1)
            .sort((a, b) => Number(b.urgent) - Number(a.urgent) || Math.abs(b.amount) - Math.abs(a.amount) || (a.type < b.type ? -1 : 1));
    }

    take(entity, side, base, { type, amount }) {
        const size = Math.min(this.isHeavy(entity) ? this.rules.heavyCrate : this.rules.smallCrate, Math.floor(Math.abs(amount)), Math.floor(base.goods[type]));
        if (size < 1) return false;
        atBase(this.match, side, base, (stock) => addFactionResource(stock, side, type, -size));
        entity.getComponent(TransportComponent).crates = { [type]: size };
        return true;
    }

    seekFreight(entity, pad) {
        const side = sideOf(entity);
        const home = baseAt(this.match, side, at(pad).x, at(pad).y, BASE_REACH_TILES * this.tileSize);
        if (!home) return;
        const { toId = null } = pad.getComponent(BuildingComponent).padWork ?? {};
        const fixed = toId === null ? null : baseOfDepot(this.match, side, toId);
        let best = null;
        for (const other of fixed ? [fixed] : basesOf(this.match, side)) {
            if (other === home || !this.canGo(entity, other.depots[0])) continue;
            const flows = this.flowsBetween(side, home, other);
            const [flow] = flows;
            const isBetter = flow && (!best || Number(flow.urgent) - Number(best.flow.urgent) > 0
                || (flow.urgent === best.flow.urgent && Math.abs(flow.amount) > Math.abs(best.flow.amount)));
            if (isBetter) best = { other, flow, out: flows.find(({ amount }) => amount > 0) };
        }
        if (!best) return;
        const { other, out } = best;
        const [depot] = other.depots;
        if (out) this.take(entity, side, home, out); // without, it goes to fetch what this base lacks
        this.begin(entity, PAD_WORKS.FREIGHT, depot, "land", { toId: depot.id, fromId: home.depots[0].id });
    }

    /** It doesn't fly home empty when its own base lacks something that lies here. */
    loadBack(entity, transport, errand) {
        if (transport.crates) return;
        const side = sideOf(entity);
        const here = baseOfDepot(this.match, side, errand.toId);
        const home = baseOfDepot(this.match, side, errand.fromId);
        if (!here || !home || here === home) return;
        const flow = this.flowsBetween(side, here, home).find(({ amount }) => amount > 0);
        if (flow) this.take(entity, side, here, flow);
    }

    // ------------------------------------------------------------ fuel and mechanics
    nearestUnit(entity, accept) {
        const side = sideOf(entity);
        const taken = this.taken();
        const found = [...this.world.entities].filter((unit) => unit !== entity && isAlive(unit) && unit.hasComponent(UnitComponent) && sideOf(unit) === side
            && !taken.has(unit.id) && accept(unit)).sort((a, b) => gap(at(a), at(entity)) - gap(at(b), at(entity)) || a.id - b.id);
        return found.find((unit) => this.canGo(entity, at(unit))) ?? null;
    }

    seekDry(entity, pad) {
        const side = sideOf(entity);
        const base = baseAt(this.match, side, at(pad).x, at(pad).y, BASE_REACH_TILES * this.tileSize);
        const type = this.supply?.resourceFor(side);
        if (!base || !type || !STORED_IDS.includes(type) || base.goods[type] < 1) return;
        const vehicle = this.nearestUnit(entity, (unit) => isGround(unit) && unit.getComponent(FuelComponent)?.stranded && !this.hasCrateNear(unit));
        if (!vehicle) return;
        const amount = this.isHeavy(entity) ? this.rules.heavyFuelCrate : this.rules.smallFuelCrate;
        const size = Math.min(amount, Math.floor(base.goods[type]));
        atBase(this.match, side, base, (stock) => addFactionResource(stock, side, type, -size));
        entity.getComponent(TransportComponent).crates = { [type]: size };
        this.begin(entity, PAD_WORKS.FUEL, at(vehicle), "land", { targetIds: [vehicle.id] });
    }

    /** Whether it stands beside a supply that gives fuel already. */
    hasCrateNear(unit) {
        return Boolean(this.supply?.nearestSource(unit, ({ entity }) => entity !== unit)?.distance === 0);
    }

    seekBroken(entity, pad) {
        const shop = ownerOfPad(this.world, pad) ?? pad;
        const reach = NEAR_TILES * this.tileSize;
        const vehicle = this.nearestUnit(entity, (unit) => isGround(unit) && !unit.getComponent(MovementComponent).isMoving
            && shareOf(unit) < this.rules.brokenBelow && distanceToEdge(at(unit).x, at(unit).y, footingOf(shop)) > reach);
        if (vehicle) this.begin(entity, PAD_WORKS.MECHANIC, at(vehicle), "land", { targetIds: [vehicle.id] });
    }

    /** What RepairSystem needs of a mechanic who stands beside a vehicle now, or null. */
    mechanicOf(entity) {
        const transport = entity.getComponent(TransportComponent);
        if (transport?.errand?.work !== PAD_WORKS.MECHANIC || transport.lift?.phase !== GROUND) return null;
        const pad = this.padOf(entity); // the parts come along from its own base
        return { radiusTiles: NEAR_TILES, healPerSecond: this.rules.mendHealthPerSecond, paysAt: pad && { x: at(pad).x, y: at(pad).y } };
    }

    // ------------------------------------------------------------ soldiers
    isSoldier(unit, side) {
        return isAlive(unit) && unit.hasComponent(UnitComponent) && sideOf(unit) === side
            && unit.getComponent(MovementComponent)?.movementClass === "infantry" && (unit.getComponent(UnitComponent).embarkedInId ?? null) === null;
    }

    /** The side's hospital nearest to a place, or null. */
    hospitalFor(side, place) {
        let best = null;
        for (const entity of this.world.entities) {
            const building = isAlive(entity) && entity.getComponent(BuildingComponent);
            if (!building || building.constructing || building.powered === false || sideOf(entity) !== side) continue;
            if (!this.buildingDefs.get(building.buildingType)?.effects?.infantryHospital) continue;
            if (!best || gap(at(entity), place) < gap(at(best), place)) best = entity;
        }
        return best;
    }

    seekWounded(entity, pad) {
        const side = sideOf(entity);
        const ward = this.hospitalFor(side, at(pad)) ?? pad;
        const reach = NEAR_TILES * this.tileSize;
        const isWounded = (unit) => this.isSoldier(unit, side) && shareOf(unit) < this.rules.badlyWounded && canCarryUnit(entity, unit, this.unitDefs, this.world)
            && distanceToEdge(at(unit).x, at(unit).y, footingOf(ward)) > reach;
        const first = this.nearestUnit(entity, isWounded);
        if (!first) return;
        const taken = this.taken();
        const beds = this.unitDefs.get(entity.getComponent(UnitComponent).unitType)?.abilities?.carriesWounded ?? entity.getComponent(TransportComponent).capacity;
        const others = [...this.world.entities].filter((unit) => isWounded(unit) && !taken.has(unit.id) && gap(at(unit), at(first)) <= TOGETHER_TILES * this.tileSize)
            .sort((a, b) => gap(at(a), at(first)) - gap(at(b), at(first)) || a.id - b.id).slice(0, beds);
        const isBesideIt = distanceToEdge(at(pad).x, at(pad).y, footingOf(ward)) <= PAD_MEDIC_TILES * this.tileSize;
        const { x, y } = at(isBesideIt ? pad : ward); // in front of the pad rather than behind the hospital
        this.begin(entity, PAD_WORKS.WOUNDED, at(first), "fetch", { targetIds: others.map(({ id }) => id), goal: { x, y } });
    }

    /** Medics at a pad without a hospital: slower than one. */
    treatAtPads() {
        for (const pad of this.world.entities) {
            if (!isAlive(pad) || pad.getComponent(BuildingComponent)?.constructing || workOfPad(this.world, pad, this.buildingDefs) !== PAD_WORKS.WOUNDED) continue;
            const side = sideOf(pad);
            if (this.hospitalFor(side, at(pad))) continue;
            const place = footingOf(pad);
            for (const unit of this.world.entities) {
                if (!this.isSoldier(unit, side) || distanceToEdge(at(unit).x, at(unit).y, place) > PAD_MEDIC_TILES * this.tileSize) continue;
                unit.getComponent(HealthComponent).heal(this.rules.padHealPerSecond * (LOOK_STEPS / 15));
            }
        }
    }

    /** The barracks of a pad with a rally point that is far enough to fly to, or null. */
    barracksOf(pad) {
        const owner = ownerOfPad(this.world, pad);
        const rally = owner?.getComponent(CommandComponent)?.rallyPoint;
        return rally && Number.isFinite(rally.x) && gap(rally, at(owner)) >= SQUAD_TILES * this.tileSize ? owner : null;
    }

    /** New soldiers wait beside their barracks until enough are there for a flight. */
    gatherSquads(helicopters) {
        const pads = new Set(helicopters.map((entity) => this.padOf(entity)).filter(Boolean));
        for (const pad of pads) {
            const building = pad.getComponent(BuildingComponent);
            const barracks = workOfPad(this.world, pad, this.buildingDefs) === PAD_WORKS.SQUADS ? this.barracksOf(pad) : null;
            const waiting = (building.squadWaits ?? []).filter(({ id }) => {
                const unit = this.world.getEntityById(id);
                return isAlive(unit) && !unit.getComponent(CommandComponent)?.currentCommand;
            });
            if (barracks && this.canGoFor(helicopters, pad, barracks)) {
                const isWaiting = new Set(waiting.map(({ id }) => id));
                for (const unit of this.newSoldiersOf(barracks)) {
                    if (isWaiting.has(unit.id)) continue;
                    unit.getComponent(MovementComponent).stop();
                    unit.getComponent(CommandComponent).clearCommands();
                    waiting.push({ id: unit.id, sinceMs: this.now });
                }
            }
            const longest = this.rules.squadWaitSeconds * 1000 + SQUAD_PATIENCE_MS;
            building.squadWaits = waiting.filter(({ id, sinceMs }) => {
                if (barracks && this.now - sinceMs < longest) return true;
                this.sendOnFoot(this.world.getEntityById(id), barracks ?? ownerOfPad(this.world, pad));
                return false;
            });
        }
    }

    canGoFor(helicopters, pad, barracks) {
        const { rallyPoint } = barracks.getComponent(CommandComponent);
        return helicopters.some((entity) => this.padOf(entity) === pad && shareOf(entity) >= START_HEALTH && this.canGo(entity, rallyPoint));
    }

    newSoldiersOf(barracks) {
        const side = sideOf(barracks);
        const { rallyPoint } = barracks.getComponent(CommandComponent);
        return [...this.world.entities].filter((unit) => {
            if (!this.isSoldier(unit, side)) return false;
            const { newSinceMs } = unit.getComponent(UnitComponent);
            const { currentCommand, commandTarget } = unit.getComponent(CommandComponent) ?? {};
            return (newSinceMs ?? null) !== null && this.now - newSinceMs <= NEW_MS && currentCommand === "move" && Number.isFinite(commandTarget?.x)
                && gap(commandTarget, rallyPoint) <= RALLY_SPREAD_TILES * this.tileSize && gap(at(unit), at(barracks)) <= DOORSTEP_TILES * this.tileSize;
        }).sort((a, b) => a.id - b.id);
    }

    sendOnFoot(unit, barracks) {
        if (!isAlive(unit) || !barracks) return;
        applyRallyOrderToSpawnedUnit(unit, barracks, { nav: this.getNav(), entities: this.world.entities, tileSize: this.tileSize });
    }

    seekSquad(entity, pad) {
        const barracks = this.barracksOf(pad);
        const building = pad.getComponent(BuildingComponent);
        const waiting = building.squadWaits ?? [];
        const { capacity } = entity.getComponent(TransportComponent);
        if (!barracks || waiting.length === 0) return;
        if (waiting.length < capacity && this.now - waiting[0].sinceMs < this.rules.squadWaitSeconds * 1000) return;
        const { rallyPoint } = barracks.getComponent(CommandComponent);
        if (!this.canGo(entity, rallyPoint)) return;
        const ids = waiting.slice(0, capacity).map(({ id }) => id);
        building.squadWaits = waiting.slice(capacity);
        this.begin(entity, PAD_WORKS.SQUADS, at(this.world.getEntityById(ids[0])), "fetch", { targetIds: ids, goal: { x: rallyPoint.x, y: rallyPoint.y } });
    }

    destroy() {
        if (this.world?.padWorkSystem === this) this.world.padWorkSystem = null;
        super.destroy();
    }
}

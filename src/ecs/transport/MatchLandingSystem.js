/**
 * Landings across the water in a match (UI88). WaveLandingSystem has the plan and its phases; here the ships and the
 * soldiers really go the way: units drive down to the water and get in, the craft sail to the beach side by side, drop
 * one after the other on the sand, and go back for the next wave. The first craft can carry goods for a supply dump.
 *
 * Everything a landing knows is plain data in `match.waveLandings`, so it is saved and the same on every computer.
 */
import { berthWidth, berthsFor, inlandPlace, watersOf } from "../../map/beaches.js";
import { TERRAIN } from "../../map/TileMap.js";
import {
    atBase, baseAt, baseOfDepot, baseStoredTotal, deliverToBase
} from "../../game/baseStocks.js";
import { setLineMaterialTarget } from "../../game/lineOrders.js";
import { spendFactionResources } from "../../game/matchState.js";
import {
    BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent
} from "../Component.js";
import { areEnemies, sideOf } from "../combat/targeting.js";
import { driveTo } from "../economy/haulage.js";
import { leadThem } from "../orders/groupOrders.js";
import { createSeaRoute } from "../economy/SeaRouteSystem.js";
import { SupplyDumpComponent, canDeploySupplyDump, deploySupplyDump } from "../economy/SupplyDumpSystem.js";
import {
    TransportComponent, boardPassenger, canCarryUnit, cargoWeightOf, unloadPassengers, usedCargoCapacity
} from "./UnitTransportSystem.js";
import { WAVE_MODES, WAVE_PHASES, WaveLandingSystem } from "./WaveLandingSystem.js";

/** What the first craft brings for a dump, at most half of what the base at home has of each. */
export const FIRST_GOODS = Object.freeze({ diesel: 12, food: 6, steel: 6 });
/** What the craft keep ready at a dump that they supply, and what they leave at home. */
export const KEEP_AT_DUMP = Object.freeze({
    diesel: { keep: 30, leaveAtLeast: 15 }, food: { keep: 12, leaveAtLeast: 10 }, steel: { keep: 12, leaveAtLeast: 20 }
});
/** A unit gets in from this near, in tiles from the middle of the craft. */
const BOARD_TILES = 4.5;
const AT_BERTH_TILES = 1.5;
/** Near enough for a craft that another one keeps from its berth. */
const BESIDE_BERTH_TILES = 5;
const STANDOFF_TILES = 9;
/** Who isn't there by then stays at home, in ms. */
const WAIT_MS = 120000;
/** A craft that hasn't got to the beach by then keeps its passengers. */
const LANDING_MS = 180000;
const RAMP_MS = 400;
const HIT_MS = 10000;
const DUMP_TILES = 20;
/** An armed enemy this near to where a supply craft unloads keeps it off, in tiles. */
const FIRE_TILES = 9;

const isAlive = (entity) => Boolean(entity && !entity.destroyed && !entity.getComponent(HealthComponent)?.isDead);
const farFrom = (entity, place) => {
    const at = entity.getComponent(TransformComponent);
    return Math.hypot(at.x - place.x, at.y - place.y);
};

/** The player has told it something else since the plan or the route took it over. */
export function hasOwnOrders(entity) {
    return Boolean(entity.getComponent(CommandComponent)?.currentCommand || entity.getComponent(UnitComponent)?.parked);
}

/** It does what the plan says from now on. */
export function takeOver(entity) {
    entity.getComponent(CommandComponent)?.clearCommands();
    entity.getComponent(MovementComponent)?.stop();
    const unit = entity.getComponent(UnitComponent);
    if (unit?.parked) unit.parked = false;
    entity.driveOrder = null;
}

/**
 * From now on these craft carry goods from the nearest base to a depot across the water, and keep a little of each
 * ready there. Returns the route, or why there is none.
 */
export function startSeaRoute({ world, match, tileMap, nav, side, craftIds, depotId, home = null, beach = null }) {
    const craft = craftIds.map((id) => world.getEntityById(id)).filter((ship) => isAlive(ship) && sideOf(ship) === side);
    const depot = world.getEntityById(depotId);
    if (craft.length === 0) return { ok: false, reason: "no_craft" };
    if (!isAlive(depot) || sideOf(depot) !== side || !baseOfDepot(match, side, depotId)) return { ok: false, reason: "no_depot" };
    const movement = craft[0].getComponent(MovementComponent);
    const waters = watersOf(nav, movement, craft[0].getComponent(TransformComponent), tileMap.tileSize);
    const there = depot.getComponent(TransformComponent);
    const to = beach ?? berthsFor(tileMap, nav, { movement, waters, x: there.x, y: there.y, count: 1 })[0];
    const theirs = baseOfDepot(match, side, depotId);
    let from = null;
    for (const base of match.bases[side]) {
        if (base === theirs || base.depots.every(({ buildingType }) => buildingType === "supply-dump")) continue;
        for (const { id, x, y } of base.depots) {
            const at = home ?? berthsNearest(tileMap, nav, { movement, waters, x, y });
            if (!at) continue;
            const far = Math.hypot(at.x - x, at.y - y);
            if (!from || far < from.far) from = { id, far, x: at.x, y: at.y };
        }
    }
    if (!to || !from) return { ok: false, reason: "no_way" };
    match.seaRoutes ??= [];
    for (const other of match.seaRoutes) other.craftIds = other.craftIds.filter((id) => !craftIds.includes(id));
    const route = createSeaRoute({
        side, fromId: from.id, toId: depotId, fromPos: from, toPos: to, craftIds: craft.map(({ id }) => id)
    });
    match.seaRoutes = match.seaRoutes.filter(({ id, side: owner, craftIds: left }) => !(owner === side && (id === route.id || left.length === 0)));
    match.seaRoutes.push(route);
    for (const [goods, { keep, leaveAtLeast }] of Object.entries(KEEP_AT_DUMP)) {
        setLineMaterialTarget(match, side, { kind: "sea", from: from.id, to: depotId }, goods, { to: "b", keep, leaveAtLeast });
    }
    for (const ship of craft) takeOver(ship);
    return { ok: true, route };
}

/** The water nearest to a base may lie further off than a beach does from a click. */
function berthsNearest(tileMap, nav, { movement, waters, x, y }) {
    const width = berthWidth(movement);
    const { tileSize } = tileMap;
    const tile = nav.layer(movement.movementClass, width).nearestFit(Math.round(x / tileSize), Math.round(y / tileSize), waters);
    if (tile < 0) return null;
    return { x: (tile % tileMap.width + width / 2) * tileSize, y: (Math.floor(tile / tileMap.width) + width / 2) * tileSize };
}

export class MatchLandingSystem extends WaveLandingSystem {
    constructor(world, { tileMap, makeBuilding = null, onNews = null, ...options }) {
        super(world, options);
        Object.assign(this, { tileMap, makeBuilding, onNews, led: new Set() });
        world.waveLandingSystem = this;
    }

    hasActiveState() {
        return Boolean(this.match?.waveLandings?.length);
    }

    hash() {
        return JSON.stringify(this.match.waveLandings);
    }

    /** The map has grown to the north or west. */
    shiftPosition(shift) {
        for (const op of this.match?.waveLandings ?? []) {
            for (const place of ["beach", "currentBeach", "backupBeach", "homeShore", "inlandRally"]) op[place] = shift.point(op[place]);
            Object.assign(op, { berthsAt: null, standoff: null, inland: null });
        }
    }

    /** The landing that these craft carry out now, if there is one. */
    landingOf(craftIds) {
        return this.operations.find((op) => op.phase !== WAVE_PHASES.COMPLETE && op.phase !== WAVE_PHASES.CANCELLED
            && op.craftIds.some((id) => craftIds.includes(id))) ?? null;
    }

    /** The player called it off: everybody stops where they are and waits for orders. */
    cancelOperation(opId) {
        const answer = super.cancelOperation(opId);
        const op = this.operations.find(({ id }) => id === opId);
        if (answer.ok && op.endedAtMs === undefined) this.end(op);
        return answer;
    }

    get nav() {
        return this.getNav();
    }

    tell(op, kind, more = {}) {
        this.onNews?.({ op, kind, ...more });
    }

    update(deltaTime) {
        if (!this.match?.waveLandings?.length || !this.nav) {
            if (this.led.size > 0) this.led = leadThem("landing", this.led, []);
            return;
        }
        for (const op of this.operations) {
            if (op.phase === WAVE_PHASES.COMPLETE || op.phase === WAVE_PHASES.CANCELLED) continue;
            if (!op.hasBegun) this.begin(op);
            this.release(op);
            this.lookForFire(op);
        }
        const before = new Map(this.operations.map((op) => [op, op.phase]));
        super.update(deltaTime);
        for (const [op, phase] of before) {
            if (op.phase !== phase && (op.phase === WAVE_PHASES.COMPLETE || op.phase === WAVE_PHASES.CANCELLED)) this.end(op);
        }
        this.leadOn();
        // What is over stays for a minute, for the card, and then goes
        const now = this.world.simTimeMs;
        this.match.waveLandings = this.match.waveLandings.filter(({ endedAtMs }) => endedAtMs === undefined || now - endedAtMs < 60000);
    }

    /** Craft, warships and whoever walks to the water keep to the plan and chase nobody. */
    leadOn() {
        const ids = this.operations.filter(({ endedAtMs }) => endedAtMs === undefined)
            .flatMap(({ craftIds, escortIds, seats }) => [...craftIds, ...escortIds, ...Object.keys(seats ?? {}).map(Number)]);
        this.led = leadThem("landing", this.led, ids.map((id) => this.world.getEntityById(id)).filter((entity) => isAlive(entity) && entity.active));
    }

    begin(op) {
        op.hasBegun = true;
        op.seats = {};
        op.leftIds = [];
        op.goods = null;
        op.goodsCraftId = null;
        op.dumpId = null;
        op.landedCount = 0;
        for (const other of this.operations) {
            if (other === op || other.side !== op.side) continue;
            other.craftIds = other.craftIds.filter((id) => !op.craftIds.includes(id));
        }
        for (const route of this.match.seaRoutes ?? []) route.craftIds = route.craftIds.filter((id) => !op.craftIds.includes(id));
        for (const id of [...op.craftIds, ...op.escortIds, ...op.unitIds]) {
            const entity = this.world.getEntityById(id);
            if (isAlive(entity) && entity.active) takeOver(entity);
        }
        const first = this.world.getEntityById(op.craftIds[0])?.getComponent(TransformComponent);
        if (!op.homeShore && first) op.homeShore = { x: first.x, y: first.y };
    }

    /** Whoever the player gives an order of its own is out of the plan. */
    release(op) {
        const keep = (id) => {
            const entity = this.world.getEntityById(id);
            return !isAlive(entity) || !entity.active || !hasOwnOrders(entity);
        };
        const craft = op.craftIds.filter(keep);
        if (craft.length < op.craftIds.length) {
            op.craftIds = craft;
            for (const [unitId, craftId] of Object.entries(op.seats)) if (!craft.includes(craftId)) delete op.seats[unitId];
            op.berthsAt = null;
        }
        op.escortIds = op.escortIds.filter(keep);
        for (const wave of op.waves) {
            if (!wave.isAir) wave.unitIds = wave.unitIds.filter((id) => keep(id) || op.inlandDisembarkedIds.includes(id));
        }
    }

    lookForFire(op) {
        let health = 0;
        for (const id of op.craftIds) health += this.world.getEntityById(id)?.getComponent(HealthComponent)?.currentHealth ?? 0;
        if (op.seenHealth !== undefined && health < op.seenHealth) op.hitAtMs = this.world.simTimeMs;
        op.seenHealth = health;
        op.underFire = op.hitAtMs !== undefined && this.world.simTimeMs - op.hitAtMs < HIT_MS;
    }

    /** From where to where this one goes: an army that is fetched home goes the other way. */
    endsOf(op) {
        return op.mode === WAVE_MODES.EVACUATE ? { from: op.currentBeach, to: op.homeShore } : { from: op.homeShore, to: op.currentBeach };
    }

    /** Where each craft lies on both shores. Looked up again when a craft is gone or the beach is another one. */
    berthsOf(op, craft) {
        const { from, to } = this.endsOf(op);
        const key = `${craft.map(({ id }) => id).join()}:${to.x},${to.y}`;
        if (op.berthsAt?.key === key) return op.berthsAt;
        const movement = craft[0].getComponent(MovementComponent);
        const waters = watersOf(this.nav, movement, craft[0].getComponent(TransformComponent), this.tileSize);
        const along = (place) => {
            const berths = berthsFor(this.tileMap, this.nav, { movement, waters, ...place, count: craft.length });
            return Object.fromEntries(craft.map(({ id }, i) => [id, berths.length > 0 ? berths[i % berths.length] : null]));
        };
        op.berthsAt = { key, from: along(from), to: along(to) };
        return op.berthsAt;
    }

    sail(ship, { x, y }) {
        driveTo(ship, ship.getComponent(MovementComponent), x, y, this.world.simTimeMs);
    }

    /** At its berth, or as near as the others let it. */
    isAt(ship, berth) {
        const far = farFrom(ship, berth) / this.tileSize;
        return far <= AT_BERTH_TILES || (far <= BESIDE_BERTH_TILES && !ship.getComponent(MovementComponent).isMoving);
    }

    isLoaded(op, craft) {
        return craft.getComponent(TransportComponent).passengerIds.length > 0 || op.goodsCraftId === craft.id;
    }

    stepBoarding(op, craft) {
        while (op.waves[op.activeWaveIndex]?.unitIds.length === 0) {
            op.waves[op.activeWaveIndex].status = "complete";
            op.activeWaveIndex++;
            op.calledAtMs = null;
        }
        const wave = op.waves[op.activeWaveIndex];
        if (!wave || wave.isAir) {
            super.stepBoarding(op, craft);
            return;
        }
        const { from } = this.berthsOf(op, craft);
        if (craft.some(({ id }) => !from[id] || !op.berthsAt.to[id])) {
            op.heldReason = "no_way";
            this.setPhase(op, WAVE_PHASES.CANCELLED);
            return;
        }
        const now = this.world.simTimeMs;
        if (!op.calledAtMs) {
            this.giveSeats(op, wave, craft);
            op.calledAtMs = now;
        }
        wave.status = "boarding";

        for (const ship of craft) this.sail(ship, from[ship.id]);
        let isWaiting = false;
        for (const [id, craftId] of Object.entries(op.seats)) {
            const unit = this.world.getEntityById(Number(id));
            const ship = this.world.getEntityById(craftId);
            if (!isAlive(unit) || !wave.unitIds.includes(unit.id)) {
                delete op.seats[id];
                continue;
            }
            if (!unit.active) continue; // it is in
            isWaiting = true;
            const berth = from[craftId];
            if (this.isAt(ship, berth) && farFrom(unit, ship.getComponent(TransformComponent)) <= BOARD_TILES * this.tileSize) {
                boardPassenger(this.world, ship, unit, { unitDefs: this.unitDefs });
                continue;
            }
            driveTo(unit, unit.getComponent(MovementComponent), berth.land.x, berth.land.y, now);
        }
        const isLate = now - op.calledAtMs > WAIT_MS;
        if (isWaiting && !isLate) return;
        if (isLate) {
            for (const id of Object.keys(op.seats)) {
                const unit = this.world.getEntityById(Number(id));
                if (!unit?.active) continue;
                op.leftIds.push(unit.id);
                unit.getComponent(MovementComponent).stop();
            }
        }
        op.calledAtMs = null;
        op.seats = {};
        if (!craft.some((ship) => ship.getComponent(TransportComponent).passengerIds.length > 0)) {
            wave.status = "complete";
            op.activeWaveIndex++;
            return;
        }
        if (op.supplies && !op.goods && op.mode === WAVE_MODES.LAND) this.loadGoods(op, craft);
        this.setPhase(op, WAVE_PHASES.GATHERING);
    }

    /** Who goes in which craft. Who finds no room waits for the next trip, who fits in none stays at home. */
    giveSeats(op, wave, craft) {
        op.seats = {};
        op.pendingReturnUnitIds = [];
        const room = new Map(craft.map((ship) => {
            const transport = ship.getComponent(TransportComponent);
            return [ship, transport.capacity - usedCargoCapacity(this.world, transport, this.unitDefs)];
        }));
        for (const id of wave.unitIds) {
            const unit = this.world.getEntityById(id);
            if (!isAlive(unit) || !unit.active) continue;
            const weight = cargoWeightOf(unit, this.unitDefs);
            const ship = craft.find((each) => room.get(each) >= weight && canCarryUnit(each, unit, this.unitDefs, this.world));
            if (ship) {
                op.seats[id] = ship.id;
                room.set(ship, room.get(ship) - weight);
            } else if (craft.some((each) => weight <= each.getComponent(TransportComponent).capacity
                && Object.values(op.seats).includes(each.id))) op.pendingReturnUnitIds.push(id);
            else op.leftIds.push(id);
        }
    }

    loadGoods(op, craft) {
        op.goods = {};
        const { from } = this.endsOf(op);
        const base = baseAt(this.match, op.side, from.x, from.y);
        if (!base) return;
        for (const [goods, most] of Object.entries(FIRST_GOODS)) {
            const amount = Math.min(most, Math.floor((base.goods[goods] ?? 0) / 2));
            if (amount > 0 && atBase(this.match, op.side, base, (stock) => spendFactionResources(stock, op.side, { [goods]: amount }))) op.goods[goods] = amount;
        }
        if (Object.keys(op.goods).length === 0) {
            this.tell(op, "no_goods");
            return;
        }
        op.goodsCraftId = craft.find((ship) => this.isLoaded(op, ship)).id;
    }

    stepGathering(op) {
        op.sailedAtMs = this.world.simTimeMs;
        this.tell(op, "sailed");
        this.setPhase(op, WAVE_PHASES.SAILING);
    }

    /** Warships stand off the beach, and while they shell it the craft wait behind them. */
    standoffOf(op, berth) {
        const { to } = this.endsOf(op);
        const key = `${to.x},${to.y}`;
        if (op.standoff?.key === key) return op.standoff;
        const movement = this.world.getEntityById(op.craftIds[0]).getComponent(MovementComponent);
        const width = berthWidth(movement);
        const layer = this.nav.layer(movement.movementClass, width);
        const waters = watersOf(this.nav, movement, berth, this.tileSize);
        const length = Math.hypot(berth.x - berth.land.x, berth.y - berth.land.y) || 1;
        const out = (tiles) => {
            const x = berth.x + (berth.x - berth.land.x) / length * tiles * this.tileSize;
            const y = berth.y + (berth.y - berth.land.y) / length * tiles * this.tileSize;
            const tile = layer.nearestFit(Math.round(x / this.tileSize - width / 2), Math.round(y / this.tileSize - width / 2), waters);
            return tile < 0 ? berth : { x: (tile % this.tileMap.width + width / 2) * this.tileSize, y: (Math.floor(tile / this.tileMap.width) + width / 2) * this.tileSize };
        };
        op.standoff = { key, craft: out(STANDOFF_TILES + 6), ships: out(STANDOFF_TILES - 3) };
        return op.standoff;
    }

    stepSailing(op, craft) {
        const loaded = craft.filter((ship) => this.isLoaded(op, ship));
        if (loaded.length === 0) {
            this.setPhase(op, WAVE_PHASES.LANDING);
            return;
        }
        const { to } = this.berthsOf(op, craft);
        const warships = op.escortIds.map((id) => this.world.getEntityById(id)).filter((ship) => isAlive(ship) && ship.active);
        const firstBerth = to[loaded[0].id];
        if (warships.length > 0) {
            const { ships, craft: waitAt } = this.standoffOf(op, firstBerth);
            warships.forEach((ship, i) => {
                // In a row along the coast, 4 tiles apart
                const side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 4 * this.tileSize;
                const length = Math.hypot(ships.x - firstBerth.x, ships.y - firstBerth.y) || 1;
                this.sail(ship, { x: ships.x - (ships.y - firstBerth.y) / length * side, y: ships.y + (ships.x - firstBerth.x) / length * side });
            });
            if (op.mode === WAVE_MODES.LAND && op.bombardElapsedSeconds < op.bombardSeconds) {
                for (const ship of loaded) this.sail(ship, waitAt);
                const near = (ship, place) => farFrom(ship, place) <= 7 * this.tileSize;
                if (near(loaded[0], waitAt) && near(warships[0], ships)) this.setPhase(op, WAVE_PHASES.BOMBARDING);
                return;
            }
        }
        for (const ship of loaded) this.sail(ship, to[ship.id]);
        if (!loaded.some((ship) => this.isAt(ship, to[ship.id]))) return;
        op.landingAtMs = this.world.simTimeMs;
        this.setPhase(op, WAVE_PHASES.LANDING);
    }

    /** The warships fire at what they see by themselves. Nothing is left to shoot at, or time is up: on to the beach. */
    stepBombarding(op, craft, deltaTime) {
        op.bombardElapsedSeconds += deltaTime;
        if (op.bombardElapsedSeconds >= op.bombardSeconds) this.setPhase(op, WAVE_PHASES.SAILING);
    }

    stepLanding(op, craft) {
        const now = this.world.simTimeMs;
        const { from, to } = this.berthsOf(op, craft);
        op.landingAtMs ??= now;
        let isBusy = false;
        op.heldReason = null;
        for (const ship of craft) {
            if (!this.isLoaded(op, ship)) {
                this.sail(ship, from[ship.id]);
                continue;
            }
            isBusy = true;
            const berth = to[ship.id];
            if (!this.isAt(ship, berth)) {
                this.sail(ship, berth);
                continue;
            }
            if (now < (op.rampAtMs ?? 0)) continue;
            op.rampAtMs = now + RAMP_MS;
            if (!this.letOut(op, ship, berth)) op.heldReason = "beach_full";
            if (ship.getComponent(TransportComponent).passengerIds.length === 0 && op.goodsCraftId === ship.id) this.bringGoods(op, berth);
        }
        if (isBusy && now - op.landingAtMs < LANDING_MS) return;

        op.landingAtMs = null;
        const wave = op.waves[op.activeWaveIndex];
        if (isBusy) {
            this.tell(op, "cannot_land");
            this.setPhase(op, WAVE_PHASES.COMPLETE);
            return;
        }
        if (op.pendingReturnUnitIds.length > 0 && wave) {
            wave.unitIds = [...op.pendingReturnUnitIds];
            op.pendingReturnUnitIds = [];
        } else {
            if (wave) wave.status = "complete";
            op.activeWaveIndex++;
        }
        this.setPhase(op, op.activeWaveIndex < op.waves.length ? WAVE_PHASES.BOARDING : WAVE_PHASES.COMPLETE);
    }

    /** One drives or walks off the ramp, and on inland to make room. False while the beach is full. */
    letOut(op, ship, berth) {
        if (ship.getComponent(TransportComponent).passengerIds.length === 0) return true;
        const { to } = this.endsOf(op);
        const key = `${to.x},${to.y}`;
        if (op.inland?.key !== key) op.inland = { key, ...inlandPlace(this.tileMap, this.nav, berth.land) };
        const { unloadedIds } = unloadPassengers(this.world, ship, {
            targetX: berth.land.x, targetY: berth.land.y, nav: this.nav, tileSize: this.tileSize, most: 1,
            onUnload: ({ passenger }) => {
                op.inlandDisembarkedIds.push(passenger.id);
                const nth = op.landedCount++;
                const x = op.inland.x + (nth % 5 - 2) * 2 * this.tileSize;
                const y = op.inland.y + (Math.floor(nth / 5) % 5 - 2) * 2 * this.tileSize;
                passenger.getComponent(CommandComponent)?.issueCommand("move", { x, y });
                passenger.getComponent(MovementComponent)?.setTarget(x, y);
            }
        });
        return unloadedIds.length > 0;
    }

    /** The first goods: a dump of their own, or into the one that stands here already. */
    bringGoods(op, { land }) {
        op.goodsCraftId = null;
        const near = [...this.world.entities].find((entity) => entity.active && entity.hasComponent(SupplyDumpComponent)
            && sideOf(entity) === op.side && farFrom(entity, land) < DUMP_TILES * this.tileSize);
        if (near) {
            op.dumpId = near.id;
            deliverToBase(this.match, op.side, baseOfDepot(this.match, op.side, near.id), op.goods);
            return;
        }
        const place = this.placeForDump(op, land);
        const made = place && deploySupplyDump({
            world: this.world, match: this.match, tileMap: this.tileMap, faction: op.side, ...place, cargo: op.goods, makeBuilding: this.makeBuilding
        });
        if (!made?.ok) {
            this.tell(op, "no_room_for_dump");
            return;
        }
        op.dumpId = made.entity.id;
        this.tell(op, "dump", { dump: made.entity });
    }

    placeForDump(op, land) {
        const ts = this.tileSize;
        const inland = { x: (land.x + (op.inland?.x ?? land.x)) / 2, y: (land.y + (op.inland?.y ?? land.y)) / 2 };
        const cx = Math.floor(inland.x / ts);
        const cy = Math.floor(inland.y / ts);
        let best = null;
        for (let ty = cy - 8; ty <= cy + 8; ty++) {
            for (let tx = cx - 8; tx <= cx + 8; tx++) {
                const far = (tx - cx) ** 2 + (ty - cy) ** 2;
                if (best && far >= best.far) continue;
                if (!this.isFreeForDump(tx, ty)) continue;
                best = { far, x: (tx + 0.5) * ts, y: (ty + 0.5) * ts };
            }
        }
        return best && canDeploySupplyDump({ world: this.world, tileMap: this.tileMap, faction: op.side, x: best.x, y: best.y }).ok ? { x: best.x, y: best.y } : null;
    }

    isFreeForDump(tx, ty) {
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (!this.tileMap.inBounds(tx + dx, ty + dy) || this.tileMap.getBuildingAt(tx + dx, ty + dy) !== 0) return false;
                if (![TERRAIN.GROUND, TERRAIN.EARTH, TERRAIN.SHORE].includes(this.tileMap.getTerrain(tx + dx, ty + dy))) return false;
            }
        }
        return true;
    }

    /** Losses sent it home, with everybody who is still on board. */
    stepReturning(op, craft) {
        const { from } = this.berthsOf(op, craft);
        for (const ship of craft) this.sail(ship, from[ship.id]);
        this.setPhase(op, op.abortedTurnBack ? WAVE_PHASES.COMPLETE : WAVE_PHASES.BOARDING);
    }

    end(op) {
        op.endedAtMs = this.world.simTimeMs;
        const craft = op.craftIds.map((id) => this.world.getEntityById(id)).filter(isAlive);
        if (op.phase === WAVE_PHASES.CANCELLED) {
            for (const entity of [...craft, ...Object.keys(op.seats ?? {}).map((id) => this.world.getEntityById(Number(id)))]) {
                if (isAlive(entity) && entity.active) entity.getComponent(MovementComponent)?.stop();
            }
            if (op.goodsCraftId !== null && op.goodsCraftId !== undefined) this.bringBack(op);
            this.tell(op, "cancelled");
            return;
        }
        if (op.goodsCraftId !== null) this.bringBack(op);
        this.tell(op, op.abortedTurnBack ? "turned_back" : "landed");
        const isDumpThere = op.dumpId !== null && isAlive(this.world.getEntityById(op.dumpId));
        if (!op.keepSupplied || !isDumpThere || craft.length === 0 || op.abortedTurnBack) return;
        const { from, to } = op.berthsAt;
        startSeaRoute({
            world: this.world, match: this.match, tileMap: this.tileMap, nav: this.nav, side: op.side,
            craftIds: craft.filter((ship) => ship.getComponent(TransportComponent).passengerIds.length === 0).map(({ id }) => id),
            depotId: op.dumpId, home: from[craft[0].id], beach: to[craft[0].id]
        });
    }

    /** Goods that never got ashore count for the nearest base again, unless their craft went down. */
    bringBack(op) {
        const ship = this.world.getEntityById(op.goodsCraftId);
        op.goodsCraftId = null;
        if (!isAlive(ship)) return;
        const { x, y } = ship.getComponent(TransformComponent);
        const base = baseAt(this.match, op.side, x, y);
        if (base) deliverToBase(this.match, op.side, base, op.goods);
    }
}

/** How SeaRouteSystem takes goods from a base and hands them over, and whether somebody fires at who unloads. */
export function seaRouteStores(world, match, tileSize) {
    const stock = (id, side) => baseOfDepot(match, side, id);
    return {
        getStocks: (id, side) => stock(id, side)?.goods ?? {},
        removeStock: (id, side, goods, amount) => atBase(match, side, stock(id, side), (view) => spendFactionResources(view, side, { [goods]: amount })),
        addStock: (id, side, goods, amount, ship = null) => {
            const at = ship?.getComponent(TransformComponent);
            const base = at ? baseAt(match, side, at.x, at.y) : stock(id, side);
            if (base) deliverToBase(match, side, base, { [goods]: amount });
        },
        isDestinationAlive: (id, { side }) => {
            const depot = world.getEntityById(id);
            return isAlive(depot) && sideOf(depot) === side;
        },
        isUnderFire: ({ toPos, toId }) => {
            const depot = world.getEntityById(toId);
            return isAlive(depot) && world.getEntitiesWith(CombatComponent, TransformComponent).some((entity) => (
                farFrom(entity, toPos) <= FIRE_TILES * tileSize && isAlive(entity) && areEnemies(entity, depot)
            ));
        }
    };
}

/** What a depot across the water has in store. */
export function storedAt(match, depot) {
    const building = depot.getComponent(BuildingComponent);
    const base = baseOfDepot(match, building.playerId ?? building.faction, depot.id);
    return base ? { goods: base.goods, total: baseStoredTotal(base) } : { goods: {}, total: 0 };
}

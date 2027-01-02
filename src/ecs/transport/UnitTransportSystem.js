/**
 * Unit transports: load, carry, unload, and lose cargo when destroyed (U09).
 *
 * Pure deterministic simulation module (no DOM, PIXI, or wall-clock dependencies).
 * Works with both ground APCs and naval landing craft (NV02/NV08).
 */

import {
    AIComponent,
    CommandComponent,
    Component,
    HealthComponent,
    MovementComponent,
    SelectableComponent,
    SpriteComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { System } from "../System.js";
import { sideOf } from "../combat/targeting.js";
import { findFreeGround } from "../building/unitExit.js";
import { bodyRadius } from "../../pathfinding/Crowd.js";
import { DEFAULT_TILE_SIZE, TERRAIN } from "../../map/TileMap.js";
import { navClassOf } from "../../pathfinding/NavMap.js";

const BEACH_LAND_TERRAINS = new Set([TERRAIN.SHORE, TERRAIN.GROUND, TERRAIN.EARTH, TERRAIN.ROAD]);
export const DEFAULT_BEACH_LAND_RADIUS_TILES = 3;

export const DEFAULT_LOAD_RADIUS_TILES = 1.75;
export const DEFAULT_UNLOAD_RADIUS_TILES = 1.5;

function lookupUnitDef(unitDefs, id) {
    if (!unitDefs || !id) return null;
    if (unitDefs instanceof Map) return unitDefs.get(id) || null;
    return unitDefs[id] || null;
}

function unitClassOf(entity, unitDefs = null) {
    const unit = entity?.getComponent?.(UnitComponent);
    const def = lookupUnitDef(unitDefs, unit?.unitType);
    if (def?.class) return def.class;
    const movement = entity?.getComponent?.(MovementComponent);
    if (movement?.movementClass === "infantry") return "infantry";
    if (movement?.movementClass === "air") return "air";
    return "vehicle";
}

/**
 * Cargo space units consumed inside a transport (NV05):
 * infantry = 1, light vehicle = 2, heavy vehicle = 3, builder/MCV = 6.
 */
export function cargoWeightOf(entity, unitDefs = null) {
    const unit = entity?.getComponent?.(UnitComponent);
    const def = lookupUnitDef(unitDefs, unit?.unitType);
    const cls = unitClassOf(entity, unitDefs);
    if (cls === "infantry") return 1;
    const unitId = String(unit?.unitType || "");
    const isBuilder = Boolean(def?.deploysTo)
        || (Array.isArray(def?.capabilities) && def.capabilities.includes("builder"))
        || /builder|mcv/i.test(unitId);
    if (isBuilder) return 6;
    const move = entity?.getComponent?.(MovementComponent);
    const isHeavy = (Array.isArray(def?.capabilities) && def.capabilities.includes("heavy"))
        || (Number(move?.navWidth ?? def?.navWidth) || 1) >= 2
        || def?.armour === "heavy";
    if (isHeavy) return 3;
    return 2;
}

/** Total cargo slots currently occupied inside `transportComp`. */
export function usedCargoCapacity(world, transportComp, unitDefs = null) {
    if (!transportComp) return 0;
    if (!world) return transportComp.passengerIds.length;
    let total = 0;
    for (const id of transportComp.passengerIds) {
        const passenger = world.getEntityById?.(id);
        total += passenger ? cargoWeightOf(passenger, unitDefs) : 1;
    }
    return total;
}

/**
 * Find a free land/shore tile within `maxRadiusTiles` of `(originX, originY)`
 * where a disembarking unit fits without overlapping others (NV05).
 */
export function findBeachLandSpot({
    tileMap,
    nav = null,
    movement = null,
    originX,
    originY,
    taken = [],
    maxRadiusTiles = DEFAULT_BEACH_LAND_RADIUS_TILES
} = {}) {
    if (!tileMap) return null;
    const tileSize = tileMap.tileSize || DEFAULT_TILE_SIZE;
    const size = Math.max(1, Math.ceil(movement?.navWidth || 1));
    const layer = nav && movement ? nav.layer(navClassOf(movement), size) : null;
    const radius = movement ? bodyRadius(movement, tileSize) : tileSize * 0.4;
    const cx = Math.round(originX / tileSize - size / 2);
    const cy = Math.round(originY / tileSize - size / 2);
    let best = null;
    let bestDistSq = Infinity;

    for (let dy = -maxRadiusTiles; dy <= maxRadiusTiles; dy++) {
        for (let dx = -maxRadiusTiles; dx <= maxRadiusTiles; dx++) {
            const ax = cx + dx;
            const ay = cy + dy;
            if (!tileMap.inBounds(ax, ay)) continue;
            let allLand = true;
            for (let sy = 0; sy < size && allLand; sy++) {
                for (let sx = 0; sx < size; sx++) {
                    if (!tileMap.inBounds(ax + sx, ay + sy)
                        || !BEACH_LAND_TERRAINS.has(tileMap.getTerrain(ax + sx, ay + sy))
                        || tileMap.getBuildingAt(ax + sx, ay + sy) !== 0) {
                        allLand = false;
                        break;
                    }
                }
            }
            if (!allLand) continue;
            if (layer && !layer.fits(ax, ay)) continue;
            const spot = { x: (ax + size / 2) * tileSize, y: (ay + size / 2) * tileSize };
            const distSq = (spot.x - originX) * (spot.x - originX) + (spot.y - originY) * (spot.y - originY);
            if (distSq >= bestDistSq) continue;
            if (taken.some((o) => (o.x - spot.x) * (o.x - spot.x) + (o.y - spot.y) * (o.y - spot.y) < (o.r + radius) * (o.r + radius))) {
                continue;
            }
            bestDistSq = distSq;
            best = spot;
        }
    }
    return best;
}

/** Cargo space of the heaviest vehicle that each kind of hook takes (cargoWeightOf). */
export const SLING_LOADS = Object.freeze({ light: 2, any: Infinity });

/** Whether a transport takes this unit on its hook and not inside. */
export function isSlungLoad(transportComp, unit, unitDefs = null) {
    return Boolean(transportComp?.sling && unit) && unitClassOf(unit, unitDefs) === "vehicle";
}

function distanceBetween(a, b) {
    if (!a || !b) return Infinity;
    return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Pure data component for units that carry embarked passengers.
 * All fields are plain JSON values so SaveLoad.js serializes them verbatim.
 */
export class TransportComponent extends Component {
    constructor({
        capacity = 5,
        allowedClasses = ["infantry"],
        loadRadiusTiles = DEFAULT_LOAD_RADIUS_TILES,
        unloadRadiusTiles = DEFAULT_UNLOAD_RADIUS_TILES,
        sling = null
    } = {}) {
        super();
        this.capacity = Math.max(1, Math.trunc(Number(capacity) || 1));
        this.allowedClasses = Array.isArray(allowedClasses) && allowedClasses.length > 0
            ? [...allowedClasses]
            : ["infantry"];
        this.loadRadiusTiles = Number(loadRadiusTiles) > 0 ? Number(loadRadiusTiles) : DEFAULT_LOAD_RADIUS_TILES;
        this.unloadRadiusTiles = Number(unloadRadiusTiles) > 0 ? Number(unloadRadiusTiles) : DEFAULT_UNLOAD_RADIUS_TILES;
        this.sling = Object.hasOwn(SLING_LOADS, sling) ? sling : null; // what it lifts on a hook, one at a time (U23)
        this.passengerIds = [];
        this.unloadTarget = null;
        this.lift = null; // what a helicopter is doing to fetch or unload (see air/AirLiftSystem.js)
        this.landed = null; // a helicopter that stays on the ground until the next order (U83, see air/AirLiftSystem.js)
        this.idleMs = 0; // how long it has hovered without anything to do
        this.errand = null; // what a helicopter does for its pad by itself (U38, see air/PadWorkSystem.js)
        this.crates = null; // { type: amount } on board, which belong to no base until it lands at one
        // Soldiers that get out by themselves (U48, see CarrierDismountSystem.js)
        this.letOut = "auto"; // or "stay", as the player chose
        this.sortie = null; // what it is doing about an enemy now
        this.nextSortieMs = 0; // not before this does it let anybody out again
        this.lateIds = []; // its soldiers that follow on foot and get in at the next stop
        this.seenHealth = null;
        this.hitMs = null; // when it was last hurt
        this.stoodAt = null; // { x, y, ms }: where it is and since when
    }

    hasRoom() {
        return this.passengerIds.length < this.capacity;
    }

    isFull() {
        return this.passengerIds.length >= this.capacity;
    }

    shiftPosition(shift) {
        if (this.unloadTarget) {
            this.unloadTarget = shift.point(this.unloadTarget);
        }
        if (this.lift) this.lift = shift.point(this.lift);
        if (this.landed) this.landed = shift.point(this.landed);
        if (this.errand) {
            const { via, goal } = this.errand;
            this.errand = { ...shift.point(this.errand), via: via.map((stop) => shift.point(stop)), ...(goal ? { goal: shift.point(goal) } : {}) };
        }
        if (this.sortie) {
            this.sortie.threat = shift.point(this.sortie.threat);
            this.sortie.goal = shift.point(this.sortie.goal);
        }
    }
}

/**
 * Return true if `passenger` may currently board `transport`.
 */
export function canCarryUnit(transport, passenger, unitDefs = null, world = null) {
    if (!transport || !passenger || transport === passenger) return false;
    if (!transport.active || transport.destroyed || !passenger.active || passenger.destroyed) return false;

    const transportComp = transport.getComponent?.(TransportComponent);
    if (!transportComp || !transportComp.hasRoom()) return false;

    const transportHealth = transport.getComponent?.(HealthComponent);
    if (transportHealth?.isDead) return false;

    const passengerUnit = passenger.getComponent?.(UnitComponent);
    if (!passengerUnit || passengerUnit.embarkedInId !== null && passengerUnit.embarkedInId !== undefined) return false;
    if (transportComp.passengerIds.includes(passenger.id)) return false;

    const passengerHealth = passenger.getComponent?.(HealthComponent);
    if (passengerHealth?.isDead) return false;

    // Ships never board other transports.
    if (passenger.getComponent?.(MovementComponent)?.movementClass?.startsWith("naval")) return false;

    const tSide = sideOf(transport);
    const pSide = sideOf(passenger);
    if (tSide && pSide && tSide !== pSide) return false;

    // One vehicle on the hook, or soldiers inside
    if (isSlungLoad(transportComp, passenger, unitDefs)) {
        return transportComp.passengerIds.length === 0 && cargoWeightOf(passenger, unitDefs) <= SLING_LOADS[transportComp.sling];
    }
    if (transportComp.sling && world && transportComp.passengerIds.some((id) => isSlungLoad(transportComp, world.getEntityById?.(id), unitDefs))) return false;

    const cls = unitClassOf(passenger, unitDefs);
    if (!transportComp.allowedClasses.includes(cls)) return false;

    const used = world ? usedCargoCapacity(world, transportComp, unitDefs) : transportComp.passengerIds.length;
    if (used + cargoWeightOf(passenger, unitDefs) > transportComp.capacity) return false;

    return true;
}

/**
 * Embark `passenger` into `transport`.
 */
export function boardPassenger(world, transport, passenger, { unitDefs = null } = {}) {
    if (!canCarryUnit(transport, passenger, unitDefs, world)) {
        return { ok: false, reason: "cannot_board" };
    }
    const transportComp = transport.getComponent(TransportComponent);
    const tPos = transport.getComponent(TransformComponent);
    const pPos = passenger.getComponent(TransformComponent);
    const pUnit = passenger.getComponent(UnitComponent);
    const pMove = passenger.getComponent(MovementComponent);
    const pCmd = passenger.getComponent(CommandComponent);
    const pSel = passenger.getComponent(SelectableComponent);
    const pSprite = passenger.getComponent(SpriteComponent);

    if (pMove) pMove.stop();
    if (pCmd) pCmd.clearCommands();
    if (pSel) pSel.deselect();
    if (pSprite) pSprite.visible = false;

    if (tPos && pPos) {
        pPos.x = tPos.x;
        pPos.y = tPos.y;
        pPos.storePrevious();
    }

    pUnit.embarkedInId = transport.id;
    passenger.active = false;
    world.refreshEntity?.(passenger);
    transportComp.passengerIds.push(passenger.id);
    return { ok: true, passengerId: passenger.id, transportId: transport.id };
}

/** Put a passenger on the ground at `spot`. Whoever calls this takes it off the list of passengers. */
export function setDown(world, passenger, spot) {
    const pos = passenger.getComponent(TransformComponent);
    pos.x = spot.x;
    pos.y = spot.y;
    pos.storePrevious();
    passenger.getComponent(UnitComponent).embarkedInId = null;
    passenger.active = true;
    world.refreshEntity?.(passenger);
    const sprite = passenger.getComponent(SpriteComponent);
    if (sprite) sprite.visible = true;
    passenger.getComponent(MovementComponent)?.stop();
    passenger.getComponent(AIComponent)?.setPost(spot); // or it would walk back to where it got in
}

/** Everybody that stands near enough to be in the way of who gets out. */
export function bodiesAround(world, transport, tileSize = DEFAULT_TILE_SIZE) {
    const taken = [];
    for (const ent of world.entities) {
        if (!ent || !ent.active || ent.destroyed || ent.id === transport.id) continue;
        const move = ent.getComponent?.(MovementComponent);
        const pos = ent.getComponent?.(TransformComponent);
        const health = ent.getComponent?.(HealthComponent);
        if (!move || !pos || health?.isDead) continue;
        taken.push({ x: pos.x, y: pos.y, r: bodyRadius(move, tileSize) });
    }
    return taken;
}

/**
 * Unload all embarked passengers onto free ground near `(targetX, targetY)`.
 */
export function unloadPassengers(world, transport, {
    targetX = null,
    targetY = null,
    nav = null,
    tileSize = DEFAULT_TILE_SIZE,
    onUnload = null,
    most = Infinity
} = {}) {
    const transportComp = transport?.getComponent?.(TransportComponent);
    const tPos = transport?.getComponent?.(TransformComponent);
    if (!world || !transportComp || !tPos) {
        return { ok: false, unloadedIds: [], remainingIds: [], reason: "invalid_transport" };
    }

    const originX = Number.isFinite(targetX) ? targetX : tPos.x;
    const originY = Number.isFinite(targetY) ? targetY : tPos.y;
    const taken = bodiesAround(world, transport, tileSize);

    const unloadedIds = [];
    const remainingIds = [];
    const ids = [...transportComp.passengerIds];

    for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        const passenger = world.getEntityById(id);
        if (!passenger || passenger.destroyed) continue;
        if (unloadedIds.length >= most) {
            remainingIds.push(id);
            continue;
        }
        const pUnit = passenger.getComponent?.(UnitComponent);
        const pHealth = passenger.getComponent?.(HealthComponent);
        const pPos = passenger.getComponent?.(TransformComponent);
        const pMove = passenger.getComponent?.(MovementComponent);

        if (!pUnit || pHealth?.isDead || !pPos) continue;

        let spot = null;
        const isNavalTransport = transport.getComponent?.(MovementComponent)?.movementClass === "naval";
        if (isNavalTransport && nav?.map) {
            spot = findBeachLandSpot({
                tileMap: nav.map,
                nav,
                movement: pMove,
                originX,
                originY,
                taken
            });
        } else if (nav && pMove) {
            spot = findFreeGround({ nav, movement: pMove, x: originX, y: originY, taken });
        } else {
            const angle = (Math.PI * 2 * i) / Math.max(1, ids.length);
            const dist = Math.max(tileSize * 0.75, 24);
            spot = {
                x: originX + Math.cos(angle) * dist,
                y: originY + Math.sin(angle) * dist
            };
        }

        if (!spot) {
            remainingIds.push(id);
            continue;
        }

        setDown(world, passenger, spot);
        if (pMove) taken.push({ x: spot.x, y: spot.y, r: bodyRadius(pMove, tileSize) });
        unloadedIds.push(id);
        onUnload?.({ transport, passenger, x: spot.x, y: spot.y });
    }

    transportComp.passengerIds = remainingIds;
    if (remainingIds.length === 0) {
        transportComp.unloadTarget = null;
    }

    const isNavalTransport = transport.getComponent?.(MovementComponent)?.movementClass === "naval";
    if (unloadedIds.length === 0 && remainingIds.length > 0 && isNavalTransport) {
        return { ok: false, unloadedIds, remainingIds, reason: "beach_full" };
    }

    return { ok: unloadedIds.length > 0, unloadedIds, remainingIds };
}

/**
 * Destroy all embarked passengers when their transport is killed.
 */
export function killPassengers(world, transport) {
    const transportComp = transport?.getComponent?.(TransportComponent);
    if (!world || !transportComp || transportComp.passengerIds.length === 0) {
        return { killedIds: [] };
    }

    const killedIds = [];
    for (const id of transportComp.passengerIds) {
        const passenger = world.getEntityById(id);
        if (!passenger || passenger.destroyed) continue;
        const pUnit = passenger.getComponent?.(UnitComponent);
        const pHealth = passenger.getComponent?.(HealthComponent);
        const pSprite = passenger.getComponent?.(SpriteComponent);
        killedIds.push(...killPassengers(world, passenger).killedIds); // a carrier on a hook has its own
        if (pHealth) {
            pHealth.currentHealth = 0;
            pHealth.isDead = true;
        }
        if (pUnit) {
            pUnit.deathHandled = true;
            pUnit.embarkedInId = null;
        }
        if (pSprite) pSprite.visible = false;
        passenger.active = false;
        world.refreshEntity?.(passenger);
        killedIds.push(id);
    }

    transportComp.passengerIds = [];
    transportComp.unloadTarget = null;
    return { killedIds };
}

/** It doesn't get in. Who wanted to on its way in a retreat (U62) goes on to where it was sent, the others stay. */
export function giveUpBoarding(unit) {
    const orders = unit.getComponent(CommandComponent);
    const { x, y, untilMs } = orders?.commandTarget ?? {};
    if (untilMs === undefined) {
        orders?.clearCommands();
        unit.getComponent(MovementComponent)?.stop();
        return;
    }
    orders.issueCommand("move", { x, y });
    unit.getComponent(MovementComponent).setTarget(x, y);
}

/**
 * ECS system that manages boarding approaches, passenger syncing,
 * destination unloads, and cargo loss on transport death.
 */
export class UnitTransportSystem extends System {
    constructor(world, {
        unitDefs = null,
        getNav = null,
        tileSize = DEFAULT_TILE_SIZE,
        timedBoarding = false,
        onBoard = null,
        onUnload = null
    } = {}) {
        super(world);
        this.requiredComponents = [TransportComponent, TransformComponent];
        // Run after CombatSystem (3) / ProjectileSystem (3.5) and before UnitDeathSystem (3.6).
        this.priority = 3.55;
        this.unitDefs = unitDefs;
        this.getNav = typeof getNav === "function" ? getNav : null;
        this.tileSize = tileSize;
        this.timedBoarding = Boolean(timedBoarding);
        this._boardTimers = new Map();
        this.onBoard = typeof onBoard === "function" ? onBoard : null;
        this.onUnload = typeof onUnload === "function" ? onUnload : null;
    }

    getBoardingSpeedMultiplier(transport) {
        return this.world?.pierSystem?.getBoardingSpeedMultiplier?.(this.world, transport) ?? 1;
    }

    handleTransportDeath(entity) {
        if (!this.world || !entity) return { killedIds: [] };
        return killPassengers(this.world, entity);
    }

    /** Whoever is on board is where the transport is, also in a carrier that hangs on a hook. */
    takeAlong({ passengerIds }, { x, y }) {
        for (const id of passengerIds) {
            const passenger = this.world.getEntityById(id);
            const pos = passenger?.getComponent?.(TransformComponent);
            if (!pos) continue;
            pos.x = x;
            pos.y = y;
            pos.storePrevious();
            const inside = passenger.getComponent(TransportComponent);
            if (inside) this.takeAlong(inside, pos);
        }
    }

    update(deltaTime = 0) {
        if (this.destroyed || !this.world) return;
        const nav = this.getNav ? this.getNav() : null;
        const transports = [...this.entities].sort((a, b) => a.id - b.id);
        const waitingByTransport = new Map();

        // Collect units currently ordered to board a transport in deterministic id order.
        const units = [...this.world.entities]
            .filter((e) => e && e.active && !e.destroyed)
            .sort((a, b) => a.id - b.id);
        for (const unit of units) {
            const cmd = unit.getComponent?.(CommandComponent);
            if (cmd?.currentCommand !== "load_transport") continue;
            const targetId = cmd.commandTarget?.targetId;
            if (!Number.isInteger(targetId)) continue;
            if (!waitingByTransport.has(targetId)) waitingByTransport.set(targetId, []);
            waitingByTransport.get(targetId).push(unit);
        }

        // Wounded ones get in first
        const healthShare = (unit) => {
            const health = unit.getComponent(HealthComponent);
            return health ? health.currentHealth / health.maxHealth : 1;
        };
        for (const units of waitingByTransport.values()) units.sort((a, b) => healthShare(a) - healthShare(b) || a.id - b.id);

        for (const transport of transports) {
            if (!transport || transport.destroyed) continue;
            const transportComp = transport.getComponent(TransportComponent);
            const tPos = transport.getComponent(TransformComponent);
            const tHealth = transport.getComponent(HealthComponent);
            if (!transportComp || !tPos) continue;

            if (tHealth?.isDead) {
                this.world.carrierDismountSystem?.carrierLost(transport);
                killPassengers(this.world, transport);
                for (const unit of waitingByTransport.get(transport.id) || []) {
                    if (unit.getComponent(CommandComponent)?.currentCommand !== "load_transport") continue; // went on with its order
                    giveUpBoarding(unit);
                }
                continue;
            }

            this.takeAlong(transportComp, tPos);
            if (this.world.airLiftSystem?.handles(transport)) continue; // it lands first

            // Process units moving to board this transport.
            const waiters = waitingByTransport.get(transport.id) || [];
            const loadRadiusPx = transportComp.loadRadiusTiles * this.tileSize;
            for (const waiter of waiters) {
                if (!transportComp.hasRoom()) {
                    giveUpBoarding(waiter);
                    continue;
                }
                const wPos = waiter.getComponent(TransformComponent);
                if (!wPos) continue;
                const dist = distanceBetween(wPos, tPos);
                if (dist <= loadRadiusPx) {
                    if (this.timedBoarding && this.world?.pierSystem) {
                        const dt = Math.max(0, Number(deltaTime) || 0);
                        const duration = this.world.pierSystem.boardDurationFor(this.world, transport);
                        const key = `${transport.id}:${waiter.id}`;
                        const next = (this._boardTimers.get(key) || 0) + dt;
                        if (next + 1e-9 < duration) {
                            this._boardTimers.set(key, next);
                            continue;
                        }
                        this._boardTimers.delete(key);
                    }
                    const res = boardPassenger(this.world, transport, waiter, { unitDefs: this.unitDefs });
                    if (res.ok) {
                        this.onBoard?.({ transport, passenger: waiter });
                    } else {
                        giveUpBoarding(waiter);
                    }
                    continue;
                }
                const wMove = waiter.getComponent(MovementComponent);
                if (wMove && (wMove.targetX === null || Math.hypot(wMove.targetX - tPos.x, wMove.targetY - tPos.y) > this.tileSize * 0.5)) {
                    wMove.setTarget(tPos.x, tPos.y);
                }
            }

            // Process queued unload destination once the transport arrives.
            if (transportComp.unloadTarget && transportComp.passengerIds.length > 0) {
                const tMove = transport.getComponent(MovementComponent);
                const distToUnload = distanceBetween(tPos, transportComp.unloadTarget);
                const unloadRadiusPx = transportComp.unloadRadiusTiles * this.tileSize;
                const arrived = distToUnload <= unloadRadiusPx
                    || (!tMove?.isMoving && distToUnload <= unloadRadiusPx * 2);
                if (arrived) {
                    unloadPassengers(this.world, transport, {
                        targetX: transportComp.unloadTarget.x,
                        targetY: transportComp.unloadTarget.y,
                        nav,
                        tileSize: this.tileSize,
                        onUnload: this.onUnload
                    });
                }
            } else if (transportComp.unloadTarget && transportComp.passengerIds.length === 0) {
                transportComp.unloadTarget = null;
            }
        }
    }
}

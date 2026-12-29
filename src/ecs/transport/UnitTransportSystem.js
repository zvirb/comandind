/**
 * Unit transports: load, carry, unload, and lose cargo when destroyed (U09).
 *
 * Pure deterministic simulation module (no DOM, PIXI, or wall-clock dependencies).
 * Works with both ground APCs and naval landing craft (NV02/NV08).
 */

import {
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
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";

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
        unloadRadiusTiles = DEFAULT_UNLOAD_RADIUS_TILES
    } = {}) {
        super();
        this.capacity = Math.max(1, Math.trunc(Number(capacity) || 1));
        this.allowedClasses = Array.isArray(allowedClasses) && allowedClasses.length > 0
            ? [...allowedClasses]
            : ["infantry"];
        this.loadRadiusTiles = Number(loadRadiusTiles) > 0 ? Number(loadRadiusTiles) : DEFAULT_LOAD_RADIUS_TILES;
        this.unloadRadiusTiles = Number(unloadRadiusTiles) > 0 ? Number(unloadRadiusTiles) : DEFAULT_UNLOAD_RADIUS_TILES;
        this.passengerIds = [];
        this.unloadTarget = null;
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
    }
}

/**
 * Return true if `passenger` may currently board `transport`.
 */
export function canCarryUnit(transport, passenger, unitDefs = null) {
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

    const tSide = sideOf(transport);
    const pSide = sideOf(passenger);
    if (tSide && pSide && tSide !== pSide) return false;

    const cls = unitClassOf(passenger, unitDefs);
    if (!transportComp.allowedClasses.includes(cls)) return false;

    return true;
}

/**
 * Embark `passenger` into `transport`.
 */
export function boardPassenger(world, transport, passenger, { unitDefs = null } = {}) {
    if (!canCarryUnit(transport, passenger, unitDefs)) {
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

/**
 * Unload all embarked passengers onto free ground near `(targetX, targetY)`.
 */
export function unloadPassengers(world, transport, {
    targetX = null,
    targetY = null,
    nav = null,
    tileSize = DEFAULT_TILE_SIZE,
    onUnload = null
} = {}) {
    const transportComp = transport?.getComponent?.(TransportComponent);
    const tPos = transport?.getComponent?.(TransformComponent);
    if (!world || !transportComp || !tPos) {
        return { ok: false, unloadedIds: [], remainingIds: [], reason: "invalid_transport" };
    }

    const originX = Number.isFinite(targetX) ? targetX : tPos.x;
    const originY = Number.isFinite(targetY) ? targetY : tPos.y;
    const taken = [];
    for (const ent of world.entities) {
        if (!ent || !ent.active || ent.destroyed || ent.id === transport.id) continue;
        const move = ent.getComponent?.(MovementComponent);
        const pos = ent.getComponent?.(TransformComponent);
        const health = ent.getComponent?.(HealthComponent);
        if (!move || !pos || health?.isDead) continue;
        taken.push({ x: pos.x, y: pos.y, r: bodyRadius(move, tileSize) });
    }

    const unloadedIds = [];
    const remainingIds = [];
    const ids = [...transportComp.passengerIds];

    for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        const passenger = world.getEntityById(id);
        if (!passenger || passenger.destroyed) continue;
        const pUnit = passenger.getComponent?.(UnitComponent);
        const pHealth = passenger.getComponent?.(HealthComponent);
        const pPos = passenger.getComponent?.(TransformComponent);
        const pMove = passenger.getComponent?.(MovementComponent);
        const pSprite = passenger.getComponent?.(SpriteComponent);

        if (!pUnit || pHealth?.isDead || !pPos) continue;

        let spot = null;
        if (nav && pMove) {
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

        pPos.x = spot.x;
        pPos.y = spot.y;
        pPos.storePrevious();
        pUnit.embarkedInId = null;
        passenger.active = true;
        world.refreshEntity?.(passenger);
        if (pSprite) pSprite.visible = true;
        if (pMove) {
            pMove.stop();
            taken.push({ x: spot.x, y: spot.y, r: bodyRadius(pMove, tileSize) });
        }
        unloadedIds.push(id);
        onUnload?.({ transport, passenger, x: spot.x, y: spot.y });
    }

    transportComp.passengerIds = remainingIds;
    if (remainingIds.length === 0) {
        transportComp.unloadTarget = null;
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

/**
 * ECS system that manages boarding approaches, passenger syncing,
 * destination unloads, and cargo loss on transport death.
 */
export class UnitTransportSystem extends System {
    constructor(world, {
        unitDefs = null,
        getNav = null,
        tileSize = DEFAULT_TILE_SIZE,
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
        this.onBoard = typeof onBoard === "function" ? onBoard : null;
        this.onUnload = typeof onUnload === "function" ? onUnload : null;
    }

    handleTransportDeath(entity) {
        if (!this.world || !entity) return { killedIds: [] };
        return killPassengers(this.world, entity);
    }

    update() {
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

        for (const transport of transports) {
            if (!transport || transport.destroyed) continue;
            const transportComp = transport.getComponent(TransportComponent);
            const tPos = transport.getComponent(TransformComponent);
            const tHealth = transport.getComponent(HealthComponent);
            if (!transportComp || !tPos) continue;

            if (tHealth?.isDead) {
                killPassengers(this.world, transport);
                for (const unit of waitingByTransport.get(transport.id) || []) {
                    unit.getComponent(CommandComponent)?.clearCommands();
                    unit.getComponent(MovementComponent)?.stop();
                }
                continue;
            }

            // Keep embarked passengers positioned at the transport.
            for (const id of transportComp.passengerIds) {
                const passenger = this.world.getEntityById(id);
                const pPos = passenger?.getComponent?.(TransformComponent);
                if (pPos) {
                    pPos.x = tPos.x;
                    pPos.y = tPos.y;
                    pPos.storePrevious();
                }
            }

            // Process units moving to board this transport.
            const waiters = waitingByTransport.get(transport.id) || [];
            const loadRadiusPx = transportComp.loadRadiusTiles * this.tileSize;
            for (const waiter of waiters) {
                if (!transportComp.hasRoom()) {
                    waiter.getComponent(CommandComponent)?.clearCommands();
                    waiter.getComponent(MovementComponent)?.stop();
                    continue;
                }
                const wPos = waiter.getComponent(TransformComponent);
                if (!wPos) continue;
                const dist = distanceBetween(wPos, tPos);
                if (dist <= loadRadiusPx) {
                    const res = boardPassenger(this.world, transport, waiter, { unitDefs: this.unitDefs });
                    if (res.ok) {
                        this.onBoard?.({ transport, passenger: waiter });
                    } else {
                        waiter.getComponent(CommandComponent)?.clearCommands();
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

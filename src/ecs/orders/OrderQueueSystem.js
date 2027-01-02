/**
 * Orders lined up with Shift, one after the other (U05, Q43).
 *
 * They wait in `CommandComponent.commandQueue` as `{ command, target }`, where
 * target is the payload of the order without the units. When a unit is done with
 * one, the next is carried out like an order the player gives at that moment.
 *
 * Deterministic: no DOM, PIXI, wall-clock timers or Math.random().
 */

import { AIComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { COMMAND_TYPES, executeCommand } from "../../core/CommandSystem.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { sideOf } from "../combat/targeting.js";
import { isUnitPanicking } from "../emotion/panic.js";
import { hasPower } from "../supply/fuel.js";
import { isStepping } from "../teams/teamSteps.js";

/** A unit goes on to the next place this near to the one before, so that it doesn't stop at each. */
const PASSING_TILES = 1.25;
/** These have no end: an order with Shift comes at once. */
const ENDLESS = new Set(["guard", "patrol", "harvest", "refuel", "convoy", "scout"]);

export class OrderQueueSystem extends System {
    constructor(world, { tileSize = DEFAULT_TILE_SIZE } = {}) {
        super(world);
        this.requiredComponents = [CommandComponent, MovementComponent, TransformComponent];
        this.priority = 2.9; // after units think, before PathfindingSystem plans their way
        this.tileSize = tileSize;
        this.context = null; // what CommandSystem carries orders out with; it puts it here every step
        world.orderQueueSystem = this;
    }

    /** Whether an order with Shift has to wait for what the unit does now. */
    isBusy(entity) {
        const orders = entity.getComponent(CommandComponent);
        if (!orders || !entity.hasComponent(MovementComponent)) return false;
        if (orders.commandQueue.length > 0) return true;
        if (entity.getComponent("TransportComponent")?.errand) return false; // what it does for its pad waits for the player (U38)
        const { currentCommand } = orders;
        if (!currentCommand || ENDLESS.has(currentCommand)) return false;
        return currentCommand !== COMMAND_TYPES.MOVE || !this.isThere(entity, orders);
    }

    /** The way of a move order is over: near its end, or stopped for good. */
    isThere(entity, { commandTarget }) {
        const movement = entity.getComponent(MovementComponent);
        if (!movement.isMoving) return hasPower(entity) && !isStepping(entity);
        if (!Number.isFinite(commandTarget?.x)) return false;
        const { x, y } = entity.getComponent(TransformComponent);
        return Math.hypot(commandTarget.x - x, commandTarget.y - y) <= PASSING_TILES * this.tileSize;
    }

    /**
     * Put an order behind the others of these units.
     *
     * @param {Map<number,{x:number,y:number}>} [places] - each unit's own place in a group
     */
    lineUp(entities, type, payload, places = null) {
        const order = Object.fromEntries(Object.entries(payload).filter(([key]) => key !== "entityIds" && key !== "queued"));
        for (const entity of entities) {
            entity.getComponent(CommandComponent).commandQueue.push({ command: type, target: { ...order, ...(order.places && { places: order.places.map((place) => ({ ...place })) }), ...places?.get(entity.id) } });
        }
    }

    update() {
        for (const entity of [...this.entities].sort((a, b) => a.id - b.id)) {
            const orders = entity.getComponent(CommandComponent);
            if (!entity.active || orders.commandQueue.length === 0 || !this.context) continue;
            if (entity.getComponent(HealthComponent)?.isDead || (entity.getComponent(UnitComponent)?.embarkedInId ?? null) !== null) continue;
            if (isUnitPanicking(entity, this.world.simTimeMs ?? 0)) continue;
            if (orders.currentCommand === COMMAND_TYPES.MOVE) {
                // A mobile mine unpacks where MobileMineSystem finds room for it
                if (orders.commandQueue[0].command === COMMAND_TYPES.DEPLOY || !this.isThere(entity, orders)) continue;
            } else if (orders.currentCommand) {
                continue;
            }
            this.startNext(entity, orders);
        }
    }

    startNext(entity, orders) {
        const [next, ...rest] = orders.commandQueue;
        orders.finishCommand();
        const { heading, ...order } = next.target ?? {};
        executeCommand({
            type: next.command, tick: this.world.tick ?? 0, playerId: sideOf(entity), seq: 0,
            payload: { ...order, entityIds: [entity.id], queued: false }
        }, { ...this.context, enforceOwnership: false });
        if (!entity.active) return; // it got in somewhere or unpacked
        orders.commandQueue = rest;
        if (Number.isFinite(heading)) entity.getComponent(MovementComponent).arrivalHeading = heading;
        // Without this it would guard the first place again while it thinks between two orders
        const ai = entity.getComponent(AIComponent);
        if (ai && rest.length > 0 && !orders.currentCommand) ai.setPost(entity.getComponent(TransformComponent));
    }

    destroy() {
        if (this.world?.orderQueueSystem === this) this.world.orderQueueSystem = null;
        super.destroy();
    }
}

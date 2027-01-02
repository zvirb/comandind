/** What convoys and scouting have in common (U50): who takes part, and since when somebody doesn't any more. */

import { AIComponent, BuildingComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { EmotionComponent } from "../emotion/EmotionComponent.js";

/** Orders that a system of their own carries out as long as they are on the unit. */
export const GROUP_COMMANDS = Object.freeze(["convoy", "scout"]);

export const isAlive = (entity) => Boolean(entity) && !entity.destroyed && !entity.getComponent(HealthComponent)?.isDead;

/** Whether the unit carries out such an order, or that of one group. */
export function isInGroupOrder(entity, command = null, groupId = null) {
    if (command === null && groupId === null && entity?.ledBy) return true; // a landing or a sea route (UI88)
    const orders = entity?.getComponent(CommandComponent);
    if (!orders || !GROUP_COMMANDS.includes(orders.currentCommand) || (command !== null && orders.currentCommand !== command)) return false;
    return groupId === null || orders.commandTarget?.groupId === groupId;
}

/**
 * A system says where these go, without an order on each: they shoot at what comes near and never turn aside for it.
 * Said again in every step, so nothing of it is saved. Returns who is led now, for the next step.
 */
export function leadThem(by, before, entities) {
    const now = new Set(entities);
    for (const entity of before) if (!now.has(entity) && entity.ledBy === by) entity.ledBy = null;
    for (const entity of now) entity.ledBy = by;
    return now;
}

/** Drives, walks or swims by itself. Aircraft, trains and mines that are unpacked stay out. */
export function drivesItself(entity) {
    const movement = entity?.getComponent(MovementComponent);
    return Boolean(movement) && isAlive(entity) && entity.active && entity.hasComponent(CommandComponent) && !entity.hasComponent(BuildingComponent)
        && movement.movementClass !== "air" && !entity.deployed && entity.getComponent(UnitComponent)?.canMove !== false
        && !["AircraftComponent", "TrainComponent", "TrainCarComponent"].some((name) => entity.hasComponent(name))
        && !entity.getComponent("MobileMineComponent")?.unpacked;
}

/** The order to guard another unit, as the player gives it. */
export function standGuard(guard, ward) {
    const ai = guard.getComponent(AIComponent);
    if (!ai) return;
    Object.assign(ai, { behaviorType: "guard", isOnOrders: false, patrolLegs: null, escortWay: null, escortLate: 0, escortContact: 0, escortTargetId: ward.id });
    const { x, y } = ward.getComponent(TransformComponent);
    ai.setPost({ x, y });
    guard.getComponent(CommandComponent).issueCommand("guard", { targetId: ward.id });
}

/** Whether somebody runs in panic who comes back to this group afterwards (`savedOrder`, emotion/panic.js). */
export function isAwaited(world, command, groupId) {
    return [...world.entities].some((entity) => {
        const order = entity.active ? entity.getComponent(EmotionComponent)?.savedOrder : null;
        return order?.type === command && order.payload?.groupId === groupId;
    });
}

/** Whether a unit fits on a place and can drive there. Without a PathfindingSystem every place on the map counts. */
export function reaches(world, map, entity, x, y) {
    const nav = world.pathfindingSystem?.nav;
    const { tileSize } = map;
    if (!nav) return map.inBounds(Math.floor(x / tileSize), Math.floor(y / tileSize));
    const { movementClass, navWidth } = entity.getComponent(MovementComponent);
    const layer = nav.layer(movementClass, navWidth);
    const here = entity.getComponent(TransformComponent);
    const anchor = (pixels) => Math.round(pixels / tileSize - navWidth / 2);
    const from = layer.nearestFit(anchor(here.x), anchor(here.y));
    const [tx, ty] = [anchor(x), anchor(y)];
    return from >= 0 && layer.fits(tx, ty) && layer.componentOf(ty * layer.mapWidth + tx) === layer.componentOf(from);
}

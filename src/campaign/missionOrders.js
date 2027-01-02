/**
 * Orders that a mission gives to units nobody commands: raiders, convoys and
 * people on the way to safety.
 *
 * They set the same things as a player's own order (`MOVE` and `ATTACK` in
 * CommandSystem), so that every system of the match carries them out.
 *
 * Pure deterministic module: no DOM or PixiJS imports.
 */

import { AIComponent, BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent } from "../ecs/Component.js";
import { areSidesEnemies, sideOf } from "../ecs/combat/targeting.js";

/** Raiders who get no further than `STALL_TILES` in `STALL_SECONDS` look for something to break. */
const STALL_SECONDS = 5;
const STALL_TILES = 1.5;
const BREAK_TILES = 4;
const GIVE_UP_TRIES = 4;

/** Send a unit to a place in world pixels: `"move"`, or `"attack"` to fight what it meets on the way. */
export function orderUnitTo(entity, kind, { x, y }, { queued = false } = {}) {
    const orders = entity?.getComponent?.(CommandComponent);
    const movement = entity?.getComponent?.(MovementComponent);
    if (!orders && !movement) return false;
    if (!queued || !orders?.currentCommand) movement?.setTarget?.(x, y);
    orders?.issueCommand(kind, { x, y }, queued);
    const ai = entity.getComponent(AIComponent);
    if (ai && kind === "attack") {
        ai.behaviorType = "attack";
        ai.isOnOrders = false;
        ai.escortTargetId = null;
        ai.patrolLegs = null;
        ai.setPost?.({ x, y });
    }
    return true;
}

/** Stop where it stands and forget the order. */
export function haltUnit(entity) {
    entity?.getComponent?.(MovementComponent)?.stop?.();
    entity?.getComponent?.(CommandComponent)?.clearCommands?.();
    const combat = entity?.getComponent?.(CombatComponent);
    if (combat) combat.target = null;
}

/**
 * Raiders that stand before a closed wall break a piece of it and then go on.
 * Nobody commands them, and no unit shoots at a wall by itself.
 *
 * @param {Map<number, {x: number, y: number, seconds: number}>} stalls where each raider last got on, kept between calls
 * @param {object[]} raiders
 * @param {object[]} entities everything alive
 */
export function breakThroughWalls(stalls, raiders, entities, { deltaSeconds, tileSize }) {
    const seen = new Set();
    for (const raider of raiders) {
        const orders = raider.getComponent(CommandComponent);
        const at = raider.getComponent(TransformComponent);
        const place = orders?.currentCommand === "attack" ? orders.commandTarget : null;
        if (!at || !place || place.targetId !== undefined) continue;
        seen.add(raider.id);
        const stall = stalls.get(raider.id);
        if (!stall || raider.getComponent(CombatComponent)?.target?.active
            || Math.hypot(at.x - stall.x, at.y - stall.y) > STALL_TILES * tileSize) {
            stalls.set(raider.id, { x: at.x, y: at.y, seconds: 0 });
            continue;
        }
        stall.seconds += deltaSeconds;
        if (stall.seconds < STALL_SECONDS) continue;
        stall.seconds = 0;
        const wall = nearestEnemyBuilding(raider, at, entities, BREAK_TILES * tileSize);
        if (!wall) {
            // Nothing to break: a place on the way that can't be reached is left out
            stall.tries = (stall.tries ?? 0) + 1;
            if (stall.tries >= GIVE_UP_TRIES && orders.commandQueue.length > 0) {
                orders.nextCommand();
                stall.tries = 0;
            }
            raider.getComponent(MovementComponent)?.setTarget(orders.commandTarget.x, orders.commandTarget.y);
            continue;
        }
        const later = [{ command: "attack", target: place }, ...orders.commandQueue];
        orders.issueCommand("attack", { targetId: wall.id });
        for (const { command, target } of later) orders.issueCommand(command, target, true);
        const combat = raider.getComponent(CombatComponent);
        if (combat) combat.target = wall;
    }
    for (const id of stalls.keys()) if (!seen.has(id)) stalls.delete(id);
}

function nearestEnemyBuilding(raider, at, entities, reach) {
    let nearest = null;
    let least = reach;
    for (const entity of entities) {
        if (!entity.getComponent(BuildingComponent) || !entity.getComponent(HealthComponent)) continue;
        if (!areSidesEnemies(sideOf(raider), sideOf(entity), raider.world)) continue;
        const place = entity.getComponent(TransformComponent);
        const away = place ? Math.hypot(place.x - at.x, place.y - at.y) : Infinity;
        if (away < least || (away === least && nearest && entity.id < nearest.id)) {
            nearest = entity;
            least = away;
        }
    }
    return nearest;
}

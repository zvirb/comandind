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
/** Raiders who come no nearer to their place for so long are shut out: they break the nearest building, however far. */
const SHUT_OUT_SECONDS = 45;
const SHUT_OUT_TILES = 60;
/** Where no way is left at all they don't look for one so long. */
const NO_WAY_SECONDS = 8;
const IDLE_SECONDS = 8;
/** A few rifles would nibble at concrete for minutes: whoever was sent to break a wall sets a charge after so long beside it. */
const CHARGE_SECONDS = 40;
const CHARGE_TILES = 9;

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
 * Nobody commands them, and no unit shoots at a wall by itself. Whoever is shot at leaves the
 * wall for a moment, so each comes back to the piece that it began with, until that has fallen.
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
        let stall = stalls.get(raider.id);
        if (stall?.wallId !== undefined) seen.add(raider.id); // a fright doesn't make it forget its wall
        const wall = stall?.wallId === undefined ? null : entities.find(({ id }) => id === stall.wallId);
        if (stall?.later && orders) {
            // Its own blast can frighten it out of its orders: it takes them up again
            stall.idleSeconds = orders.currentCommand ? 0 : stall.idleSeconds + deltaSeconds;
            if (stall.idleSeconds >= IDLE_SECONDS) {
                stall.idleSeconds = 0;
                stall.later.forEach(({ command, target }, i) => orders.issueCommand(command, { ...target }, i > 0));
                continue;
            }
        }
        if (!at || !place) continue;
        if (wall) {
            const { x, y } = wall.getComponent(TransformComponent);
            if (Math.hypot(x - at.x, y - at.y) <= CHARGE_TILES * tileSize) stall.wallSeconds += deltaSeconds;
            if (stall.wallSeconds >= CHARGE_SECONDS) wall.getComponent(HealthComponent).takeDamage(Infinity, "normal", sideOf(raider));
            else if (place.targetId === undefined) breakFirst(raider, orders, wall);
            continue;
        }
        if (place.targetId !== undefined) continue;
        if (stall?.wallId !== undefined) stall = undefined; // the wall is down
        seen.add(raider.id);
        const later = [{ command: "attack", target: { ...place } }, ...orders.commandQueue.map(({ command, target }) => ({ command, target: { ...target } }))];
        const remember = (building) => {
            if (!building.getComponent(BuildingComponent).isWall) return;
            stalls.set(raider.id, { wallId: building.id, wallSeconds: 0, idleSeconds: 0, later });
        };
        const isFighting = raider.getComponent(CombatComponent)?.target?.active;
        const away = Math.hypot(place.x - at.x, place.y - at.y);
        const isNearer = !stall || stall.goalX !== place.x || stall.goalY !== place.y || away < stall.away - tileSize;
        const shutOut = isNearer || isFighting ? 0 : stall.shutOut + deltaSeconds;
        const progress = { goalX: place.x, goalY: place.y, away: isNearer ? away : stall.away, shutOut };
        const isShutOff = Boolean(raider.world?.pathfindingSystem?.isShutOff?.(raider, place));
        progress.noWay = isShutOff && !isFighting ? (stall?.noWay ?? 0) + deltaSeconds : 0;
        if (shutOut >= SHUT_OUT_SECONDS || progress.noWay >= NO_WAY_SECONDS) {
            const building = nearestEnemyBuilding(raider, at, entities, SHUT_OUT_TILES * tileSize);
            stalls.delete(raider.id);
            if (building) {
                breakFirst(raider, orders, building);
                remember(building);
                continue;
            }
        }
        if (!stall || isFighting || Math.hypot(at.x - stall.x, at.y - stall.y) > STALL_TILES * tileSize) {
            stalls.set(raider.id, { x: at.x, y: at.y, seconds: 0, ...progress });
            continue;
        }
        Object.assign(stall, progress);
        stall.seconds += deltaSeconds;
        if (stall.seconds < STALL_SECONDS) continue;
        stall.seconds = 0;
        const obstacle = nearestEnemyBuilding(raider, at, entities, BREAK_TILES * tileSize);
        if (!obstacle) {
            // Nothing to break: a place on the way that can't be reached is left out
            stall.tries = (stall.tries ?? 0) + 1;
            if (stall.tries >= GIVE_UP_TRIES && orders.commandQueue.length > 0) {
                orders.nextCommand();
                stall.tries = 0;
            }
            raider.getComponent(MovementComponent)?.setTarget(orders.commandTarget.x, orders.commandTarget.y);
            continue;
        }
        breakFirst(raider, orders, obstacle);
        remember(obstacle);
    }
    for (const id of stalls.keys()) if (!seen.has(id)) stalls.delete(id);
}

/** Attack this building, and then go on with what was ordered before. */
function breakFirst(raider, orders, building) {
    const later = [{ command: "attack", target: orders.commandTarget }, ...orders.commandQueue];
    orders.issueCommand("attack", { targetId: building.id });
    for (const { command, target } of later) orders.issueCommand(command, target, true);
    const combat = raider.getComponent(CombatComponent);
    if (combat) combat.target = building;
}

export function nearestEnemyBuilding(raider, at, entities, reach) {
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

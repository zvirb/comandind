import { AIComponent, CombatComponent, CommandComponent, TransformComponent } from "../Component.js";
import { areSidesEnemies, hitOn, sideOf } from "./targeting.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";

/**
 * What a unit does by itself when the player hasn't told it whom to fight (U07).
 * An order always comes first: whoever is told to attack does so in every stance.
 *
 *              shoots at                       goes after                      afterwards
 * aggressive   whatever is in reach            enemies noticed further out,    stays there
 *                                              as far as they run
 * guard        whatever is in reach            enemies it can reach without    goes back to its post
 *                                              leaving its post too far
 * return_fire  nobody, until it or a friend    then like guard                 goes back to its post
 *              nearby is shot at
 * hold         whatever is in reach            nobody                          hasn't moved
 *
 * An enemy that gets out of sight is followed to where it was last seen, and one that shoots from out of sight is
 * looked for where the shot came from, as far as the stance goes after enemies.
 *
 * Hold ends with the next order, and the stance from before comes back. The others stay until they are changed.
 */
export const STANCES = Object.freeze(["aggressive", "guard", "return_fire", "hold"]);
export const DEFAULT_STANCE = "guard";

/** An aggressive unit notices enemies this many times further away than others. */
export const AGGRESSIVE_NOTICE = 1.5;
/** After a shot, those who only return fire keep shooting for this long. */
export const ALARM_MS = 10000;
/** Friends of the one who was hit are alarmed too, this far around, in tiles. */
export const ALARM_TILES = 6;

/** How far a guarding unit notices enemies, and how far it strays from its post, in tiles. */
const GUARD_ALERT_TILES = 8;
const GUARD_LEASH_TILES = 12;

/** What makes a unit fight by itself: its place, and how far it looks and goes from there. */
export function guardPost(x, y, tileSize = DEFAULT_TILE_SIZE) {
    const ai = new AIComponent("guard");
    ai.setPost({ x, y });
    ai.alertRadius = GUARD_ALERT_TILES * tileSize;
    ai.leashRadius = GUARD_LEASH_TILES * tileSize;
    return ai;
}

export function setStance(orders, stance) {
    if (stance === "hold" && orders.stance !== "hold") orders.stanceAfterHold = orders.stance;
    orders.stance = stance;
}

export function endHold(orders) {
    if (orders?.stance === "hold") orders.stance = orders.stanceAfterHold ?? DEFAULT_STANCE;
}

/** Whether it may pick targets by itself now. */
export function mayOpenFire(entity, combat, now) {
    const orders = entity.getComponent(CommandComponent);
    return orders?.stance !== "return_fire" || orders.currentCommand === "attack" || now < combat.alarmedUntil;
}

/** Remember where an enemy is, to look for it there when it can't be seen any more. */
export function markTrail(ai, enemy, now) {
    const { x, y } = enemy.getComponent(TransformComponent);
    Object.assign(ai, { trailId: enemy.id, trailX: x, trailY: y, trailUntil: now + ALARM_MS });
}

/** An enemy shot has hit `target`: it and its armed friends nearby know that there is a fight, and where the shot came from. */
export function raiseAlarm(world, target, attackerSide, attackerId, tileSize = DEFAULT_TILE_SIZE) {
    const side = sideOf(target);
    if (!world || !side || !attackerSide || !areSidesEnemies(side, attackerSide, world)) return;
    const now = Math.trunc(world.simTimeMs ?? 0);
    const attacker = world.getEntityById?.(attackerId);
    const { x, y } = target.getComponent(TransformComponent);
    const reach = ALARM_TILES * tileSize;
    for (const friend of world.entities) {
        const combat = friend.active ? friend.getComponent(CombatComponent) : null;
        if (!combat || sideOf(friend) !== side) continue;
        const at = friend.getComponent(TransformComponent);
        if (Math.hypot(at.x - x, at.y - y) > reach) continue;
        combat.alarmedUntil = now + ALARM_MS;
        const ai = friend.getComponent(AIComponent);
        if (ai && attacker?.active && hitOn(combat, attacker) > 0) markTrail(ai, attacker, now);
    }
}

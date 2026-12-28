import { CombatComponent, CommandComponent, TransformComponent } from "../Component.js";
import { areSidesEnemies, sideOf } from "./targeting.js";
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

/** An enemy shot has hit `target`: it and its armed friends nearby know that there is a fight. */
export function raiseAlarm(world, target, attackerSide, tileSize = DEFAULT_TILE_SIZE) {
    const side = sideOf(target);
    if (!world || !side || !attackerSide || !areSidesEnemies(side, attackerSide, world)) return;
    const until = Math.trunc(world.simTimeMs ?? 0) + ALARM_MS;
    const { x, y } = target.getComponent(TransformComponent);
    const reach = ALARM_TILES * tileSize;
    for (const friend of world.entities) {
        const combat = friend.active ? friend.getComponent(CombatComponent) : null;
        if (!combat || sideOf(friend) !== side) continue;
        const at = friend.getComponent(TransformComponent);
        if (Math.hypot(at.x - x, at.y - y) <= reach) combat.alarmedUntil = until;
    }
}

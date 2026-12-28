/**
 * Units on the ground where something is to be built (B34).
 *
 * Placing a building, unpacking a headquarters and the computer players all ask
 * here who stands on the site. The answer comes from where the units are at that
 * moment, by their full size; nobody keeps a list of it.
 *
 * Own and allied units drive off and the work waits for them. An enemy in sight,
 * or a unit that can't move, refuses the site. An enemy out of sight does not:
 * the player would learn that it is there.
 */

import { HealthComponent, MovementComponent, TransformComponent, UnitComponent, VelocityComponent } from "../Component.js";
import { areSidesEnemies, sideOf } from "../combat/targeting.js";
import { FuelComponent } from "../supply/fuel.js";
import { bodyRadius } from "../../pathfinding/Crowd.js";
import { findFreeGround } from "./unitExit.js";

/** Seconds the work waits for units to clear the ground before it is called off. */
export const SITE_CLEAR_TIME = 8;

/** Ground units other than `except` that stand on the tiles `{ tx, ty, width, height }`. `entities` may be any set that holds all units. */
export function unitsOnSite(entities, except, { tx, ty, width, height }, tileSize) {
    const [x0, y0] = [tx * tileSize, ty * tileSize];
    const [x1, y1] = [x0 + width * tileSize, y0 + height * tileSize];
    const found = [];
    for (const other of entities) {
        if (other === except || !other.active || other.destroyed) continue;
        const movement = other.getComponent(MovementComponent);
        const at = other.getComponent(TransformComponent);
        if (!movement || !at || movement.movementClass === "air" || other.getComponent(HealthComponent)?.isDead) continue;
        const dx = at.x - Math.max(x0, Math.min(x1, at.x));
        const dy = at.y - Math.max(y0, Math.min(y1, at.y));
        const radius = bodyRadius(movement, tileSize);
        if (dx * dx + dy * dy < radius * radius) found.push(other);
    }
    return found.sort((a, b) => a.id - b.id);
}

/** Can it drive off when told to? Not while unpacked or without fuel. */
export function canDriveOff(unit) {
    return Boolean(unit.getComponent(VelocityComponent)) && !unit.deployed
        && unit.getComponent(MovementComponent)?.speed > 0
        && unit.getComponent(UnitComponent)?.canMove !== false;
}

/** The units that rule a site out for `side`: enemies it can see, and its own and allied ones that can't move. */
export function unitsRefusingSite(units, side, { world, match = null }) {
    return units.filter((unit) => {
        if (!areSidesEnemies(side, sideOf(unit), match ?? world)) return !canDriveOff(unit);
        return typeof world.canSeeEntity !== "function" || world.canSeeEntity(side, unit);
    });
}

/** Who is in the way, in the words the player reads. */
export function inTheWayMessage(unit, side, { world, match = null, unitDefs = null }) {
    const { unitType } = unit.getComponent(UnitComponent) ?? {};
    const name = unitDefs?.get?.(unitType)?.name ?? "unit";
    const owner = sideOf(unit);
    if (areSidesEnemies(side, owner, match ?? world)) return `Enemy in the way: ${name}.`;
    const whose = owner === side ? "Your" : owner === null ? "The" : "Your ally's";
    if (unit.deployed) return `${whose} ${name} is unpacked here and can't move away.`;
    if (unit.getComponent(FuelComponent)?.stranded) return `${whose} ${name} has no fuel and can't move away.`;
    return canDriveOff(unit) ? `${whose} ${name} could not get out of the way.` : `${whose} ${name} is in the way and can't move.`;
}

/**
 * Send the units that stand still on a site to the nearest free ground beside it.
 * The site has to be reserved (TileMap.reserveSites), so that the ground on it no
 * longer counts as free; units on their way find a new route by themselves.
 */
export function sendOffSite(units, side, { world, match = null, pathfinding }) {
    if (!pathfinding?.nav) return;
    const { nav } = pathfinding;
    const { tileSize } = nav.map;
    const leaving = units.filter((unit) => canDriveOff(unit) && !unit.getComponent(MovementComponent).isMoving
        && !areSidesEnemies(side, sideOf(unit), match ?? world));
    if (leaving.length === 0) return;
    const taken = [];
    for (const other of pathfinding.entities) {
        const movement = other.getComponent(MovementComponent);
        if (!movement || !other.active || movement.movementClass === "air" || leaving.includes(other)) continue;
        // Whoever drives will be somewhere else by then
        const { x, y } = movement.isMoving && movement.targetX !== null
            ? { x: movement.targetX, y: movement.targetY } : other.getComponent(TransformComponent);
        taken.push({ x, y, r: bodyRadius(movement, tileSize) });
    }
    for (const unit of leaving) {
        const movement = unit.getComponent(MovementComponent);
        const { x, y } = unit.getComponent(TransformComponent);
        const spot = findFreeGround({ nav, movement, x, y, taken });
        if (!spot) continue;
        movement.setTarget(spot.x, spot.y);
        taken.push({ ...spot, r: bodyRadius(movement, tileSize) });
    }
}

/** Keep the ground of the waiting sites `key -> { tx, ty, width, height }` of one `owner` free: nobody plans a way across it. */
export function reserveSites(tileMap, pathfinding, owner, sites) {
    for (const { tx, ty, width, height } of tileMap.reserveSites(owner, sites)) {
        if (pathfinding?.nav) pathfinding.groundChanged({ x0: tx, y0: ty, x1: tx + width - 1, y1: ty + height - 1 });
    }
}

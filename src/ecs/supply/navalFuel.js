/**
 * What is different about the fuel of ships (NV18, NV22). SupplySystem does the
 * rest, the same way as for vehicles.
 *
 * - A ship fills up at a yard, a pier or a towed harbour: it can't drive to a refinery.
 * - An empty ship never stands still for good. It drifts at a tenth of its speed
 *   and can still shoot, so no fleet is lost to a missing barrel.
 * - A friendly ship with fuel that sails close beside it takes it in tow: both
 *   then sail at tow speed.
 *
 * Deterministic: no DOM, PIXI, wall-clock timers or Math.random().
 */

import { BuildingComponent, MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { sideOf } from "../combat/targeting.js";
import { FuelComponent } from "./fuel.js";

export const SHIP_REFUEL_BUILDINGS = Object.freeze(["naval-yard", "pier", "towed-harbour"]);
/** Share of its own speed at which an empty ship drifts. */
export const SHIP_DRIFT_SPEED_FACTOR = 0.1;
/** Share of the slower ship's speed at which a ship and its tug sail. */
export const TOW_SPEED_FACTOR = 0.6;
/** A tug is at most this far away, in tiles. */
export const TOW_TILES = 3;

export function isShip(entity) {
    return entity.hasComponent(UnitComponent) && entity.getComponent(MovementComponent)?.movementClass === "naval";
}

/** Whether `source` is a place that `ship` can sail to for fuel. Another ship that carries fuel counts too. */
export function canShipRefuelAt(source) {
    const building = source.getComponent(BuildingComponent);
    return building ? SHIP_REFUEL_BUILDINGS.includes(building.buildingType) : isShip(source);
}

/**
 * Set how fast each ship may go at the most: no limit with fuel, a crawl
 * without, and tow speed for an empty ship and the one that pulls it.
 *
 * @param {Array<[object, FuelComponent]>} ships - in order of id
 * @param {number} tileSize
 */
export function limitShipSpeeds(ships, tileSize) {
    for (const [ship] of ships) ship.getComponent(MovementComponent).fuelCap = null;
    const tugs = new Set();
    for (const [ship, fuel] of ships) {
        if (!fuel.drifting) continue;
        const movement = ship.getComponent(MovementComponent);
        movement.fuelCap = movement.speed * SHIP_DRIFT_SPEED_FACTOR;
        if (!movement.isMoving) continue;
        const { x, y } = ship.getComponent(TransformComponent);
        let tug = null;
        let nearest = TOW_TILES * tileSize;
        for (const [other, otherFuel] of ships) {
            if (otherFuel.drifting || tugs.has(other) || sideOf(other) !== sideOf(ship)) continue;
            if (!other.getComponent(MovementComponent).isMoving) continue;
            const at = other.getComponent(TransformComponent);
            const away = Math.hypot(at.x - x, at.y - y);
            if (away <= nearest && (tug === null || away < nearest)) {
                tug = other;
                nearest = away;
            }
        }
        if (!tug) continue;
        tugs.add(tug);
        const pulling = tug.getComponent(MovementComponent);
        movement.fuelCap = pulling.fuelCap = Math.min(movement.speed, pulling.speed) * TOW_SPEED_FACTOR;
    }
}

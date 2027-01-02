/**
 * The safety net for units inside a building (B34): whatever put them there, an
 * older save, a pylon or a wall, they are set down beside it.
 *
 * Unpacked units stay where they are. A dock, a repair pad's apron and a factory
 * exit lie outside the building, so nothing that works there is meant.
 */

import { HealthComponent, MovementComponent, TransformComponent } from "../Component.js";
import { bodyRadius } from "../../pathfinding/Crowd.js";
import { findFreeGround } from "./unitExit.js";

/** Vehicles that cut a corner may touch a wall by this many pixels. */
const TOUCHING = 6;

/** How many pixels the body of a unit reaches into a building; 0 outside, and in a gate that it may pass. */
export function depthInBuilding(tileMap, movement, { x, y }, nav = null) {
    const { tileSize } = tileMap;
    const radius = bodyRadius(movement, tileSize);
    const from = tileMap.worldToTile(x - radius, y - radius);
    const to = tileMap.worldToTile(x + radius, y + radius);
    let depth = 0;
    for (let ty = from.ty; ty <= to.ty; ty++) {
        for (let tx = from.tx; tx <= to.tx; tx++) {
            const building = tileMap.getBuildingAt(tx, ty);
            if (building === 0 || nav?.mayPass(movement, building)) continue;
            const dx = x - Math.max(tx * tileSize, Math.min((tx + 1) * tileSize, x));
            const dy = y - Math.max(ty * tileSize, Math.min((ty + 1) * tileSize, y));
            depth = Math.max(depth, radius - Math.sqrt(dx * dx + dy * dy));
        }
    }
    return depth;
}

/** Set every unit that is inside a building down on the nearest free ground it can drive away from. */
export function freeTrappedUnits(tileMap, pathfinding) {
    const trapped = [];
    for (const entity of pathfinding.entities) {
        const movement = entity.getComponent(MovementComponent);
        if (!movement || movement.movementClass === "air" || !entity.active || entity.deployed
            || entity.getComponent(HealthComponent)?.isDead) continue;
        if (depthInBuilding(tileMap, movement, entity.getComponent(TransformComponent), pathfinding.nav) > TOUCHING) trapped.push(entity);
    }
    if (trapped.length === 0) return;
    const taken = [];
    for (const other of pathfinding.entities) {
        const movement = other.getComponent(MovementComponent);
        if (!movement || !other.active || movement.movementClass === "air" || trapped.includes(other)) continue;
        const { x, y } = other.getComponent(TransformComponent);
        taken.push({ x, y, r: bodyRadius(movement, tileMap.tileSize) });
    }
    for (const entity of trapped.sort((a, b) => a.id - b.id)) {
        const movement = entity.getComponent(MovementComponent);
        const at = entity.getComponent(TransformComponent);
        const spot = findFreeGround({ nav: pathfinding.nav, movement, x: at.x, y: at.y, taken });
        if (!spot) continue;
        at.x = spot.x;
        at.y = spot.y;
        taken.push({ ...spot, r: bodyRadius(movement, tileMap.tileSize) });
        pathfinding.reroute(entity, null); // the rest of its way starts here now
    }
}

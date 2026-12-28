/**
 * Where a harvester or truck can really drive up to a drop-off building.
 *
 * The dock lies south of the building, but nothing stops a player from putting
 * a power plant there. The vehicle then comes to the first side that it fits
 * beside and has a way to, and the others wait in line behind it.
 */

import { BuildingComponent, MovementComponent, TransformComponent } from "../Component.js";
import { placesAround } from "../building/unitExit.js";
import { chooseDropoff, distanceToEdge, driveTo } from "./haulage.js";

/** The lane where others drive up to the dock and wait in line, in tiles from the dock's middle. */
const LANE_HALF_WIDTH = 3;
const LANE_LENGTH = 9;
/** A vehicle without work waits this far to the side of the dock, or anywhere this near the building that is off the lane. */
const WAIT_ASIDE = 6;
const WAIT_REACH = 6;

/** Ground the vehicle fits on and can drive to: `reaches(x, y)` takes pixels, `size` is its width in tiles. */
function groundOf(vehicle, nav) {
    const { movementClass, navWidth } = vehicle.getComponent(MovementComponent);
    const at = vehicle.getComponent(TransformComponent);
    const layer = nav.layer(movementClass, navWidth);
    const anchor = (pixels) => Math.round(pixels / nav.map.tileSize - navWidth / 2);
    const start = layer.nearestFit(anchor(at.x), anchor(at.y));
    const component = start < 0 ? -1 : layer.componentOf(start);
    return {
        size: navWidth,
        reaches: (x, y) => component >= 0 && layer.fits(anchor(x), anchor(y))
            && layer.componentOf(anchor(y) * layer.mapWidth + anchor(x)) === component
    };
}

/** Whether the vehicle can drive to a place, or right beside it when it doesn't fit there. */
export function canReach(vehicle, x, y, nav) {
    const { movementClass, navWidth } = vehicle.getComponent(MovementComponent);
    if (!nav || movementClass === "air") return true;
    const at = vehicle.getComponent(TransformComponent);
    const layer = nav.layer(movementClass, navWidth);
    const anchor = (pixels) => Math.round(pixels / nav.map.tileSize - navWidth / 2);
    const [from, to] = [[at.x, at.y], [x, y]].map((place) => layer.nearestFit(...place.map(anchor)));
    return from >= 0 && to >= 0 && layer.componentOf(from) === layer.componentOf(to);
}

/**
 * @param {object} geometry - of the building's RefineryDockQueue
 * @param {NavMap|null} nav - PathfindingSystem's map of the ground; without one the usual dock counts as open
 * @returns {{dockPoint: {x, y}, dir: {dx, dy}, getQueueSlotPoint: (slot: number) => {x, y}}|null} null when no side can be reached
 */
export function findDock(vehicle, building, geometry, nav) {
    const movement = vehicle.getComponent(MovementComponent);
    if (!nav || movement.movementClass === "air") return geometry;
    const { size, reaches } = groundOf(vehicle, nav);
    if (reaches(geometry.dockPoint.x, geometry.dockPoint.y)) return geometry;

    const { tileSize } = nav.map;
    const { x, y } = building.getComponent(TransformComponent);
    const { footprintWidth, footprintHeight } = building.getComponent(BuildingComponent);
    const width = Math.max(1, Math.round((footprintWidth || tileSize) / tileSize));
    const height = Math.max(1, Math.round((footprintHeight || tileSize) / tileSize));
    const footprint = { tx: Math.round(x / tileSize - width / 2), ty: Math.round(y / tileSize - height / 2), width, height };
    for (const { ax, ay, dx, dy } of placesAround(footprint, size)) {
        const dockPoint = { x: (ax + size / 2) * tileSize, y: (ay + size / 2) * tileSize };
        if (!reaches(dockPoint.x, dockPoint.y)) continue;
        return {
            dockPoint,
            dir: { dx, dy },
            getQueueSlotPoint: (slot) => ({
                x: dockPoint.x + dx * (slot + 1) * geometry.slotSpacingPx,
                y: dockPoint.y + dy * (slot + 1) * geometry.slotSpacingPx
            })
        };
    }
    return null;
}

/** An empty vehicle with nothing to fetch waits near the building, out of the way of those that unload. */
export function waitBesideDock(vehicle, component, building, dock, tileSize, now) {
    const movement = vehicle.getComponent(MovementComponent);
    const at = vehicle.getComponent(TransformComponent);
    const { dockPoint, dir } = dock;
    const x = (at.x - dockPoint.x) / tileSize;
    const y = (at.y - dockPoint.y) / tileSize;
    const out = x * dir.dx + y * dir.dy;
    const aside = x * dir.dy + y * dir.dx;
    const inLane = Math.abs(aside) < LANE_HALF_WIDTH && out > -LANE_HALF_WIDTH && out < LANE_LENGTH;
    if (!inLane && distanceToEdge(at, building) <= WAIT_REACH * tileSize) {
        movement.stop();
        return;
    }
    const shift = (aside < 0 ? -WAIT_ASIDE : WAIT_ASIDE) * tileSize;
    // Once on its way it keeps its side, however it has to drive round
    const spots = [shift, -shift].map((s) => ({ x: dockPoint.x + dir.dy * s, y: dockPoint.y + dir.dx * s }));
    const { x: goalX, y: goalY } = spots.find((spot) => movement.isMoving && movement.targetX === spot.x && movement.targetY === spot.y)
        ?? spots[0];
    driveTo(component, movement, goalX, goalY, now);
}

/** chooseDropoff() among the buildings the vehicle can drive up to, or among all of them while it can reach none. */
export function chooseReachableDropoff(candidates, at, dropoffTypes, isReachable, delayAt) {
    return chooseDropoff(candidates.filter(({ entity }) => isReachable(entity)), at, dropoffTypes, delayAt)
        ?? chooseDropoff(candidates, at, dropoffTypes, delayAt);
}

/**
 * Where a finished unit leaves its factory: just outside the building, on
 * ground as wide as the unit needs, with a way on from there.
 */

import { MovementComponent, TransformComponent } from "../Component.js";
import { bodyRadius } from "../../pathfinding/Crowd.js";
import { DIR_X, DIR_Y } from "../../pathfinding/NavMap.js";

/** A spot counts as open country once the unit can reach this many places from it; less is a pocket between walls. */
const WAY_OUT_PLACES = 400;

function hasWayOut(layer, x, y) {
    const { mapWidth } = layer;
    const seen = new Set([y * mapWidth + x]);
    const queue = [[x, y]];
    for (let head = 0; head < queue.length; head++) {
        const [tx, ty] = queue[head];
        for (let d = 0; d < 4; d++) {
            const [dx, dy] = [DIR_X[d], DIR_Y[d]];
            const tile = (ty + dy) * mapWidth + tx + dx;
            if (seen.has(tile) || !layer.canStep(tx, ty, d)) continue;
            if (seen.add(tile).size >= WAY_OUT_PLACES) return true;
            queue.push([tx + dx, ty + dy]);
        }
    }
    return false;
}

/**
 * @param {object} options
 * @param {NavMap} options.nav - PathfindingSystem's map of the ground
 * @param {{tx:number,ty:number,width:number,height:number}} options.building - its tiles
 * @param {MovementComponent} options.movement - of the unit that comes out
 * @param {Iterable} [options.entities] - units that may stand in the way
 * @returns {{x:number,y:number}|null} the unit's middle in pixels, or null while no side is open
 */
export function findUnitExit({ nav, building, movement, entities = [] }) {
    const { tileSize } = nav.map;
    const { movementClass } = movement;
    const { tx, ty, width, height } = building;
    if (movementClass === "air") return { x: (tx + width / 2) * tileSize, y: (ty + height / 2) * tileSize };
    const size = Math.ceil(movement.navWidth);
    const layer = nav.layer(movementClass, size);
    const radius = bodyRadius(movement, tileSize);
    const others = [];
    for (const entity of entities) {
        const theirs = entity.getComponent(MovementComponent);
        const at = entity.getComponent(TransformComponent);
        if (theirs && at && theirs.movementClass !== "air") others.push({ x: at.x, y: at.y, r: bodyRadius(theirs, tileSize) });
    }
    // Along each side from its middle outwards: the front (south) first
    const along = (start, length) => {
        const spots = Array.from({ length: length + size - 1 }, (_, i) => start - size + 1 + i);
        const middle = start + (length - size) / 2;
        return spots.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle) || a - b);
    };
    const sides = [
        along(tx, width).map((x) => [x, ty + height]),
        along(ty, height).map((y) => [tx + width, y]),
        along(ty, height).map((y) => [tx - size, y]),
        along(tx, width).map((x) => [x, ty - size])
    ];
    for (const [ax, ay] of sides.flat()) {
        if (!layer.fits(ax, ay)) continue;
        const x = (ax + size / 2) * tileSize;
        const y = (ay + size / 2) * tileSize;
        const taken = others.some((o) => (o.x - x) * (o.x - x) + (o.y - y) * (o.y - y) < (o.r + radius) * (o.r + radius));
        if (!taken && hasWayOut(layer, ax, ay)) return { x, y };
    }
    return null;
}

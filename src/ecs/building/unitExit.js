/**
 * Where a finished unit leaves its factory: just outside the building, on
 * ground as wide as the unit needs, with a way on from there.
 */

import { HealthComponent, MovementComponent, TransformComponent } from "../Component.js";
import { bodyRadius } from "../../pathfinding/Crowd.js";
import { DIR_X, DIR_Y } from "../../pathfinding/NavMap.js";

/** A spot counts as open country once the unit can reach this many places from it; less is a pocket between walls. */
const WAY_OUT_PLACES = 400;

function hasWayOut(layer, x, y) {
    const { mapWidth, mapHeight } = layer;
    const targetPlaces = Math.min(WAY_OUT_PLACES, Math.max(16, Math.floor(mapWidth * mapHeight * 0.45)));
    const seen = new Set([y * mapWidth + x]);
    const queue = [[x, y]];
    for (let head = 0; head < queue.length; head++) {
        const [tx, ty] = queue[head];
        for (let d = 0; d < 4; d++) {
            const [dx, dy] = [DIR_X[d], DIR_Y[d]];
            const tile = (ty + dy) * mapWidth + tx + dx;
            if (seen.has(tile) || !layer.canStep(tx, ty, d)) continue;
            if (seen.add(tile).size >= targetPlaces) return true;
            queue.push([tx + dx, ty + dy]);
        }
    }
    return false;
}

/**
 * First free parking spot inside an airfield's footprint, closest to its centre.
 * Returns null when every pad tile of the airfield holds a live aircraft.
 */
export function findAirfieldSpot({ building: { tx, ty, width, height }, tileSize = 48, entities = [] }) {
    const aircraft = [];
    for (const entity of entities) {
        if (!entity?.active || entity.destroyed || entity.getComponent(HealthComponent)?.isDead) continue;
        const movement = entity.getComponent(MovementComponent);
        const at = entity.getComponent(TransformComponent);
        if (movement?.movementClass === "air" && at) aircraft.push({ x: at.x, y: at.y });
    }
    const cx = (tx + width / 2) * tileSize;
    const cy = (ty + height / 2) * tileSize;
    const spots = [];
    for (let dy = 0; dy < height; dy++) {
        for (let dx = 0; dx < width; dx++) {
            const x = (tx + dx + 0.5) * tileSize;
            const y = (ty + dy + 0.5) * tileSize;
            const distSq = (x - cx) * (x - cx) + (y - cy) * (y - cy);
            spots.push({ x, y, distSq, dy, dx });
        }
    }
    spots.sort((a, b) => a.distSq - b.distSq || a.dy - b.dy || a.dx - b.dx);
    const minSepSq = (0.45 * tileSize) * (0.45 * tileSize);
    for (const spot of spots) {
        const occupied = aircraft.some((a) => (a.x - spot.x) * (a.x - spot.x) + (a.y - spot.y) * (a.y - spot.y) < minSepSq);
        if (!occupied) return { x: spot.x, y: spot.y };
    }
    return null;
}

/**
 * The places right beside a building for something `size` tiles wide, as its
 * top left tile and the way out from there: the front (south) first, and along
 * each side from its middle outwards.
 */
export function placesAround({ tx, ty, width, height }, size) {
    const along = (start, length) => {
        const spots = Array.from({ length: length + size - 1 }, (_, i) => start - size + 1 + i);
        const middle = start + (length - size) / 2;
        return spots.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle) || a - b);
    };
    return [
        ...along(tx, width).map((ax) => ({ ax, ay: ty + height, dx: 0, dy: 1 })),
        ...along(ty, height).map((ay) => ({ ax: tx + width, ay, dx: 1, dy: 0 })),
        ...along(ty, height).map((ay) => ({ ax: tx - size, ay, dx: -1, dy: 0 })),
        ...along(tx, width).map((ax) => ({ ax, ay: ty - size, dx: 0, dy: -1 }))
    ];
}

/**
 * @param {object} options
 * @param {NavMap} options.nav - PathfindingSystem's map of the ground
 * @param {{tx:number,ty:number,width:number,height:number}} options.building - its tiles
 * @param {MovementComponent} options.movement - of the unit that comes out
 * @param {Iterable} [options.entities] - units that may stand in the way
 * @param {Array<{x:number,y:number,r:number}>} [options.avoidZones] - active knot zones not to spawn into (U64)
 * @returns {{x:number,y:number}|null} the unit's middle in pixels, or null while no side is open
 */
export function findUnitExit({ nav, building, movement, entities = [], avoidZones = [] }) {
    const { tileSize } = nav.map;
    const { movementClass } = movement;
    if (movementClass === "air") return findAirfieldSpot({ building, tileSize, entities });
    const size = Math.ceil(movement.navWidth);
    const layer = nav.layer(movementClass, size);
    const radius = bodyRadius(movement, tileSize);
    const others = [];
    for (const entity of entities) {
        if (!entity?.active || entity.destroyed || entity.getComponent(HealthComponent)?.isDead) continue;
        const theirs = entity.getComponent(MovementComponent);
        const at = entity.getComponent(TransformComponent);
        if (theirs && at && theirs.movementClass !== "air") others.push({ x: at.x, y: at.y, r: bodyRadius(theirs, tileSize) });
    }
    const zones = Array.isArray(avoidZones) ? avoidZones : [];
    for (const { ax, ay } of placesAround(building, size)) {
        if (!layer.fits(ax, ay)) continue;
        const x = (ax + size / 2) * tileSize;
        const y = (ay + size / 2) * tileSize;
        const inKnot = zones.some((z) => (x - z.x) * (x - z.x) + (y - z.y) * (y - z.y) < (z.r + radius) * (z.r + radius));
        if (inKnot) continue;
        const taken = others.some((o) => (o.x - x) * (o.x - x) + (o.y - y) * (o.y - y) < (o.r + radius) * (o.r + radius));
        if (!taken && hasWayOut(layer, ax, ay)) return { x, y };
    }
    return null;
}

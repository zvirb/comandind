/**
 * What trucks, tankers and harvesters do when they are stuck (U45). Markus, 28 Dec 2026: "automatically
 * assign trucks and harvestors to look for another target or refinery if they are stuck for more
 * than 30 seconds, including a different route".
 *
 * The three systems that drive them call watch() in every step in which a vehicle has somewhere to go.
 * When it answers true, they let go of the target, and this file remembers for a while
 *  - the target, so that they choose another one while there is one, and
 *  - the ground in front of the vehicle, which its next routes go round where they can (`avoid` in
 *    MovementComponent, see RoutePlanner).
 * Both last longer each time the vehicle gets stuck there again.
 *
 * Plain JSON fields and simulation time only, for saves and replays.
 */

import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { MovementComponent, TransformComponent } from "../Component.js";
import { hasPower } from "../supply/fuel.js";
import { distanceToEdge } from "./haulage.js";

/** Without getting anywhere for this long a vehicle is stuck. */
export const STUCK_MS = 30000;
/** Close to a refinery that is unloading others it is waiting its turn. Only after this long is it wedged. */
export const STUCK_IN_LINE_MS = 90000;
/** Getting somewhere is this many tiles away from where it was: edging to and fro in a jam is not. */
const REAL_MOVE = 3;
/** How near a working refinery counts as its line, in tiles, and how long it counts as working after an unloading. */
const LINE_REACH = 8;
const LINE_PAUSE_MS = 10000;

/** How long to keep away: at first, and at most. It doubles each time. */
const AVOID_MS = 120000;
const LONGEST_AVOID_MS = 480000;
/** Two places this near each other, in tiles, are the same jam. */
const SAME_PLACE = 3;

const near = (spot, { x, y }, reach) => (spot.x - x) * (spot.x - x) + (spot.y - y) * (spot.y - y) <= reach * reach;

/** Add a place to a list of { x, y, r, until, times }, or keep away from it for longer when it is there already. */
function remember(list, { x, y, r }, now) {
    const known = list.find((spot) => near(spot, { x, y }, SAME_PLACE * DEFAULT_TILE_SIZE));
    const times = known ? known.times + 1 : 1;
    const until = now + Math.min(LONGEST_AVOID_MS, AVOID_MS * 2 ** (times - 1));
    // Forget the ones that are long over
    return [...list.filter((spot) => spot !== known && now - spot.until < LONGEST_AVOID_MS), { x, y, r, until, times }];
}

/** The fields a component needs for this. */
export function noTrouble() {
    return { progress: null, avoided: [] };
}

/** Is this a place that the vehicle gave up on not long ago? */
export function isAvoided(vehicle, { x, y }, now) {
    return vehicle.avoided.some((spot) => now < spot.until && near(spot, { x, y }, spot.r));
}

/** It got there after all. */
export function forgetTrouble(vehicle, { x, y }) {
    vehicle.progress = null;
    if (vehicle.avoided.length > 0) vehicle.avoided = vehicle.avoided.filter((spot) => !near(spot, { x, y }, spot.r));
}

/** Of `candidates` ({ entity, x, y }), those the vehicle did not give up on, unless none of them can be reached. */
export function withoutAvoided(candidates, vehicle, now, isReachable) {
    if (vehicle.avoided.length === 0) return candidates;
    const others = candidates.filter((candidate) => !isAvoided(vehicle, candidate, now));
    return others.some(({ entity }) => isReachable(entity)) ? others : candidates;
}

/**
 * Call it while the vehicle has somewhere to go; set `vehicle.progress` to null while it works or has
 * nothing to do. True once it is stuck.
 * @param {{building: Entity, queue: RefineryDockQueue}|null} [line] - the drop-off it is driving to
 */
export function watch(entity, vehicle, now, line = null) {
    const at = entity.getComponent(TransformComponent);
    const { path, pathIndex } = entity.getComponent(MovementComponent);
    const { progress } = vehicle;
    const slot = line?.queue?.getQueuePosition(entity.id) ?? null;
    if (!hasPower(entity)) { // it waits for fuel
        vehicle.progress = null;
        return false;
    }
    if (!progress || progress.load !== vehicle.currentLoad || progress.slot !== slot
        || !near(progress, at, REAL_MOVE * DEFAULT_TILE_SIZE)) {
        vehicle.progress = { x: at.x, y: at.y, at: now, load: vehicle.currentLoad, slot, lineAt: null, next: null };
        return false;
    }
    if (path[pathIndex]) progress.next = { x: path[pathIndex].x, y: path[pathIndex].y };
    if (line?.queue?.active && distanceToEdge(at, line.building) <= LINE_REACH * DEFAULT_TILE_SIZE) progress.lineAt = now;
    const inLine = progress.lineAt !== null && now - progress.lineAt < LINE_PAUSE_MS;
    return now - progress.at >= (inLine ? STUCK_IN_LINE_MS : STUCK_MS);
}

/**
 * Stop, and keep away from the target and from the ground ahead for a while.
 * @param {{x: number, y: number}} target - where it was going
 * @param {number} [reach] - tiles round the target that are no better, such as the rest of a crystal field
 */
export function giveUp(entity, vehicle, target, now, reach = 1) {
    const at = entity.getComponent(TransformComponent);
    const movement = entity.getComponent(MovementComponent);
    vehicle.avoided = remember(vehicle.avoided, { x: target.x, y: target.y, r: reach * DEFAULT_TILE_SIZE }, now);

    const next = vehicle.progress?.next ?? target;
    const length = Math.hypot(next.x - at.x, next.y - at.y) || 1;
    const r = (movement.navWidth / 2 + 1.5) * DEFAULT_TILE_SIZE;
    movement.avoid = remember(movement.avoid, {
        x: at.x + ((next.x - at.x) / length) * r,
        y: at.y + ((next.y - at.y) / length) * r,
        r
    }, now);
    movement.stop();
    vehicle.driveOrder = null;
    vehicle.progress = null;
}

/** The map grew. */
export function shiftTrouble(vehicle, shift) {
    const { progress } = vehicle;
    if (progress) vehicle.progress = { ...shift.point(progress), next: shift.point(progress.next) };
    vehicle.avoided = shift.path(vehicle.avoided);
}

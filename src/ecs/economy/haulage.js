/**
 * What harvesters and metal trucks have in common: where they drop off, how
 * close is close enough, and when the player is driving them.
 */

import { BuildingComponent, CommandComponent, TransformComponent, UnitComponent } from "../Component.js";
import { isInGroupOrder } from "../orders/groupOrders.js";
import { ResourceNodeComponent } from "../ResourceComponents.js";
import { REFUEL_COMMAND } from "../supply/fuel.js";
import { RefineryDockQueue } from "./RefineryDockQueue.js";

/** Buildings that take cargo, best first. The headquarters serves until a refinery stands. */
export const DEFAULT_DROPOFF_TYPES = Object.freeze(["refinery", "hq"]);
/** How near the edge of the building a vehicle has to be, in pixels. */
export const DEFAULT_DROPOFF_RADIUS = 96;
/** How long a vehicle that could not get all the way waits before it asks for a route again. */
const RETRY_ROUTE_MS = 2000;

/** Distance from a vehicle to the nearest edge of a building; 0 inside it. */
export function distanceToEdge({ x, y }, building) {
    const at = building.getComponent(TransformComponent);
    const { footprintWidth = 0, footprintHeight = 0 } = building.getComponent(BuildingComponent) || {};
    const dx = Math.max(0, Math.abs(x - at.x) - footprintWidth / 2);
    const dy = Math.max(0, Math.abs(y - at.y) - footprintHeight / 2);
    return Math.hypot(dx, dy);
}

/** Choose the cardinal side of a refinery facing the nearest crystal field within 24 tiles. */
function pickCrystalApproachDir(entity, x, y, tileSize) {
    const world = entity?.world;
    if (!world || !world.entities) return null;
    const maxDist = 24 * tileSize;
    let nearest = null;
    let nearestDist = maxDist;
    const crystals = [];
    for (const candidate of world.entities) {
        if (!candidate?.active || candidate.destroyed) continue;
        const node = candidate.getComponent?.(ResourceNodeComponent);
        if (!node || node.resourceType !== "crystal" || node.depleted) continue;
        const pos = candidate.getComponent?.(TransformComponent);
        if (!pos) continue;
        const d = Math.hypot(pos.x - x, pos.y - y);
        if (d > maxDist) continue;
        crystals.push(pos);
        if (d < nearestDist) {
            nearestDist = d;
            nearest = pos;
        }
    }
    if (!nearest) return null;
    const clusterRadius = 6 * tileSize;
    let sx = 0;
    let sy = 0;
    let count = 0;
    for (const pos of crystals) {
        if (Math.hypot(pos.x - nearest.x, pos.y - nearest.y) <= clusterRadius) {
            sx += pos.x;
            sy += pos.y;
            count++;
        }
    }
    const dx = sx / count - x;
    const dy = sy / count - y;
    if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "east" : "west";
    return dy >= 0 ? "south" : "north";
}

/** Resolve the cardinal dock approach side of a drop-off building without mutating it. */
export function resolveDockApproachDir(entity, tileSize = 48) {
    const building = entity?.getComponent?.(BuildingComponent);
    if (!building) return "south";
    if (building.dockApproachDir != null) return building.dockApproachDir;
    const isHq = building.buildingType === "hq" || building.isHeadquarters;
    const at = entity.getComponent?.(TransformComponent);
    if (!isHq && at) {
        const detected = pickCrystalApproachDir(entity, at.x, at.y, tileSize);
        if (detected) return detected;
    }
    return "south";
}

/** A dock that lies in front of the building, however large that is. */
export function createDockQueue(entity, { tileSize, unloadDurationMs }) {
    const { x, y } = entity.getComponent(TransformComponent);
    const building = entity.getComponent(BuildingComponent);
    const approachDir = resolveDockApproachDir(entity, tileSize);
    if (building.dockApproachDir == null) {
        building.dockApproachDir = approachDir;
    }
    const depth = approachDir === "east" || approachDir === "west" ? building.footprintWidth : building.footprintHeight;
    return new RefineryDockQueue(entity.id, {
        x,
        y,
        tileSize,
        approachDir,
        dockOffsetTiles: (depth || 0) / 2 / tileSize,
        acceptedResources: building.acceptedResources,
        unloadDurationMs
    });
}

/** Preference rank of a drop-off building (or building id); -1 if refused. */
export function dropoffRank(candidate, dropoffTypes = DEFAULT_DROPOFF_TYPES) {
    const type = typeof candidate === "string" ? candidate : (candidate?.type ?? candidate?.buildingType);
    const direct = dropoffTypes.indexOf(type);
    if (direct >= 0) return direct;
    if (typeof candidate === "object" && candidate?.isDropoff) {
        if (candidate.isHeadquarters) {
            const hqIdx = dropoffTypes.indexOf("hq");
            return hqIdx >= 0 ? hqIdx : Math.max(0, dropoffTypes.length - 1);
        }
        const refIdx = dropoffTypes.indexOf("refinery");
        return refIdx >= 0 ? refIdx : 0;
    }
    return -1;
}

/**
 * The best of `candidates` ({ id, type, x, y, isDropoff?, isHeadquarters? }) to unload at:
 * the type the vehicle prefers, then the nearest, then the oldest. `delayAt(candidate)` adds
 * the wait there to the way, in pixels. The way is a straight line unless `wayTo(candidate)` says more.
 */
export function chooseDropoff(candidates, { x, y }, dropoffTypes, delayAt = () => 0, wayTo = null) {
    let best = null;
    for (const candidate of candidates) {
        const rank = dropoffRank(candidate, dropoffTypes);
        if (rank < 0) continue;
        const distance = (wayTo ? wayTo(candidate) : Math.hypot(candidate.x - x, candidate.y - y)) + delayAt(candidate);
        const better = !best || rank < best.rank
            || (rank === best.rank && (distance < best.distance
                || (distance === best.distance && candidate.id < best.candidate.id)));
        if (better) best = { candidate, rank, distance };
    }
    return best?.candidate ?? null;
}

/**
 * How long a vehicle waits at a refinery for those who stand there or get there first, as a distance:
 * how far it would drive in that time.
 * @param {{x: number, y: number, id: number}} refinery
 * @param {{x: number, y: number}} at - where the vehicle is
 * @param {number} speed - in pixels per second
 * @param {Array<{entity: Entity, refineryId: number, unloadTime: number}>} others - who is bringing a load, and where to
 */
export function delayBehindOthers({ queue, refinery, at, speed, others, now }) {
    const way = Math.hypot(at.x - refinery.x, at.y - refinery.y);
    const ahead = [];
    for (const { entity, refineryId, unloadTime } of others) {
        if (refineryId !== refinery.id || queue.getQueuePosition(entity.id) !== null) continue;
        const { x, y } = entity.getComponent(TransformComponent);
        const theirs = Math.hypot(x - refinery.x, y - refinery.y);
        if (theirs <= way) ahead.push({ way: theirs, unload: unloadTime * (speed || 1) / 1000 });
    }
    // When the dock is free again: each one starts when it is there and the one before is done
    let free = queue.getRemainingMs(now) * (speed || 1) / 1000;
    for (const { way: theirs, unload } of ahead.sort((a, b) => a.way - b.way)) free = Math.max(free, theirs) + unload;
    return Math.max(0, free - way);
}

/**
 * Drive to a place, asking for a route only once per place. A vehicle that
 * stops short, because the place itself is blocked, asks again now and then.
 */
export function driveTo(vehicle, movement, x, y, now) {
    const { driveOrder } = vehicle;
    const same = driveOrder && driveOrder.x === x && driveOrder.y === y;
    if (same && movement.isMoving && movement.targetX === x && movement.targetY === y) return;
    if (same && !movement.isMoving && now - driveOrder.at < RETRY_ROUTE_MS) return;
    vehicle.driveOrder = { x, y, at: now };
    movement.setTarget(x, y);
}

/**
 * True while the player's own order counts: the vehicle first goes where it was
 * sent and then picks its work up again. `Stop` sets `parked = true` so the
 * vehicle stays parked until the player issues a new order (U30). Also true while it flees.
 */
export function isUnderOrders(entity, movement) {
    if ((entity.getComponent?.("FlightComponent")?.untilMs ?? null) !== null) return true; // it flees (U31)
    const unit = entity.getComponent?.(UnitComponent);
    if (unit?.parked || unit?.autoWorkEnabled === false) return true;
    const harv = entity.getComponent?.("HarvesterComponent");
    if (harv?.parked) return true;
    const mt = entity.getComponent?.("MetalTruckComponent");
    if (mt?.parked) return true;
    const orders = entity.getComponent(CommandComponent);
    if (orders?.commandQueue.length > 0) return true; // more waits (see OrderQueueSystem)
    if (!orders?.currentCommand) return false;
    if (orders.currentCommand === REFUEL_COMMAND) return true; // it ends by itself, once the tank is full
    if (isInGroupOrder(entity)) return true; // a convoy, also while it waits for the others (U50)
    if (orders.currentCommand === "harvest") return false; // handled directly by Harvester/MetalTruck systems
    if (movement.isMoving) return true;
    orders.clearCommands();
    return false;
}

/**
 * Where a harvester or truck can really drive up to a drop-off building, how
 * it leaves the dock without crossing the waiting line, and where idle
 * vehicles park side by side off roads, ramps, bridges, and gates (EC03, U45).
 */

import { TERRAIN, TILE_FLAGS } from "../../map/TileMap.js";
import { bodyRadius } from "../../pathfinding/Crowd.js";
import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { placesAround } from "../building/unitExit.js";
import { areSidesEnemies, sideOf } from "../combat/targeting.js";
import { FuelComponent } from "../supply/fuel.js";
import { MobileMineComponent } from "./MobileMineSystem.js";
import { chooseDropoff, distanceToEdge, driveTo } from "./haulage.js";
import { getWorldEntityPools } from "../worldPools.js";

/** The lane where others drive up to the dock and wait in line, in tiles from the dock's middle. */
const LANE_HALF_WIDTH = 3;
const LANE_LENGTH = 9;
/** Lateral exit target distance in tiles so empty vehicles peel off clear of slot 0. */
const EXIT_ASIDE_TILES = 3.0;
const EXIT_OUT_TILES = 0.2;
const EXIT_CLEAR_ASIDE_TILES = 1.7;
const EXIT_MAX_MS = 4500;
const WAIT_LINE_AVOID_RADIUS_TILES = 1.9;
const WAIT_LINE_AVOID_MS = 6000;
const DOCK_BLOCK_RADIUS_TILES = 1.6;
/** Side-by-side parking grid offsets (tiles) on both flanks of a dock. */
const PARK_ASIDE_OFFSETS = Object.freeze([4.5, 7.0, 9.5, 12.0]);
const PARK_OUT_OFFSETS = Object.freeze([0.0, 2.5, -2.5, 5.0, -5.0]);
const PARK_GAP_PX = 6;
const WAIT_REACH = 14;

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
 * True when `other` cannot simply step aside for a unit of `viewerSide`:
 * unpacked mines/builders, ground wrecks, stranded out-of-fuel units, or
 * enemies / other players' units.
 */
export function isUnmovableBlockerFor(other, viewerSide, world = null) {
    if (!other || !other.active || other.destroyed) return false;
    if (other.getComponent(HealthComponent)?.isDead) return false;
    const wreck = other.getComponent("WreckComponent");
    if (wreck && !wreck.isAir && !wreck.isNaval && !wreck.towedById) return true;
    const movement = other.getComponent(MovementComponent);
    if (!movement || movement.movementClass === "air") return false;
    if (other.deployed || other.getComponent(MobileMineComponent)?.unpacked) return true;
    if (other.getComponent(FuelComponent)?.stranded) return true;
    const unit = other.getComponent(UnitComponent);
    if (unit?.canMove === false) return true;
    const otherSide = sideOf(other);
    if (otherSide !== null && viewerSide !== null && otherSide !== viewerSide) {
        if (areSidesEnemies(viewerSide, otherSide, world)) return true;
        if (!movement.isMoving) return true;
    }
    return false;
}

/**
 * True when an unmovable blocker (other than `vehicle`) stands right on `dockPoint`.
 */
export function isDockPointBlocked(dockPoint, vehicle, world, tileSize = 48) {
    if (!dockPoint || !world?.entities) return false;
    const viewerSide = sideOf(vehicle);
    const limit = DOCK_BLOCK_RADIUS_TILES * tileSize;
    const limitSq = limit * limit;
    for (const other of getWorldEntityPools(world)?.blockerCandidates ?? world.entities) {
        if (!other || other === vehicle || !other.active || other.destroyed) continue;
        if (!isUnmovableBlockerFor(other, viewerSide, world)) continue;
        const ot = other.getComponent(TransformComponent);
        if (!ot) continue;
        const dx = ot.x - dockPoint.x;
        const dy = ot.y - dockPoint.y;
        if (dx * dx + dy * dy <= limitSq) return true;
    }
    return false;
}

/**
 * Whether the vehicle can reach `(x, y)` on the exact same elevation level (within
 * `maxTileOffset` tiles of the target), preventing `nearestFit` from snapping a pit
 * floor target up onto the cliff rim above it.
 */
export function canReachOnSameLevel(vehicle, x, y, nav, { maxTileOffset = 2 } = {}) {
    const { movementClass, navWidth } = vehicle.getComponent(MovementComponent);
    if (!nav || movementClass === "air") return true;
    const map = nav.map;
    const { tileSize } = map;
    const at = vehicle.getComponent(TransformComponent);
    const layer = nav.layer(movementClass, navWidth);
    const anchor = (pixels) => Math.round(pixels / tileSize - navWidth / 2);
    const from = layer.nearestFit(anchor(at.x), anchor(at.y));
    const gx = anchor(x);
    const gy = anchor(y);
    const to = layer.nearestFit(gx, gy);
    if (from < 0 || to < 0 || layer.componentOf(from) !== layer.componentOf(to)) return false;
    const targetTx = Math.floor(x / tileSize);
    const targetTy = Math.floor(y / tileSize);
    const toAx = to % layer.mapWidth;
    const toAy = (to - toAx) / layer.mapWidth;
    if (!map.inBounds(targetTx, targetTy)) return true;
    const targetElev = map.getElevation(targetTx, targetTy);
    const fitElev = map.getElevation(toAx, toAy);
    if (fitElev !== targetElev) return false;
    return Math.hypot(toAx - gx, toAy - gy) <= maxTileOffset;
}

/**
 * @param {object} geometry - of the building's RefineryDockQueue
 * @param {NavMap|null} nav - PathfindingSystem's map of the ground; without one the usual dock counts as open
 * @param {World|null} [world] - optional world for checking unmovable blockers on the dock
 * @returns {{dockPoint: {x, y}, dir: {dx, dy}, getQueueSlotPoint: (slot: number) => {x, y}}|null} null when no side can be reached
 */
export function findDock(vehicle, building, geometry, nav, world = vehicle?.world) {
    const movement = vehicle.getComponent(MovementComponent);
    if (!nav || movement.movementClass === "air") return geometry;
    const { tileSize } = nav.map;
    const { size, reaches } = groundOf(vehicle, nav);
    const primaryReachable = reaches(geometry.dockPoint.x, geometry.dockPoint.y);
    const primaryBlocked = primaryReachable && isDockPointBlocked(geometry.dockPoint, vehicle, world, tileSize);
    if (primaryReachable && !primaryBlocked) return geometry;

    const { x, y } = building.getComponent(TransformComponent);
    const { footprintWidth, footprintHeight } = building.getComponent(BuildingComponent);
    const width = Math.max(1, Math.round((footprintWidth || tileSize) / tileSize));
    const height = Math.max(1, Math.round((footprintHeight || tileSize) / tileSize));
    const footprint = { tx: Math.round(x / tileSize - width / 2), ty: Math.round(y / tileSize - height / 2), width, height };
    let firstReachable = primaryReachable ? geometry : null;
    for (const { ax, ay, dx, dy } of placesAround(footprint, size)) {
        const dockPoint = { x: (ax + size / 2) * tileSize, y: (ay + size / 2) * tileSize };
        if (!reaches(dockPoint.x, dockPoint.y)) continue;
        const candidate = {
            dockPoint,
            dir: { dx, dy },
            getQueueSlotPoint: (slot) => ({
                x: dockPoint.x + dx * (slot + 1) * geometry.slotSpacingPx,
                y: dockPoint.y + dy * (slot + 1) * geometry.slotSpacingPx
            })
        };
        if (!firstReachable) firstReachable = candidate;
        if (!isDockPointBlocked(dockPoint, vehicle, world, tileSize)) return candidate;
    }
    return firstReachable;
}

/**
 * Start a lateral exit away from a dock after unloading so the departing empty
 * vehicle clears the bay without driving straight across the waiting line (U45).
 */
export function beginDockExit(vehicle, component, building, queue, nav, tileSize, now, nextGoal = null) {
    if (!vehicle || !component || !building || !queue) return null;
    if (!Array.isArray(queue.waiting) || queue.waiting.length === 0) return null;
    const movement = vehicle.getComponent(MovementComponent);
    const at = vehicle.getComponent(TransformComponent);
    if (!movement || !at) return null;
    const dock = findDock(vehicle, building, queue.geometry, nav, vehicle.world) ?? queue.geometry;
    const { dockPoint, dir } = dock;
    const perpX = dir.dy;
    const perpY = dir.dx;

    const candidates = [1, -1].map((sign) => {
        const x = dockPoint.x + dir.dx * EXIT_OUT_TILES * tileSize + perpX * sign * EXIT_ASIDE_TILES * tileSize;
        const y = dockPoint.y + dir.dy * EXIT_OUT_TILES * tileSize + perpY * sign * EXIT_ASIDE_TILES * tileSize;
        const distToGoal = nextGoal ? Math.hypot(x - nextGoal.x, y - nextGoal.y) : 0;
        const reachable = !nav || canReach(vehicle, x, y, nav);
        return { x, y, sign, distToGoal, reachable };
    }).filter((c) => c.reachable);

    if (candidates.length === 0) return null;
    const preferSign = vehicle.id % 2 === 0 ? 1 : -1;
    candidates.sort((a, b) => (
        (a.distToGoal - b.distToGoal)
        || ((a.sign === preferSign ? 0 : 1) - (b.sign === preferSign ? 0 : 1))
        || (a.sign - b.sign)
    ));
    const chosen = candidates[0];

    // Discourage RoutePlanner from routing the departing empty vehicle across slot 0 / slot 1.
    const avoidSlots = Math.min(2, queue.waiting.length);
    const until = now + WAIT_LINE_AVOID_MS;
    const existing = Array.isArray(movement.avoid) ? movement.avoid.filter((a) => a && a.until > now) : [];
    for (let slot = 0; slot < avoidSlots; slot++) {
        const pt = dock.getQueueSlotPoint(slot);
        existing.push({ x: pt.x, y: pt.y, r: WAIT_LINE_AVOID_RADIUS_TILES * tileSize, until, times: 1 });
    }
    movement.avoid = existing;

    component.leavingDock = {
        x: chosen.x,
        y: chosen.y,
        dockX: dockPoint.x,
        dockY: dockPoint.y,
        dirX: dir.dx,
        dirY: dir.dy,
        until: now + EXIT_MAX_MS
    };
    driveTo(component, movement, chosen.x, chosen.y, now);
    return component.leavingDock;
}

/**
 * Continue lateral dock exit if active. Returns `true` while still peeling off
 * clear of the dock lane so normal seeking waits until clear.
 */
export function stepDockExit(vehicle, component, tileSize, now) {
    const exit = component?.leavingDock;
    if (!exit) return false;
    const at = vehicle.getComponent(TransformComponent);
    const movement = vehicle.getComponent(MovementComponent);
    if (!at || !movement) {
        component.leavingDock = null;
        return false;
    }
    const aside = Math.abs((at.x - exit.dockX) * exit.dirY + (at.y - exit.dockY) * exit.dirX);
    const dist = Math.hypot(at.x - exit.x, at.y - exit.y);
    if (now >= exit.until || aside >= EXIT_CLEAR_ASIDE_TILES * tileSize || dist <= 1.1 * tileSize) {
        component.leavingDock = null;
        return false;
    }
    driveTo(component, movement, exit.x, exit.y, now);
    return true;
}

function isBadIdleParkTile(tileMap, x, y, navWidth, tileSize, { forbidRoad = true } = {}) {
    if (!tileMap) return false;
    const isBlocked = (gx, gy) => !tileMap.inBounds(gx, gy)
        || (!tileMap.isPassable(gx, gy, "wheeled") && !tileMap.isPassable(gx, gy, "tracked"));
    const isTerrainBlocked = (gx, gy) => !tileMap.inBounds(gx, gy)
        || (!tileMap.isPassable(gx, gy, "wheeled", { ignoreOccupancy: true })
            && !tileMap.isPassable(gx, gy, "tracked", { ignoreOccupancy: true }));
    const findGapAlong = (tx, ty, dx, dy) => {
        let neg = 0;
        let pos = 0;
        for (let step = 1; step <= 2; step++) {
            if (isTerrainBlocked(tx - dx * step, ty - dy * step)) {
                neg = step;
                break;
            }
        }
        for (let step = 1; step <= 2; step++) {
            if (isTerrainBlocked(tx + dx * step, ty + dy * step)) {
                pos = step;
                break;
            }
        }
        if (neg === 0 || pos === 0) return false;
        const span = neg + pos - 1;
        return span >= 1 && span <= 3;
    };
    const rad = Math.max(0.4, navWidth * 0.5) * tileSize - 2;
    const x0 = Math.floor((x - rad + 1) / tileSize);
    const x1 = Math.floor((x + rad - 1) / tileSize);
    const y0 = Math.floor((y - rad + 1) / tileSize);
    const y1 = Math.floor((y + rad - 1) / tileSize);
    for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
            if (!tileMap.inBounds(tx, ty)) return true;
            if (tileMap.getBuildingAt(tx, ty) !== 0) return true;
            const terrain = tileMap.getTerrain(tx, ty);
            if (terrain === TERRAIN.BRIDGE) return true;
            if (forbidRoad && terrain === TERRAIN.ROAD) return true;
            if (tileMap.hasFlag(tx, ty, TILE_FLAGS.RAMP | TILE_FLAGS.IMPASSABLE)) return true;
            if (isBlocked(tx, ty)) return true;
            // Reject bridgeheads and ramp mouths (orthogonal neighbors).
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nx = tx + dx;
                const ny = ty + dy;
                if (!tileMap.inBounds(nx, ny)) continue;
                if (tileMap.getTerrain(nx, ny) === TERRAIN.BRIDGE || tileMap.hasFlag(nx, ny, TILE_FLAGS.RAMP)) {
                    return true;
                }
            }
            // Reject narrow 1..3 tile gateways so idle haulers never cork a gate.
            const ewOpen = !isTerrainBlocked(tx - 1, ty) && !isTerrainBlocked(tx + 1, ty);
            const nsOpen = !isTerrainBlocked(tx, ty - 1) && !isTerrainBlocked(tx, ty + 1);
            if ((ewOpen && findGapAlong(tx, ty, 0, 1)) || (nsOpen && findGapAlong(tx, ty, 1, 0))) {
                return true;
            }
        }
    }
    return false;
}

/** An empty vehicle with nothing to fetch waits side by side beside the dock, off lanes, roads, ramps, bridges, and gates. */
export function waitBesideDock(vehicle, component, building, dock, tileSize, now, { nav = null, tileMap = nav?.map ?? null } = {}) {
    const movement = vehicle.getComponent(MovementComponent);
    const at = vehicle.getComponent(TransformComponent);
    const { dockPoint, dir } = dock;
    const x = (at.x - dockPoint.x) / tileSize;
    const y = (at.y - dockPoint.y) / tileSize;
    const out = x * dir.dx + y * dir.dy;
    const aside = x * dir.dy + y * dir.dx;
    const inLane = Math.abs(aside) < LANE_HALF_WIDTH && out > -LANE_HALF_WIDTH && out < LANE_LENGTH;
    const size = Math.max(1, Math.ceil(movement.navWidth || 1));
    const selfRad = bodyRadius(movement, tileSize);
    const onBadTile = isBadIdleParkTile(tileMap, at.x, at.y, size, tileSize, { forbidRoad: true });
    const world = vehicle.world;
    const taken = [];
    const moverPool = getWorldEntityPools(world)?.movers ?? world?.entities;
    if (moverPool) {
        for (const other of moverPool) {
            if (!other || other === vehicle || !other.active || other.destroyed) continue;
            const om = other.getComponent(MovementComponent);
            const ot = other.getComponent(TransformComponent);
            if (!om || !ot || om.movementClass === "air" || other.getComponent(HealthComponent)?.isDead) continue;
            const r = bodyRadius(om, tileSize);
            taken.push({ x: ot.x, y: ot.y, r });
            if (om.isMoving && om.targetX !== null && om.targetY !== null) {
                taken.push({ x: om.targetX, y: om.targetY, r });
            }
        }
    }
    const slotIsFree = (sx, sy) => !taken.some((o) => {
        const ddx = o.x - sx;
        const ddy = o.y - sy;
        const minD = o.r + selfRad + PARK_GAP_PX;
        return ddx * ddx + ddy * ddy < minD * minD;
    });
    const crowdedHere = taken.some((o) => {
        const ddx = o.x - at.x;
        const ddy = o.y - at.y;
        const minD = o.r + selfRad - 1;
        return ddx * ddx + ddy * ddy < minD * minD;
    });

    if (!inLane && !onBadTile && !crowdedHere && distanceToEdge(at, building) <= WAIT_REACH * tileSize) {
        movement.stop();
        return;
    }

    const layer = nav ? nav.layer(movement.movementClass, size) : null;
    const anchor = (px) => Math.round(px / tileSize - size / 2);
    const startIdx = layer ? layer.nearestFit(anchor(at.x), anchor(at.y)) : -1;
    const startComp = layer && startIdx >= 0 ? layer.componentOf(startIdx) : -1;
    const sideOrder = aside < 0 ? [-1, 1] : [1, -1];
    const slots = [];
    for (const o of PARK_OUT_OFFSETS) {
        for (const a of PARK_ASIDE_OFFSETS) {
            for (const s of sideOrder) {
                const sx = dockPoint.x + dir.dx * o * tileSize + dir.dy * s * a * tileSize;
                const sy = dockPoint.y + dir.dy * o * tileSize + dir.dx * s * a * tileSize;
                slots.push({ x: sx, y: sy });
            }
        }
    }

    const fitsAt = (spot) => {
        if (!layer) return true;
        const ax = anchor(spot.x);
        const ay = anchor(spot.y);
        return layer.fits(ax, ay) && (startComp < 0 || layer.componentOf(ay * layer.mapWidth + ax) === startComp);
    };

    for (const forbidRoad of [true, false]) {
        const keepCurrent = slots.find((spot) => (
            movement.isMoving
            && Math.hypot(movement.targetX - spot.x, movement.targetY - spot.y) < 1
            && fitsAt(spot)
            && !isBadIdleParkTile(tileMap, spot.x, spot.y, size, tileSize, { forbidRoad })
        ));
        if (keepCurrent) {
            driveTo(component, movement, keepCurrent.x, keepCurrent.y, now);
            return;
        }
        const chosen = slots.find((spot) => (
            fitsAt(spot)
            && !isBadIdleParkTile(tileMap, spot.x, spot.y, size, tileSize, { forbidRoad })
            && slotIsFree(spot.x, spot.y)
        ));
        if (chosen) {
            driveTo(component, movement, chosen.x, chosen.y, now);
            return;
        }
    }

    const fallback = slots[0];
    driveTo(component, movement, fallback.x, fallback.y, now);
}

/** chooseDropoff() among the buildings the vehicle can drive up to, or among all of them while it can reach none. */
export function chooseReachableDropoff(candidates, at, dropoffTypes, isReachable, delayAt) {
    return chooseDropoff(candidates.filter(({ entity }) => isReachable(entity)), at, dropoffTypes, delayAt)
        ?? chooseDropoff(candidates, at, dropoffTypes, delayAt);
}

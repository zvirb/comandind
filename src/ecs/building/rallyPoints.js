/**
 * Pure deterministic rally point helpers for unit-producing buildings (B05).
 *
 * No DOM, PIXI, Math.random, or wall-clock dependencies.
 */

import { hasBuildingCapability } from "../../data/capabilities.js";
import { bodyRadius } from "../../pathfinding/Crowd.js";
import {
    AIComponent,
    BuildingComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { findFreeGround } from "./unitExit.js";
import { navClassOf } from "../../pathfinding/NavMap.js";

export const UNIT_PRODUCER_CAPABILITIES = Object.freeze([
    "build-infantry",
    "build-vehicles",
    "build-air",
    "build-naval"
]);

/**
 * True when `entity` is an active, completed, living building that can produce units.
 */
export function isUnitProducerBuilding(entity, buildingDefs = null) {
    if (!entity?.active || entity.destroyed) return false;
    const building = entity.getComponent?.(BuildingComponent);
    if (!building || building.constructing || building.selling) return false;
    if (entity.getComponent?.(HealthComponent)?.isDead) return false;
    return UNIT_PRODUCER_CAPABILITIES.some((cap) => hasBuildingCapability(building.buildingType, cap, buildingDefs));
}

/**
 * Returns selected unit-producing buildings belonging to `playerSide`, or `[]`
 * whenever any active unit is selected (units always take precedence, DS29 §2).
 */
export function selectedRallyProducers(entities, playerSide = null, buildingDefs = null) {
    const producers = [];
    for (const entity of entities || []) {
        if (!entity?.active || entity.destroyed) continue;
        if (entity.hasComponent?.(UnitComponent)) return [];
        if (!isUnitProducerBuilding(entity, buildingDefs)) continue;
        const building = entity.getComponent(BuildingComponent);
        if (playerSide !== null && playerSide !== undefined && (building.playerId ?? building.faction) !== playerSide) {
            continue;
        }
        producers.push(entity);
    }
    return producers;
}

/**
 * True when `worldPos` falls inside `entity`'s ground footprint.
 */
export function isPointOnBuilding(entity, worldPos, tileSize = 48) {
    if (!worldPos || !Number.isFinite(worldPos.x) || !Number.isFinite(worldPos.y)) return false;
    const building = entity?.getComponent?.(BuildingComponent);
    const at = entity?.getComponent?.(TransformComponent);
    if (!building || !at) return false;
    const halfW = (building.footprintWidth || tileSize) / 2;
    const halfH = (building.footprintHeight || tileSize) / 2;
    return Math.abs(worldPos.x - at.x) <= halfW && Math.abs(worldPos.y - at.y) <= halfH;
}

/**
 * Resolve a concrete, non-overlapping destination for a spawned unit headed to `rallyPoint`.
 * Multiple units sent to the same flag spread deterministically onto adjacent free space.
 */
export function resolveRallyDestination({ rallyPoint, unit, nav = null, entities = [], tileSize = 48 } = {}) {
    if (!rallyPoint || !Number.isFinite(rallyPoint.x) || !Number.isFinite(rallyPoint.y)) return null;
    const rx = rallyPoint.x;
    const ry = rallyPoint.y;
    const movement = unit?.getComponent?.(MovementComponent);
    if (!movement) return { x: rx, y: ry };

    if (movement.movementClass === "air") {
        const occupied = [];
        for (const other of entities || []) {
            if (!other || other === unit || !other.active || other.destroyed) continue;
            if (other.getComponent?.(HealthComponent)?.isDead) continue;
            const otherMove = other.getComponent?.(MovementComponent);
            const at = other.getComponent?.(TransformComponent);
            if (!otherMove || otherMove.movementClass !== "air" || !at) continue;
            occupied.push({ x: at.x, y: at.y });
            if (otherMove.isMoving && Number.isFinite(otherMove.targetX) && Number.isFinite(otherMove.targetY)) {
                occupied.push({ x: otherMove.targetX, y: otherMove.targetY });
            }
        }
        const sep = 0.65 * tileSize;
        const sepSq = sep * sep;
        const isFree = (px, py) => occupied.every((o) => (px - o.x) * (px - o.x) + (py - o.y) * (py - o.y) >= sepSq);
        if (isFree(rx, ry)) return { x: rx, y: ry };
        for (let ring = 1; ring <= 4; ring++) {
            const radius = ring * 0.75 * tileSize;
            for (let k = 0; k < 8; k++) {
                const angle = (k * Math.PI) / 4;
                const px = rx + Math.cos(angle) * radius;
                const py = ry + Math.sin(angle) * radius;
                if (isFree(px, py)) return { x: px, y: py };
            }
        }
        return { x: rx, y: ry };
    }

    if (!nav) return { x: rx, y: ry };

    const ts = nav.map?.tileSize || tileSize;
    const myRadius = bodyRadius(movement, ts);
    const taken = [];
    for (const other of entities || []) {
        if (!other || other === unit || !other.active || other.destroyed) continue;
        if (other.getComponent?.(HealthComponent)?.isDead) continue;
        const otherMove = other.getComponent?.(MovementComponent);
        const at = other.getComponent?.(TransformComponent);
        if (!otherMove || otherMove.movementClass === "air" || !at) continue;
        const r = bodyRadius(otherMove, ts);
        taken.push({ x: at.x, y: at.y, r });
        if (otherMove.isMoving && Number.isFinite(otherMove.targetX) && Number.isFinite(otherMove.targetY)) {
            taken.push({ x: otherMove.targetX, y: otherMove.targetY, r });
        }
    }

    const size = Math.ceil(movement.navWidth);
    const layer = nav.layer(navClassOf(movement), size);
    const ax = Math.round(rx / ts - size / 2);
    const ay = Math.round(ry / ts - size / 2);
    const fitsExact = ax >= 0 && ay >= 0 && ax < layer.mapWidth && ay < layer.mapHeight && layer.fits(ax, ay);
    const clearExact = fitsExact && taken.every((o) => {
        const dx = rx - o.x;
        const dy = ry - o.y;
        const minD = o.r + myRadius;
        return dx * dx + dy * dy >= minD * minD;
    });
    if (clearExact) return { x: rx, y: ry };

    return findFreeGround({ nav, movement, x: rx, y: ry, taken }) ?? { x: rx, y: ry };
}

/**
 * Send a newly spawned `unit` to its `producer`'s rally point, updating movement,
 * command queue state, and AI guard post identically to a MOVE order.
 */
export function applyRallyOrderToSpawnedUnit(unit, producer, { nav = null, entities = [], tileSize = 48 } = {}) {
    const rallyPoint = producer?.getComponent?.(CommandComponent)?.rallyPoint;
    const dest = resolveRallyDestination({ rallyPoint, unit, nav, entities, tileSize });
    if (!dest) return false;
    const ai = unit.getComponent?.(AIComponent);
    if (ai) {
        ai.isOnOrders = true;
        ai.setPost({ x: dest.x, y: dest.y });
    }
    const movement = unit.getComponent?.(MovementComponent);
    if (movement) movement.setTarget(dest.x, dest.y);
    const cmdComp = unit.getComponent?.(CommandComponent);
    if (cmdComp) cmdComp.issueCommand("move", { x: dest.x, y: dest.y }, false);
    return true;
}

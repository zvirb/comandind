/**
 * Deterministic cliff occlusion, solid blast wall checks, aerial spotter checks,
 * and 2D Amanatides-Woo grid raytracing shared by VisibilityGrid, targeting,
 * CombatSystem, and ProjectileSystem (C16).
 *
 * Pure deterministic simulation module: zero DOM, PIXI, wall-clock timers, or
 * Math.random().
 */

import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { hasBuildingCapability } from "../../data/capabilities.js";
import { DEFAULT_TILE_SIZE, TERRAIN } from "../../map/TileMap.js";

export const AERIAL_SPOTTER_BUILDINGS = Object.freeze(["rangefinder-balloon"]);
export const SOLID_WALL_TYPES = Object.freeze(["wall", "blast-wall", "perimeter-fence"]);
export const NON_SOLID_BARRIER_TYPES = Object.freeze(["wire-fence", "rubble-barricade"]);

/** True iff the entity moves on the air layer. */
export function isAirEntity(entity) {
    return entity?.getComponent?.(MovementComponent)?.movementClass === "air"
        || entity?.getComponent?.(UnitComponent)?.unitClass === "air";
}

/**
 * True iff the entity sees over cliff edges: aircraft, tethered rangefinder
 * balloons (`rangefinder-balloon`), or entities flagged `aerialSpotter: true`.
 */
export function isAerialSpotter(entity) {
    if (isAirEntity(entity)) return true;
    const building = entity?.getComponent?.(BuildingComponent);
    if (building?.aerialSpotter === true) return true;
    if (building?.buildingType && AERIAL_SPOTTER_BUILDINGS.includes(building.buildingType)) return true;
    const unit = entity?.getComponent?.(UnitComponent);
    if (unit?.unitType && AERIAL_SPOTTER_BUILDINGS.includes(unit.unitType)) return true;
    return false;
}

/** True iff `tileMap` exposes elevation queries or an elevation array. */
export function hasElevationData(tileMap) {
    return Boolean(tileMap && (typeof tileMap.getElevation === "function" || tileMap.elevation));
}

/** Tile elevation at `(tx, ty)`, or `0` when absent/out of bounds. */
export function tileElevationOf(tileMap, tx, ty) {
    if (!tileMap) return 0;
    if (typeof tileMap.getElevation === "function") return tileMap.getElevation(tx, ty);
    if (tileMap.elevation && tx >= 0 && ty >= 0 && tx < tileMap.width && ty < tileMap.height) {
        return tileMap.elevation[ty * tileMap.width + tx] || 0;
    }
    return 0;
}

/** Tile terrain id at `(tx, ty)`, defaulting to `TERRAIN.GROUND`. */
export function tileTerrainOf(tileMap, tx, ty) {
    if (!tileMap) return TERRAIN.GROUND;
    if (typeof tileMap.getTerrain === "function") return tileMap.getTerrain(tx, ty);
    if (tileMap.terrain && tx >= 0 && ty >= 0 && tx < tileMap.width && ty < tileMap.height) {
        return tileMap.terrain[ty * tileMap.width + tx];
    }
    return TERRAIN.GROUND;
}

/** Elevation treating `TERRAIN.CLIFF` tiles as at least height `1` even when raw elevation is `0`. */
export function effectiveCliffElevation(tileMap, tx, ty) {
    const raw = tileElevationOf(tileMap, tx, ty);
    return tileTerrainOf(tileMap, tx, ty) === TERRAIN.CLIFF ? Math.max(1, raw) : raw;
}

/**
 * True iff stepping from `(prevX, prevY)` into `(curX, curY)` crosses a cliff
 * or higher rock ridge strictly above `baseElev`. Ramps and bridges remain open.
 */
export function isHigherCliffStep(tileMap, prevX, prevY, curX, curY, baseElev) {
    if (!hasElevationData(tileMap)) return false;
    if (typeof tileMap.inBounds === "function" && !tileMap.inBounds(curX, curY)) return false;
    if (tileTerrainOf(tileMap, curX, curY) === TERRAIN.CLIFF) {
        return Math.max(1, tileElevationOf(tileMap, curX, curY)) > baseElev;
    }
    const curElev = tileElevationOf(tileMap, curX, curY);
    if (curElev <= baseElev) return false;
    const prevElev = tileElevationOf(tileMap, prevX, prevY);
    if (curElev > prevElev) {
        return typeof tileMap.isCliffEdge === "function"
            ? tileMap.isCliffEdge(prevX, prevY, curX, curY)
            : true;
    }
    return false;
}

/** True iff `entity` is a finished solid concrete blast wall that blocks flat direct fire. */
export function isSolidBlastWall(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const b = entity.getComponent?.(BuildingComponent);
    if (!b || b.constructing || b.buried) return false;
    if (b.blocksDirectFire === true) return true;
    if (b.blocksDirectFire === false) return false;
    const type = b.buildingType || "";
    if (NON_SOLID_BARRIER_TYPES.includes(type)) return false;
    const isWall = b.isWall ?? (SOLID_WALL_TYPES.includes(type) || hasBuildingCapability(type, "wall"));
    if (!isWall) return false;
    const armor = entity.getComponent?.(HealthComponent)?.armorType;
    if (armor && armor !== "none" && armor !== "concrete") return false;
    return true;
}

/** Build a fast `"tx,ty" -> wallEntity` lookup map over active solid concrete blast walls. */
export function buildWallLookup(world, tileMap = null, tileSize = DEFAULT_TILE_SIZE) {
    const map = new Map();
    const entities = world?.entities;
    if (!entities) return map;
    const ts = tileMap?.tileSize || tileSize || DEFAULT_TILE_SIZE;

    for (const entity of entities) {
        if (!isSolidBlastWall(entity)) continue;
        const tr = entity.getComponent?.(TransformComponent);
        const b = entity.getComponent?.(BuildingComponent);
        if (tr) {
            const halfW = (b?.footprintWidth || ts) / 2;
            const halfH = (b?.footprintHeight || ts) / 2;
            const minTx = Math.floor((tr.x - halfW + 1e-6) / ts);
            const maxTx = Math.floor((tr.x + halfW - 1e-6) / ts);
            const minTy = Math.floor((tr.y - halfH + 1e-6) / ts);
            const maxTy = Math.floor((tr.y + halfH - 1e-6) / ts);
            for (let ty = minTy; ty <= maxTy; ty++) {
                for (let tx = minTx; tx <= maxTx; tx++) {
                    const key = `${tx},${ty}`;
                    if (!map.has(key)) map.set(key, entity);
                }
            }
        }
        const cells = tileMap?.buildingFootprints?.get?.(entity.id);
        if (Array.isArray(cells)) {
            for (let i = 0; i < cells.length; i++) {
                const { tx, ty } = cells[i];
                const key = `${tx},${ty}`;
                if (!map.has(key)) map.set(key, entity);
            }
        }
    }

    return map;
}

/**
 * Deterministic Amanatides-Woo 2D grid ray traversal from floating tile coords
 * `(gx0, gy0)` to `(gx1, gy1)`. Stops and returns the first non-null value
 * produced by `onStep(prevX, prevY, nextX, nextY, tCross)`.
 */
export function traceGridRay(gx0, gy0, gx1, gy1, onStep) {
    let tx = Math.floor(gx0);
    let ty = Math.floor(gy0);
    const endTx = Math.floor(gx1);
    const endTy = Math.floor(gy1);
    if (tx === endTx && ty === endTy) return null;

    const dx = gx1 - gx0;
    const dy = gy1 - gy0;
    const stepX = dx > 0 ? 1 : (dx < 0 ? -1 : 0);
    const stepY = dy > 0 ? 1 : (dy < 0 ? -1 : 0);
    const tDeltaX = stepX !== 0 ? Math.abs(1 / dx) : Infinity;
    const tDeltaY = stepY !== 0 ? Math.abs(1 / dy) : Infinity;
    let tMaxX = stepX > 0 ? (tx + 1 - gx0) / dx : (stepX < 0 ? (tx - gx0) / dx : Infinity);
    let tMaxY = stepY > 0 ? (ty + 1 - gy0) / dy : (stepY < 0 ? (ty - gy0) / dy : Infinity);

    const maxSteps = Math.abs(endTx - tx) + Math.abs(endTy - ty) + 3;
    for (let steps = 0; (tx !== endTx || ty !== endTy) && steps < maxSteps; steps++) {
        const prevX = tx;
        const prevY = ty;
        if (stepX !== 0 && stepY !== 0 && Math.abs(tMaxX - tMaxY) <= 1e-9) {
            const tCross = tMaxX;
            if (tCross > 1 + 1e-9) break;
            const flankA = onStep(prevX, prevY, prevX + stepX, prevY, tCross);
            const flankB = onStep(prevX, prevY, prevX, prevY + stepY, tCross);
            if (flankA !== null && flankB !== null) return flankA;
            tx += stepX;
            ty += stepY;
            tMaxX += tDeltaX;
            tMaxY += tDeltaY;
            const diagHit = onStep(prevX, prevY, tx, ty, tCross);
            if (diagHit !== null) return diagHit;
        } else if (tMaxX < tMaxY) {
            const tCross = tMaxX;
            if (tCross > 1 + 1e-9) break;
            tx += stepX;
            tMaxX += tDeltaX;
            const hit = onStep(prevX, prevY, tx, ty, tCross);
            if (hit !== null) return hit;
        } else {
            const tCross = tMaxY;
            if (tCross > 1 + 1e-9) break;
            ty += stepY;
            tMaxY += tDeltaY;
            const hit = onStep(prevX, prevY, tx, ty, tCross);
            if (hit !== null) return hit;
        }
    }
    return null;
}

/** True iff an observer at `(cx, cy)` with elevation `obsElev` has unoccluded sight to `(tx, ty)`. */
export function hasSightLineToTile(tileMap, cx, cy, obsElev, tx, ty) {
    if (!hasElevationData(tileMap) || (cx === tx && cy === ty)) return true;
    return traceGridRay(
        cx + 0.5,
        cy + 0.5,
        tx + 0.5,
        ty + 0.5,
        (px, py, nx, ny) => (isHigherCliffStep(tileMap, px, py, nx, ny, obsElev) ? true : null)
    ) === null;
}

/**
 * Trace a flat direct-fire segment from `(startX, startY)` to `(endX, endY)`.
 * Returns `{ kind: 'cliff'|'wall', tileX, tileY, x, y, blocker }` for the first
 * higher cliff edge or solid concrete blast wall blocking the line, or `null`.
 */
export function traceDirectFireObstacle({
    startX,
    startY,
    endX,
    endY,
    startElevation = null,
    attacker = null,
    target = null,
    tileMap = null,
    world = null,
    wallLookup = undefined,
    tileSize = DEFAULT_TILE_SIZE
} = {}) {
    if (isAirEntity(attacker) || isAirEntity(target)) return null;
    const ts = tileMap?.tileSize || tileSize || DEFAULT_TILE_SIZE;
    const gx0 = startX / ts;
    const gy0 = startY / ts;
    const gx1 = endX / ts;
    const gy1 = endY / ts;
    const baseElev = startElevation !== null && startElevation !== undefined
        ? startElevation
        : (hasElevationData(tileMap) ? tileElevationOf(tileMap, Math.floor(gx0), Math.floor(gy0)) : 0);
    const walls = wallLookup !== undefined
        ? wallLookup
        : (world ? buildWallLookup(world, tileMap, ts) : null);

    return traceGridRay(gx0, gy0, gx1, gy1, (px, py, nx, ny, t) => {
        const tHit = Math.max(0, Math.min(1, t));
        if (isHigherCliffStep(tileMap, px, py, nx, ny, baseElev)) {
            return {
                kind: "cliff",
                tileX: nx,
                tileY: ny,
                x: startX + (endX - startX) * tHit,
                y: startY + (endY - startY) * tHit,
                blocker: null
            };
        }
        let wall = walls ? (walls.get(`${nx},${ny}`) ?? null) : null;
        if (!wall && typeof tileMap?.getBuildingAt === "function" && typeof world?.getEntityById === "function") {
            const bId = tileMap.getBuildingAt(nx, ny);
            if (bId) {
                const candidate = world.getEntityById(bId);
                if (isSolidBlastWall(candidate)) wall = candidate;
            }
        }
        if (wall && wall !== attacker && wall !== target) {
            return {
                kind: "wall",
                tileX: nx,
                tileY: ny,
                x: startX + (endX - startX) * tHit,
                y: startY + (endY - startY) * tHit,
                blocker: wall
            };
        }
        return null;
    });
}

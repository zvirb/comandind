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

/** True iff `tileMap` exposes elevation queries or a terrain height/elevation array. */
export function hasElevationData(tileMap) {
    return Boolean(
        tileMap && (
            typeof tileMap.getHeight === "function"
            || typeof tileMap.getElevation === "function"
            || tileMap.terrainHeight
            || tileMap.elevation
        )
    );
}

/** Signed tile height/elevation at `(tx, ty)`, or `0` when absent/out of bounds. */
export function tileElevationOf(tileMap, tx, ty) {
    if (!tileMap) return 0;
    if (typeof tileMap.getHeight === "function") return tileMap.getHeight(tx, ty);
    if (typeof tileMap.getElevation === "function") return tileMap.getElevation(tx, ty);
    const arr = tileMap.terrainHeight ?? tileMap.elevation;
    if (arr && tx >= 0 && ty >= 0 && tx < tileMap.width && ty < tileMap.height) {
        return arr[ty * tileMap.width + tx] || 0;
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

/** Is any of the tiles (x0, y0)..(x1, y1) higher than `baseElev`? If not, no cliff there can block a line from it. */
export function anyHigherTile(tileMap, baseElev, x0, y0, x1, y1) {
    for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
            if (effectiveCliffElevation(tileMap, tx, ty) > baseElev) return true;
        }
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

const NON_BLOCKING_BUILDING_TYPES = Object.freeze([
    ...NON_SOLID_BARRIER_TYPES,
    "minefield",
    "pylon"
]);

/**
 * True iff `entity` is a finished standing building (non-wall, non-flat, solid)
 * that stops flat direct-fire shots and absorbs the hit (C22).
 */
export function isBlockingBuilding(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const b = entity.getComponent?.(BuildingComponent);
    if (!b || b.constructing || b.buried || b.flat || b.blocksGround === false) return false;
    if (b.blocksDirectFire === false) return false;
    const health = entity.getComponent?.(HealthComponent);
    if (health?.isDead) return false;
    if (entity.hasComponent?.("LinePostComponent")) return false;
    if (isSolidBlastWall(entity)) return false;
    const type = b.buildingType || "";
    if (NON_BLOCKING_BUILDING_TYPES.includes(type)) return false;
    if (b.isWall === true) return false;
    return true;
}

/** Deterministic integer hash matching `terrainVariety.js` without importing rendering modules. */
function treeTileRandom(x, y, salt = 0) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(salt + 1, 1442695041);
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h = Math.imul(h ^ (h >>> 13), 3266489917);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Number of trees standing on forest tile `(tx, ty)` (1 or 2, matching `treesOn` density). */
export function treesCountAtTile(tx, ty) {
    return treeTileRandom(tx, ty, 29) < 0.3 ? 2 : 1;
}

/** Pack tile coordinates into a collision-free integer key for fast lookup without string allocation. */
export function packTileKey(tx, ty) {
    return ((ty + 512) << 12) | ((tx + 512) & 0xfff);
}

/**
 * 2D slab segment-vs-AABB intersection. Returns entry parameter `t` in `[0, 1]`,
 * or `null` when the segment misses the box.
 */
export function intersectSegmentAABB(x0, y0, x1, y1, minX, maxX, minY, maxY) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    let tMin = 0;
    let tMax = 1;

    if (Math.abs(dx) <= 1e-9) {
        if (x0 < minX || x0 > maxX) return null;
    } else {
        const inv = 1 / dx;
        let t1 = (minX - x0) * inv;
        let t2 = (maxX - x0) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) return null;
    }

    if (Math.abs(dy) <= 1e-9) {
        if (y0 < minY || y0 > maxY) return null;
    } else {
        const inv = 1 / dy;
        let t1 = (minY - y0) * inv;
        let t2 = (maxY - y0) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) return null;
    }

    return tMin >= 0 && tMin <= 1 ? tMin : null;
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
 * Build a numeric-keyed spatial lookup of active solid walls and standing
 * buildings for fast ray occlusion tests (C16 + C22).
 */
export function buildObstacleLookup(world, tileMap = null, tileSize = DEFAULT_TILE_SIZE) {
    const byTile = new Map();
    const entities = world?.entities;
    if (!entities) return { byTile, isEmpty: true };
    const ts = tileMap?.tileSize || tileSize || DEFAULT_TILE_SIZE;

    const addEntry = (tx, ty, entry) => {
        const key = packTileKey(tx, ty);
        let list = byTile.get(key);
        if (!list) {
            list = [];
            byTile.set(key, list);
        }
        if (!list.includes(entry)) list.push(entry);
    };

    for (const entity of entities) {
        let kind = null;
        if (isSolidBlastWall(entity)) kind = "wall";
        else if (isBlockingBuilding(entity)) kind = "building";
        else {
            const sw = entity.getComponent?.("ShipWreckComponent");
            if (sw && !sw.cleared && sw.providesCover && Array.isArray(sw.tiles) && sw.tiles.length > 0) {
                for (let i = 0; i < sw.tiles.length; i++) {
                    const t = sw.tiles[i];
                    const wEntry = {
                        kind: "wall",
                        entity,
                        minX: t.tx * ts,
                        maxX: (t.tx + 1) * ts,
                        minY: t.ty * ts,
                        maxY: (t.ty + 1) * ts
                    };
                    addEntry(t.tx, t.ty, wEntry);
                }
                continue;
            }
        }
        if (!kind) continue;

        const tr = entity.getComponent?.(TransformComponent);
        const b = entity.getComponent?.(BuildingComponent);
        const cells = tileMap?.buildingFootprints?.get?.(entity.id);
        let minX, maxX, minY, maxY;
        if (tr) {
            const halfW = (b?.footprintWidth || ts) / 2;
            const halfH = (b?.footprintHeight || ts) / 2;
            minX = tr.x - halfW;
            maxX = tr.x + halfW;
            minY = tr.y - halfH;
            maxY = tr.y + halfH;
        } else if (Array.isArray(cells) && cells.length > 0) {
            minX = Infinity; maxX = -Infinity; minY = Infinity; maxY = -Infinity;
            for (let i = 0; i < cells.length; i++) {
                minX = Math.min(minX, cells[i].tx * ts);
                maxX = Math.max(maxX, (cells[i].tx + 1) * ts);
                minY = Math.min(minY, cells[i].ty * ts);
                maxY = Math.max(maxY, (cells[i].ty + 1) * ts);
            }
        } else {
            continue;
        }

        const entry = { kind, entity, minX, maxX, minY, maxY };
        if (tr) {
            const minTx = Math.floor((minX + 1e-6) / ts);
            const maxTx = Math.floor((maxX - 1e-6) / ts);
            const minTy = Math.floor((minY + 1e-6) / ts);
            const maxTy = Math.floor((maxY - 1e-6) / ts);
            for (let ty = minTy; ty <= maxTy; ty++) {
                for (let tx = minTx; tx <= maxTx; tx++) {
                    addEntry(tx, ty, entry);
                }
            }
        }
        if (Array.isArray(cells)) {
            for (let i = 0; i < cells.length; i++) {
                addEntry(cells[i].tx, cells[i].ty, entry);
            }
        }
    }

    return { byTile, isEmpty: byTile.size === 0 };
}

const WORLD_OBSTACLE_CACHE = new WeakMap();

/** Return a cached obstacle lookup for `(world.tick, world.entities.size)`. */
export function getWorldObstacleLookup(world, tileMap = null, tileSize = DEFAULT_TILE_SIZE) {
    if (!world) return null;
    const tick = world.tick ?? -1;
    const entityCount = world.entities?.size ?? 0;
    const cached = WORLD_OBSTACLE_CACHE.get(world);
    if (cached && cached.tick === tick && cached.entityCount === entityCount && cached.tileSize === (tileMap?.tileSize || tileSize || DEFAULT_TILE_SIZE)) {
        return cached.lookup;
    }
    const ts = tileMap?.tileSize || tileSize || DEFAULT_TILE_SIZE;
    const lookup = buildObstacleLookup(world, tileMap, ts);
    WORLD_OBSTACLE_CACHE.set(world, { tick, entityCount, tileSize: ts, lookup });
    return lookup;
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
 * Returns `{ kind: 'cliff'|'wall'|'building'|'woods', tileX, tileY, x, y, blocker }`
 * for the first blocking obstacle along the line, or `null`.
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
    obstacleLookup = undefined,
    checkWoods = false,
    rng = null,
    treeBlockChance = 0.22,
    originX = startX,
    originY = startY,
    tileSize = DEFAULT_TILE_SIZE
} = {}) {
    if (isAirEntity(attacker) || isAirEntity(target)) return null;
    const ts = tileMap?.tileSize || tileSize || DEFAULT_TILE_SIZE;
    const obsLookup = obstacleLookup !== undefined
        ? obstacleLookup
        : (world ? getWorldObstacleLookup(world, tileMap, ts) : null);
    const hasMap = Boolean(tileMap);
    const hasElev = hasElevationData(tileMap);
    const hasExplicitWalls = Boolean(wallLookup && wallLookup.size > 0);
    const hasObs = Boolean(obsLookup && !obsLookup.isEmpty);
    const canQueryBuilding = typeof tileMap?.getBuildingAt === "function" && typeof world?.getEntityById === "function";

    if (!checkWoods && !hasElev && !hasObs && !hasExplicitWalls && !canQueryBuilding) {
        return null;
    }

    const gx0 = startX / ts;
    const gy0 = startY / ts;
    const gx1 = endX / ts;
    const gy1 = endY / ts;
    const originTx = Math.floor(originX / ts);
    const originTy = Math.floor(originY / ts);
    const baseElev = startElevation !== null && startElevation !== undefined
        ? startElevation
        : (hasElev ? tileElevationOf(tileMap, Math.floor(gx0), Math.floor(gy0)) : 0);

    return traceGridRay(gx0, gy0, gx1, gy1, (px, py, nx, ny, t) => {
        const tHit = Math.max(0, Math.min(1, t));
        if (hasElev && isHigherCliffStep(tileMap, px, py, nx, ny, baseElev)) {
            return {
                kind: "cliff",
                tileX: nx,
                tileY: ny,
                x: startX + (endX - startX) * tHit,
                y: startY + (endY - startY) * tHit,
                blocker: null
            };
        }

        if (hasObs) {
            const entries = obsLookup.byTile.get(packTileKey(nx, ny));
            if (entries) {
                let bestT = Infinity;
                let bestEntry = null;
                for (let i = 0; i < entries.length; i++) {
                    const entry = entries[i];
                    if (entry.entity === attacker || entry.entity === target) continue;
                    const hitT = intersectSegmentAABB(
                        startX, startY, endX, endY,
                        entry.minX, entry.maxX, entry.minY, entry.maxY
                    );
                    if (hitT !== null && hitT < bestT) {
                        bestT = hitT;
                        bestEntry = entry;
                    }
                }
                if (bestEntry) {
                    return {
                        kind: bestEntry.kind,
                        tileX: nx,
                        tileY: ny,
                        x: startX + (endX - startX) * bestT,
                        y: startY + (endY - startY) * bestT,
                        blocker: bestEntry.entity
                    };
                }
            }
        }

        if (hasExplicitWalls) {
            const wall = wallLookup.get(`${nx},${ny}`) ?? null;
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
        }

        if (canQueryBuilding) {
            const bId = tileMap.getBuildingAt(nx, ny);
            if (bId) {
                const candidate = world.getEntityById(bId);
                if (candidate && candidate !== attacker && candidate !== target) {
                    if (isSolidBlastWall(candidate)) {
                        return {
                            kind: "wall",
                            tileX: nx,
                            tileY: ny,
                            x: startX + (endX - startX) * tHit,
                            y: startY + (endY - startY) * tHit,
                            blocker: candidate
                        };
                    }
                    if (isBlockingBuilding(candidate)) {
                        return {
                            kind: "building",
                            tileX: nx,
                            tileY: ny,
                            x: startX + (endX - startX) * tHit,
                            y: startY + (endY - startY) * tHit,
                            blocker: candidate
                        };
                    }
                }
            }
        }

        if (checkWoods && hasMap && tileTerrainOf(tileMap, nx, ny) === TERRAIN.TREES) {
            if (!(nx === originTx && ny === originTy)) {
                const trees = treesCountAtTile(nx, ny);
                for (let k = 0; k < trees; k++) {
                    const r = rng ? rng() : 1;
                    if (r < treeBlockChance) {
                        return {
                            kind: "woods",
                            tileX: nx,
                            tileY: ny,
                            x: startX + (endX - startX) * tHit,
                            y: startY + (endY - startY) * tHit,
                            blocker: null,
                            trees
                        };
                    }
                }
            }
        }

        return null;
    });
}

/**
 * A pair comes out of the forest when a herd is gone (M50).
 *
 * Pure deterministic module: no PIXI, DOM, or JSON imports (Node v20 worker safe).
 * Remembers every wild herd a map started with inside `match.wildHerds` (plain
 * JSON-safe records saved/loaded automatically by SaveLoad.js). Whenever a
 * remembered herd drops below 2 grown/live wild animals (0 wiped out or 1 lone
 * survivor), a fresh pair of 2 grown animals walks out of the nearest qualifying
 * forest (>= 8 tree tiles, unburnt, clear of units/buildings within 10 tiles,
 * walkable to the pasture) after 2, 4, then 8 minutes (resetting to 2 once the
 * herd recovers to 4).
 */

import { GROW_SECONDS, wildSpeciesForBiome } from "../../game/livestock.js";
import { TERRAIN } from "../../map/TileMap.js";
import { builtTiles } from "./builtTiles.js";
import { isWalkable } from "./animalWalk.js";
import { AnimalComponent } from "../ResourceComponents.js";
import { BuildingComponent, TransformComponent, UnitComponent } from "../Component.js";

export const RESPAWN_WAIT_TIERS_SEC = Object.freeze([120, 240, 480]); // 2, 4, 8 minutes
export const RECOVER_HERD_SIZE = 4;
export const FOREST_MIN_TILES = 8;
export const UNIT_CLEAR_RADIUS_TILES = 10;

const PASTURE_TERRAIN = new Set([TERRAIN.GROUND, TERRAIN.EARTH]);
const COVER_FALLBACK_TERRAIN = new Set([TERRAIN.SHORE, TERRAIN.CLIFF, TERRAIN.EARTH]);

function tileKey(x, y) {
    return `${x},${y}`;
}

function getTerrainSafe(tileMap, x, y) {
    if (!tileMap?.inBounds?.(x, y)) return -1;
    return tileMap.getTerrain(x, y);
}

function isTileWalkableSafe(tileMap, x, y) {
    if (!tileMap?.inBounds?.(x, y)) return false;
    return isWalkable(tileMap, x, y);
}

/**
 * Remember all initial wild herds for a match (never duplicates an existing id).
 */
export function registerWildHerds(match, herds = [], biome = "temperate", tileSize = 48) {
    if (!match || !Array.isArray(herds)) return [];
    if (!Array.isArray(match.wildHerds)) match.wildHerds = [];
    const seen = new Set(match.wildHerds.map((r) => r.id));
    const species = wildSpeciesForBiome(biome);

    herds.forEach((herd, h) => {
        if (!herd || seen.has(herd.id)) return;
        seen.add(herd.id);
        match.wildHerds.push({
            id: herd.id,
            species: herd.species || species,
            biome,
            homeTileX: Math.round((Number(herd.x) || 0) + (Number(herd.width) || 1) / 2),
            homeTileY: Math.round((Number(herd.y) || 0) + (Number(herd.height) || 1) / 2),
            width: Number(herd.width) || 2,
            height: Number(herd.height) || 2,
            tileSize: Number(tileSize) || 48,
            waitTier: 0,
            waitRemainingSec: 0,
            pendingRespawn: false,
            spawnCount: 0,
            seed: (h + 1) * 10000
        });
    });
    return match.wildHerds;
}

/**
 * Returns `homeTile` if free walkable pasture, otherwise spirals outward to
 * find the nearest unbuilt GROUND/EARTH tile.
 */
export function findFreePasture(tileMap, homeTile, builtTileSet = new Set()) {
    const hx = Math.round(Number(homeTile?.x) || 0);
    const hy = Math.round(Number(homeTile?.y) || 0);
    const ok = (x, y) => {
        if (!tileMap?.inBounds?.(x, y)) return false;
        const idx = tileMap.index ? tileMap.index(x, y) : tileKey(x, y);
        if (builtTileSet.has(idx) || builtTileSet.has(tileKey(x, y))) return false;
        return PASTURE_TERRAIN.has(getTerrainSafe(tileMap, x, y)) && isTileWalkableSafe(tileMap, x, y);
    };

    if (ok(hx, hy)) return { x: hx, y: hy };
    const maxR = Math.max(tileMap?.width || 32, tileMap?.height || 32);
    for (let r = 1; r <= maxR; r++) {
        for (let dx = -r; dx <= r; dx++) {
            for (let dy = -r; dy <= r; dy++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                if (ok(hx + dx, hy + dy)) return { x: hx + dx, y: hy + dy };
            }
        }
    }
    return { x: hx, y: hy };
}

function buildWalkableReach(tileMap, destTile) {
    const reachable = new Set();
    const dx0 = Math.round(destTile.x);
    const dy0 = Math.round(destTile.y);
    if (!tileMap?.inBounds?.(dx0, dy0)) return reachable;
    const queue = [[dx0, dy0]];
    reachable.add(tileKey(dx0, dy0));
    let head = 0;

    while (head < queue.length) {
        const [x, y] = queue[head++];
        const neighbors = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
        for (const [nx, ny] of neighbors) {
            if (!tileMap.inBounds(nx, ny)) continue;
            const k = tileKey(nx, ny);
            if (reachable.has(k)) continue;
            if (!isTileWalkableSafe(tileMap, nx, ny)) continue;
            reachable.add(k);
            queue.push([nx, ny]);
        }
    }
    return reachable;
}

function isClearOfOccupied(x, y, occupiedTiles) {
    for (const o of occupiedTiles) {
        if (!o) continue;
        if (Math.hypot((Number(o.x) || 0) - x, (Number(o.y) || 0) - y) < UNIT_CLEAR_RADIUS_TILES) {
            return false;
        }
    }
    return true;
}

function isBurnt(burntTiles, x, y, tileMap) {
    if (!burntTiles) return false;
    if (burntTiles.has(tileKey(x, y))) return true;
    if (tileMap?.index && burntTiles.has(tileMap.index(x, y))) return true;
    return false;
}

/**
 * Find the best valid spawn tile from which a fresh pair steps out:
 *   1. Nearest edge tile of a connected forest (`TERRAIN.TREES`) with >= 8 unburnt tiles,
 *      clear of units/buildings within 10 tiles, walkable to `destTile`.
 *   2. Nearest climate cover feature (`SHORE`, etc.) clear of units & walkable.
 *   3. Nearest walkable map-edge tile clear of units & walkable.
 * Returns `null` if no cover or map edge can reach `destTile` (e.g. walled island).
 */
export function findHerdSpawnFeature(tileMap, destTile, {
    burntTiles = new Set(),
    occupiedTiles = [],
    canWalkFn = null
} = {}) {
    if (!tileMap) return null;
    const width = tileMap.width || 0;
    const height = tileMap.height || 0;
    const reachable = canWalkFn ? null : buildWalkableReach(tileMap, destTile);
    const canReach = (x, y) => canWalkFn ? canWalkFn(x, y, destTile.x, destTile.y) : reachable.has(tileKey(x, y));

    // Step A: Connected unburnt forest components >= FOREST_MIN_TILES
    const visited = new Set();
    let bestForest = null;
    let bestForestDist = Infinity;

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const k = tileKey(x, y);
            if (visited.has(k)) continue;
            if (getTerrainSafe(tileMap, x, y) !== TERRAIN.TREES) continue;
            if (isBurnt(burntTiles, x, y, tileMap)) continue;

            // Flood-fill component
            const comp = [];
            const q = [[x, y]];
            visited.add(k);
            let head = 0;
            while (head < q.length) {
                const [cx, cy] = q[head++];
                comp.push([cx, cy]);
                for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
                    if (!tileMap.inBounds(nx, ny)) continue;
                    const nk = tileKey(nx, ny);
                    if (visited.has(nk)) continue;
                    if (getTerrainSafe(tileMap, nx, ny) !== TERRAIN.TREES) continue;
                    if (isBurnt(burntTiles, nx, ny, tileMap)) continue;
                    visited.add(nk);
                    q.push([nx, ny]);
                }
            }
            if (comp.length < FOREST_MIN_TILES) continue;

            // Check edge tiles of this qualifying forest
            for (const [cx, cy] of comp) {
                if (!isClearOfOccupied(cx, cy, occupiedTiles)) continue;
                const dist = Math.hypot(cx - destTile.x, cy - destTile.y);
                if (dist >= bestForestDist) continue;
                // Forest tile itself or adjacent exit tile must be walkable & reach dest
                const isEdge = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]
                    .some(([nx, ny]) => tileMap.inBounds(nx, ny) && getTerrainSafe(tileMap, nx, ny) !== TERRAIN.TREES && isTileWalkableSafe(tileMap, nx, ny));
                if (!isEdge) continue;
                if (canReach(cx, cy)) {
                    bestForestDist = dist;
                    bestForest = { x: cx, y: cy, kind: "forest" };
                }
            }
        }
    }
    if (bestForest) return bestForest;

    // Step B: Climate cover fallback (shore/reeds/etc. if walkable)
    let bestCover = null;
    let bestCoverDist = Infinity;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const t = getTerrainSafe(tileMap, x, y);
            if (!COVER_FALLBACK_TERRAIN.has(t)) continue;
            if (t === TERRAIN.EARTH) continue; // open earth is not cover
            if (isBurnt(burntTiles, x, y, tileMap)) continue;
            if (!isClearOfOccupied(x, y, occupiedTiles)) continue;
            if (!isTileWalkableSafe(tileMap, x, y)) continue;
            const dist = Math.hypot(x - destTile.x, y - destTile.y);
            if (dist < bestCoverDist && canReach(x, y)) {
                bestCoverDist = dist;
                bestCover = { x, y, kind: "cover" };
            }
        }
    }
    if (bestCover) return bestCover;

    // Step C: Walkable map edge fallback (desert without trees, etc.)
    let bestEdge = null;
    let bestEdgeDist = Infinity;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const onEdge = x === 0 || y === 0 || x === width - 1 || y === height - 1;
            if (!onEdge) continue;
            if (isBurnt(burntTiles, x, y, tileMap)) continue;
            if (!isClearOfOccupied(x, y, occupiedTiles)) continue;
            if (!isTileWalkableSafe(tileMap, x, y)) continue;
            const dist = Math.hypot(x - destTile.x, y - destTile.y);
            if (dist < bestEdgeDist && canReach(x, y)) {
                bestEdgeDist = dist;
                bestEdge = { x, y, kind: "edge" };
            }
        }
    }
    return bestEdge;
}

function collectOccupiedTiles(world, tileSize) {
    const out = [];
    for (const e of world?.entities ?? []) {
        if (!e?.active || e.destroyed) continue;
        if (!e.hasComponent?.(UnitComponent) && !e.hasComponent?.(BuildingComponent)) continue;
        const at = e.getComponent?.(TransformComponent);
        if (!at) continue;
        out.push({ x: at.x / tileSize, y: at.y / tileSize });
    }
    return out;
}

/**
 * Step respawn timers for all remembered wild herds in `herdSystem.match.wildHerds`.
 * Never creates more wild herds than the map started with.
 */
export function stepWildHerdRespawn(herdSystem, dtSec) {
    const herds = herdSystem?.match?.wildHerds;
    if (!Array.isArray(herds) || herds.length === 0) return [];
    const dt = Math.max(0, Number(dtSec) || 0);
    const tileMap = herdSystem.tileMap;
    const tileSize = tileMap?.tileSize || 48;
    const spawned = [];

    // Count live wild animals (farmId === null) per remembered herd id
    const liveCounts = new Map();
    const wildAnimals = typeof herdSystem.animalsOf === "function" ? herdSystem.animalsOf(null) : [];
    for (const entity of wildAnimals) {
        const a = entity?.getComponent?.(AnimalComponent);
        if (!a) continue;
        liveCounts.set(a.herd, (liveCounts.get(a.herd) || 0) + 1);
    }

    let occupiedCache = null;
    let builtCache = null;

    for (const rec of herds) {
        const live = liveCounts.get(rec.id) || 0;
        if (live >= RECOVER_HERD_SIZE) {
            rec.waitTier = 0;
            rec.waitRemainingSec = 0;
            rec.pendingRespawn = false;
            continue;
        }
        if (live >= 2) {
            rec.pendingRespawn = false;
            continue;
        }

        // Fewer than 2 animals (wiped out or lone survivor) -> countdown
        if (!rec.pendingRespawn) {
            rec.pendingRespawn = true;
            rec.waitRemainingSec = RESPAWN_WAIT_TIERS_SEC[rec.waitTier] ?? RESPAWN_WAIT_TIERS_SEC[2];
        }
        rec.waitRemainingSec = Math.max(0, rec.waitRemainingSec - dt);
        if (rec.waitRemainingSec > 0) continue;

        if (!occupiedCache) occupiedCache = collectOccupiedTiles(herdSystem.world, tileSize);
        if (!builtCache) builtCache = herdSystem.world ? builtTiles(herdSystem.world, tileMap) : new Set();

        const destTile = findFreePasture(tileMap, { x: rec.homeTileX, y: rec.homeTileY }, builtCache);
        const spawn = findHerdSpawnFeature(tileMap, destTile, {
            burntTiles: herdSystem.match?.burntTiles || new Set(),
            occupiedTiles: occupiedCache
        });
        if (!spawn) {
            // Try again shortly without burning a tier
            rec.waitRemainingSec = 30;
            continue;
        }

        const destWorld = { x: (destTile.x + 0.5) * tileSize, y: (destTile.y + 0.5) * tileSize };
        const spawnWorldX = (spawn.x + 0.5) * tileSize;
        const spawnWorldY = (spawn.y + 0.5) * tileSize;
        const baseSeed = rec.seed + rec.spawnCount * 97;

        for (let i = 0; i < 2; i++) {
            const rawX = spawnWorldX + (i === 0 ? -4 : 4);
            const rawY = spawnWorldY + (i === 0 ? -3 : 3);
            const ok = isTileWalkableSafe(tileMap, Math.floor(rawX / tileSize), Math.floor(rawY / tileSize));
            herdSystem.entityFactory.createAnimal(
                rec.species,
                ok ? rawX : spawnWorldX,
                ok ? rawY : spawnWorldY,
                { herd: rec.id, home: destWorld, age: GROW_SECONDS, seed: baseSeed + i }
            );
        }

        rec.spawnCount += 1;
        rec.waitTier = Math.min(RESPAWN_WAIT_TIERS_SEC.length - 1, rec.waitTier + 1);
        rec.pendingRespawn = false;
        rec.waitRemainingSec = 0;
        spawned.push({ herdId: rec.id, kind: spawn.kind, spawnTile: spawn, destTile });
    }
    return spawned;
}

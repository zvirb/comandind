import { createNoise2D } from "simplex-noise";
import { createRngFn } from "../core/seededRandom.js";
import { DEFAULT_TILE_SIZE, TERRAIN, TILE_FLAGS, TERRAIN_COST, TileMap, stampStripMineOnTileMap } from "./TileMap.js";
import { NavMap } from "../pathfinding/NavMap.js";
import { PLATEAU_RAMP_WIDTH, RAMP_AXIS_EW, RAMP_AXIS_NS, ensurePlateauAccess, limitHeightSteps, openHeightLevels, quantizeHeight } from "./heightField.js";
import { loadMapFile } from "./mapFormat.js";
import { createStripMineSite, shiftStripMineSite } from "./stripMines.js";
import {
    createBlossomTree,
    createDieselSeep,
    createWildHerd,
    shiftBolideCrater,
    shiftDieselSeep,
    shiftMarineOilSeep
} from "./mapFeatures.js";
import { mapDataToTileGrid, mapTileStringToTerrain, normalizeBiome, tileHash } from "../rendering/terrainChunkMath.js";

/** Starting square campaign mission map size (Q61). */
export const FIRST_CAMPAIGN_MAP_SIZE = 128;
/** Mission 1..4 doubling progression on one growing map (Q57, Q61). */
export const CAMPAIGN_MISSION_SIZES = Object.freeze([128, 256, 512, 1024]);

/** Tiles of free ground the largest vehicle needs from side to side: the builder at three times its old size. */
export const LARGEST_VEHICLE_WIDTH = 3;
/** Tiles of open water a cruiser needs when keeping a sea connected across a grown map border (NV08). */
export const CRUISER_SEAM_WIDTH = 4;
/** Land crossings and ramps opened across a seam: as wide as a plateau ramp (M70). */
export const SEAM_RAMP_WIDTH = PLATEAU_RAMP_WIDTH;
/** Minimum passable crossings for the largest vehicle across the seam between old and new ground (CM02). */
export const MIN_SEAM_CROSSINGS = 2;

const defaultYieldSlice = () => new Promise((resolve) => setTimeout(resolve, 0));

function normSeed(seed) {
    if (typeof seed === "number" && Number.isFinite(seed)) {
        return Math.trunc(Math.abs(seed)) >>> 0;
    }
    return 1;
}

function emptyFeatures() {
    return {
        stripMines: [],
        dieselSeeps: [],
        marineOilSeeps: [],
        wildHerds: [],
        blossomTrees: [],
        bolideCraters: [],
        resources: []
    };
}

function stampStripMineFlags(map, site) {
    stampStripMineOnTileMap(map, site);
}

function clearExcludedStripMineFlags(map, site, oldRect) {
    if (!site) return;
    const clearTile = (pt) => {
        if (!pt || !map.inBounds(pt.x, pt.y) || isInsideRect(pt.x, pt.y, oldRect, 0)) return;
        const idx = map.index(pt.x, pt.y);
        map.flags[idx] &= ~(TILE_FLAGS.UNBUILDABLE | TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS | TILE_FLAGS.RAMP_EW);
        map.terrainHeight[idx] = 0;
    };
    if (Array.isArray(site.pitTiles)) site.pitTiles.forEach(clearTile);
    if (Array.isArray(site.rampTiles)) site.rampTiles.forEach(clearTile);
}

function clearExcludedCrater(map, crater, oldRect) {
    if (!crater) return;
    const clearTile = (pt) => {
        if (!pt || !map.inBounds(pt.x, pt.y) || isInsideRect(pt.x, pt.y, oldRect, 0)) return;
        const idx = map.index(pt.x, pt.y);
        map.flags[idx] &= ~(TILE_FLAGS.UNBUILDABLE | TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS | TILE_FLAGS.RAMP_EW);
        map.terrainHeight[idx] = 0;
    };
    for (const list of [crater.floorTiles, crater.breachTiles, crater.rimTiles, crater.rampTiles]) {
        if (Array.isArray(list)) list.forEach(clearTile);
    }
}

function isInsideRect(tx, ty, rect, margin = 0) {
    return tx >= rect.x0 - margin
        && tx <= rect.x1 + margin
        && ty >= rect.y0 - margin
        && ty <= rect.y1 + margin;
}

function rectTouchesOld(x, y, w, h, oldRect, margin = 1) {
    return x <= oldRect.x1 + margin
        && x + w - 1 >= oldRect.x0 - margin
        && y <= oldRect.y1 + margin
        && y + h - 1 >= oldRect.y0 - margin;
}

function featureTouchesOld(item, oldRect, margin = 1) {
    if (!item) return false;
    if (Number.isFinite(item.width) && Number.isFinite(item.height)) {
        return rectTouchesOld(Math.trunc(item.x), Math.trunc(item.y), Math.max(1, Math.trunc(item.width)), Math.max(1, Math.trunc(item.height)), oldRect, margin);
    }
    const tx = Math.trunc(item.seepTile?.x ?? item.x ?? 0);
    const ty = Math.trunc(item.seepTile?.y ?? item.y ?? 0);
    return isInsideRect(tx, ty, oldRect, margin);
}

function isCrystalClusterTouchingOld(cluster, oldRect, margin = 1) {
    if (!Array.isArray(cluster) || cluster.length === 0) return false;
    return cluster.some((node) => node && isInsideRect(Math.trunc(node.x), Math.trunc(node.y), oldRect, margin));
}

/**
 * Flood-fill clear any crystal tiles on the new ground that belong to a field
 * touching the 1-tile rim around `oldRect` (old ground tiles are never altered).
 */
function clearBorderCrystalClusters(map, oldRect) {
    const { width, height, terrain, flags } = map;
    const queue = [];
    const seen = new Set();
    const trySeed = (tx, ty) => {
        if (!map.inBounds(tx, ty) || isInsideRect(tx, ty, oldRect, 0)) return;
        const idx = ty * width + tx;
        if (terrain[idx] !== TERRAIN.CRYSTAL || seen.has(idx)) return;
        seen.add(idx);
        queue.push(idx);
    };

    const yMin = Math.max(0, oldRect.y0 - 1);
    const yMax = Math.min(height - 1, oldRect.y1 + 1);
    const xMin = Math.max(0, oldRect.x0 - 1);
    const xMax = Math.min(width - 1, oldRect.x1 + 1);
    for (let x = xMin; x <= xMax; x++) {
        trySeed(x, oldRect.y0 - 1);
        trySeed(x, oldRect.y1 + 1);
    }
    for (let y = yMin; y <= yMax; y++) {
        trySeed(oldRect.x0 - 1, y);
        trySeed(oldRect.x1 + 1, y);
    }

    const cleared = [];
    while (queue.length > 0) {
        const idx = queue.pop();
        const tx = idx % width;
        const ty = (idx - tx) / width;
        terrain[idx] = TERRAIN.GROUND;
        flags[idx] &= ~TILE_FLAGS.RESOURCE_RICH;
        cleared.push({ tx, ty });
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = tx + dx;
            const ny = ty + dy;
            if (!map.inBounds(nx, ny) || isInsideRect(nx, ny, oldRect, 0)) continue;
            const nIdx = ny * width + nx;
            if (terrain[nIdx] === TERRAIN.CRYSTAL && !seen.has(nIdx)) {
                seen.add(nIdx);
                queue.push(nIdx);
            }
        }
    }
    return cleared;
}

function countNewGroundCrystals(map, oldRect) {
    const { width, height, terrain } = map;
    let count = 0;
    for (let y = 0; y < height; y++) {
        const row = y * width;
        const inOldY = y >= oldRect.y0 && y <= oldRect.y1;
        for (let x = 0; x < width; x++) {
            if (inOldY && x >= oldRect.x0 && x <= oldRect.x1) continue;
            if (terrain[row + x] === TERRAIN.CRYSTAL) count++;
        }
    }
    return count;
}

function isRectClearLand(map, x, y, w, h, oldRect, occupiedRects = [], marginFromOld = 3) {
    if (x < 2 || y < 2 || x + w > map.width - 2 || y + h > map.height - 2) return false;
    if (oldRect && rectTouchesOld(x, y, w, h, oldRect, marginFromOld)) return false;
    for (const r of occupiedRects) {
        if (x <= r.x + r.width && x + w >= r.x && y <= r.y + r.height && y + h >= r.y) return false;
    }
    for (let ty = y; ty < y + h; ty++) {
        for (let tx = x; tx < x + w; tx++) {
            const t = map.getTerrain(tx, ty);
            if (t !== TERRAIN.GROUND && t !== TERRAIN.EARTH && t !== TERRAIN.ROAD) return false;
            if (map.getBuildingAt(tx, ty) !== 0) return false;
        }
    }
    return true;
}

function findClearLandPatch(map, w, h, oldRect, occupiedRects = [], seedOffset = 0) {
    const stride = map.width >= 256 ? 8 : 4;
    const minDim = Math.min(map.width, map.height);
    const marginFromOld = minDim >= 64 ? 4 : 2;
    const candidates = [];
    for (let y = 4; y <= map.height - h - 4; y += stride) {
        for (let x = 4; x <= map.width - w - 4; x += stride) {
            if (oldRect && rectTouchesOld(x, y, w, h, oldRect, marginFromOld)) continue;
            candidates.push({ x, y });
        }
    }
    if (candidates.length > 0) {
        const start = Math.abs(Math.trunc(seedOffset)) % candidates.length;
        for (let i = 0; i < candidates.length; i++) {
            const c = candidates[(start + i * 7) % candidates.length];
            if (isRectClearLand(map, c.x, c.y, w, h, oldRect, occupiedRects, marginFromOld)) {
                return c;
            }
        }
    }
    // Fine fallback scan if coarse stride missed a tight pocket
    for (let y = 2; y <= map.height - h - 2; y += 2) {
        for (let x = 2; x <= map.width - w - 2; x += 2) {
            if (isRectClearLand(map, x, y, w, h, oldRect, occupiedRects, 2)) {
                return { x, y };
            }
        }
    }
    return null;
}

function stampCrystalCluster(map, cx, cy, rich = false) {
    const nodes = [];
    const radius = rich ? 2 : 3;
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            if (dx * dx + dy * dy > radius * radius + 1) continue;
            const tx = cx + dx;
            const ty = cy + dy;
            if (!map.inBounds(tx, ty)) continue;
            const t = map.getTerrain(tx, ty);
            if (t !== TERRAIN.GROUND && t !== TERRAIN.EARTH) continue;
            const idx = map.index(tx, ty);
            map.terrain[idx] = TERRAIN.CRYSTAL;
            if (rich) map.flags[idx] |= TILE_FLAGS.RESOURCE_RICH;
            else map.flags[idx] &= ~TILE_FLAGS.RESOURCE_RICH;
            nodes.push({ x: tx, y: ty, type: rich ? "blue" : "green", amount: rich ? 250 : 200 });
        }
    }
    return nodes;
}

function fillCampaignTerrainRow(map, y, elevNoise, moistNoise, ridgeNoise, roadX, roadY, { width, height }) {
    const row = y * width;
    const maxHeight = map.getHeightBounds().maxHeight;
    const isRoadRow = Math.abs(y - roadY) <= 1;
    for (let x = 0; x < width; x++) {
        const idx = row + x;
        const elev = elevNoise(x * 0.014, y * 0.014);
        const moist = moistNoise(x * 0.018, y * 0.018);
        const ridge = ridgeNoise(x * 0.026, y * 0.026);
        const nearRoad = isRoadRow || Math.abs(x - roadX) <= 1;

        let t = TERRAIN.GROUND;
        let elevation = 0;
        let depth = 0;

        if (elev < -0.52) {
            t = TERRAIN.WATER;
            depth = elev < -0.72 ? 3 : elev < -0.62 ? 2 : 1;
        } else if (elev < -0.44) {
            t = TERRAIN.SHORE;
        } else if (elev > 0.56) {
            t = TERRAIN.EARTH;
            elevation = quantizeHeight(elev, { start: 0.56, step: 0.08, maxHeight });
        } else if (ridge > 0.72 && !nearRoad) {
            // A raised mesa, not a 1-tile rock strip (M70)
            elevation = 1;
        } else if (moist > 0.36 && !nearRoad) {
            t = TERRAIN.TREES;
        } else if (moist < -0.25) {
            t = TERRAIN.EARTH;
        }

        if (nearRoad) {
            if (t === TERRAIN.WATER) {
                t = TERRAIN.BRIDGE;
                depth = 0;
            } else {
                t = TERRAIN.ROAD;
                elevation = 0;
                depth = 0;
            }
        }

        map.terrain[idx] = t;
        map.terrainHeight[idx] = t === TERRAIN.WATER ? 0 : elevation;
        map.waterDepth[idx] = depth;
    }

    if (y === height - 1) {
        for (let x = 0; x < width; x++) {
            const idx = (height - 1) * width + x;
            if (map.terrain[idx] === TERRAIN.WATER && map.waterDepth[idx] === 0) map.waterDepth[idx] = 1;
        }
    }
}

/**
 * Terrace the campaign ground's raised patches into single steps, drop slivers,
 * and give every plateau a 4-tile ramp (or flatten it) so ground units reach it
 * from the road crossing (M70).
 */
function terraceCampaignGround(map, roadX, roadY) {
    const { width, height, terrain, terrainHeight } = map;
    for (let i = 0; i < terrain.length; i++) {
        const t = terrain[i];
        if (t === TERRAIN.WATER || t === TERRAIN.SHORE || t === TERRAIN.ROAD || t === TERRAIN.BRIDGE) terrainHeight[i] = 0;
    }
    limitHeightSteps(terrainHeight, width, height);
    openHeightLevels(terrainHeight, width, height);
    limitHeightSteps(terrainHeight, width, height);
    const rampAxes = new Uint8Array(terrain.length);
    ensurePlateauAccess({
        width,
        height,
        heights: terrainHeight,
        ramp: rampAxes,
        passable: (i) => Number.isFinite(TERRAIN_COST.wheeled[terrain[i]]),
        isBridge: (i) => terrain[i] === TERRAIN.BRIDGE,
        anchors: [{ x: roadX, y: roadY }]
    });
    for (let i = 0; i < rampAxes.length; i++) {
        if (rampAxes[i] === RAMP_AXIS_NS) map.flags[i] |= TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS;
        else if (rampAxes[i] === RAMP_AXIS_EW) map.flags[i] |= TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_EW;
    }
    map._terrainVersion = (map._terrainVersion || 0) + 1;
    map._heightStatsDirty = true;
}

function populateCampaignFeatures(map, seed, rng) {
    const { width } = map;
    const stripMines = [];
    const dieselSeeps = [];
    const wildHerds = [];
    const blossomTrees = [];
    const resources = [];
    const occupied = [];

    const crystalCount = Math.max(2, Math.min(8, Math.floor(width / 64)));
    for (let i = 0; i < crystalCount; i++) {
        const patch = findClearLandPatch(map, 7, 7, null, occupied, Math.floor(rng() * 1000) + i * 31);
        if (!patch) continue;
        const rich = i % 3 === 2;
        const cluster = stampCrystalCluster(map, patch.x + 3, patch.y + 3, rich);
        if (cluster.length > 0) {
            resources.push(cluster);
            occupied.push({ x: patch.x - 1, y: patch.y - 1, width: 9, height: 9 });
            if (!rich && blossomTrees.length < 3) {
                blossomTrees.push(createBlossomTree({
                    id: `blossom-${seed}-${i}`,
                    x: patch.x + 3,
                    y: patch.y + 3,
                    fieldIndex: resources.length - 1,
                    tileSize: map.tileSize
                }));
            }
        }
    }

    const mineTypes = ["steel", "concrete", "copper"];
    const mineCount = Math.max(2, Math.min(6, Math.floor(width / 64) + 1));
    const rampDirs = ["south", "north", "east", "west"];
    for (let i = 0; i < mineCount; i++) {
        const patch = findClearLandPatch(map, 12, 12, null, occupied, Math.floor(rng() * 1000) + i * 53 + 11);
        if (!patch) continue;
        const resourceType = mineTypes[i % mineTypes.length];
        const site = createStripMineSite({
            id: `mine-${seed}-${resourceType}-${i}`,
            x: patch.x,
            y: patch.y,
            resourceType,
            rampDirection: rampDirs[(seed + i) % rampDirs.length],
            size: 12
        });
        stampStripMineFlags(map, site);
        stripMines.push(site);
        occupied.push({ x: patch.x - 1, y: patch.y - 1, width: site.width + 2, height: site.height + 2 });
    }

    const seepCount = Math.max(1, Math.min(4, Math.floor(width / 128)));
    for (let i = 0; i < seepCount; i++) {
        const patch = findClearLandPatch(map, 5, 5, null, occupied, Math.floor(rng() * 1000) + i * 71 + 7);
        if (!patch) continue;
        dieselSeeps.push(createDieselSeep({
            id: `diesel-${seed}-${i}`,
            x: patch.x + 2,
            y: patch.y + 2
        }));
        occupied.push({ x: patch.x, y: patch.y, width: 5, height: 5 });
    }

    const herdCount = Math.max(2, Math.min(6, Math.floor(width / 64)));
    for (let i = 0; i < herdCount; i++) {
        const patch = findClearLandPatch(map, 4, 4, null, occupied, Math.floor(rng() * 1000) + i * 97 + 19);
        if (!patch) continue;
        wildHerds.push(createWildHerd({
            id: `herd-${seed}-${i}`,
            x: patch.x + 1,
            y: patch.y + 1,
            animalCount: 4 + (i % 3)
        }));
        occupied.push({ x: patch.x, y: patch.y, width: 4, height: 4 });
    }

    return { stripMines, dieselSeeps, marineOilSeeps: [], wildHerds, blossomTrees, bolideCraters: [], resources };
}

/**
 * Generate a deterministic campaign TileMap and resource features directly on
 * flat typed arrays (fast even at 1024x1024).
 */
export function generateCampaignGround({
    width,
    height = width,
    seed = 1,
    biome = "temperate",
    tileSize = DEFAULT_TILE_SIZE
} = {}) {
    const cleanSeed = normSeed(seed);
    const map = new TileMap({ width, height, tileSize, biome: normalizeBiome(biome) });
    const elevNoise = createNoise2D(createRngFn(cleanSeed + 101));
    const moistNoise = createNoise2D(createRngFn(cleanSeed + 202));
    const ridgeNoise = createNoise2D(createRngFn(cleanSeed + 303));
    const rng = createRngFn(cleanSeed + 404);
    const roadX = Math.floor(width * (0.3 + 0.4 * rng()));
    const roadY = Math.floor(height * (0.3 + 0.4 * rng()));

    for (let y = 0; y < height; y++) {
        fillCampaignTerrainRow(map, y, elevNoise, moistNoise, ridgeNoise, roadX, roadY, { width, height });
    }
    terraceCampaignGround(map, roadX, roadY);
    const features = populateCampaignFeatures(map, cleanSeed, rng);
    return { tileMap: map, ...features };
}

/**
 * Time-sliced async campaign ground generator keeping every JS turn short (< 50 ms even on 1024x1024).
 */
export async function generateCampaignGroundAsync({
    width,
    height = width,
    seed = 1,
    biome = "temperate",
    tileSize = DEFAULT_TILE_SIZE,
    maxSliceMs: _maxSliceMs = 12,
    onProgress = () => {},
    yieldSlice = null
} = {}) {
    const cleanSeed = normSeed(seed);
    const pause = yieldSlice ?? defaultYieldSlice;
    const map = new TileMap({ width, height, tileSize, biome: normalizeBiome(biome) });
    const elevNoise = createNoise2D(createRngFn(cleanSeed + 101));
    const moistNoise = createNoise2D(createRngFn(cleanSeed + 202));
    const ridgeNoise = createNoise2D(createRngFn(cleanSeed + 303));
    const rng = createRngFn(cleanSeed + 404);
    const roadX = Math.floor(width * (0.3 + 0.4 * rng()));
    const roadY = Math.floor(height * (0.3 + 0.4 * rng()));

    const rowsPerSlice = Math.max(16, Math.min(64, Math.floor(32768 / Math.max(1, width))));
    for (let y = 0; y < height; y += rowsPerSlice) {
        const y1 = Math.min(height, y + rowsPerSlice);
        for (let ry = y; ry < y1; ry++) {
            fillCampaignTerrainRow(map, ry, elevNoise, moistNoise, ridgeNoise, roadX, roadY, { width, height });
        }
        onProgress((y1 / height) * 0.85);
        await pause();
    }
    terraceCampaignGround(map, roadX, roadY);
    onProgress(0.9);
    await pause();
    const features = populateCampaignFeatures(map, cleanSeed, rng);
    onProgress(1);
    return { tileMap: map, ...features };
}

function normalizeGroundInput(ground, map, featuresArg) {
    if (ground === null || ground === undefined) {
        return {
            groundMap: null,
            features: featuresArg ? { ...emptyFeatures(), ...featuresArg } : emptyFeatures(),
            hasFeatureSource: Boolean(featuresArg?.ensureNewGroundResources)
        };
    }
    if (typeof ground === "string" || (ground && typeof ground === "object" && ground.layers?.terrain)) {
        const loaded = loadMapFile(ground);
        return {
            groundMap: loaded.tileMap,
            features: {
                stripMines: loaded.stripMines || [],
                dieselSeeps: loaded.dieselSeeps || [],
                marineOilSeeps: loaded.marineOilSeeps || [],
                wildHerds: loaded.wildHerds || [],
                blossomTrees: loaded.blossomTrees || [],
                bolideCraters: loaded.bolideCraters || [],
                resources: loaded.resources || []
            },
            hasFeatureSource: true
        };
    }
    if (ground instanceof TileMap) {
        return {
            groundMap: ground,
            features: featuresArg ? { ...emptyFeatures(), ...featuresArg } : emptyFeatures(),
            hasFeatureSource: Boolean(featuresArg?.ensureNewGroundResources)
        };
    }
    if (ground && ground.tileMap instanceof TileMap) {
        return {
            groundMap: ground.tileMap,
            features: {
                stripMines: ground.stripMines || [],
                dieselSeeps: ground.dieselSeeps || [],
                marineOilSeeps: ground.marineOilSeeps || [],
                wildHerds: ground.wildHerds || [],
                blossomTrees: ground.blossomTrees || [],
                bolideCraters: ground.bolideCraters || [],
                resources: ground.resources || []
            },
            hasFeatureSource: true
        };
    }
    if (ground && Array.isArray(ground.terrain)) {
        const grid = mapDataToTileGrid(ground, map.tileSize);
        const tileMap = TileMap.fromTileGrid(grid);
        return {
            groundMap: tileMap,
            features: {
                stripMines: grid.stripMines || [],
                dieselSeeps: grid.dieselSeeps || [],
                marineOilSeeps: grid.marineOilSeeps || [],
                wildHerds: grid.wildHerds || [],
                blossomTrees: grid.blossomTrees || [],
                bolideCraters: grid.bolideCraters || [],
                resources: ground.resources || []
            },
            hasFeatureSource: true
        };
    }
    if (ground && typeof ground === "object" && (ground.seed !== undefined || ground.generate === true)) {
        const generated = generateCampaignGround({
            width: map.width * 2,
            height: map.height * 2,
            seed: ground.seed ?? 1,
            biome: ground.biome ?? map.biome,
            tileSize: map.tileSize
        });
        return {
            groundMap: generated.tileMap,
            features: {
                stripMines: generated.stripMines,
                dieselSeeps: generated.dieselSeeps,
                marineOilSeeps: generated.marineOilSeeps,
                wildHerds: generated.wildHerds,
                blossomTrees: generated.blossomTrees,
                bolideCraters: generated.bolideCraters,
                resources: generated.resources
            },
            hasFeatureSource: true
        };
    }
    // Preserve TileMap.grow's explicit Invalid ground error on primitives (e.g., `6`)
    return {
        groundMap: ground,
        features: emptyFeatures(),
        hasFeatureSource: false
    };
}

function filterAndEnsureNewFeatures(map, shift, rawFeatures, hasFeatureSource) {
    const oldRect = {
        x0: shift.dx,
        y0: shift.dy,
        x1: shift.dx + shift.oldWidth - 1,
        y1: shift.dy + shift.oldHeight - 1
    };

    const keptStripMines = [];
    for (const site of rawFeatures.stripMines || []) {
        if (featureTouchesOld(site, oldRect, 1)) {
            clearExcludedStripMineFlags(map, site, oldRect);
        } else {
            keptStripMines.push(site);
        }
    }

    const keptCraters = [];
    for (const crater of rawFeatures.bolideCraters || []) {
        if (featureTouchesOld(crater, oldRect, 1)) {
            clearExcludedCrater(map, crater, oldRect);
        } else {
            keptCraters.push(crater);
        }
    }

    const keptDieselSeeps = (rawFeatures.dieselSeeps || []).filter((s) => !featureTouchesOld(s, oldRect, 1));
    const keptMarineOilSeeps = (rawFeatures.marineOilSeeps || []).filter((s) => !featureTouchesOld(s, oldRect, 1));
    const keptWildHerds = (rawFeatures.wildHerds || []).filter((h) => !featureTouchesOld(h, oldRect, 1));
    const keptBlossomTrees = (rawFeatures.blossomTrees || []).filter((t) => !featureTouchesOld(t, oldRect, 1));

    const keptResources = [];
    for (const cluster of rawFeatures.resources || []) {
        if (isCrystalClusterTouchingOld(cluster, oldRect, 1)) continue;
        keptResources.push(cluster);
    }

    const borderCleared = clearBorderCrystalClusters(map, oldRect);
    const occupied = [
        ...keptStripMines.map((m) => ({ x: m.x, y: m.y, width: m.width, height: m.height })),
        ...keptCraters.map((c) => ({ x: c.x, y: c.y, width: c.width, height: c.height })),
        ...keptDieselSeeps.map((s) => ({ x: s.x - 1, y: s.y - 1, width: 3, height: 3 })),
        ...keptWildHerds.map((h) => ({ x: h.x, y: h.y, width: h.width || 2, height: h.height || 2 }))
    ];

    if (hasFeatureSource) {
        if (countNewGroundCrystals(map, oldRect) < 6) {
            const patch = findClearLandPatch(map, 7, 7, oldRect, occupied, shift.width + shift.dx);
            if (patch) {
                const cluster = stampCrystalCluster(map, patch.x + 3, patch.y + 3, false);
                if (cluster.length > 0) {
                    keptResources.push(cluster);
                    occupied.push({ x: patch.x, y: patch.y, width: 7, height: 7 });
                }
            }
        }
        if (keptWildHerds.length === 0) {
            const patch = findClearLandPatch(map, 4, 4, oldRect, occupied, shift.width * 3 + shift.dy);
            if (patch) {
                keptWildHerds.push(createWildHerd({
                    id: `herd-grow-${map.width}-${shift.dx}-${shift.dy}`,
                    x: patch.x + 1,
                    y: patch.y + 1,
                    animalCount: 5
                }));
                occupied.push({ x: patch.x, y: patch.y, width: 4, height: 4 });
            }
        }
        if (keptStripMines.length === 0) {
            const patch = findClearLandPatch(map, 12, 12, oldRect, occupied, shift.width * 5 + shift.dx);
            if (patch) {
                const site = createStripMineSite({
                    id: `mine-grow-${map.width}-${shift.dx}-${shift.dy}`,
                    x: patch.x,
                    y: patch.y,
                    resourceType: "steel",
                    rampDirection: "south",
                    size: 12
                });
                stampStripMineFlags(map, site);
                keptStripMines.push(site);
            }
        }
    }

    return {
        newFeatures: {
            stripMines: keptStripMines,
            dieselSeeps: keptDieselSeeps,
            marineOilSeeps: keptMarineOilSeeps,
            wildHerds: keptWildHerds,
            blossomTrees: keptBlossomTrees,
            bolideCraters: keptCraters,
            resources: keptResources
        },
        borderCleared
    };
}

/**
 * What was built into the sea of the old map since, such as a causeway: `overOld` of a painted
 * ground names `{ x, y, tile }` in tiles of the new map. Only water changes, and no tile under a building.
 */
function fillOldSea(map, tiles) {
    const changed = [];
    for (const { x, y, tile } of tiles ?? []) {
        if (!map.inBounds(x, y)) continue;
        const i = map.index(x, y);
        if (map.terrain[i] !== TERRAIN.WATER || map.buildingGrid[i] !== 0) continue;
        map.terrain[i] = mapTileStringToTerrain(tile);
        map.terrainHeight[i] = 0;
        map.waterDepth[i] = 0;
        map.flags[i] &= ~(TILE_FLAGS.IMPASSABLE | TILE_FLAGS.RAMP);
        changed.push({ tx: x, ty: y });
    }
    return changed;
}

function buildPitTileSet(newFeatures) {
    const set = new Set();
    for (const site of newFeatures?.stripMines || []) {
        for (const pt of site.pitTiles || []) set.add(`${pt.x},${pt.y}`);
    }
    for (const crater of newFeatures?.bolideCraters || []) {
        for (const pt of crater.floorTiles || []) set.add(`${pt.x},${pt.y}`);
    }
    return set;
}

/**
 * Blend new-ground tiles immediately outside the old map border so roads,
 * water, cliffs, dirt, and groves continue organically (CM02 Do #3).
 * Never modifies tiles inside the old map rectangle or inside new pits/craters.
 */
function blendSeam(map, shift, pitTileSet = new Set()) {
    const { dx, dy, oldWidth, oldHeight, width, height } = shift;
    const oldRect = { x0: dx, y0: dy, x1: dx + oldWidth - 1, y1: dy + oldHeight - 1 };
    const changed = new Map();
    const record = (tx, ty) => {
        const key = ty * width + tx;
        if (!changed.has(key)) changed.set(key, { tx, ty });
    };
    const canEdit = (tx, ty) => (
        tx >= 0 && ty >= 0 && tx < width && ty < height
        && !isInsideRect(tx, ty, oldRect, 0)
        && !pitTileSet.has(`${tx},${ty}`)
        && map.buildingGrid[ty * width + tx] === 0
    );

    const sides = [
        { active: dx > 0, nx: -1, ny: 0, ox: dx, start: dy, len: oldHeight, alongX: 0, alongY: 1 },
        { active: dx + oldWidth < width, nx: 1, ny: 0, ox: dx + oldWidth - 1, start: dy, len: oldHeight, alongX: 0, alongY: 1 },
        { active: dy > 0, nx: 0, ny: -1, oy: dy, start: dx, len: oldWidth, alongX: 1, alongY: 0 },
        { active: dy + oldHeight < height, nx: 0, ny: 1, oy: dy + oldHeight - 1, start: dx, len: oldWidth, alongX: 1, alongY: 0 }
    ];

    for (const side of sides) {
        if (!side.active) continue;
        for (let k = 0; k < side.len; k++) {
            const ox = side.alongX ? side.start + k : side.ox;
            const oy = side.alongY ? side.start + k : side.oy;
            const oldIdx = oy * width + ox;
            const oldT = map.terrain[oldIdx];
            const oldElev = map.terrainHeight[oldIdx];

            // 1. Roads and bridges run on into new ground with smooth elevation ramps
            if (oldT === TERRAIN.ROAD || oldT === TERRAIN.BRIDGE) {
                const roadAxisFlag = side.alongY ? TILE_FLAGS.RAMP_EW : TILE_FLAGS.RAMP_NS;
                let prevIdx = oldIdx;
                for (let d = 1; d <= 10; d++) {
                    const tx = ox + side.nx * d;
                    const ty = oy + side.ny * d;
                    if (!canEdit(tx, ty)) break;
                    const idx = ty * width + tx;
                    const curT = map.terrain[idx];
                    if (d >= 2 && (curT === TERRAIN.ROAD || curT === TERRAIN.BRIDGE)) break;
                    map.terrain[idx] = curT === TERRAIN.WATER ? TERRAIN.BRIDGE : TERRAIN.ROAD;
                    map.waterDepth[idx] = 0;
                    map.flags[idx] &= ~TILE_FLAGS.IMPASSABLE;
                    if (map.terrain[idx] === TERRAIN.BRIDGE) {
                        map.terrainHeight[idx] = map.terrainHeight[prevIdx];
                    } else if (map.terrainHeight[idx] !== map.terrainHeight[prevIdx]) {
                        const diff = map.terrainHeight[idx] - map.terrainHeight[prevIdx];
                        if (Math.abs(diff) > 1) {
                            map.terrainHeight[idx] = map.terrainHeight[prevIdx] + Math.sign(diff);
                        }
                        map.flags[idx] |= TILE_FLAGS.RAMP | roadAxisFlag;
                        if (prevIdx !== oldIdx) map.flags[prevIdx] |= TILE_FLAGS.RAMP | roadAxisFlag;
                    }
                    record(tx, ty);
                    // Keep 1-tile shoulders passable for wide vehicles along the road continuation
                    for (const sgn of [-1, 1]) {
                        const sx = tx + side.alongX * sgn;
                        const sy = ty + side.alongY * sgn;
                        if (!canEdit(sx, sy)) continue;
                        const sIdx = sy * width + sx;
                        if (map.terrain[sIdx] === TERRAIN.CLIFF || map.terrain[sIdx] === TERRAIN.TREES) {
                            map.terrain[sIdx] = TERRAIN.GROUND;
                            map.flags[sIdx] &= ~TILE_FLAGS.IMPASSABLE;
                            record(sx, sy);
                        }
                    }
                    prevIdx = idx;
                    if (d >= 6 && curT !== TERRAIN.CLIFF && curT !== TERRAIN.TREES && curT !== TERRAIN.WATER) break;
                }
                continue;
            }

            // 2. Water continues organically with sandy shores
            if (oldT === TERRAIN.WATER) {
                const depth = Math.max(1, map.waterDepth[oldIdx] || 1);
                for (let d = 1; d <= 2; d++) {
                    const tx = ox + side.nx * d;
                    const ty = oy + side.ny * d;
                    if (!canEdit(tx, ty)) break;
                    const idx = ty * width + tx;
                    if (map.terrain[idx] === TERRAIN.WATER || map.terrain[idx] === TERRAIN.BRIDGE || map.terrain[idx] === TERRAIN.ROAD) break;
                    if (d === 1) {
                        map.terrain[idx] = TERRAIN.WATER;
                        map.terrainHeight[idx] = 0;
                        map.waterDepth[idx] = depth;
                        record(tx, ty);
                    } else if (map.terrain[idx] !== TERRAIN.SHORE) {
                        map.terrain[idx] = TERRAIN.SHORE;
                        map.waterDepth[idx] = 0;
                        record(tx, ty);
                    }
                }
                continue;
            }

            // 3. Cliffs taper into new ground rather than ending in a flat ruler cut
            if (oldT === TERRAIN.CLIFF) {
                const tx1 = ox + side.nx;
                const ty1 = oy + side.ny;
                if (canEdit(tx1, ty1)) {
                    const idx1 = ty1 * width + tx1;
                    if (map.terrain[idx1] === TERRAIN.GROUND || map.terrain[idx1] === TERRAIN.EARTH) {
                        map.terrain[idx1] = TERRAIN.CLIFF;
                        map.terrainHeight[idx1] = oldElev;
                        record(tx1, ty1);
                        const tx2 = ox + side.nx * 2;
                        const ty2 = oy + side.ny * 2;
                        if (canEdit(tx2, ty2) && map.terrain[ty2 * width + tx2] === TERRAIN.GROUND && tileHash(tx2, ty2) < 0.7) {
                            map.terrain[ty2 * width + tx2] = TERRAIN.EARTH;
                            record(tx2, ty2);
                        }
                    }
                }
                continue;
            }

            // 4. Dry ground beside new-ground water softens to shore; earth/trees feather softly
            const tx1 = ox + side.nx;
            const ty1 = oy + side.ny;
            if (!canEdit(tx1, ty1)) continue;
            const idx1 = ty1 * width + tx1;
            const newT1 = map.terrain[idx1];
            if (oldT === TERRAIN.SHORE && newT1 === TERRAIN.GROUND) {
                map.terrain[idx1] = TERRAIN.SHORE;
                record(tx1, ty1);
            } else if ((oldT === TERRAIN.GROUND || oldT === TERRAIN.EARTH || oldT === TERRAIN.TREES)
                && newT1 === TERRAIN.WATER
                && oldT !== TERRAIN.WATER) {
                // Soften hard dry-to-water seam edge (keep deep interior water untouched)
                if (tileHash(tx1, ty1) < 0.65) {
                    map.terrain[idx1] = TERRAIN.SHORE;
                    map.waterDepth[idx1] = 0;
                    record(tx1, ty1);
                }
            } else if ((oldT === TERRAIN.EARTH || oldT === TERRAIN.TREES) && newT1 === TERRAIN.GROUND) {
                if (tileHash(tx1, ty1) < 0.55) {
                    map.terrain[idx1] = oldT;
                    record(tx1, ty1);
                    const tx2 = ox + side.nx * 2;
                    const ty2 = oy + side.ny * 2;
                    if (canEdit(tx2, ty2) && map.terrain[ty2 * width + tx2] === TERRAIN.GROUND && tileHash(tx2, ty2) < 0.25) {
                        map.terrain[ty2 * width + tx2] = oldT;
                        record(tx2, ty2);
                    }
                }
            }
        }
    }

    return [...changed.values()];
}

function activeSeamEdges(map, shift, innerComp, outerComp) {
    const { dx, dy, oldWidth, oldHeight } = shift;
    const right = dx + oldWidth;
    const bottom = dy + oldHeight;
    return [
        { edgeIdx: 0, sideways: true, seam: dx, low: outerComp, high: innerComp, there: dx > 0, start: dy, length: oldHeight },
        { edgeIdx: 1, sideways: true, seam: right, low: innerComp, high: outerComp, there: right < map.width, start: dy, length: oldHeight },
        { edgeIdx: 2, sideways: false, seam: dy, low: outerComp, high: innerComp, there: dy > 0, start: dx, length: oldWidth },
        { edgeIdx: 3, sideways: false, seam: bottom, low: innerComp, high: outerComp, there: bottom < map.height, start: dx, length: oldWidth }
    ].filter((e) => e.there);
}

function isFarEnough(candidate, existing, minSep) {
    for (const c of existing) {
        if (c.edgeIdx === candidate.edgeIdx) {
            if (Math.abs(candidate.along - c.along) < minSep) return false;
        } else if (Math.hypot(candidate.tx - c.tx, candidate.ty - c.ty) < minSep) {
            return false;
        }
    }
    return true;
}

function findNaturalCrossings(layer, map, shift, width, inner, outer, minSep, maxCount) {
    const edges = activeSeamEdges(map, shift, inner, outer);
    const found = [];
    for (const edge of edges) {
        const at = (out, along) => (edge.sideways ? along * map.width + out : out * map.width + along);
        const midOut = edge.seam - 1;
        for (let along = edge.start; along <= edge.start + edge.length - width; along++) {
            const tile = at(midOut, along);
            if (layer.componentOf(tile) !== inner) continue;
            const tx = edge.sideways ? edge.seam : along;
            const ty = edge.sideways ? along : edge.seam;
            const otherTile = at(edge.seam, along);
            if (layer.componentOf(otherTile) !== outer) continue;
            if (hasBuilding(map, at, edge.seam - width, edge.seam + width, along, width)) continue;
            const candidate = { edgeIdx: edge.edgeIdx, along, tx, ty, natural: true };
            if (!isFarEnough(candidate, found, minSep)) continue;
            found.push(candidate);
            if (found.length >= maxCount) return found;
        }
    }
    return found;
}

export function openSeam(map, shift, width, { minCrossings = MIN_SEAM_CROSSINGS, nav = null } = {}) {
    const workingNav = nav ?? new NavMap(map);
    const layer = workingNav.layer("tracked", width);
    const { inner, outer } = mainGrounds(layer, map, shift, width);
    if (inner < 0 || outer < 0) return { seam: { open: false, changed: [] }, crossings: [] };

    const activeEdges = activeSeamEdges(map, shift, inner, outer);
    const maxEdgeLen = activeEdges.reduce((m, e) => Math.max(m, e.length), 0);
    const minSep = Math.max(width + 1, Math.min(16, Math.floor(maxEdgeLen / 3)));

    const crossings = inner === outer
        ? findNaturalCrossings(layer, map, shift, width, inner, outer, minSep, minCrossings)
        : [];
    const changedByKey = new Map();
    const recordChanged = (tiles) => {
        for (const t of tiles) {
            const key = t.ty * map.width + t.tx;
            if (!changedByKey.has(key)) changedByKey.set(key, t);
        }
    };

    let comps = { inner, outer };
    let needsCompsRefresh = false;
    while (crossings.length < minCrossings) {
        const currentLayer = workingNav.layer("tracked", width);
        if (needsCompsRefresh) {
            comps = mainGrounds(currentLayer, map, shift, width);
            needsCompsRefresh = false;
        }
        if (comps.inner < 0 || comps.outer < 0) break;
        const requireComp = comps.inner !== comps.outer;
        const edges = activeSeamEdges(map, shift, comps.inner, comps.outer);
        const sep = crossings.length === 0 ? 0 : minSep;

        let best = null;
        for (const edge of edges) {
            const { sideways, seam, low, high, start, length } = edge;
            const at = (out, along) => (sideways ? along * map.width + out : out * map.width + along);
            const depth = sideways ? map.width : map.height;
            for (let along = start; along <= start + length - width; along++) {
                const tx = sideways ? seam : along;
                const ty = sideways ? along : seam;
                if (sep > 0 && !isFarEnough({ edgeIdx: edge.edgeIdx, along, tx, ty }, crossings, sep)) continue;

                let from = seam - width;
                let to = seam;
                if (requireComp) {
                    while (from >= 0 && currentLayer.componentOf(at(from, along)) !== low) from--;
                    while (to <= depth - width && currentLayer.componentOf(at(to, along)) !== high) to++;
                } else {
                    while (from >= 0 && currentLayer.componentOf(at(from, along)) !== comps.inner) from--;
                    while (to <= depth - width && currentLayer.componentOf(at(to, along)) !== comps.outer) to++;
                }
                if (from < 0 || to > depth - width) continue;
                const offCentre = Math.abs(2 * (along - start) + width - length);
                if (best && (to - from > best.to - best.from
                    || (to - from === best.to - best.from && offCentre >= best.offCentre))) continue;
                if (hasBuilding(map, at, from, to + width, along, width)) continue;
                best = { edgeIdx: edge.edgeIdx, sideways, at, from, to, along, tx, ty, offCentre };
            }
        }
        if (!best) break;
        const depth = best.sideways ? map.width : map.height;
        let passOut0 = best.from;
        let passOut1 = best.to + width;
        const hStart = map.terrainHeight[best.at(passOut0, best.along)];
        const hEnd = map.terrainHeight[best.at(passOut1 - 1, best.along)];
        const neededRows = Math.abs(hEnd - hStart) + 1;
        while (passOut1 - passOut0 < neededRows) {
            let widened = false;
            if (passOut0 > 0 && !hasBuilding(map, best.at, passOut0 - 1, passOut0, best.along, width)) {
                passOut0--;
                widened = true;
            }
            if (passOut1 - passOut0 < neededRows && passOut1 < depth && !hasBuilding(map, best.at, passOut1, passOut1 + 1, best.along, width)) {
                passOut1++;
                widened = true;
            }
            if (!widened) break;
        }
        const passChanged = openPass(map, best.at, passOut0, passOut1, best.along, width);
        for (const { tx, ty } of passChanged) {
            const idx = map.index(tx, ty);
            if (map.terrain[idx] !== TERRAIN.WATER) map.waterDepth[idx] = 0;
            map.ground?.sanitizeTile(tx, ty);
        }
        recordChanged(passChanged);
        if (passChanged.length > 0) {
            let x0 = map.width;
            let y0 = map.height;
            let x1 = 0;
            let y1 = 0;
            for (const t of passChanged) {
                if (t.tx < x0) x0 = t.tx;
                if (t.ty < y0) y0 = t.ty;
                if (t.tx > x1) x1 = t.tx;
                if (t.ty > y1) y1 = t.ty;
            }
            workingNav.refresh(x0, y0, x1, y1);
            needsCompsRefresh = true;
        }
        crossings.push({ edgeIdx: best.edgeIdx, along: best.along, tx: best.tx, ty: best.ty, natural: false });
        if (!requireComp && passChanged.length === 0) break;
    }

    return {
        seam: { open: crossings.length > 0, changed: [...changedByKey.values()] },
        crossings
    };
}

/**
 * Open the land seam with 4-tile crossings and ramps (M70); where buildings
 * leave no 4-tile gap, fall back to the largest vehicle's 3 tiles.
 */
function openLandSeam(map, shift, nav) {
    const wide = openSeam(map, shift, SEAM_RAMP_WIDTH, { minCrossings: MIN_SEAM_CROSSINGS, nav });
    if (wide.seam.open) return wide;
    return openSeam(map, shift, LARGEST_VEHICLE_WIDTH, { minCrossings: MIN_SEAM_CROSSINGS, nav });
}

/** Keep water connected across the grown border when both old and new ground contain water (NV08). */
export function openWaterSeam(map, shift, width, nav = null) {
    const layer = (nav ?? new NavMap(map)).layer("naval", width);
    const { inner, outer } = mainGrounds(layer, map, shift, width);
    if (inner < 0 || outer < 0) return { open: true, changed: [] };
    if (inner === outer) return { open: true, changed: [] };

    const edges = activeSeamEdges(map, shift, inner, outer);
    let best = null;
    for (const { sideways, seam, low, high, start, length } of edges) {
        const at = (out, along) => (sideways ? along * map.width + out : out * map.width + along);
        const depth = sideways ? map.width : map.height;
        for (let along = start; along <= start + length - width; along++) {
            let from = seam - width;
            while (from >= 0 && layer.componentOf(at(from, along)) !== low) from--;
            let to = seam;
            while (to <= depth - width && layer.componentOf(at(to, along)) !== high) to++;
            if (from < 0 || to > depth - width) continue;
            const offCentre = Math.abs(2 * (along - start) + width - length);
            if (best && (to - from > best.to - best.from
                || (to - from === best.to - best.from && offCentre >= best.offCentre))) continue;
            if (hasBuilding(map, at, from, to + width, along, width)) continue;
            best = { at, from, to, along, offCentre };
        }
    }
    if (!best) return { open: false, changed: [] };
    const changed = new Set();
    for (let out = best.from; out < best.to + width; out++) {
        for (let w = 0; w < width; w++) {
            const i = best.at(out, best.along + w);
            if (map.terrain[i] === TERRAIN.WATER && !(map.flags[i] & TILE_FLAGS.IMPASSABLE)) continue;
            map.terrain[i] = TERRAIN.WATER;
            map.waterDepth[i] = Math.max(1, map.waterDepth[i] || 1);
            map.flags[i] &= ~(TILE_FLAGS.IMPASSABLE | TILE_FLAGS.RAMP);
            changed.add(i);
        }
    }
    const list = [...changed].map((i) => ({ tx: i % map.width, ty: Math.floor(i / map.width) }));
    if (nav && list.length > 0) {
        let x0 = map.width;
        let y0 = map.height;
        let x1 = 0;
        let y1 = 0;
        for (const t of list) {
            if (t.tx < x0) x0 = t.tx;
            if (t.ty < y0) y0 = t.ty;
            if (t.tx > x1) x1 = t.tx;
            if (t.ty > y1) y1 = t.ty;
        }
        nav.refresh(x0, y0, x1, y1);
    }
    return { open: true, changed: list };
}

/** The largest connected areas a vehicle can reach on the old ground and on the new, or -1. */
function mainGrounds(layer, map, { dx, dy, oldWidth, oldHeight }, width) {
    const compCount = (layer.component?.length || 0) + 1;
    const innerSizes = new Int32Array(compCount);
    const outerSizes = new Int32Array(compCount);
    const { labels, regionBase, component, mapWidth, cols } = layer;
    const xEnd = map.width - width;
    const yEnd = map.height - width;
    const oldRight = dx + oldWidth;
    const oldBottom = dy + oldHeight;

    for (let y = 0; y <= yEnd; y++) {
        const syBase = ((y / 16) | 0) * cols;
        const row = y * mapWidth;
        const apartY = y + width <= dy || y >= oldBottom;
        const withinY = y >= dy && y + width <= oldBottom;
        for (let x = 0; x <= xEnd; x++) {
            const tile = row + x;
            const label = labels[tile];
            if (label === 0) continue;
            const apart = apartY || x + width <= dx || x >= oldRight;
            const within = withinY && x >= dx && x + width <= oldRight;
            if (!apart && !within) continue;
            const comp = component[regionBase[syBase + ((x / 16) | 0)] + label - 1];
            if (apart) outerSizes[comp]++;
            else innerSizes[comp]++;
        }
    }
    const largest = (sizes) => {
        let main = -1;
        let bestSize = 0;
        for (let c = 0; c < sizes.length; c++) {
            if (sizes[c] > bestSize) {
                bestSize = sizes[c];
                main = c;
            }
        }
        return main;
    };
    return { inner: largest(innerSizes), outer: largest(outerSizes) };
}

function hasBuilding(map, at, out0, out1, along, width) {
    for (let out = out0; out < out1; out++) {
        for (let w = 0; w < width; w++) {
            if (map.buildingGrid[at(out, along + w)] !== 0) return true;
        }
    }
    return false;
}

/** Bridge water, clear cliffs and trees, and put aligned 1-level-per-step ramps where the height changes. */
function openPass(map, at, out0, out1, along, width) {
    const changed = new Set();
    for (let out = out0; out < out1; out++) {
        for (let w = 0; w < width; w++) {
            const i = at(out, along + w);
            if (Number.isFinite(TERRAIN_COST.tracked[map.terrain[i]]) && !(map.flags[i] & TILE_FLAGS.IMPASSABLE)) continue;
            if (map.terrain[i] === TERRAIN.WATER) map.terrain[i] = TERRAIN.BRIDGE;
            else if (!Number.isFinite(TERRAIN_COST.tracked[map.terrain[i]])) map.terrain[i] = TERRAIN.GROUND;
            map.flags[i] &= ~TILE_FLAGS.IMPASSABLE;
            changed.add(i);
        }
    }
    if (out1 - out0 < 2) {
        return [...changed].map((i) => ({ tx: i % map.width, ty: Math.floor(i / map.width) }));
    }
    const stepNS = (at(out0, along) % map.width) === (at(out0 + 1, along) % map.width);
    const axisBit = stepNS ? TILE_FLAGS.RAMP_NS : TILE_FLAGS.RAMP_EW;
    const hStart = map.terrainHeight[at(out0, along)];
    const hEnd = map.terrainHeight[at(out1 - 1, along)];
    const totalSteps = out1 - out0;
    const diffTotal = hEnd - hStart;
    if (diffTotal !== 0) {
        const sign = Math.sign(diffTotal);
        const absDiff = Math.abs(diffTotal);
        const startGrade = Math.max(1, Math.floor((totalSteps - absDiff) / 2));
        const heights = new Int8Array(totalSteps);
        let cur = hStart;
        for (let k = 0; k < totalSteps; k++) {
            if (k >= startGrade && cur !== hEnd) {
                cur += sign;
            }
            heights[k] = cur;
        }
        heights[totalSteps - 1] = hEnd;
        for (let k = 0; k < totalSteps; k++) {
            const out = out0 + k;
            const targetH = heights[k];
            const touchesStep = (k > 0 && heights[k - 1] !== targetH) || (k + 1 < totalSteps && heights[k + 1] !== targetH);
            for (let w = 0; w < width; w++) {
                const i = at(out, along + w);
                const hChanged = map.terrainHeight[i] !== targetH;
                map.terrainHeight[i] = targetH;
                if (touchesStep || hChanged) {
                    const rampFlags = TILE_FLAGS.RAMP | axisBit;
                    if ((map.flags[i] & rampFlags) !== rampFlags || hChanged) {
                        map.flags[i] |= rampFlags;
                        changed.add(i);
                    }
                }
            }
        }
    } else {
        const ramp = (a, b) => {
            if (map.terrainHeight[a] === map.terrainHeight[b]) return;
            for (const i of [a, b]) {
                const rampFlags = TILE_FLAGS.RAMP | axisBit;
                if ((map.flags[i] & rampFlags) === rampFlags) continue;
                map.flags[i] |= rampFlags;
                changed.add(i);
            }
        };
        for (let out = out0; out < out1; out++) {
            for (let w = 0; w < width; w++) {
                if (out + 1 < out1) ramp(at(out, along + w), at(out + 1, along + w));
                if (w + 1 < width) ramp(at(out, along + w), at(out, along + w + 1));
            }
        }
    }
    return [...changed].map((i) => ({ tx: i % map.width, ty: Math.floor(i / map.width) }));
}

function collectUniqueTiles(...lists) {
    const seen = new Set();
    const out = [];
    for (const list of lists) {
        for (const t of list || []) {
            if (!t) continue;
            const tx = t.tx ?? t.x;
            const ty = t.ty ?? t.y;
            const key = `${tx},${ty}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({ tx, ty });
        }
    }
    return out;
}

/**
 * Double a map in one direction (see TileMap.grow), filter features overlapping
 * old ground, guarantee new-ground resources (when ground carries features),
 * blend the seam, and open at least two crossings for the largest vehicle.
 */
export function growMap(map, direction, ground = null, features = null) {
    const { groundMap, features: rawFeatures, hasFeatureSource } = normalizeGroundInput(ground, map, features);
    const shift = map.grow(direction, groundMap);

    const { newFeatures, borderCleared } = filterAndEnsureNewFeatures(map, shift, rawFeatures, hasFeatureSource);
    const pitTileSet = buildPitTileSet(newFeatures);
    const seamBlended = ground !== null ? [...fillOldSea(map, ground.overOld), ...blendSeam(map, shift, pitTileSet)] : [];

    const seamChanged = collectUniqueTiles(seamBlended, borderCleared);
    const nav = features?.oldNav ?? new NavMap(map);
    if (features?.oldNav) {
        nav.grow(map, shift, { changedTiles: seamChanged, layerKeys: ["tracked:3", "naval:4"] });
        shift.preparedNav = nav;
    }
    shift.waterSeam = openWaterSeam(map, shift, CRUISER_SEAM_WIDTH, nav);
    const shouldOpenSeam = features?.openSeam !== false;
    if (shouldOpenSeam) {
        const { seam, crossings } = openLandSeam(map, shift, nav);
        shift.seam = seam;
        shift.seamCrossings = crossings;
    } else {
        shift.seam = { open: false, changed: [], skipped: true };
        shift.seamCrossings = [];
    }
    shift.seamBlended = seamBlended;
    shift.newFeatures = newFeatures;
    shift.allChangedTiles = collectUniqueTiles(shift.seam.changed, shift.waterSeam.changed, seamBlended, borderCleared);

    for (const { tx, ty } of [...shift.seam.changed, ...shift.waterSeam.changed, ...seamBlended]) {
        const idx = map.index(tx, ty);
        if (map.terrain[idx] !== TERRAIN.WATER) map.waterDepth[idx] = 0;
        else if (map.waterDepth[idx] === 0) map.waterDepth[idx] = 1;
        map.ground?.sanitizeTile(tx, ty);
    }
    map.touchGround();

    if (features && Array.isArray(features.marineOilSeeps)) {
        shift.marineOilSeeps = features.marineOilSeeps.map((seep) => shiftMarineOilSeep(seep, shift));
    }
    if (features && Array.isArray(features.bolideCraters)) {
        shift.bolideCraters = features.bolideCraters.map((crater) => shiftBolideCrater(crater, shift));
    }
    if (features && Array.isArray(features.dieselSeeps)) {
        shift.dieselSeeps = features.dieselSeeps.map((seep) => shiftDieselSeep(seep, shift));
    }
    if (features && Array.isArray(features.stripMines)) {
        shift.stripMines = features.stripMines.map((site) => shiftStripMineSite(site, shift));
    }
    return shift;
}

/**
 * Time-sliced async version of `growMap` that grows `NavMap` incrementally
 * (retaining old interior sectors) and yields between short slices so no single
 * JS turn blocks longer than 50 ms even on 512 -> 1024 transitions (CM02 Do #4).
 */
export async function growMapAsync(map, direction, ground = null, {
    features = null,
    openSeam: shouldOpenSeam = true,
    oldNav = null,
    layerKeys = null,
    maxSliceMs = 12,
    onProgress = () => {},
    yieldSlice = null
} = {}) {
    const pause = yieldSlice ?? defaultYieldSlice;
    let resolvedGround = ground;
    if (ground && typeof ground === "object" && !(ground instanceof TileMap) && !(ground.tileMap instanceof TileMap) && !Array.isArray(ground.terrain) && !ground.layers?.terrain && (ground.seed !== undefined || ground.generate === true)) {
        resolvedGround = await generateCampaignGroundAsync({
            width: map.width * 2,
            height: map.height * 2,
            seed: ground.seed ?? 1,
            biome: ground.biome ?? map.biome,
            tileSize: map.tileSize,
            maxSliceMs,
            yieldSlice: pause,
            onProgress: (p) => onProgress(p * 0.25, "Generating new sector...")
        });
    } else {
        onProgress(0.1, "Preparing new ground...");
        await pause();
    }

    const { groundMap, features: rawFeatures, hasFeatureSource } = normalizeGroundInput(resolvedGround, map, features);
    const shift = map.grow(direction, groundMap);
    onProgress(0.26, "Laying terrain...");
    await pause();

    const { newFeatures, borderCleared } = filterAndEnsureNewFeatures(map, shift, rawFeatures, hasFeatureSource);
    onProgress(0.28, "Placing deposits and herds...");
    await pause();

    const pitTileSet = buildPitTileSet(newFeatures);
    const seamBlended = resolvedGround !== null ? [...fillOldSea(map, resolvedGround.overOld), ...blendSeam(map, shift, pitTileSet)] : [];
    for (const { tx, ty } of seamBlended) {
        const idx = map.index(tx, ty);
        if (map.terrain[idx] !== TERRAIN.WATER) map.waterDepth[idx] = 0;
        else if (map.waterDepth[idx] === 0) map.waterDepth[idx] = 1;
        map.ground?.sanitizeTile(tx, ty);
    }
    map.touchGround();

    onProgress(0.3, "Connecting border crossings...");
    await pause();

    const seamChanged = collectUniqueTiles(seamBlended, borderCleared);
    const nav = oldNav ?? new NavMap(map);
    const allLayerKeys = ["tracked:3", "naval:4", ...(Array.isArray(layerKeys) ? layerKeys : [])];
    let growthStats = null;
    if (oldNav) {
        growthStats = await nav.growAsync(map, shift, {
            changedTiles: seamChanged,
            layerKeys: allLayerKeys,
            maxSliceMs,
            yieldSlice: pause,
            onProgress: (p) => onProgress(0.3 + p * 0.55, "Updating route sectors...")
        });
    } else {
        await nav.ensureLayersAsync(allLayerKeys, {
            maxSliceMs,
            yieldSlice: pause,
            onProgress: (p) => onProgress(0.3 + p * 0.55, "Building route sectors...")
        });
    }

    shift.waterSeam = openWaterSeam(map, shift, CRUISER_SEAM_WIDTH, nav);
    onProgress(0.86, "Opening border passages...");
    await pause();

    const runOpenSeam = shouldOpenSeam !== false && features?.openSeam !== false;
    if (runOpenSeam) {
        const { seam, crossings } = openLandSeam(map, shift, nav);
        shift.seam = seam;
        shift.seamCrossings = crossings;
    } else {
        shift.seam = { open: false, changed: [], skipped: true };
        shift.seamCrossings = [];
    }
    map.touchGround();
    shift.seamBlended = seamBlended;
    shift.newFeatures = newFeatures;
    shift.allChangedTiles = collectUniqueTiles(shift.seam.changed, shift.waterSeam.changed, seamBlended, borderCleared);
    shift.preparedNav = nav;
    shift.navGrowthStats = growthStats;

    if (Array.isArray(layerKeys) && layerKeys.length > 0) {
        await nav.ensureLayersAsync(layerKeys, {
            maxSliceMs,
            yieldSlice: pause,
            onProgress: (p) => onProgress(0.88 + p * 0.11, "Finalizing navigation layers...")
        });
    }

    onProgress(1, "Sector ready");
    return shift;
}

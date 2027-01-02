/**
 * Pure math and data helpers for chunked terrain rendering (M02).
 *
 * No PIXI, DOM, wall-clock timers, or Math.random so every calculation can
 * be unit tested deterministically in Node.
 */

import { DEFAULT_TILE_SIZE, TERRAIN, BIOMES } from "../map/TileMap.js";
import { computeWaterDepth } from "../map/waterDepth.js";
import { buildMiningDistricts } from "../map/miningDistricts.js";

/** Tiles per chunk edge. 16x16 tiles @ 48px = 768x768px RenderTexture chunks. */
export const DEFAULT_CHUNK_TILES = 16;

/** Default cap on GPU RenderTexture chunks retained in memory (LM03). */
export const DEFAULT_MAX_CACHED_CHUNKS = 36;

/**
 * Pure eviction selector for ChunkedTerrainRenderer (LM03).
 * Never evicts chunks currently in `visibleSet`. Ranks non-visible cached
 * chunks by descending squared distance from `(centerCx, centerCy)`, breaking
 * ties by oldest `lastUsed` frame so texture memory stays flat across 1024x1024 maps.
 */
export function selectChunksToEvict(entries, visibleSet, centerCx, centerCy, maxCached = DEFAULT_MAX_CACHED_CHUNKS) {
    const excess = entries.length - maxCached;
    if (excess <= 0) return [];
    const candidates = [];
    for (const entry of entries) {
        if (visibleSet.has(entry.key)) continue;
        const dx = entry.cx - centerCx;
        const dy = entry.cy - centerCy;
        candidates.push({ key: entry.key, distSq: dx * dx + dy * dy, lastUsed: entry.lastUsed ?? 0 });
    }
    candidates.sort((a, b) => {
        if (b.distSq !== a.distSq) return b.distSq - a.distSq;
        return a.lastUsed - b.lastUsed;
    });
    return candidates.slice(0, excess).map((c) => c.key);
}

/**
 * Rich multi-tone palettes per biome (temperate, desert, winter).
 * Visuals only — passability and movement speeds remain biome-invariant (M01).
 */
export const BIOME_PALETTES = Object.freeze({
    temperate: Object.freeze({
        [TERRAIN.WATER]: Object.freeze({ base: 0x265c82, alt: 0x1e4d6f, accent: 0x4b8fb8 }),
        [TERRAIN.SHORE]: Object.freeze({ base: 0xc9b47c, alt: 0xbfa86f, accent: 0xe3d2a4 }),
        [TERRAIN.GROUND]: Object.freeze({ base: 0x5c7f43, alt: 0x52733b, accent: 0x719655 }),
        [TERRAIN.EARTH]: Object.freeze({ base: 0x7e6b4a, alt: 0x705e40, accent: 0x998460 }),
        [TERRAIN.ROAD]: Object.freeze({ base: 0x7a6e5d, alt: 0x6c6152, accent: 0x968875 }),
        [TERRAIN.CLIFF]: Object.freeze({ base: 0x5a5855, alt: 0x4b4946, accent: 0x807d78 }),
        [TERRAIN.TREES]: Object.freeze({ base: 0x3b5e2b, alt: 0x314f23, accent: 0x5a8342 }),
        [TERRAIN.CRYSTAL]: Object.freeze({ base: 0x52733b, alt: 0x466332, accent: 0x4cb8ff, richAccent: 0x7b61ff }),
        [TERRAIN.BRIDGE]: Object.freeze({ base: 0x7f7058, alt: 0x71634d, accent: 0xa69478 })
    }),
    desert: Object.freeze({
        [TERRAIN.WATER]: Object.freeze({ base: 0x2b6e7d, alt: 0x225d6b, accent: 0x5ca6b5 }),
        [TERRAIN.SHORE]: Object.freeze({ base: 0xd9be82, alt: 0xcfb273, accent: 0xede0ba }),
        [TERRAIN.GROUND]: Object.freeze({ base: 0xc7a363, alt: 0xb99456, accent: 0xd9b87a }),
        [TERRAIN.EARTH]: Object.freeze({ base: 0x9c7849, alt: 0x8c6b3f, accent: 0xb5905f }),
        [TERRAIN.ROAD]: Object.freeze({ base: 0x9c886b, alt: 0x8d795d, accent: 0xb5a184 }),
        [TERRAIN.CLIFF]: Object.freeze({ base: 0x875f40, alt: 0x734f33, accent: 0xb08460 }),
        [TERRAIN.TREES]: Object.freeze({ base: 0x5c6f3e, alt: 0x4d5e33, accent: 0x798f54 }),
        [TERRAIN.CRYSTAL]: Object.freeze({ base: 0xb99456, alt: 0xa8854b, accent: 0x4cb8ff, richAccent: 0x7b61ff }),
        [TERRAIN.BRIDGE]: Object.freeze({ base: 0x8a7459, alt: 0x7a654c, accent: 0xb59c7c })
    }),
    winter: Object.freeze({
        [TERRAIN.WATER]: Object.freeze({ base: 0x3b6780, alt: 0x30566b, accent: 0x87b8d4 }),
        [TERRAIN.SHORE]: Object.freeze({ base: 0xbec9d1, alt: 0xb0bcc4, accent: 0xdee8ef }),
        [TERRAIN.GROUND]: Object.freeze({ base: 0xd6e1e8, alt: 0xc8d5de, accent: 0xeef5fa }),
        [TERRAIN.EARTH]: Object.freeze({ base: 0x97a4ad, alt: 0x88959e, accent: 0xb6c3cc }),
        [TERRAIN.ROAD]: Object.freeze({ base: 0x756d63, alt: 0x675f56, accent: 0x91887d }),
        [TERRAIN.CLIFF]: Object.freeze({ base: 0x5d6a75, alt: 0x4c5863, accent: 0x8b9ca8 }),
        [TERRAIN.TREES]: Object.freeze({ base: 0x38574f, alt: 0x2c4740, accent: 0xdcebf2 }),
        [TERRAIN.CRYSTAL]: Object.freeze({ base: 0xc8d5de, alt: 0xb8c6d1, accent: 0x4cb8ff, richAccent: 0x7b61ff }),
        [TERRAIN.BRIDGE]: Object.freeze({ base: 0x7c858c, alt: 0x6e777d, accent: 0xaeb7be })
    }),
    wetland: Object.freeze({
        [TERRAIN.WATER]: Object.freeze({ base: 0x4a432e, alt: 0x3a3423, accent: 0x6e6545 }),
        [TERRAIN.SHORE]: Object.freeze({ base: 0x6e6248, alt: 0x5e533c, accent: 0x85785b }),
        [TERRAIN.GROUND]: Object.freeze({ base: 0x4a5d3a, alt: 0x3f5131, accent: 0x5e754a }),
        [TERRAIN.EARTH]: Object.freeze({ base: 0x504431, alt: 0x443928, accent: 0x695941 }),
        [TERRAIN.ROAD]: Object.freeze({ base: 0x5c5546, alt: 0x50493c, accent: 0x786f5c }),
        [TERRAIN.CLIFF]: Object.freeze({ base: 0x4b4e44, alt: 0x3c3f36, accent: 0x686c5e }),
        [TERRAIN.TREES]: Object.freeze({ base: 0x264224, alt: 0x1d341b, accent: 0x3d6636 }),
        [TERRAIN.CRYSTAL]: Object.freeze({ base: 0x3f5131, alt: 0x344428, accent: 0x4cb8ff, richAccent: 0x7b61ff }),
        [TERRAIN.BRIDGE]: Object.freeze({ base: 0x6a5c46, alt: 0x5c4f3c, accent: 0x8c7a5f })
    })
});

/** Normalize climate/biome aliases (e.g. "arctic" -> "winter"). */
export function normalizeBiome(biome) {
    if (biome === "arctic" || biome === "winter") return "winter";
    if (BIOMES.includes(biome)) return biome;
    return "temperate";
}

/** Deterministic 32-bit hash in [0, 1) for per-tile surface variation. */
export function tileHash(x, y) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
}

/** Blend two 0xRRGGBB colors by `t` in [0, 1]. */
export function blendColor(a, b, t) {
    const k = Math.max(0, Math.min(1, t));
    const ar = (a >> 16) & 0xff;
    const ag = (a >> 8) & 0xff;
    const ab = a & 0xff;
    const br = (b >> 16) & 0xff;
    const bg = (b >> 8) & 0xff;
    const bb = b & 0xff;
    const r = Math.round(ar + (br - ar) * k);
    const g = Math.round(ag + (bg - ag) * k);
    const bl = Math.round(ab + (bb - ab) * k);
    return (r << 16) | (g << 8) | bl;
}

/** Map a mapgen string tile id (e.g. "sand-1", "tree-2") to a TERRAIN enum value. */
export function mapTileStringToTerrain(tileStr) {
    if (!tileStr || typeof tileStr !== "string") return TERRAIN.GROUND;
    if (tileStr.startsWith("water-")) return TERRAIN.WATER;
    if (tileStr.startsWith("shore-")) return TERRAIN.SHORE;
    if (tileStr.startsWith("road-")) return TERRAIN.ROAD;
    if (tileStr.startsWith("bridge-")) return TERRAIN.BRIDGE;
    if (tileStr.startsWith("rock-") || tileStr.startsWith("cliff-")) return TERRAIN.CLIFF;
    if (tileStr.startsWith("tree-")) return TERRAIN.TREES;
    if (tileStr.startsWith("resource-rich-") || tileStr.startsWith("resource-")) return TERRAIN.CRYSTAL;
    if (tileStr.startsWith("dirt-")) return TERRAIN.EARTH;
    if (tileStr.startsWith("sand-")) return TERRAIN.GROUND;
    return TERRAIN.GROUND;
}

/**
 * Convert either an M01 `TileMap` instance or an M04 generated `mapData`
 * object into a compact typed-array grid for `ChunkedTerrainRenderer`.
 */
export function mapDataToTileGrid(mapData, tileSize = DEFAULT_TILE_SIZE) {
    if (!mapData) {
        throw new Error("mapDataToTileGrid requires a TileMap or generated mapData");
    }

    // M01 TileMap or Uint8Array-backed playable mapData (M09 / M10 / M11)
    if (mapData.terrain instanceof Uint8Array && Number.isInteger(mapData.width) && Number.isInteger(mapData.height)) {
        const size = mapData.width * mapData.height;
        const richMask = new Uint8Array(size);
        if (mapData.flags instanceof Uint8Array) {
            for (let i = 0; i < size; i++) {
                if (mapData.flags[i] & 8) richMask[i] = 1;
            }
        }
        const hasResourceOverlay = Array.isArray(mapData.resources) && mapData.resources.length > 0;
        const tiles = hasResourceOverlay ? new Uint8Array(mapData.terrain) : mapData.terrain;
        if (hasResourceOverlay) {
            for (const field of mapData.resources) {
                if (!Array.isArray(field)) continue;
                for (const node of field) {
                    if (!node) continue;
                    const x = Math.trunc(node.x);
                    const y = Math.trunc(node.y);
                    if (x < 0 || x >= mapData.width || y < 0 || y >= mapData.height) continue;
                    const idx = y * mapData.width + x;
                    tiles[idx] = TERRAIN.CRYSTAL;
                    if (node.type === "blue" || node.rich) richMask[idx] = 1;
                }
            }
        }
        return {
            width: mapData.width,
            height: mapData.height,
            tileSize: mapData.tileSize || tileSize,
            biome: normalizeBiome(mapData.metadata?.climate ?? mapData.biome),
            seed: mapData.metadata?.seed ?? mapData.seed ?? 1,
            acrossWaterKind: mapData.metadata?.acrossWaterKind ?? mapData.acrossWaterKind ?? null,
            tiles,
            waterDepth: mapData.waterDepth instanceof Uint8Array && mapData.waterDepth.length === size
                ? mapData.waterDepth
                : computeWaterDepth(mapData.terrain, mapData.width, mapData.height, { addSandbanks: false }),
            richMask,
            stripMines: Array.isArray(mapData.stripMines) ? mapData.stripMines : [],
            dieselSeeps: Array.isArray(mapData.dieselSeeps) ? mapData.dieselSeeps : [],
            marineOilSeeps: Array.isArray(mapData.marineOilSeeps) ? mapData.marineOilSeeps : [],
            wildHerds: Array.isArray(mapData.wildHerds) ? mapData.wildHerds : [],
            roamingHerds: Array.isArray(mapData.roamingHerds) ? mapData.roamingHerds : [],
            blossomTrees: Array.isArray(mapData.blossomTrees) ? mapData.blossomTrees : [],
            bolideCraters: Array.isArray(mapData.bolideCraters) ? mapData.bolideCraters : [],
            startingPositions: Array.isArray(mapData.startingPositions)
                ? mapData.startingPositions.map((p) => ({ ...p }))
                : [],
            miningDistricts: districtsOf(mapData)
        };
    }

    // M04 generated mapData ({ terrain: string[][], resources, metadata })
    const rows = Array.isArray(mapData.terrain) ? mapData.terrain : [];
    const height = mapData.metadata?.height ?? rows.length;
    const width = mapData.metadata?.width ?? (rows[0]?.length || 0);
    const tiles = new Uint8Array(width * height);
    const richMask = new Uint8Array(width * height);

    for (let y = 0; y < height; y++) {
        const row = rows[y] || [];
        const base = y * width;
        for (let x = 0; x < width; x++) {
            const tile = row[x];
            tiles[base + x] = mapTileStringToTerrain(tile);
            if (typeof tile === "string" && tile.startsWith("resource-rich-")) {
                richMask[base + x] = 1;
            }
        }
    }

    // Overlay resource fields so glowing crystal deposits render on terrain
    if (Array.isArray(mapData.resources)) {
        for (const field of mapData.resources) {
            if (!Array.isArray(field)) continue;
            for (const node of field) {
                if (!node) continue;
                const x = Math.trunc(node.x);
                const y = Math.trunc(node.y);
                if (x < 0 || x >= width || y < 0 || y >= height) continue;
                const idx = y * width + x;
                tiles[idx] = TERRAIN.CRYSTAL;
                if (node.type === "blue" || node.rich) richMask[idx] = 1;
            }
        }
    }

    const waterDepth = mapData.waterDepth instanceof Uint8Array && mapData.waterDepth.length === width * height
        ? mapData.waterDepth
        : computeWaterDepth(tiles, width, height, {
            seed: mapData.metadata?.seed ?? null,
            addSandbanks: mapData.metadata?.seed !== undefined && mapData.metadata?.seed !== null
        });

    return {
        width,
        height,
        tileSize,
        biome: normalizeBiome(mapData.metadata?.climate ?? mapData.biome),
        seed: mapData.metadata?.seed ?? mapData.seed ?? 1,
        acrossWaterKind: mapData.metadata?.acrossWaterKind ?? mapData.acrossWaterKind ?? null,
        tiles,
        waterDepth,
        ...generatedHeights(mapData, width * height),
        richMask,
        stripMines: Array.isArray(mapData.stripMines) ? mapData.stripMines : [],
        dieselSeeps: Array.isArray(mapData.dieselSeeps) ? mapData.dieselSeeps : [],
        marineOilSeeps: Array.isArray(mapData.marineOilSeeps) ? mapData.marineOilSeeps : [],
        wildHerds: Array.isArray(mapData.wildHerds) ? mapData.wildHerds : [],
        roamingHerds: Array.isArray(mapData.roamingHerds) ? mapData.roamingHerds : [],
        blossomTrees: Array.isArray(mapData.blossomTrees) ? mapData.blossomTrees : [],
        bolideCraters: Array.isArray(mapData.bolideCraters) ? mapData.bolideCraters : [],
        startingPositions: Array.isArray(mapData.startingPositions) ? mapData.startingPositions.map((p) => ({ ...p })) : [],
        miningDistricts: districtsOf(mapData)
    };
}

/** The kinds of country on a map (M53): as generated, or rebuilt from its pits and seeps. */
function districtsOf(mapData) {
    if (Array.isArray(mapData.miningDistricts)) return mapData.miningDistricts;
    return buildMiningDistricts({
        stripMines: mapData.stripMines,
        dieselSeeps: mapData.dieselSeeps,
        startingPositions: mapData.startingPositions
    });
}

/** Generated stepped heights and ramps (M70), when the map data has them at the right size. */
function generatedHeights(mapData, size) {
    const out = {};
    if (mapData.terrainHeight instanceof Int8Array && mapData.terrainHeight.length === size) {
        out.terrainHeight = mapData.terrainHeight;
    }
    if (mapData.rampAxes instanceof Uint8Array && mapData.rampAxes.length === size) {
        out.rampAxes = mapData.rampAxes;
    }
    return out;
}

/** Return chunk grid dimensions `{ cols, rows, totalChunks }`. */
export function getChunkGridDimensions(mapWidth, mapHeight, chunkTiles = DEFAULT_CHUNK_TILES) {
    const cols = Math.max(0, Math.ceil(mapWidth / chunkTiles));
    const rows = Math.max(0, Math.ceil(mapHeight / chunkTiles));
    return { cols, rows, totalChunks: cols * rows };
}

/** Return tile rectangle covered by chunk `(cx, cy)`, clamped to map edges. */
export function getChunkTileRect(cx, cy, mapWidth, mapHeight, chunkTiles = DEFAULT_CHUNK_TILES) {
    const x0 = cx * chunkTiles;
    const y0 = cy * chunkTiles;
    return {
        x0,
        y0,
        width: Math.max(0, Math.min(chunkTiles, mapWidth - x0)),
        height: Math.max(0, Math.min(chunkTiles, mapHeight - y0))
    };
}

/**
 * Compute inclusive visible chunk bounds for a world-space viewport rectangle.
 * `viewport = { x, y, width, height }`.
 */
export function getVisibleChunkBounds(
    viewport,
    mapWidth,
    mapHeight,
    tileSize = DEFAULT_TILE_SIZE,
    chunkTiles = DEFAULT_CHUNK_TILES,
    margin = 0
) {
    const { cols, rows } = getChunkGridDimensions(mapWidth, mapHeight, chunkTiles);
    if (cols === 0 || rows === 0) {
        return { minCx: 0, maxCx: -1, minCy: 0, maxCy: -1, count: 0 };
    }
    const chunkPx = chunkTiles * tileSize;
    const minCx = Math.max(0, Math.floor(viewport.x / chunkPx) - margin);
    const maxCx = Math.min(cols - 1, Math.floor((viewport.x + viewport.width) / chunkPx) + margin);
    const minCy = Math.max(0, Math.floor(viewport.y / chunkPx) - margin);
    const maxCy = Math.min(rows - 1, Math.floor((viewport.y + viewport.height) / chunkPx) + margin);

    if (maxCx < minCx || maxCy < minCy) {
        return { minCx, maxCx, minCy, maxCy, count: 0 };
    }
    return {
        minCx,
        maxCx,
        minCy,
        maxCy,
        count: (maxCx - minCx + 1) * (maxCy - minCy + 1)
    };
}

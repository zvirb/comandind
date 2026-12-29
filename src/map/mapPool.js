/**
 * Curated skirmish map pool and hand-made map builder (M11, M09).
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 * Each hand-made map serializes through M09's versioned RLE format (`saveMapFile`
 * / `loadMapFile`) so it uses the exact same pipeline as player-saved maps.
 */

import { DEFAULT_TILE_SIZE, TERRAIN, TileMap } from "./TileMap.js";
import { loadMapFile, saveMapFile } from "./mapFormat.js";

export const RANDOM_MAP_ID = "random";

/** Fill an axis-aligned rectangle of tiles safely clamped inside the map. */
function fillRect(tileMap, x0, y0, x1, y1, terrain) {
    const minX = Math.max(0, Math.min(tileMap.width - 1, Math.trunc(x0)));
    const maxX = Math.max(0, Math.min(tileMap.width - 1, Math.trunc(x1)));
    const minY = Math.max(0, Math.min(tileMap.height - 1, Math.trunc(y0)));
    const maxY = Math.max(0, Math.min(tileMap.height - 1, Math.trunc(y1)));
    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            tileMap.setTerrain(x, y, terrain);
        }
    }
}

/** Fill a filled ellipse safely clamped inside the map. */
function fillEllipse(tileMap, cx, cy, rx, ry, terrain) {
    const minX = Math.max(0, Math.floor(cx - rx));
    const maxX = Math.min(tileMap.width - 1, Math.ceil(cx + rx));
    const minY = Math.max(0, Math.floor(cy - ry));
    const maxY = Math.min(tileMap.height - 1, Math.ceil(cy + ry));
    const invRx2 = 1 / Math.max(1, rx * rx);
    const invRy2 = 1 / Math.max(1, ry * ry);
    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            const dx = x - cx;
            const dy = y - cy;
            if (dx * dx * invRx2 + dy * dy * invRy2 <= 1) {
                tileMap.setTerrain(x, y, terrain);
            }
        }
    }
}

/** Paint a crystal deposit cluster (marking rich tiles with flag bit 8). */
function fillCrystalCluster(tileMap, cx, cy, radius, rich = false) {
    fillEllipse(tileMap, cx, cy, radius, radius, TERRAIN.CRYSTAL);
    if (!rich) return;
    const minX = Math.max(0, Math.floor(cx - radius));
    const maxX = Math.min(tileMap.width - 1, Math.ceil(cx + radius));
    const minY = Math.max(0, Math.floor(cy - radius));
    const maxY = Math.min(tileMap.height - 1, Math.ceil(cy + radius));
    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            if (tileMap.getTerrain(x, y) === TERRAIN.CRYSTAL) {
                const idx = y * tileMap.width + x;
                tileMap.flags[idx] |= 8;
            }
        }
    }
}

/** Paint a straight road segment of half-width `halfW`, using bridges across water. */
function paintRoad(tileMap, x0, y0, x1, y1, halfW = 2) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = Math.round(x0 + (x1 - x0) * t);
        const y = Math.round(y0 + (y1 - y0) * t);
        for (let py = y - halfW; py <= y + halfW; py++) {
            for (let px = x - halfW; px <= x + halfW; px++) {
                if (px < 0 || py < 0 || px >= tileMap.width || py >= tileMap.height) continue;
                const cur = tileMap.getTerrain(px, py);
                if (cur === TERRAIN.WATER || cur === TERRAIN.BRIDGE) {
                    tileMap.setTerrain(px, py, TERRAIN.BRIDGE);
                } else {
                    tileMap.setTerrain(px, py, TERRAIN.ROAD);
                }
            }
        }
    }
}

/**
 * Curated map pool entries listed in Skirmish Setup.
 * `preview` coordinates are normalized `[0..1]` fractions for crisp instant
 * canvas rendering without generating a 384x384 tile grid on every click.
 */
export const MAP_POOL = Object.freeze([
    Object.freeze({
        id: RANDOM_MAP_ID,
        name: "Random (seed)",
        kind: "random",
        description: "Symmetric procedural battlefield generated from the seed.",
        biome: null,
        width: null,
        height: null,
        maxPlayers: 8,
        startingPositions: null,
        preview: null
    }),
    Object.freeze({
        id: "four-corners",
        name: "Four Corners",
        kind: "handmade",
        description: "Four corner plateaus linked by a paved ring road and a rich crystal vault.",
        biome: "temperate",
        width: 256,
        height: 256,
        maxPlayers: 4,
        startingPositions: Object.freeze([
            Object.freeze({ x: 0.14, y: 0.84 }),
            Object.freeze({ x: 0.86, y: 0.16 }),
            Object.freeze({ x: 0.14, y: 0.16 }),
            Object.freeze({ x: 0.86, y: 0.84 })
        ]),
        preview: Object.freeze({
            water: Object.freeze([
                Object.freeze({ x: 0.5, y: 0.14, rx: 0.1, ry: 0.06 }),
                Object.freeze({ x: 0.5, y: 0.86, rx: 0.1, ry: 0.06 })
            ]),
            cliffs: Object.freeze([
                Object.freeze({ x0: 0.28, y0: 0.34, x1: 0.33, y1: 0.66 }),
                Object.freeze({ x0: 0.67, y0: 0.34, x1: 0.72, y1: 0.66 })
            ]),
            roads: Object.freeze([
                Object.freeze({ x0: 0.14, y0: 0.84, x1: 0.86, y1: 0.84 }),
                Object.freeze({ x0: 0.14, y0: 0.16, x1: 0.86, y1: 0.16 }),
                Object.freeze({ x0: 0.14, y0: 0.16, x1: 0.14, y1: 0.84 }),
                Object.freeze({ x0: 0.86, y0: 0.16, x1: 0.86, y1: 0.84 })
            ]),
            crystals: Object.freeze([
                Object.freeze({ x: 0.5, y: 0.5, r: 0.055, rich: true }),
                Object.freeze({ x: 0.22, y: 0.72, r: 0.028, rich: false }),
                Object.freeze({ x: 0.78, y: 0.28, r: 0.028, rich: false }),
                Object.freeze({ x: 0.22, y: 0.28, r: 0.028, rich: false }),
                Object.freeze({ x: 0.78, y: 0.72, r: 0.028, rich: false })
            ])
        })
    }),
    Object.freeze({
        id: "twin-ridges",
        name: "Twin Ridges",
        kind: "handmade",
        description: "Twin diagonal cliff ridges framing three attack lanes across the centre.",
        biome: "temperate",
        width: 256,
        height: 256,
        maxPlayers: 4,
        startingPositions: Object.freeze([
            Object.freeze({ x: 0.15, y: 0.5 }),
            Object.freeze({ x: 0.85, y: 0.5 }),
            Object.freeze({ x: 0.5, y: 0.15 }),
            Object.freeze({ x: 0.5, y: 0.85 })
        ]),
        preview: Object.freeze({
            water: Object.freeze([
                Object.freeze({ x: 0.26, y: 0.22, rx: 0.08, ry: 0.07 }),
                Object.freeze({ x: 0.74, y: 0.78, rx: 0.08, ry: 0.07 })
            ]),
            cliffs: Object.freeze([
                Object.freeze({ x0: 0.34, y0: 0.18, x1: 0.39, y1: 0.44 }),
                Object.freeze({ x0: 0.61, y0: 0.56, x1: 0.66, y1: 0.82 })
            ]),
            roads: Object.freeze([
                Object.freeze({ x0: 0.15, y0: 0.5, x1: 0.85, y1: 0.5 }),
                Object.freeze({ x0: 0.5, y0: 0.15, x1: 0.5, y1: 0.85 })
            ]),
            crystals: Object.freeze([
                Object.freeze({ x: 0.5, y: 0.5, r: 0.048, rich: true }),
                Object.freeze({ x: 0.24, y: 0.68, r: 0.03, rich: false }),
                Object.freeze({ x: 0.76, y: 0.32, r: 0.03, rich: false })
            ])
        })
    }),
    Object.freeze({
        id: "red-canyon",
        name: "Red Canyon",
        kind: "handmade",
        description: "Arid desert canyon bisected by oasis lakes and high-yield outer fields.",
        biome: "desert",
        width: 256,
        height: 256,
        maxPlayers: 4,
        startingPositions: Object.freeze([
            Object.freeze({ x: 0.13, y: 0.2 }),
            Object.freeze({ x: 0.87, y: 0.8 }),
            Object.freeze({ x: 0.13, y: 0.8 }),
            Object.freeze({ x: 0.87, y: 0.2 })
        ]),
        preview: Object.freeze({
            water: Object.freeze([
                Object.freeze({ x: 0.5, y: 0.34, rx: 0.08, ry: 0.09 }),
                Object.freeze({ x: 0.5, y: 0.66, rx: 0.08, ry: 0.09 })
            ]),
            cliffs: Object.freeze([
                Object.freeze({ x0: 0.26, y0: 0.45, x1: 0.42, y1: 0.55 }),
                Object.freeze({ x0: 0.58, y0: 0.45, x1: 0.74, y1: 0.55 })
            ]),
            roads: Object.freeze([
                Object.freeze({ x0: 0.13, y0: 0.2, x1: 0.87, y1: 0.2 }),
                Object.freeze({ x0: 0.13, y0: 0.8, x1: 0.87, y1: 0.8 }),
                Object.freeze({ x0: 0.13, y0: 0.2, x1: 0.13, y1: 0.8 }),
                Object.freeze({ x0: 0.87, y0: 0.2, x1: 0.87, y1: 0.8 })
            ]),
            crystals: Object.freeze([
                Object.freeze({ x: 0.5, y: 0.5, r: 0.042, rich: true }),
                Object.freeze({ x: 0.5, y: 0.1, r: 0.032, rich: false }),
                Object.freeze({ x: 0.5, y: 0.9, r: 0.032, rich: false }),
                Object.freeze({ x: 0.24, y: 0.26, r: 0.025, rich: false }),
                Object.freeze({ x: 0.76, y: 0.74, r: 0.025, rich: false })
            ])
        })
    }),
    Object.freeze({
        id: "frozen-basin",
        name: "Frozen Basin",
        kind: "handmade",
        description: "Expansive 8-player winter basin with radial crossings around a glacial lake.",
        biome: "winter",
        width: 384,
        height: 384,
        maxPlayers: 8,
        startingPositions: Object.freeze([
            Object.freeze({ x: 0.16, y: 0.16 }),
            Object.freeze({ x: 0.5, y: 0.11 }),
            Object.freeze({ x: 0.84, y: 0.16 }),
            Object.freeze({ x: 0.89, y: 0.5 }),
            Object.freeze({ x: 0.84, y: 0.84 }),
            Object.freeze({ x: 0.5, y: 0.89 }),
            Object.freeze({ x: 0.16, y: 0.84 }),
            Object.freeze({ x: 0.11, y: 0.5 })
        ]),
        preview: Object.freeze({
            water: Object.freeze([
                Object.freeze({ x: 0.5, y: 0.5, rx: 0.16, ry: 0.16 })
            ]),
            cliffs: Object.freeze([
                Object.freeze({ x0: 0.3, y0: 0.28, x1: 0.35, y1: 0.34 }),
                Object.freeze({ x0: 0.65, y0: 0.28, x1: 0.7, y1: 0.34 }),
                Object.freeze({ x0: 0.3, y0: 0.66, x1: 0.35, y1: 0.72 }),
                Object.freeze({ x0: 0.65, y0: 0.66, x1: 0.7, y1: 0.72 })
            ]),
            roads: Object.freeze([
                Object.freeze({ x0: 0.11, y0: 0.5, x1: 0.89, y1: 0.5 }),
                Object.freeze({ x0: 0.5, y0: 0.11, x1: 0.5, y1: 0.89 })
            ]),
            crystals: Object.freeze([
                Object.freeze({ x: 0.5, y: 0.5, r: 0.04, rich: true }),
                Object.freeze({ x: 0.24, y: 0.24, r: 0.025, rich: false }),
                Object.freeze({ x: 0.76, y: 0.24, r: 0.025, rich: false }),
                Object.freeze({ x: 0.24, y: 0.76, r: 0.025, rich: false }),
                Object.freeze({ x: 0.76, y: 0.76, r: 0.025, rich: false })
            ])
        })
    })
]);

/** Look up a map pool entry by id, falling back to `"random"`. */
export function getMapPoolEntry(mapId) {
    return MAP_POOL.find((m) => m.id === mapId) || MAP_POOL[0];
}

/** Return dropdown options formatted for the skirmish setup Map picker. */
export function getMapPickerOptions() {
    return MAP_POOL.map((entry) => ({
        id: entry.id,
        label: entry.kind === "random"
            ? entry.name
            : `${entry.name} (${entry.maxPlayers}P)`
    }));
}

/** Build and serialize a hand-made pool map to an M09 versioned RLE JSON string. */
export function buildHandmadeMapJson(mapId) {
    const entry = getMapPoolEntry(mapId);
    if (entry.kind !== "handmade") {
        throw new Error(`Map "${mapId}" is not a hand-made pool map`);
    }

    const { width, height, biome, preview } = entry;
    const tileMap = new TileMap({ width, height, tileSize: DEFAULT_TILE_SIZE, biome });

    for (const lake of preview.water) {
        fillEllipse(tileMap, lake.x * width, lake.y * height, lake.rx * width, lake.ry * height, TERRAIN.WATER);
    }
    for (const cliff of preview.cliffs) {
        fillRect(tileMap, cliff.x0 * width, cliff.y0 * height, cliff.x1 * width, cliff.y1 * height, TERRAIN.CLIFF);
    }
    for (const road of preview.roads) {
        paintRoad(tileMap, road.x0 * width, road.y0 * height, road.x1 * width, road.y1 * height, 2);
    }
    for (const crystal of preview.crystals) {
        fillCrystalCluster(tileMap, crystal.x * width, crystal.y * height, Math.max(2, Math.round(crystal.r * width)), crystal.rich);
    }

    const startingPositions = entry.startingPositions.map((p, index) => {
        const x = Math.round(p.x * width);
        const y = Math.round(p.y * height);
        // Clear non-road obstacles in a 6-tile radius while keeping roads right up to the inner HQ pad.
        for (let py = y - 6; py <= y + 6; py++) {
            for (let px = x - 6; px <= x + 6; px++) {
                if (px < 0 || py < 0 || px >= width || py >= height) continue;
                const inner = Math.abs(px - x) <= 3 && Math.abs(py - y) <= 3;
                if (inner || tileMap.getTerrain(px, py) !== TERRAIN.ROAD) {
                    tileMap.setTerrain(px, py, TERRAIN.GROUND);
                }
            }
        }
        return { x, y, player: index + 1 };
    });

    return saveMapFile({
        tileMap,
        startingPositions,
        meta: {
            id: entry.id,
            kind: entry.kind,
            name: entry.name,
            description: entry.description,
            maxPlayers: entry.maxPlayers,
            biome: entry.biome,
            climate: entry.biome
        }
    });
}

/**
 * Load a hand-made pool map as a `mapData` object ready for `GameScene` and
 * `mapDataToTileGrid`.
 */
export function loadHandmadeMapData(mapId) {
    const json = buildHandmadeMapJson(mapId);
    const loaded = loadMapFile(json);
    const { tileMap } = loaded;
    return {
        version: loaded.version,
        width: tileMap.width,
        height: tileMap.height,
        tileSize: tileMap.tileSize,
        biome: tileMap.biome,
        terrain: tileMap.terrain,
        elevation: tileMap.elevation,
        flags: tileMap.flags,
        startingPositions: loaded.startingPositions,
        resources: loaded.resources,
        stripMines: loaded.stripMines,
        dieselSeeps: loaded.dieselSeeps,
        metadata: {
            ...(loaded.meta || {}),
            width: tileMap.width,
            height: tileMap.height,
            climate: tileMap.biome
        }
    };
}

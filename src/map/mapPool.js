/**
 * Curated skirmish map pool and hand-made map builder (M11, M09).
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 * Each hand-made map serializes through M09's versioned RLE format (`saveMapFile`
 * / `loadMapFile`) so it uses the exact same pipeline as player-saved maps,
 * complete with symmetric starter crystal fields, Blossom Trees, steel/concrete/
 * copper strip mines, diesel seeps, marine oil seeps, wild herds, and bolide craters.
 */

import { DEFAULT_TILE_SIZE, TileMap } from "./TileMap.js";
import { loadMapFile, saveMapFile } from "./mapFormat.js";
import { layoutCatanBoardResources } from "./catanResourceLayout.js";
import { connectMapRoads } from "./roadNetwork.js";
import { mapDataToTileGrid } from "../rendering/terrainChunkMath.js";

export const RANDOM_MAP_ID = "random";

const BIOME_GROUND_TILE = Object.freeze({
    temperate: "sand-2",
    desert: "sand-5",
    winter: "sand-7"
});

const BASE_CLEAR_RADIUS = 12;
const CENTRAL_ISLAND_EXTRA_RADIUS = 6;
const previewDepositsCache = new Map();

function hashMapIdSeed(mapId) {
    let h = 0x811c9dc5;
    const str = String(mapId || "");
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return (h >>> 0) || 1;
}

function inBounds(width, height, x, y) {
    return x >= 0 && x < width && y >= 0 && y < height;
}

/** Fill an axis-aligned rectangle of tiles safely clamped inside `terrain2d`. */
function fillRect2d(terrain2d, width, height, x0, y0, x1, y1, tileId) {
    const minX = Math.max(0, Math.min(width - 1, Math.trunc(x0)));
    const maxX = Math.max(0, Math.min(width - 1, Math.trunc(x1)));
    const minY = Math.max(0, Math.min(height - 1, Math.trunc(y0)));
    const maxY = Math.max(0, Math.min(height - 1, Math.trunc(y1)));
    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            terrain2d[y][x] = tileId;
        }
    }
}

/** Fill a lake ellipse with a 1-tile shore rim safely clamped inside `terrain2d`. */
function fillLake2d(terrain2d, width, height, cx, cy, rx, ry) {
    const shoreRx = rx + 1.2;
    const shoreRy = ry + 1.2;
    const minX = Math.max(0, Math.floor(cx - shoreRx));
    const maxX = Math.min(width - 1, Math.ceil(cx + shoreRx));
    const minY = Math.max(0, Math.floor(cy - shoreRy));
    const maxY = Math.min(height - 1, Math.ceil(cy + shoreRy));
    const invRx2 = 1 / Math.max(1, rx * rx);
    const invRy2 = 1 / Math.max(1, ry * ry);
    const invShoreRx2 = 1 / Math.max(1, shoreRx * shoreRx);
    const invShoreRy2 = 1 / Math.max(1, shoreRy * shoreRy);
    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            const dx = x - cx;
            const dy = y - cy;
            if (dx * dx * invRx2 + dy * dy * invRy2 <= 1) {
                terrain2d[y][x] = "water-1";
            } else if (dx * dx * invShoreRx2 + dy * dy * invShoreRy2 <= 1 && terrain2d[y][x] !== "water-1") {
                terrain2d[y][x] = "shore-1";
            }
        }
    }
}

/** Stamp a dry ground island with a 1-tile shore collar where a crystal vault sits inside a lake. */
function stampIsland2d(terrain2d, width, height, cx, cy, radius, groundTile) {
    const shoreR = radius + 1.2;
    const minX = Math.max(0, Math.floor(cx - shoreR));
    const maxX = Math.min(width - 1, Math.ceil(cx + shoreR));
    const minY = Math.max(0, Math.floor(cy - shoreR));
    const maxY = Math.min(height - 1, Math.ceil(cy + shoreR));
    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            const d = Math.hypot(x - cx, y - cy);
            if (d <= radius) {
                terrain2d[y][x] = groundTile;
            } else if (d <= shoreR && terrain2d[y][x] === "water-1") {
                terrain2d[y][x] = "shore-1";
            }
        }
    }
}

/** Paint a straight road segment of half-width `halfW`, using bridges across water. */
function paintRoad2d(terrain2d, width, height, x0, y0, x1, y1, halfW = 2) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = Math.round(x0 + (x1 - x0) * t);
        const y = Math.round(y0 + (y1 - y0) * t);
        for (let py = y - halfW; py <= y + halfW; py++) {
            for (let px = x - halfW; px <= x + halfW; px++) {
                if (!inBounds(width, height, px, py)) continue;
                const cur = terrain2d[py][px];
                if (cur === "water-1" || cur === "bridge-1") {
                    terrain2d[py][px] = "bridge-1";
                } else {
                    terrain2d[py][px] = "road-1";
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
        townCount: 9,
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
        townCount: 9,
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
                Object.freeze({ x: 0.76, y: 0.32, r: 0.03, rich: false }),
                Object.freeze({ x: 0.68, y: 0.24, r: 0.03, rich: false }),
                Object.freeze({ x: 0.32, y: 0.76, r: 0.03, rich: false })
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
        townCount: 9,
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
                Object.freeze({ x: 0.76, y: 0.74, r: 0.025, rich: false }),
                Object.freeze({ x: 0.24, y: 0.74, r: 0.025, rich: false }),
                Object.freeze({ x: 0.76, y: 0.26, r: 0.025, rich: false })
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
        townCount: 0,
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
                Object.freeze({ x: 0.76, y: 0.76, r: 0.025, rich: false }),
                Object.freeze({ x: 0.5, y: 0.24, r: 0.025, rich: false }),
                Object.freeze({ x: 0.76, y: 0.5, r: 0.025, rich: false }),
                Object.freeze({ x: 0.5, y: 0.76, r: 0.025, rich: false }),
                Object.freeze({ x: 0.24, y: 0.5, r: 0.025, rich: false })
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
    const mapSeed = hashMapIdSeed(entry.id);
    const groundTile = BIOME_GROUND_TILE[biome] || BIOME_GROUND_TILE.temperate;
    const terrain2d = Array.from({ length: height }, () => Array(width).fill(groundTile));

    for (const lake of preview.water) {
        fillLake2d(terrain2d, width, height, lake.x * width, lake.y * height, lake.rx * width, lake.ry * height);
    }

    // If a curated crystal vault sits inside a lake (e.g. Frozen Basin's centre), build an island before bridges cross it
    for (const crystal of preview.crystals) {
        const cx = Math.round(crystal.x * width);
        const cy = Math.round(crystal.y * height);
        if (inBounds(width, height, cx, cy) && (terrain2d[cy][cx] === "water-1" || terrain2d[cy][cx] === "shore-1")) {
            stampIsland2d(terrain2d, width, height, cx, cy, 3 + CENTRAL_ISLAND_EXTRA_RADIUS, groundTile);
        }
    }

    for (const cliff of preview.cliffs) {
        fillRect2d(terrain2d, width, height, cliff.x0 * width, cliff.y0 * height, cliff.x1 * width, cliff.y1 * height, "rock-1");
    }

    for (const road of preview.roads) {
        paintRoad2d(terrain2d, width, height, road.x0 * width, road.y0 * height, road.x1 * width, road.y1 * height, 2);
    }

    const startingPositions = entry.startingPositions.map((p, index) => {
        const x = Math.round(p.x * width);
        const y = Math.round(p.y * height);
        for (let py = y - BASE_CLEAR_RADIUS; py <= y + BASE_CLEAR_RADIUS; py++) {
            for (let px = x - BASE_CLEAR_RADIUS; px <= x + BASE_CLEAR_RADIUS; px++) {
                if (!inBounds(width, height, px, py)) continue;
                if (Math.hypot(px - x, py - y) > BASE_CLEAR_RADIUS) continue;
                const inner = Math.abs(px - x) <= 3 && Math.abs(py - y) <= 3;
                if (inner || terrain2d[py][px] !== "road-1") {
                    terrain2d[py][px] = groundTile;
                }
            }
        }
        return { x, y, player: index + 1, playerId: index };
    });

    const layout = layoutCatanBoardResources(terrain2d, startingPositions, {
        width,
        height,
        biome,
        seed: mapSeed,
        previewCrystals: preview.crystals,
        tileSize: DEFAULT_TILE_SIZE
    });

    const { resources, stripMines, dieselSeeps, marineOilSeeps, wildHerds, blossomTrees, bolideCraters, hexCells } = layout;

    connectMapRoads(terrain2d, {
        startingPositions,
        stripMines,
        dieselSeeps,
        wildHerds,
        blossomTrees,
        marineOilSeeps,
        bolideCraters,
        resources,
        seed: mapSeed
    });

    // Keep inner 5x5 HQ pads strictly clear ground after road spurs connect
    for (const sp of startingPositions) {
        for (let py = sp.y - 2; py <= sp.y + 2; py++) {
            for (let px = sp.x - 2; px <= sp.x + 2; px++) {
                if (inBounds(width, height, px, py)) {
                    terrain2d[py][px] = groundTile;
                }
            }
        }
    }

    const grid = mapDataToTileGrid({
        terrain: terrain2d,
        resources,
        stripMines,
        bolideCraters,
        biome,
        metadata: { width, height, climate: biome }
    }, DEFAULT_TILE_SIZE);
    const tileMap = TileMap.fromTileGrid(grid);

    previewDepositsCache.set(entry.id, Object.freeze([
        ...stripMines.map((s) => Object.freeze({ x: s.centerX / width, y: s.centerY / height, resourceType: s.resourceType })),
        ...dieselSeeps.map((s) => Object.freeze({ x: (s.seepTile?.x ?? s.x) / width, y: (s.seepTile?.y ?? s.y) / height, resourceType: "diesel" })),
        ...wildHerds.map((h) => Object.freeze({ x: (h.x + 0.5) / width, y: (h.y + 0.5) / height, resourceType: "food" }))
    ]));

    return saveMapFile({
        tileMap,
        resources,
        stripMines,
        dieselSeeps,
        marineOilSeeps,
        wildHerds,
        blossomTrees,
        bolideCraters,
        startingPositions,
        meta: {
            id: entry.id,
            kind: entry.kind,
            name: entry.name,
            description: entry.description,
            maxPlayers: entry.maxPlayers,
            biome: entry.biome,
            climate: entry.biome,
            seed: mapSeed,
            catanHexCells: hexCells
        }
    });
}

/**
 * Return cached normalized `[0..1]` deposit markers (`steel`, `concrete`,
 * `copper`, `diesel`, `food`) for crisp Skirmish Setup previews.
 */
export function getHandmadePreviewDeposits(mapId) {
    const entry = getMapPoolEntry(mapId);
    if (entry.kind !== "handmade") return [];
    if (!previewDepositsCache.has(entry.id)) {
        buildHandmadeMapJson(entry.id);
    }
    return previewDepositsCache.get(entry.id) || [];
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
        marineOilSeeps: loaded.marineOilSeeps,
        wildHerds: loaded.wildHerds,
        blossomTrees: loaded.blossomTrees,
        bolideCraters: loaded.bolideCraters,
        props: loaded.props,
        neutralBuildings: loaded.neutralBuildings,
        metadata: {
            ...(loaded.meta || {}),
            width: tileMap.width,
            height: tileMap.height,
            climate: tileMap.biome
        }
    };
}

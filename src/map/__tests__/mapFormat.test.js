/**
 * Gate tests for M09: Versioned JSON map file format and loader.
 * - Full round-trip preserving tiles, elevation, flags, resources, strip mines,
 *   diesel seeps, wild herds, Blossom Trees, starts, props, and neutral buildings.
 * - 1024x1024 (1,048,576-tile) round-trip stays compact (< 4 MB) and exact.
 */

import {
    LAYER_ENCODING,
    MAP_FORMAT_VERSION,
    decodeRle,
    encodeRle,
    loadMapFile,
    saveMapFile
} from "../mapFormat.js";
import { TERRAIN, TILE_FLAGS, TileMap } from "../TileMap.js";

describe("mapFormat RLE helpers (M09)", () => {
    test("encodes and decodes typed arrays losslessly", () => {
        const src = new Uint8Array([2, 2, 2, 0, 0, 5, 5, 5, 5, 7]);
        const rle = encodeRle(src);
        expect(rle).toEqual([2, 3, 0, 2, 5, 4, 7, 1]);
        expect(Array.from(decodeRle(rle, src.length, Uint8Array))).toEqual(Array.from(src));
    });

    test("rejects malformed RLE runs and length mismatches", () => {
        expect(() => decodeRle([1, 2, 3], 3)).toThrow("even-length");
        expect(() => decodeRle([1, 2], 5)).toThrow("mismatch");
        expect(() => decodeRle([1, 10], 5)).toThrow("exceeds");
    });
});

describe("saveMapFile / loadMapFile round-trip (M09 gate)", () => {
    test("round-trips every map field accurately", () => {
        const tileMap = new TileMap({ width: 16, height: 12, tileSize: 48, biome: "desert" });
        tileMap.setTerrain(2, 3, TERRAIN.WATER);
        tileMap.setElevation(4, 5, 2);
        tileMap.setFlag(4, 5, TILE_FLAGS.RAMP);

        const fixture = {
            tileMap,
            resources: [[{ x: 6, y: 6, type: "green", amount: 100 }]],
            stripMines: [{
                id: "steel-p0",
                resourceType: "steel",
                x: 1,
                y: 1,
                width: 10,
                height: 10,
                seamTiles: [{ x: 3, y: 2, resourceType: "steel", band: "bench", amount: 25, maxAmount: 25, depleted: false, surface: "steel" }]
            }],
            dieselSeeps: [{ id: "diesel-p0", x: 11, y: 2, width: 1, height: 1, seepTile: { x: 11, y: 2 } }],
            wildHerds: [{ id: "herd-p0", x: 12, y: 8, animalCount: 4, foodAmount: 400 }],
            blossomTrees: [{ id: "blossom-0", x: 6, y: 6, fieldIndex: 0 }],
            startingPositions: [{ playerId: 0, x: 3, y: 3 }, { playerId: 1, x: 12, y: 9 }],
            props: [{ id: "crate-1", type: "barrel", x: 7, y: 4 }],
            neutralBuildings: [{ id: "tech-oil-1", type: "derrick", x: 8, y: 6 }],
            meta: { name: "Red Canyon", seed: 4242 }
        };

        const json = saveMapFile(fixture);
        const parsed = JSON.parse(json);
        expect(parsed.version).toBe(MAP_FORMAT_VERSION);
        expect(parsed.layers.encoding).toBe(LAYER_ENCODING);

        const loaded = loadMapFile(json);
        expect(loaded.tileMap.hash()).toBe(tileMap.hash());
        expect(loaded.tileMap.biome).toBe("desert");
        expect(loaded.tileMap.getTerrain(2, 3)).toBe(TERRAIN.WATER);
        expect(loaded.tileMap.getElevation(4, 5)).toBe(2);
        expect(loaded.tileMap.hasFlag(4, 5, TILE_FLAGS.RAMP)).toBe(true);
        expect(loaded.resources).toEqual(fixture.resources);
        expect(loaded.stripMines).toEqual(fixture.stripMines);
        expect("minePad" in loaded.stripMines[0]).toBe(false);
        expect(loaded.dieselSeeps).toEqual(fixture.dieselSeeps);
        expect("minePad" in loaded.dieselSeeps[0]).toBe(false);
        expect(loaded.wildHerds).toEqual(fixture.wildHerds);
        expect(loaded.blossomTrees).toEqual(fixture.blossomTrees);
        expect(loaded.startingPositions).toEqual(fixture.startingPositions);
        expect(loaded.props).toEqual(fixture.props);
        expect(loaded.neutralBuildings).toEqual(fixture.neutralBuildings);
        expect(loaded.meta).toEqual(fixture.meta);
    });

    test("round-trips a 1024x1024 map compactly (< 4 MB) with identical hash", () => {
        const size = 1024;
        const tileMap = new TileMap({ width: size, height: size, tileSize: 48, biome: "winter" });

        // Paint bands of water, cliffs, roads, forests, and crystal clusters
        for (let y = 100; y < 140; y++) {
            for (let x = 0; x < size; x++) {
                tileMap.terrain[y * size + x] = TERRAIN.WATER;
            }
        }
        for (let y = 400; y < 440; y++) {
            for (let x = 200; x < 800; x++) {
                tileMap.terrain[y * size + x] = TERRAIN.CLIFF;
                tileMap.elevation[y * size + x] = 1;
            }
        }
        for (let x = 0; x < size; x++) {
            tileMap.terrain[512 * size + x] = TERRAIN.ROAD;
        }
        tileMap.setTerrain(900, 900, TERRAIN.CRYSTAL);
        tileMap.setFlag(900, 900, TILE_FLAGS.RESOURCE_RICH);

        const originalHash = tileMap.hash();
        const json = saveMapFile({
            tileMap,
            startingPositions: [{ playerId: 0, x: 64, y: 64 }, { playerId: 1, x: 960, y: 960 }],
            stripMines: [{ id: "steel-p0", resourceType: "steel", x: 80, y: 80, width: 8, height: 8 }],
            props: [{ id: "wreck-1", type: "tank-hull", x: 512, y: 512 }],
            neutralBuildings: [{ id: "radar-1", type: "comm-tower", x: 512, y: 256 }],
            meta: { name: "Glacier Expanse 1024" }
        });

        const bytes = Buffer.byteLength(json, "utf8");
        expect(bytes).toBeLessThan(4 * 1024 * 1024);

        const loaded = loadMapFile(json);
        expect(loaded.tileMap.width).toBe(1024);
        expect(loaded.tileMap.height).toBe(1024);
        expect(loaded.tileMap.hash()).toBe(originalHash);
        expect(loaded.tileMap.getTerrain(900, 900)).toBe(TERRAIN.CRYSTAL);
        expect(loaded.tileMap.hasFlag(900, 900, TILE_FLAGS.RESOURCE_RICH)).toBe(true);
        expect(loaded.neutralBuildings).toHaveLength(1);
    });

    test("rejects unsupported format version and non-string inputs", () => {
        expect(() => loadMapFile(123)).toThrow("JSON string");
        expect(() => loadMapFile(JSON.stringify({ version: 99 }))).toThrow("Unsupported map format version");
        expect(() => loadMapFile(JSON.stringify({ version: 1, width: 4, height: 4, layers: { encoding: "raw" } }))).toThrow("encoding");
    });
});

/**
 * Tests for M11: Curated skirmish map pool and M09 RLE round-trip loading.
 */

import {
    MAP_POOL,
    RANDOM_MAP_ID,
    buildHandmadeMapJson,
    getMapPickerOptions,
    getMapPoolEntry,
    loadHandmadeMapData
} from "../mapPool.js";
import { MAP_FORMAT_VERSION } from "../mapFormat.js";
import { TERRAIN } from "../TileMap.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";

describe("mapPool (M11)", () => {
    test("lists Random (seed) first followed by hand-made maps with previews", () => {
        expect(MAP_POOL[0].id).toBe(RANDOM_MAP_ID);
        expect(MAP_POOL[0].name).toBe("Random (seed)");
        const handmade = MAP_POOL.filter((m) => m.kind === "handmade");
        expect(handmade.length).toBeGreaterThanOrEqual(4);
        for (const entry of handmade) {
            expect(entry.startingPositions.length).toBe(entry.maxPlayers);
            expect(entry.preview).not.toBeNull();
            expect(entry.width).toBeGreaterThanOrEqual(256);
            expect(entry.height).toBeGreaterThanOrEqual(256);
        }

        const options = getMapPickerOptions();
        expect(options[0]).toEqual({ id: RANDOM_MAP_ID, label: "Random (seed)" });
        expect(options.length).toBe(MAP_POOL.length);
        expect(getMapPoolEntry("does-not-exist").id).toBe(RANDOM_MAP_ID);
    });

    test("serializes and loads every hand-made map via M09 RLE format and TileGrid", () => {
        const handmade = MAP_POOL.filter((m) => m.kind === "handmade");
        for (const entry of handmade) {
            const json = buildHandmadeMapJson(entry.id);
            const parsed = JSON.parse(json);
            expect(parsed.version).toBe(MAP_FORMAT_VERSION);

            const mapData = loadHandmadeMapData(entry.id);
            expect(mapData.width).toBe(entry.width);
            expect(mapData.height).toBe(entry.height);
            expect(mapData.biome).toBe(entry.biome);
            expect(mapData.startingPositions).toHaveLength(entry.maxPlayers);

            // Start positions sit on clear buildable ground
            for (const sp of mapData.startingPositions) {
                expect(mapData.terrain[sp.y * mapData.width + sp.x]).toBe(TERRAIN.GROUND);
            }

            // Compatible with GameScene / ChunkedTerrainRenderer
            const grid = mapDataToTileGrid(mapData);
            expect(grid.width).toBe(entry.width);
            expect(grid.height).toBe(entry.height);
            expect(grid.biome).toBe(entry.biome);
            expect(grid.richMask.some((v) => v === 1)).toBe(true);
        }
    });

    test("throws when attempting to build the random entry as a hand-made map", () => {
        expect(() => buildHandmadeMapJson(RANDOM_MAP_ID)).toThrow(/not a hand-made/i);
    });
});

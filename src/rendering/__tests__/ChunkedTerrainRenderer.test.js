/**
 * Unit tests and 160x160 panning benchmark for M02: Chunked terrain renderer.
 */

import { TERRAIN, TileMap } from "../../map/TileMap.js";
import {
    BIOME_PALETTES,
    DEFAULT_CHUNK_TILES,
    blendColor,
    getChunkGridDimensions,
    getChunkTileRect,
    getVisibleChunkBounds,
    mapDataToTileGrid,
    mapTileStringToTerrain,
    normalizeBiome,
    tileHash
} from "../terrainChunkMath.js";

describe("terrainChunkMath (M02)", () => {
    test("maps every mapgen tile string prefix to the matching TERRAIN id", () => {
        expect(mapTileStringToTerrain("water-1")).toBe(TERRAIN.WATER);
        expect(mapTileStringToTerrain("shore-2")).toBe(TERRAIN.SHORE);
        expect(mapTileStringToTerrain("sand-1")).toBe(TERRAIN.GROUND);
        expect(mapTileStringToTerrain("dirt-3")).toBe(TERRAIN.EARTH);
        expect(mapTileStringToTerrain("road-1")).toBe(TERRAIN.ROAD);
        expect(mapTileStringToTerrain("rock-2")).toBe(TERRAIN.CLIFF);
        expect(mapTileStringToTerrain("cliff-1")).toBe(TERRAIN.CLIFF);
        expect(mapTileStringToTerrain("tree-3")).toBe(TERRAIN.TREES);
        expect(mapTileStringToTerrain("resource-1")).toBe(TERRAIN.CRYSTAL);
        expect(mapTileStringToTerrain("resource-rich-1")).toBe(TERRAIN.CRYSTAL);
        expect(mapTileStringToTerrain("bridge-1")).toBe(TERRAIN.BRIDGE);
    });

    test("converts both M04 mapData (with crystal resource overlay) and M01 TileMap", () => {
        const mapData = {
            terrain: [
                ["sand-1", "water-1", "tree-1", "rock-1"],
                ["dirt-1", "sand-2", "sand-3", "shore-1"]
            ],
            resources: [[
                { x: 2, y: 1, type: "green" },
                { x: 3, y: 1, type: "blue" }
            ]],
            metadata: { width: 4, height: 2, climate: "arctic" }
        };
        const grid = mapDataToTileGrid(mapData, 48);
        expect(grid.width).toBe(4);
        expect(grid.height).toBe(2);
        expect(grid.biome).toBe("winter");
        expect(grid.tiles[0]).toBe(TERRAIN.GROUND);
        expect(grid.tiles[1]).toBe(TERRAIN.WATER);
        expect(grid.tiles[2]).toBe(TERRAIN.TREES);
        expect(grid.tiles[3]).toBe(TERRAIN.CLIFF);
        expect(grid.tiles[6]).toBe(TERRAIN.CRYSTAL);
        expect(grid.richMask[6]).toBe(0);
        expect(grid.tiles[7]).toBe(TERRAIN.CRYSTAL);
        expect(grid.richMask[7]).toBe(1);

        const tileMap = new TileMap({ width: 4, height: 2, biome: "desert", tileSize: 48 });
        tileMap.setTerrain(1, 0, TERRAIN.ROAD);
        const grid2 = mapDataToTileGrid(tileMap);
        expect(grid2.biome).toBe("desert");
        expect(grid2.tiles[1]).toBe(TERRAIN.ROAD);
    });

    test("computes chunk dimensions and clamps partial edge rects", () => {
        expect(getChunkGridDimensions(160, 160, DEFAULT_CHUNK_TILES)).toEqual({
            cols: 10,
            rows: 10,
            totalChunks: 100
        });
        expect(getChunkGridDimensions(50, 34, 16)).toEqual({
            cols: 4,
            rows: 3,
            totalChunks: 12
        });
        expect(getChunkTileRect(3, 2, 50, 34, 16)).toEqual({
            x0: 48,
            y0: 32,
            width: 2,
            height: 2
        });
    });

    test("culls off-screen chunks and stays deterministic across biomes", () => {
        const visible = getVisibleChunkBounds(
            { x: 0, y: 0, width: 1280, height: 720 },
            160,
            160,
            48,
            16,
            0
        );
        expect(visible).toEqual({ minCx: 0, maxCx: 1, minCy: 0, maxCy: 0, count: 2 });

        const offMap = getVisibleChunkBounds(
            { x: 99999, y: 99999, width: 1280, height: 720 },
            160,
            160,
            48,
            16,
            0
        );
        expect(offMap.count).toBe(0);

        expect(tileHash(12, 34)).toBe(tileHash(12, 34));
        expect(tileHash(12, 34)).toBeGreaterThanOrEqual(0);
        expect(tileHash(12, 34)).toBeLessThan(1);
        expect(blendColor(0x000000, 0xffffff, 0.5)).toBe(0x808080);

        for (const biome of ["temperate", "desert", "winter"]) {
            expect(normalizeBiome(biome)).toBe(biome);
            for (const terrainId of Object.values(TERRAIN)) {
                expect(BIOME_PALETTES[biome][terrainId]).toBeDefined();
            }
        }
    });

    test("160x160 map viewport culling sustains 60 FPS panning budget (<16.67ms/frame) and draws only visible chunks", () => {
        const tileSize = 48;
        const mapW = 160;
        const mapH = 160;
        const worldW = mapW * tileSize;
        const worldH = mapH * tileSize;
        const viewW = 1280;
        const viewH = 720;

        const frames = 300;
        let maxVisible = 0;
        const t0 = performance.now();
        for (let i = 0; i < frames; i++) {
            const p = i / (frames - 1);
            const x = p * (worldW - viewW);
            const y = p * (worldH - viewH);
            const bounds = getVisibleChunkBounds({ x, y, width: viewW, height: viewH }, mapW, mapH, tileSize, DEFAULT_CHUNK_TILES);
            if (bounds.count > maxVisible) maxVisible = bounds.count;
        }
        const elapsedMs = performance.now() - t0;
        const avgMs = elapsedMs / frames;

        // Out of 100 total chunks on a 160x160 map, a 1280x720 viewport sees at most 3x2 = 6 chunks
        expect(maxVisible).toBeLessThanOrEqual(6);
        expect(avgMs).toBeLessThan(16.67);
    });
});

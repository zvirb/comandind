/**
 * Unit tests for M46: water depth (shallow, middle, deep), narrow channels,
 * deterministic open-water sandbanks, map editor painting, old maps, growing
 * maps, save/load round-trip, and ship passability invariance.
 */

import { TERRAIN, TileMap } from "../TileMap.js";
import { WATER_DEPTH, computeWaterDepth, waterDepthAt } from "../waterDepth.js";
import { loadMapFile, saveMapFile } from "../mapFormat.js";
import { growMap } from "../growMap.js";
import { MapEditorModel } from "../../editor/MapEditorModel.js";
import { classifyWaterBodiesAndShoreField, getWaterPaletteRgb } from "../../rendering/waterMath.js";

function openSeaWithLandEdge(width = 36, height = 28, landCols = 4) {
    const map = new TileMap({ width, height, defaultTerrain: TERRAIN.WATER });
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < landCols; x++) {
            map.setTerrain(x, y, TERRAIN.GROUND);
        }
    }
    return map;
}

describe("waterDepth (M46)", () => {
    test("assigns shallow (1-4), middle (5-8), and deep (>8) by distance from shore", () => {
        const map = openSeaWithLandEdge(24, 24, 2);
        map.recomputeWaterDepth({ addSandbanks: false });

        expect(waterDepthAt(map, 0, 12)).toBe(WATER_DEPTH.NONE);
        expect(waterDepthAt(map, 1, 12)).toBe(WATER_DEPTH.NONE);
        for (let d = 1; d <= 4; d++) {
            expect(waterDepthAt(map, 1 + d, 12)).toBe(WATER_DEPTH.SHALLOW);
        }
        for (let d = 5; d <= 8; d++) {
            expect(waterDepthAt(map, 1 + d, 12)).toBe(WATER_DEPTH.MIDDLE);
        }
        expect(waterDepthAt(map, 10, 12)).toBe(WATER_DEPTH.DEEP);
        expect(waterDepthAt(map, 20, 12)).toBe(WATER_DEPTH.DEEP);
    });

    test("forces narrow channels (<= 8 wide) and harbour tiles to shallow", () => {
        const map = new TileMap({ width: 28, height: 24, defaultTerrain: TERRAIN.GROUND });
        // Narrow 8-tile channel between x=6..13
        for (let y = 0; y < 24; y++) {
            for (let x = 6; x <= 13; x++) {
                map.setTerrain(x, y, TERRAIN.WATER);
            }
        }
        map.recomputeWaterDepth({ addSandbanks: false });
        for (let x = 6; x <= 13; x++) {
            expect(waterDepthAt(map, x, 12)).toBe(WATER_DEPTH.SHALLOW);
        }

        const harbour = openSeaWithLandEdge(24, 24, 2);
        harbour.recomputeWaterDepth({
            addSandbanks: false,
            harbourTiles: [{ x: 18, y: 12 }, { x: 19, y: 12 }]
        });
        expect(waterDepthAt(harbour, 18, 12)).toBe(WATER_DEPTH.SHALLOW);
        expect(waterDepthAt(harbour, 19, 12)).toBe(WATER_DEPTH.SHALLOW);
    });

    test("places deterministic open-water sandbanks from seed (same seed = same depth)", () => {
        const a = openSeaWithLandEdge(48, 48, 2);
        const b = openSeaWithLandEdge(48, 48, 2);
        const c = openSeaWithLandEdge(48, 48, 2);

        a.recomputeWaterDepth({ seed: 4242, addSandbanks: true });
        b.recomputeWaterDepth({ seed: 4242, addSandbanks: true });
        c.recomputeWaterDepth({ seed: 9999, addSandbanks: true });

        expect(a.waterDepth).toEqual(b.waterDepth);
        expect(a.waterDepth).not.toEqual(c.waterDepth);

        // At least one shallow sandbank tile exists well offshore (x >= 16)
        let offshoreShallow = 0;
        for (let y = 0; y < 48; y++) {
            for (let x = 16; x < 48; x++) {
                if (a.getWaterDepth(x, y) === WATER_DEPTH.SHALLOW) offshoreShallow++;
            }
        }
        expect(offshoreShallow).toBeGreaterThan(0);
    });

    test("never changes ship routing across shallow, middle, or deep water", () => {
        const map = openSeaWithLandEdge(24, 24, 2);
        map.recomputeWaterDepth({ seed: 7, addSandbanks: true });
        map.setWaterDepth(15, 12, WATER_DEPTH.SHALLOW);
        map.setWaterDepth(16, 12, WATER_DEPTH.MIDDLE);
        map.setWaterDepth(17, 12, WATER_DEPTH.DEEP);
        for (const x of [15, 16, 17]) {
            expect(map.isPassable(x, 12, "naval")).toBe(true);
            expect(map.getMovementCost(x, 12, "naval")).toBe(1.0);
        }
    });

    test("supports map editor depth painting and save/load round-trip", () => {
        const editor = new MapEditorModel({ width: 20, height: 16 });
        editor.paintAt(5, 5, { tool: "water-shallow" });
        editor.paintAt(6, 5, { tool: "water-middle" });
        editor.paintAt(7, 5, { tool: "water-deep" });

        expect(editor.tileMap.getWaterDepth(5, 5)).toBe(WATER_DEPTH.SHALLOW);
        expect(editor.tileMap.getWaterDepth(6, 5)).toBe(WATER_DEPTH.MIDDLE);
        expect(editor.tileMap.getWaterDepth(7, 5)).toBe(WATER_DEPTH.DEEP);

        const json = editor.toMapFileJson();
        const reloaded = MapEditorModel.fromMapFileJson(json);
        expect(reloaded.tileMap.getWaterDepth(5, 5)).toBe(WATER_DEPTH.SHALLOW);
        expect(reloaded.tileMap.getWaterDepth(6, 5)).toBe(WATER_DEPTH.MIDDLE);
        expect(reloaded.tileMap.getWaterDepth(7, 5)).toBe(WATER_DEPTH.DEEP);
    });

    test("old maps without waterDepth layer compute depth by distance on load", () => {
        const map = openSeaWithLandEdge(24, 24, 2);
        const saved = JSON.parse(saveMapFile({ tileMap: map }));
        delete saved.layers.waterDepth;

        // Re-load with verifyChecksum: false to simulate a pre-M46 legacy map file
        const loaded = loadMapFile(JSON.stringify(saved), { verifyChecksum: false });
        expect(loaded.tileMap.getWaterDepth(3, 12)).toBe(WATER_DEPTH.SHALLOW);
        expect(loaded.tileMap.getWaterDepth(7, 12)).toBe(WATER_DEPTH.MIDDLE);
        expect(loaded.tileMap.getWaterDepth(14, 12)).toBe(WATER_DEPTH.DEEP);

        const legacyJson = map.toJSON();
        delete legacyJson.waterDepth;
        const fromJson = TileMap.fromJSON(legacyJson);
        expect(fromJson.getWaterDepth(14, 12)).toBe(WATER_DEPTH.DEEP);
    });

    test("growing a map preserves old water depth and carries new ground depth", () => {
        const old = new TileMap({ width: 12, height: 12, defaultTerrain: TERRAIN.WATER });
        old.setWaterDepth(4, 4, WATER_DEPTH.DEEP);
        const ground = new TileMap({ width: 24, height: 24, defaultTerrain: TERRAIN.WATER });
        ground.recomputeWaterDepth({ addSandbanks: false });
        ground.setWaterDepth(20, 20, WATER_DEPTH.MIDDLE);

        const shift = growMap(old, "southeast", ground);
        expect(old.getWaterDepth(4 + shift.dx, 4 + shift.dy)).toBe(WATER_DEPTH.DEEP);
        expect(old.getWaterDepth(20, 20)).toBe(WATER_DEPTH.MIDDLE);
    });

    test("waterMath encodes M46 depth in shore field alpha and exposes shallow palette for all 3 climates", () => {
        const grid = {
            width: 24,
            height: 24,
            tiles: new Uint8Array(24 * 24).fill(TERRAIN.WATER)
        };
        for (let y = 0; y < 24; y++) {
            grid.tiles[y * 24 + 0] = TERRAIN.GROUND;
            grid.tiles[y * 24 + 1] = TERRAIN.GROUND;
        }
        grid.waterDepth = computeWaterDepth(grid.tiles, 24, 24, { addSandbanks: false });
        const field = classifyWaterBodiesAndShoreField(grid);
        const alphaAt = (cx, cy) => field.data[(cy * field.width + cx) * 4 + 3];

        expect(alphaAt(0, 12)).toBe(0); // land
        // One slope from the shallows (85) to the deep (255), without steps (M96)
        expect(alphaAt(3, 12)).toBeGreaterThanOrEqual(85);
        for (let x = 4; x <= 15; x++) {
            const step = alphaAt(x, 12) - alphaAt(x - 1, 12);
            expect(step).toBeGreaterThanOrEqual(0);
            expect(step).toBeLessThan(40);
        }
        expect(alphaAt(15, 12)).toBeGreaterThan(240); // deep

        for (const biome of ["temperate", "desert", "winter"]) {
            const pal = getWaterPaletteRgb(biome);
            expect(pal.shallow[0]).toBeGreaterThan(pal.mid[0]);
            expect(pal.mid[0]).toBeGreaterThan(pal.deep[0]);
        }
    });
});

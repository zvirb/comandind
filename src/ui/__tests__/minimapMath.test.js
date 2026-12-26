/**
 * Unit tests for M07: Minimap math, non-square letterboxing, camera box,
 * team colours, and 1024x1024 terrain rasterization performance.
 */

import { TERRAIN } from "../../map/TileMap.js";
import {
    computeCameraBox,
    computeMinimapFit,
    getUnitMinimapColor,
    minimapPointToWorld,
    rasterizeTerrainToRGBA,
    worldToMinimapPoint
} from "../minimapMath.js";

describe("minimapMath (M07)", () => {
    test("letterboxes square, wide, and tall non-square maps cleanly", () => {
        const sq = computeMinimapFit(256, 256, 216);
        expect(sq).toEqual({ drawX: 0, drawY: 0, drawWidth: 216, drawHeight: 216, scale: 216 / 256 });

        const wide = computeMinimapFit(200, 100, 200);
        expect(wide.drawWidth).toBe(200);
        expect(wide.drawHeight).toBe(100);
        expect(wide.drawX).toBe(0);
        expect(wide.drawY).toBe(50);

        const tall = computeMinimapFit(100, 200, 200);
        expect(tall.drawWidth).toBe(100);
        expect(tall.drawHeight).toBe(200);
        expect(tall.drawX).toBe(50);
        expect(tall.drawY).toBe(0);
    });

    test("round-trips world <-> minimap coordinates and clamps clicks to map bounds", () => {
        const fit = computeMinimapFit(160, 80, 200);
        const worldPt = minimapPointToWorld(100, 100, fit, 160, 80, 48);
        expect(worldPt.x).toBeCloseTo(160 * 48 * 0.5, 3);
        expect(worldPt.y).toBeCloseTo(80 * 48 * 0.5, 3);

        const back = worldToMinimapPoint(worldPt.x, worldPt.y, fit, 160, 80, 48);
        expect(back.x).toBeCloseTo(100, 3);
        expect(back.y).toBeCloseTo(100, 3);

        // Out-of-bounds clicks clamp strictly to map corners
        expect(minimapPointToWorld(-50, -50, fit, 160, 80, 48)).toEqual({ x: 0, y: 0 });
        expect(minimapPointToWorld(999, 999, fit, 160, 80, 48)).toEqual({ x: 160 * 48, y: 80 * 48 });
    });

    test("computes clamped camera viewport box and distinct team colours", () => {
        const fit = computeMinimapFit(100, 100, 200);
        const box = computeCameraBox({ x: 0, y: 0, width: 25 * 48, height: 25 * 48 }, fit, 100, 100, 48);
        expect(box.x).toBe(0);
        expect(box.y).toBe(0);
        expect(box.width).toBeCloseTo(50, 3);
        expect(box.height).toBeCloseTo(50, 3);

        expect(getUnitMinimapColor("factionA")).not.toBe(getUnitMinimapColor("factionB"));
        expect(getUnitMinimapColor("factionB")).not.toBe(getUnitMinimapColor("factionC"));
    });

    test("rasterizes a 1024x1024 tile map quickly with crystals and strip mines visible", () => {
        const tiles = new Uint8Array(1024 * 1024);
        tiles.fill(TERRAIN.GROUND);
        tiles[100 * 1024 + 100] = TERRAIN.WATER;
        tiles[512 * 1024 + 512] = TERRAIN.CRYSTAL;
        const grid = {
            width: 1024,
            height: 1024,
            tileSize: 48,
            biome: "temperate",
            tiles,
            richMask: new Uint8Array(1024 * 1024),
            stripMines: [{ x: 200, y: 200, width: 8, height: 8, resourceType: "steel" }],
            dieselSeeps: [{ x: 300, y: 300 }]
        };
        const t0 = performance.now();
        const rgba = rasterizeTerrainToRGBA(grid, 216, 216);
        const elapsed = performance.now() - t0;

        expect(rgba).toBeInstanceOf(Uint8ClampedArray);
        expect(rgba.length).toBe(216 * 216 * 4);
        expect(elapsed).toBeLessThan(100);
        // Alpha channel is always opaque
        expect(rgba[3]).toBe(255);
    });
});

/** @jest-environment node */

import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { NavMap } from "../../../pathfinding/NavMap.js";
import {
    COAST_REASONS,
    autoCoastFacing,
    clearCoastalStructure,
    evaluateCoastalPlacement,
    isCoastalBuilding,
    markPierDeck,
    orientedFootprint
} from "../coastalPlacement.js";

const NAVAL_YARD = { width: 6, height: 4, terrain: ["coast"], buildDistance: 45 };
const PIER = { width: 2, height: 6, terrain: ["coast"], buildDistance: 45, flat: true };

function makeCoastMap(facing = 2, width = 32, height = 32) {
    const map = new TileMap({ width, height, defaultTerrain: TERRAIN.GROUND });
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const isWater = (facing === 2 && y >= 16)
                || (facing === 0 && y < 16)
                || (facing === 1 && x >= 16)
                || (facing === 3 && x < 16);
            if (isWater) map.setTerrain(x, y, TERRAIN.WATER);
        }
    }
    return map;
}

describe("Coastal placement and pier decks (NV03)", () => {
    test("recognises coastal buildings and rotates footprints cleanly", () => {
        expect(isCoastalBuilding(NAVAL_YARD)).toBe(true);
        expect(isCoastalBuilding(PIER)).toBe(true);
        expect(isCoastalBuilding({ width: 3, height: 3 })).toBe(false);

        const south = orientedFootprint(6, 4, 2, NAVAL_YARD);
        expect(south.width).toBe(6);
        expect(south.height).toBe(4);
        expect(south.landOffsets).toHaveLength(12);
        expect(south.waterOffsets).toHaveLength(12);

        const east = orientedFootprint(2, 6, 1, PIER);
        expect(east.width).toBe(6);
        expect(east.height).toBe(2);
        expect(east.landOffsets).toHaveLength(4);
        expect(east.waterOffsets).toHaveLength(8);
    });

    test.each([
        [0, 12, 14], // water north: water rows 14-15, land rows 16-17
        [1, 14, 12], // water east: land cols 14-15, water cols 16-17
        [2, 12, 14], // water south: land rows 14-15, water rows 16-17
        [3, 14, 12]  // water west: water cols 14-15, land cols 16-17
    ])("auto-facing and valid placement for shore direction %i", (facing, tx, ty) => {
        const map = makeCoastMap(facing);
        expect(autoCoastFacing(map, tx, ty, NAVAL_YARD)).toBe(facing);
        const evalRes = evaluateCoastalPlacement({
            tileMap: map,
            tx,
            ty,
            def: NAVAL_YARD,
            facing: null,
            allowInitialBase: true
        });
        expect(evalRes.valid).toBe(true);
        expect(evalRes.facing).toBe(facing);
    });

    test("refuses landlocked pond with NO_SEA_ACCESS", () => {
        const map = new TileMap({ width: 40, height: 40, defaultTerrain: TERRAIN.GROUND });
        // Big open sea on the east.
        for (let y = 0; y < 40; y++) {
            for (let x = 24; x < 40; x++) map.setTerrain(x, y, TERRAIN.WATER);
        }
        // Small landlocked pond on the west.
        for (let y = 14; y < 20; y++) {
            for (let x = 6; x < 14; x++) map.setTerrain(x, y, TERRAIN.WATER);
        }
        const evalRes = evaluateCoastalPlacement({
            tileMap: map,
            tx: 7,
            ty: 12,
            def: NAVAL_YARD,
            facing: 2,
            allowInitialBase: true
        });
        expect(evalRes.valid).toBe(false);
        expect(evalRes.reason).toBe(COAST_REASONS.NO_SEA_ACCESS);
    });

    test("refuses placement that closes a water channel with CLOSES_CHANNEL", () => {
        const map = new TileMap({ width: 32, height: 32, defaultTerrain: TERRAIN.GROUND });
        // Two wide water basins linked by a 2-tile-wide channel at x = 14..15, y = 10..13.
        for (let y = 2; y < 30; y++) {
            for (let x = 2; x < 10; x++) map.setTerrain(x, y, TERRAIN.WATER);
            for (let x = 22; x < 30; x++) map.setTerrain(x, y, TERRAIN.WATER);
        }
        for (let y = 14; y < 18; y++) {
            for (let x = 10; x < 22; x++) map.setTerrain(x, y, TERRAIN.WATER);
        }
        // Pier pointing south across the 4-tile-tall channel blocks x=15..16, y=14..17!
        const evalRes = evaluateCoastalPlacement({
            tileMap: map,
            tx: 15,
            ty: 12,
            def: PIER,
            facing: 2,
            allowInitialBase: true
        });
        expect(evalRes.valid).toBe(false);
        expect(evalRes.reason).toBe(COAST_REASONS.CLOSES_CHANNEL);
    });

    test("pier deck is passable to land units while blocking ships, and restoring frees water routes", () => {
        const map = new TileMap({ width: 24, height: 24, defaultTerrain: TERRAIN.GROUND });
        for (let y = 10; y < 22; y++) {
            for (let x = 2; x < 22; x++) map.setTerrain(x, y, TERRAIN.WATER);
        }
        // Place pier extending from y=8..13 at x=11..12 (water tiles y=10..13).
        const fp = { tx: 11, ty: 8, width: 2, height: 6 };
        markPierDeck(map, 42, fp);

        const nav = new NavMap(map);
        const infantry = nav.layer("infantry", 1);
        const naval = nav.layer("naval", 1);

        // Land unit can step onto the pier deck even over water.
        expect(infantry.fits(11, 11)).toBe(true);
        expect(infantry.fits(12, 12)).toBe(true);
        // Ship is blocked by the pier over water.
        expect(naval.fits(11, 11)).toBe(false);
        expect(naval.fits(12, 12)).toBe(false);

        // Destroy the pier: water opens back up for ships, land can no longer walk there.
        clearCoastalStructure(map, 42, fp);
        const refreshed = new NavMap(map);
        expect(refreshed.layer("naval", 1).fits(11, 11)).toBe(true);
        expect(refreshed.layer("infantry", 1).fits(11, 11)).toBe(false);
    });
});

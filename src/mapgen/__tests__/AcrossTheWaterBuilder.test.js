/** @jest-environment node */

import {
    ACROSS_WATER_KINDS,
    BEACH_KINDS,
    buildOceanIslandsMap,
    buildTwoShoresMap,
    computeSeaWidthTiles,
    validateAcrossTheWaterMap
} from "../AcrossTheWaterBuilder.js";
import AdvancedMapGenerator from "../AdvancedMapGenerator.js";
import { TILES } from "../TileIds.js";

function makeTerrain(width, height) {
    return Array.from({ length: height }, () => Array(width).fill(TILES.SAND));
}

function makeStarts(count) {
    return Array.from({ length: count }, (_, i) => ({ playerId: i, x: 10 + i * 5, y: 10 + i * 5, team: i }));
}

describe("AcrossTheWaterBuilder (M66)", () => {
    test("exports expected kinds and derives sea width from landing craft speed", () => {
        expect(ACROSS_WATER_KINDS).toEqual(["two-shores", "islands", "great-river"]);
        expect(BEACH_KINDS).toEqual(["wide", "narrow", "hidden"]);
        const fullWidth = computeSeaWidthTiles({ landingCraftSpeed: 30, unitSpeedScale: 2.8, tileSize: 48, crossingMinutes: 1.15 });
        expect(fullWidth).toBeGreaterThanOrEqual(115);
        expect(fullWidth).toBeLessThanOrEqual(130);
        const scaled = computeSeaWidthTiles({ mapWidth: 128, crossingMinutes: 2.2 });
        expect(scaled).toBeLessThanOrEqual(Math.floor(128 * 0.42));
    });

    describe.each([2, 3, 4, 6, 8])("%i sides", (playerCount) => {
        const size = playerCount <= 4 ? 128 : 192;

        test("10 seeds of two-shores pass validator without alliances", () => {
            for (let seed = 1; seed <= 10; seed++) {
                const terrain = makeTerrain(size, size);
                const starts = makeStarts(playerCount);
                const res = buildTwoShoresMap(terrain, starts, size, size, { seed });
                expect(res.middleIslands.length).toBeGreaterThanOrEqual(1);
                const check = validateAcrossTheWaterMap(res);
                expect(check.issues).toEqual([]);
                expect(check.valid).toBe(true);
                expect(check.crossingSpread).toBeLessThanOrEqual(0.1);
            }
        });

        test("two-shores keeps allied sides on the same coast", () => {
            if (playerCount < 3) return;
            const alliances = Array.from({ length: playerCount }, (_, i) => (i < Math.ceil(playerCount / 2) ? "A" : "B"));
            const terrain = makeTerrain(size, size);
            const starts = makeStarts(playerCount);
            const res = buildTwoShoresMap(terrain, starts, size, size, { seed: 7, alliances });
            const check = validateAcrossTheWaterMap(res, { alliances });
            expect(check.issues).toEqual([]);
            expect(check.valid).toBe(true);
        });

        test("10 seeds of islands pass validator with balanced crossing spread", () => {
            for (let seed = 1; seed <= 10; seed++) {
                const terrain = makeTerrain(size, size);
                const starts = makeStarts(playerCount);
                const res = buildOceanIslandsMap(terrain, starts, size, size, { seed });
                const check = validateAcrossTheWaterMap(res);
                expect(check.issues).toEqual([]);
                expect(check.valid).toBe(true);
                expect(check.crossingSpread).toBeLessThanOrEqual(0.1);
            }
        });
    });

    test("384x384 two-shores map builds fast with beaches, middle islands, and waterDepth", async () => {
        const t0 = Date.now();
        const gen = new AdvancedMapGenerator({
            width: 384,
            height: 384,
            algorithm: "skirmish",
            climate: "temperate",
            acrossWaterKind: "two-shores",
            playerCount: 2,
            seed: 42,
            enableAutoTiling: false,
            enableValidation: false,
            enableMLEvaluation: false,
            placeStripMines: false,
            placeMapFeatures: false
        });
        const mapData = await gen.generateMap({ seed: 42 });
        const elapsedMs = Date.now() - t0;

        expect(elapsedMs).toBeLessThan(10000);
        expect(mapData.metadata.acrossWaterKind).toBe("two-shores");
        expect(mapData.beaches.length).toBeGreaterThanOrEqual(8);
        expect(mapData.middleIslands.length).toBeGreaterThanOrEqual(1);
        expect(mapData.waterDepth.some((d) => d > 0)).toBe(true);
        const check = validateAcrossTheWaterMap(mapData);
        expect(check.issues).toEqual([]);
        expect(check.valid).toBe(true);
    });
});

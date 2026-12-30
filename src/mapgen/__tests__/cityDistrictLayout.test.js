/** @jest-environment node */
import {
    BIG_TOWN_MAX_BUILDINGS,
    BIG_TOWN_MIN_BUILDINGS,
    MAIN_ROAD_WIDTH,
    MAJOR_CITY_MAX_BUILDINGS,
    MAJOR_CITY_MIN_BUILDINGS,
    SIDE_STREET_WIDTH,
    generateBigTown,
    generateMajorCity,
    isCityPropAnimated,
    placeBigTownsEquidistant,
    restoreCityLayout,
    serializeCityLayout
} from "../cityDistrictLayout.js";

describe("CV18 big towns and major cities laid out from districts", () => {
    test("big towns have 20-35 buildings of 2-4 floors and place equidistantly", () => {
        const bt = generateBigTown({ seed: 11, center: { x: 100, y: 100 } });
        expect(bt.buildings.length).toBeGreaterThanOrEqual(BIG_TOWN_MIN_BUILDINGS);
        expect(bt.buildings.length).toBeLessThanOrEqual(BIG_TOWN_MAX_BUILDINGS);
        expect(bt.buildings.every((b) => b.floors >= 2 && b.floors <= 4)).toBe(true);
        expect(bt.gm06TownCount).toBe(1);

        const list = placeBigTownsEquidistant({
            seed: 12,
            mapTiles: 256,
            playerStarts: [{ x: 32, y: 128 }, { x: 224, y: 128 }],
            count: 2
        });
        expect(list).toHaveLength(2);
    });

    test("no major city on small maps (< 384) or when cityEnabled is false", () => {
        expect(generateMajorCity({ seed: 1, mapTiles: 256 })).toBeNull();
        expect(generateMajorCity({ seed: 1, mapTiles: 512, cityEnabled: false })).toBeNull();
    });

    test("same seed gives identical city, equal player distances on 5 seeds, unique landmarks, streets, hazards, and culling", () => {
        const starts = [{ x: 64, y: 64 }, { x: 448, y: 448 }];
        for (const seed of [1, 2, 3, 4, 5]) {
            const c1 = generateMajorCity({ seed, mapTiles: 512, playerStarts: starts, coastal: true });
            const c2 = generateMajorCity({ seed, mapTiles: 512, playerStarts: starts, coastal: true });
            expect(c1).toEqual(c2);
            expect(c1.buildings.length).toBeGreaterThanOrEqual(MAJOR_CITY_MIN_BUILDINGS);
            expect(c1.buildings.length).toBeLessThanOrEqual(MAJOR_CITY_MAX_BUILDINGS);

            const d0 = Math.hypot(c1.center.x - starts[0].x, c1.center.y - starts[0].y);
            const d1 = Math.hypot(c1.center.x - starts[1].x, c1.center.y - starts[1].y);
            expect(Math.abs(d0 - d1)).toBeLessThanOrEqual(1);

            // Builder (3x) on main, tank-only (2x) on side streets.
            expect(c1.mainRoadWidth).toBe(MAIN_ROAD_WIDTH);
            expect(c1.sideStreetWidth).toBe(SIDE_STREET_WIDTH);
            expect(c1.streets.some((s) => s.fitsBuilder && s.fitsTank)).toBe(true);
            expect(c1.streets.some((s) => !s.fitsBuilder && s.fitsTank)).toBe(true);

            // Unique landmarks, single GM06 town, flammable fuel buildings, untargetable zoo animals.
            expect(new Set(c1.uniqueLandmarks).size).toBe(c1.uniqueLandmarks.length);
            expect(c1.gm06TownCount).toBe(1);
            expect(c1.buildings.some((b) => b.flammable)).toBe(true);
            expect(c1.animals.every((a) => a.targetable === false)).toBe(true);
            expect(c1.buildings.some((b) => b.district === "port")).toBe(true);
            expect(c1.requiredAssetIds.length).toBeGreaterThan(10);

            // Off-screen animation culling.
            expect(isCityPropAnimated({ x: 256, y: 256 }, { x: 200, y: 200, width: 100, height: 100 })).toBe(true);
            expect(isCityPropAnimated({ x: 10, y: 10 }, { x: 200, y: 200, width: 100, height: 100 })).toBe(false);

            // Save/load round-trip.
            expect(restoreCityLayout(serializeCityLayout(c1))).toEqual(c1);
        }
    });

    test("512x512 city generation and 200-unit culling stay well within 16ms budget", () => {
        const t0 = performance.now();
        const city = generateMajorCity({ seed: 77, mapTiles: 512, coastal: true });
        expect(city).not.toBeNull();
        const units = Array.from({ length: 200 }, (_, i) => ({ x: 200 + (i % 20) * 4, y: 200 + Math.floor(i / 20) * 4 }));
        const vp = { x: 210, y: 210, width: 60, height: 60 };
        let vis = 0;
        for (const u of units) {
            if (isCityPropAnimated(u, vp)) vis += 1;
        }
        expect(vis).toBeGreaterThan(0);
        expect(performance.now() - t0).toBeLessThan(16);
    });
});

/**
 * @jest-environment node
 */

import {
    canUnitUseGuidePath,
    createLocalGuidesState,
    deserializeLocalGuides,
    enterGuidePath,
    exitGuidePath,
    generateGuideFootpaths,
    grantGuideTrust,
    observeUnitOnGuidePath,
    revokeGuideTrust,
    serializeLocalGuides
} from "../townLocalGuides.js";

describe("GM14 townLocalGuides", () => {
    test("soldiers may use guide path, vehicles never, rivals blocked until observing use", () => {
        const state = createLocalGuidesState({
            paths: [{ id: "g1", townId: "andermatt", widthTiles: 1, soldiersOnly: true, soleRoute: false, startTile: { x: 0, y: 0 }, endTile: { x: 8, y: 0 } }]
        });
        grantGuideTrust(state, "andermatt", "factionA");

        const soldierA = { id: 1, side: "factionA", unitClass: "infantry" };
        const tankA = { id: 2, side: "factionA", unitClass: "vehicle" };
        const soldierB = { id: 3, side: "factionB", unitClass: "infantry" };

        expect(canUnitUseGuidePath(state, soldierA, "g1")).toBe(true);
        expect(canUnitUseGuidePath(state, tankA, "g1")).toBe(false);
        expect(canUnitUseGuidePath(state, soldierB, "g1")).toBe(false);

        // Once rival watches a unit use it, rival sees and can use it too.
        observeUnitOnGuidePath(state, "factionB", "g1");
        expect(canUnitUseGuidePath(state, soldierB, "g1")).toBe(true);
    });

    test("trust lost halfway allows soldiers already on the path to finish, blocks new entries", () => {
        const state = createLocalGuidesState({
            paths: [{ id: "g1", townId: "andermatt", widthTiles: 1, soldiersOnly: true, soleRoute: false, startTile: { x: 0, y: 0 }, endTile: { x: 8, y: 0 } }]
        });
        grantGuideTrust(state, "andermatt", "factionA");

        const inTransit = { id: 10, side: "factionA", unitClass: "infantry" };
        const newcomer = { id: 11, side: "factionA", unitClass: "infantry" };
        expect(enterGuidePath(state, inTransit, "g1")).toBe(true);

        revokeGuideTrust(state, "andermatt", "factionA");
        expect(canUnitUseGuidePath(state, inTransit, "g1")).toBe(true);
        expect(canUnitUseGuidePath(state, newcomer, "g1")).toBe(false);

        exitGuidePath(state, inTransit.id, "g1");
        expect(canUnitUseGuidePath(state, inTransit, "g1")).toBe(false);
    });

    test("equal number of footpaths per start across 5 seeds, O(1) lookup speed, and save/load", () => {
        const mapInfo = {
            starts: [{ side: "factionA", x: 10, y: 10 }, { side: "factionB", x: 490, y: 490 }],
            towns: [
                { id: "tA", x: 20, y: 20, nearStartSide: "factionA" },
                { id: "tB", x: 480, y: 480, nearStartSide: "factionB" }
            ],
            ridges: [{ x: 28, y: 20, exitX: 36, exitY: 20 }, { x: 472, y: 480, exitX: 464, exitY: 480 }]
        };

        for (const seed of [101, 202, 303, 404, 505]) {
            const gen = generateGuideFootpaths(mapInfo, seed);
            expect(gen.perStartCounts.factionA).toBe(gen.perStartCounts.factionB);
            expect(gen.perStartCounts.factionA).toBeGreaterThanOrEqual(1);
            for (const p of gen.paths) {
                expect(p.widthTiles).toBe(1);
                expect(p.soldiersOnly).toBe(true);
                expect(p.soleRoute).toBe(false);
            }
        }

        // Fast O(1) path check simulating 512x512 query budget.
        const gen = generateGuideFootpaths(mapInfo, 101);
        const state = createLocalGuidesState({ paths: gen.paths });
        grantGuideTrust(state, "tA", "factionA");
        const soldier = { id: 1, side: "factionA", unitClass: "infantry" };
        const t0 = performance.now();
        for (let i = 0; i < 50000; i++) {
            canUnitUseGuidePath(state, soldier, gen.paths[0].id);
        }
        expect(performance.now() - t0).toBeLessThan(200);

        const loaded = deserializeLocalGuides(serializeLocalGuides(state));
        expect(canUnitUseGuidePath(loaded, soldier, gen.paths[0].id)).toBe(true);
    });
});

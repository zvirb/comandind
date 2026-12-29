/** @jest-environment node */

import { buildGreatRiverMap, validateGreatRiverMap } from "../GreatRiverBuilder.js";
import AdvancedMapGenerator from "../AdvancedMapGenerator.js";
import { TILES } from "../TileIds.js";

function makeTerrain(width, height) {
    return Array.from({ length: height }, () => Array(width).fill(TILES.SAND));
}

function makeStarts(count) {
    return Array.from({ length: count }, (_, i) => ({ playerId: i, x: 10 + i * 4, y: 10 + i * 4, team: i }));
}

describe("GreatRiverBuilder (M67)", () => {
    describe.each([2, 4, 6, 8])("%i sides", (playerCount) => {
        const size = playerCount <= 4 ? 128 : 160;

        test("10 seeds pass validator with bridges intact and destroyed", () => {
            for (let seed = 1; seed <= 10; seed++) {
                const terrain = makeTerrain(size, size);
                const starts = makeStarts(playerCount);
                const res = buildGreatRiverMap(terrain, starts, size, size, { seed });

                const intact = validateGreatRiverMap(res, { bridgesDestroyed: false });
                expect(intact.issues).toEqual([]);
                expect(intact.valid).toBe(true);

                const destroyed = validateGreatRiverMap(res, { bridgesDestroyed: true });
                expect(destroyed.issues).toEqual([]);
                expect(destroyed.valid).toBe(true);
            }
        });
    });

    test("AdvancedMapGenerator builds great-river maps cleanly with non-zero waterDepth", async () => {
        const gen = new AdvancedMapGenerator({
            width: 128,
            height: 128,
            algorithm: "skirmish",
            climate: "temperate",
            acrossWaterKind: "great-river",
            playerCount: 2,
            seed: 21,
            enableAutoTiling: false,
            enableValidation: false,
            enableMLEvaluation: false,
            placeStripMines: false,
            placeMapFeatures: false
        });
        const mapData = await gen.generateMap({ seed: 21 });
        expect(mapData.metadata.acrossWaterKind).toBe("great-river");
        expect(mapData.bridges.length).toBeGreaterThanOrEqual(2);
        expect(mapData.narrows.length).toBeGreaterThanOrEqual(3);
        expect(mapData.waterDepth.some((d) => d > 0)).toBe(true);
        const check = validateGreatRiverMap(mapData);
        expect(check.issues).toEqual([]);
        expect(check.valid).toBe(true);
    });
});

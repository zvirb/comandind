/**
 * Gate tests for HM05: Diesel seeps, wild herds and Blossom Trees on maps.
 * - 10 seeds across 2, 4, 6 and 8 players:
 *   - Every start can reach a diesel seep and a wild herd by ground
 *   - Diesel and food value per start is equal within 5%
 *   - Every green crystal field has 1 Blossom Tree matching BlossomTreeComponent; blue fields have none
 *   - Zero overlaps between seeps, herds, strip mines, and crystal fields
 */

import {
    checkFeatureOverlaps,
    computeMapFeatureFairness,
    isTileReachableByGround,
    queryFreeDieselSeepTile
} from "../../map/mapFeatures.js";
import { createCompetitiveGenerator } from "../index.js";

describe("Diesel seeps, wild herds and Blossom Trees (HM05 gate)", () => {
    const TEN_SEEDS = [
        111111, 222222, 333333, 444444, 555555,
        666666, 777777, 888888, 999999, 135790
    ];

    test("10 seeds across 2/4/6/8 players pass fairness, reachability, Blossom Tree, and overlap gates", async () => {
        for (let i = 0; i < TEN_SEEDS.length; i++) {
            const seed = TEN_SEEDS[i];
            const playerCount = [2, 4, 6, 8][i % 4];
            const biome = ["temperate", "desert", "winter"][i % 3];
            const gen = createCompetitiveGenerator(playerCount, { seed, biome });
            const map = await gen.generateMap({ seed });

            // One seep by every start, and the seeps of one oil basin per start further out (M53)
            expect(map.dieselSeeps.filter((s) => s.ownerPlayerId !== null).length).toBe(playerCount);
            expect(map.dieselSeeps.filter((s) => s.districtId).length).toBe(playerCount * 3);
            expect(map.wildHerds.length).toBe(playerCount);

            // Fairness within 5%
            const fairness = computeMapFeatureFairness(
                { dieselSeeps: map.dieselSeeps, wildHerds: map.wildHerds },
                map.startingPositions,
                5
            );
            expect(fairness.diesel.ok).toBe(true);
            expect(fairness.food.ok).toBe(true);
            expect(fairness.fair).toBe(true);

            // No overlaps
            const overlaps = checkFeatureOverlaps({
                dieselSeeps: map.dieselSeeps,
                wildHerds: map.wildHerds,
                stripMines: map.stripMines,
                resources: map.resources
            });
            expect(overlaps).toEqual([]);

            // Ground reachability from every start
            for (const pos of map.startingPositions) {
                const pid = pos.playerId ?? pos.id ?? 0;
                const seep = map.dieselSeeps.find((s) => s.ownerPlayerId === pid);
                const herd = map.wildHerds.find((h) => h.ownerPlayerId === pid);
                expect(seep.isPit).toBe(false);
                expect(seep.width).toBe(1);
                expect(seep.height).toBe(1);
                expect("minePad" in seep).toBe(false);
                expect(queryFreeDieselSeepTile(map.dieselSeeps, seep.seepTile.x, seep.seepTile.y).free).toBe(true);
                expect(isTileReachableByGround(map.terrain, pos, seep)).toBe(true);
                expect(isTileReachableByGround(map.terrain, pos, herd)).toBe(true);
            }

            // Blossom Trees: exactly 1 per green field, 0 on blue rich fields
            for (let f = 0; f < map.resources.length; f++) {
                const field = map.resources[f];
                const isGreen = field.some((t) => t.type === "green");
                const isBlue = field.some((t) => t.type === "blue");
                const trees = map.blossomTrees.filter((b) => b.fieldIndex === f);
                if (isGreen && !isBlue) {
                    expect(trees).toHaveLength(1);
                    expect(trees[0].seedIntervalMs).toBeGreaterThan(0);
                    expect(trees[0].regrowBoostPerSecond).toBeGreaterThan(0);
                    expect(trees[0].radiusTiles).toBeGreaterThan(0);
                }
                if (isBlue) {
                    expect(trees).toHaveLength(0);
                }
            }

            expect(map.validation.mapFeatures.valid).toBe(true);
            expect(map.validation.overall.valid).toBe(true);
        }
    });
});

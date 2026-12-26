/**
 * Gate tests for HM01: Strip mine sites on maps.
 * - 8x8 stepped pit with ramp wide enough for metal truck, blocked pit floor,
 *   and 2x2 Mine pad within 3-tile reach
 * - Concrete quarries reuse the same pit layout; diesel stays a seep
 * - 10 seeds: every start can reach its steel & concrete sites and value per
 *   start is equal within 5%
 * - Minimap fog-of-war visibility helper hides unseen sites
 */

import {
    MINE_FOOTPRINT,
    STRIP_MINE_SIZE,
    canPlaceMineAtStripMine,
    computeStripMineFairness,
    getVisibleStripMineSites,
    isPitFloorTile,
    isStripMineReachable
} from "../../map/stripMines.js";
import { createCompetitiveGenerator } from "../index.js";

describe("Strip mine sites on maps (HM01 gate)", () => {
    const TEN_SEEDS = [
        101010, 202020, 303030, 404040, 505050,
        606060, 707070, 808080, 909090, 123456
    ];

    test("10 seeds: every start has reachable steel & concrete sites with value equal within 5%", async () => {
        for (let i = 0; i < TEN_SEEDS.length; i++) {
            const seed = TEN_SEEDS[i];
            const playerCount = [2, 4, 6, 8][i % 4];
            const biome = ["temperate", "desert", "winter"][i % 3];
            const gen = createCompetitiveGenerator(playerCount, { seed, biome });
            const map = await gen.generateMap({ seed });

            expect(Array.isArray(map.stripMines)).toBe(true);
            expect(map.stripMines.length).toBeGreaterThanOrEqual(playerCount * 2);

            const fairness = computeStripMineFairness(map.stripMines, map.startingPositions, 5);
            expect(fairness.allHaveStarterPair).toBe(true);
            expect(fairness.maxDiffPct).toBeLessThanOrEqual(5);
            expect(fairness.fair).toBe(true);

            // Confirm MapValidator checks stripMines cleanly
            expect(map.validation.stripMines.valid).toBe(true);
            expect(map.validation.overall.valid).toBe(true);

            // Confirm diesel is NOT placed as a strip mine (stays a seep)
            expect(map.stripMines.some((s) => s.resourceType === "diesel")).toBe(false);

            // Confirm copper expansion sites exist further out
            expect(map.stripMines.some((s) => s.resourceType === "copper" && s.expansion)).toBe(true);

            for (const site of map.stripMines) {
                expect(site.width).toBe(STRIP_MINE_SIZE);
                expect(site.height).toBe(STRIP_MINE_SIZE);
                expect(site.rampWidth).toBeGreaterThanOrEqual(2);
                expect(site.minePad.width).toBe(MINE_FOOTPRINT);
                expect(site.minePad.height).toBe(MINE_FOOTPRINT);
                // Pit floor blocks building; rim pad accepts a 2x2 Mine within 3-tile reach
                expect(isPitFloorTile(site, site.centerX, site.centerY)).toBe(true);
                expect(canPlaceMineAtStripMine(site, site.minePad.x, site.minePad.y)).toBe(true);
            }

            // Every player can reach all of their starter strip mines
            for (const pos of map.startingPositions) {
                const pid = pos.playerId ?? pos.id ?? 0;
                const starter = map.stripMines.filter((s) => s.ownerPlayerId === pid);
                expect(starter.length).toBe(2);
                for (const site of starter) {
                    expect(isStripMineReachable(map.terrain, pos, site)).toBe(true);
                }
            }
        }
    });

    test("minimap helper reveals strip mines only after explored", async () => {
        const gen = createCompetitiveGenerator(2, { seed: 424242, biome: "temperate" });
        const map = await gen.generateMap({ seed: 424242 });
        const w = map.metadata.width;
        const h = map.metadata.height;
        const explored = new Uint8Array(w * h);

        expect(getVisibleStripMineSites(map.stripMines, explored, w)).toHaveLength(0);

        const target = map.stripMines[0];
        explored[target.y * w + target.x] = 1;
        const visible = getVisibleStripMineSites(map.stripMines, explored, w);
        expect(visible).toEqual([target]);
    });
});

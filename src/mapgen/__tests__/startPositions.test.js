/**
 * Gate tests for M06: Start positions for 2 to N players (Q22: up to 8).
 * - Distance-from-center and nearest-opponent distance fairness <= 5% for
 *   every player count from 2 through 8.
 * - All positions remain cleanly inside map bounds with non-overlapping starts.
 * - Competitive skirmish resource fairness <= 5% across 2, 4, 6, and 8 players.
 */

import SymmetricGenerator, {
    SUPPORTED_PLAYER_COUNTS,
    computeStartPositionMetrics
} from "../SymmetricGenerator.js";
import { DEFAULT_FAIRNESS_RADIUS, computePlayerResourceFairness } from "../ResourcePlacer.js";
import { createCompetitiveGenerator } from "../index.js";

describe("Start positions for 2 to 8 players (M06 / Q22 gate)", () => {
    test.each([2, 3, 4, 5, 6, 7, 8])(
        "SymmetricGenerator places %i fair, in-bounds, symmetric start positions",
        (playerCount) => {
            expect(SUPPORTED_PLAYER_COUNTS).toContain(playerCount);
            const size = 256;
            const gen = new SymmetricGenerator(size, size, playerCount, {
                symmetryType: "rotational",
                seed: 7000 + playerCount
            });
            const positions = gen.generateStartingPositions();
            expect(positions).toHaveLength(playerCount);

            const ids = new Set(positions.map((p) => p.playerId));
            expect(ids.size).toBe(playerCount);

            for (const p of positions) {
                expect(p.x).toBeGreaterThanOrEqual(gen.options.startingAreaRadius);
                expect(p.x).toBeLessThan(size - gen.options.startingAreaRadius);
                expect(p.y).toBeGreaterThanOrEqual(gen.options.startingAreaRadius);
                expect(p.y).toBeLessThan(size - gen.options.startingAreaRadius);
                expect(p.startingArea.length).toBeGreaterThan(0);
            }

            const metrics = computeStartPositionMetrics(positions, size, size);
            expect(metrics.centerDistDiffPct).toBeLessThanOrEqual(5);
            expect(metrics.nearestOpponentDiffPct).toBeLessThanOrEqual(5);
            expect(metrics.minPairDistance).toBeGreaterThan(gen.options.startingAreaRadius * 4);
            expect(metrics.fair).toBe(true);
        }
    );

    test("rejects unsupported player counts and incompatible symmetry types", () => {
        expect(() => new SymmetricGenerator(128, 128, 1)).toThrow("Invalid player count");
        expect(() => new SymmetricGenerator(128, 128, 9)).toThrow("Invalid player count");
        expect(() => new SymmetricGenerator(128, 128, 3, { symmetryType: "mirror" })).toThrow("not compatible");
    });

    test.each([2, 4, 6, 8])(
        "competitive skirmish maps have fair start distances and resources for %i players",
        async (playerCount) => {
            const gen = createCompetitiveGenerator(playerCount, { seed: 4242 + playerCount });
            const map = await gen.generateMap({ seed: 4242 + playerCount });
            expect(map.startingPositions).toHaveLength(playerCount);

            const metrics = computeStartPositionMetrics(
                map.startingPositions,
                map.metadata.width,
                map.metadata.height
            );
            expect(metrics.fair).toBe(true);

            const resourceFairness = computePlayerResourceFairness(
                map.resources,
                map.startingPositions,
                DEFAULT_FAIRNESS_RADIUS,
                5
            );
            expect(resourceFairness.fair).toBe(true);
            expect(resourceFairness.maxDiffPct).toBeLessThanOrEqual(5);
        }
    );
});

/**
 * Gate tests for M05: Resource field placement and depletion data.
 * - Q07: Glowing crystal fields
 * - Q08: Both regrowing standard fields (green) and non-regrowing rich fields (blue)
 * - Fairness gate: every start position has equal resource value within 5%
 */

import {
    DEFAULT_FAIRNESS_RADIUS,
    RESOURCE_DEFAULTS,
    computePlayerResourceFairness,
    createResourceTile,
    harvestResourceTile,
    regrowResourceTile,
    stepResourceFields
} from "../ResourcePlacer.js";
import { createCompetitiveGenerator } from "../index.js";

describe("Resource field depletion and regrowth (M05 / Q07 / Q08)", () => {
    test("standard (green) crystals regrow and rich (blue) crystals do not", () => {
        const green = createResourceTile(4, 5, "green", "resource-1", 1.0);
        const blue = createResourceTile(6, 7, "blue", "resource-rich-1", 1.0);

        expect(green.regrows).toBe(true);
        expect(green.regrowRate).toBe(RESOURCE_DEFAULTS.green.regrowRate);
        expect(green.amount).toBe(RESOURCE_DEFAULTS.green.amountPerTile);
        expect(green.maxAmount).toBe(green.amount);
        expect(green.depleted).toBe(false);

        expect(blue.regrows).toBe(false);
        expect(blue.regrowRate).toBe(0);
        expect(blue.value).toBe(RESOURCE_DEFAULTS.blue.value);
        expect(blue.value).toBeGreaterThan(green.value);
    });

    test("harvesting depletes tiles; stepping regrowth restores green up to maxAmount only", () => {
        const green = createResourceTile(1, 1, "green", "resource-1", 1.0);
        const blue = createResourceTile(2, 2, "blue", "resource-rich-1", 1.0);

        const h1 = harvestResourceTile(green, 60);
        expect(h1).toEqual({ harvested: 60, remaining: 40, depleted: false });

        const h2 = harvestResourceTile(green, 999);
        expect(h2).toEqual({ harvested: 40, remaining: 0, depleted: true });

        const hEmpty = harvestResourceTile(green, 10);
        expect(hEmpty.harvested).toBe(0);
        expect(hEmpty.depleted).toBe(true);

        // Regrow green for 10 seconds -> +20
        const r1 = regrowResourceTile(green, 10);
        expect(r1.regrown).toBe(20);
        expect(green.amount).toBe(20);
        expect(green.depleted).toBe(false);

        // Regrow well past capacity -> clamps to maxAmount
        stepResourceFields([[green, blue]], 1000);
        expect(green.amount).toBe(green.maxAmount);

        // Rich blue crystal never regrows once depleted
        harvestResourceTile(blue, blue.amount);
        expect(blue.depleted).toBe(true);
        const rBlue = regrowResourceTile(blue, 1000);
        expect(rBlue.regrown).toBe(0);
        expect(blue.amount).toBe(0);
        expect(blue.depleted).toBe(true);
    });
});

describe("Resource fairness across start positions (M05 gate)", () => {
    const CASES = [
        [2, 101], [2, 202], [2, 303],
        [4, 404], [4, 505], [4, 606],
        [6, 707], [6, 808],
        [8, 909], [8, 1010]
    ];

    test("every starting position has equal resource value within 5% across 2/4/6/8 players", async () => {
        for (const [playerCount, seed] of CASES) {
            const gen = createCompetitiveGenerator(playerCount, { seed, biome: "temperate" });
            const map = await gen.generateMap({ seed });

            const fairness = computePlayerResourceFairness(map.resources, map.startingPositions, DEFAULT_FAIRNESS_RADIUS, 5);
            expect(fairness.maxDiffPct).toBeLessThanOrEqual(5);
            expect(fairness.rawDiffPct).toBeLessThanOrEqual(5);
            expect(fairness.fair).toBe(true);

            // Confirm both regrowing (green) and non-regrowing (blue) fields exist
            const hasRegrowing = map.resources.some((field) => field.some((t) => t.regrows === true));
            const hasRich = map.resources.some((field) => field.some((t) => t.regrows === false));
            expect(hasRegrowing).toBe(true);
            expect(hasRich).toBe(true);
        }
    });
});

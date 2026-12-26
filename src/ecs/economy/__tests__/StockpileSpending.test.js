/**
 * Gate tests for EC04: Stockpiles, recipe costs and spending.
 * - Per-faction stockpiles cover all 10 resources.
 * - Step-by-step recipe deduction sums exactly to the full recipe cost.
 * - Clean energy substitutes for dirty energy (and never vice versa).
 * - Missing resources pause the build without partial deduction, name the
 *   missing resource to the player, and resume automatically when resupplied.
 * - Cancelling refunds all already-paid resources cleanly.
 */

import { RESOURCE_IDS, createResourcePool } from "../../../game/resources.js";
import { createMatchState, addFactionResource, getFactionResources } from "../../../game/matchState.js";
import {
    advanceStagedBuild,
    buildPaymentSchedule,
    cancelStagedBuild,
    createStagedBuild,
    formatPausedBuildReason
} from "../StockpileSpending.js";

describe("Stockpiles and step-by-step recipe spending (EC04 gate)", () => {
    test("buildPaymentSchedule splits any recipe exactly across arbitrary steps", () => {
        const recipe = {
            food: 2,
            concrete: 7,
            steel: 11,
            diesel: 3,
            copper: 5,
            crystal: 13,
            plastics: 2,
            helium: 1,
            "dirty-energy": 4,
            "clean-energy": 6
        };
        for (const steps of [1, 3, 5, 10, 17]) {
            const schedule = buildPaymentSchedule(recipe, steps);
            expect(schedule).toHaveLength(steps);
            const sum = createResourcePool();
            for (const s of schedule) {
                for (const id of RESOURCE_IDS) sum[id] += s[id];
            }
            expect(sum).toEqual(recipe);
        }
    });

    test("deducts recipe costs step by step across a build", () => {
        const match = createMatchState({
            startingResources: { steel: 10, concrete: 6, crystal: 4 }
        });
        const build = createStagedBuild({
            id: "tank-1",
            faction: "factionA",
            cost: { steel: 10, concrete: 6, crystal: 4 },
            totalSteps: 4
        });

        const s1 = advanceStagedBuild(match, build);
        expect(s1.status).toBe("building");
        expect(s1.progressed).toBe(true);
        expect(build.completedSteps).toBe(1);
        // Stockpile decreased only by step 1, not the full recipe
        expect(getFactionResources(match, "factionA").steel).toBeGreaterThan(0);
        expect(getFactionResources(match, "factionA").steel).toBeLessThan(10);

        while (!build.completed) {
            expect(advanceStagedBuild(match, build).progressed).toBe(true);
        }
        expect(build.completedSteps).toBe(4);
        expect(getFactionResources(match, "factionA")).toEqual(createResourcePool());
        expect(build.paid.steel).toBe(10);
        expect(build.paid.concrete).toBe(6);
        expect(build.paid.crystal).toBe(4);
    });

    test("clean energy substitutes for dirty energy (and never vice versa)", () => {
        const match = createMatchState({
            startingResources: { steel: 2, "dirty-energy": 1, "clean-energy": 3 }
        });
        const dirtyBuild = createStagedBuild({
            id: "factory-1",
            faction: "factionA",
            cost: { steel: 2, "dirty-energy": 4 },
            totalSteps: 2
        });

        expect(advanceStagedBuild(match, dirtyBuild).status).toBe("building");
        expect(advanceStagedBuild(match, dirtyBuild).status).toBe("completed");
        // Only the 1 real dirty-energy unit added pollution; clean substitution did not
        expect(match.pollution).toBe(1);
        expect(getFactionResources(match, "factionA")["dirty-energy"]).toBe(0);
        expect(getFactionResources(match, "factionA")["clean-energy"]).toBe(0);

        // Dirty energy must NOT substitute for clean energy
        const cleanMatch = createMatchState({
            startingResources: { "dirty-energy": 10, "clean-energy": 0 }
        });
        const cleanBuild = createStagedBuild({
            id: "solar-1",
            faction: "factionA",
            cost: { "clean-energy": 2 },
            totalSteps: 1
        });
        const paused = advanceStagedBuild(cleanMatch, cleanBuild);
        expect(paused.status).toBe("paused");
        expect(paused.missingResource).toBe("clean-energy");
        expect(paused.missingLabel).toBe("Clean Energy");
        expect(paused.pausedMessage).toBe("Paused: waiting for Clean Energy");
    });

    test("missing resource pauses build, names it, resumes when supplied, and respects faction isolation", () => {
        const match = createMatchState({
            startingResources: { steel: 6, copper: 1 }
        });
        const buildA = createStagedBuild({
            id: "artillery-a",
            faction: "factionA",
            cost: { steel: 4, copper: 2 },
            totalSteps: 2
        });

        // Step 1 succeeds (steel: 2, copper: 1)
        expect(advanceStagedBuild(match, buildA).status).toBe("building");
        expect(getFactionResources(match, "factionA").steel).toBe(4);
        expect(getFactionResources(match, "factionA").copper).toBe(0);

        // Step 2 pauses naming Copper; steel is NOT deducted for the paused step
        const paused = advanceStagedBuild(match, buildA);
        expect(paused.status).toBe("paused");
        expect(paused.progressed).toBe(false);
        expect(buildA.paused).toBe(true);
        expect(buildA.missingResource).toBe("copper");
        expect(buildA.missingLabel).toBe("Copper");
        expect(paused.pausedMessage).toBe(formatPausedBuildReason("copper"));
        expect(getFactionResources(match, "factionA").steel).toBe(4);

        // Faction B is completely unaffected
        expect(getFactionResources(match, "factionB").steel).toBe(6);

        // Supply copper -> resumes and completes
        addFactionResource(match, "factionA", "copper", 1);
        const done = advanceStagedBuild(match, buildA);
        expect(done.status).toBe("completed");
        expect(done.progressed).toBe(true);
        expect(buildA.paused).toBe(false);
        expect(buildA.missingResource).toBeNull();
    });

    test("cancelStagedBuild refunds all already-paid resources exactly", () => {
        const match = createMatchState({
            startingResources: { steel: 4, concrete: 2 }
        });
        const build = createStagedBuild({
            id: "barracks-1",
            faction: "factionA",
            cost: { steel: 4, concrete: 4 },
            totalSteps: 2
        });

        expect(advanceStagedBuild(match, build).status).toBe("building");
        expect(getFactionResources(match, "factionA").steel).toBe(2);
        expect(getFactionResources(match, "factionA").concrete).toBe(0);

        const refund = cancelStagedBuild(match, build);
        expect(refund.steel).toBe(2);
        expect(refund.concrete).toBe(2);
        expect(getFactionResources(match, "factionA").steel).toBe(4);
        expect(getFactionResources(match, "factionA").concrete).toBe(2);
    });

    test("cancelStagedBuild refunds exact clean-energy substituted for dirty-energy", () => {
        const match = createMatchState({
            startingResources: { "dirty-energy": 1, "clean-energy": 3 }
        });
        const build = createStagedBuild({
            id: "sub-cancel",
            faction: "factionA",
            cost: { "dirty-energy": 4 },
            totalSteps: 2
        });

        expect(advanceStagedBuild(match, build).status).toBe("building");
        const refund = cancelStagedBuild(match, build);
        expect(refund["dirty-energy"]).toBe(1);
        expect(refund["clean-energy"]).toBe(1);
        expect(getFactionResources(match, "factionA")["dirty-energy"]).toBe(1);
        expect(getFactionResources(match, "factionA")["clean-energy"]).toBe(3);
    });
});

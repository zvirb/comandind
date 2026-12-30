/**
 * @jest-environment node
 */
/**
 * Gate tests for AI08 / AI31: Deterministic headless AI vs AI harness on real match ECS systems.
 * - Same seed produces identical results twice.
 * - 10 matches between computer players: both sides build, train, attack, and deal real damage in each.
 * - Supports 3+ computer players on one map.
 */

import {
    runHeadlessBatchParallel,
    runHeadlessMatch,
    runHeadlessMatchesParallel
} from "../HeadlessMatchRunner.js";

const DATA_OPTIONS = {
    maxGameMinutes: 14
};

describe("HeadlessMatchRunner (AI08 / AI31)", () => {
    test("is strictly deterministic for identical seeds", async () => {
        const shortA = runHeadlessMatch({ seed: 101, maxGameMinutes: 2 });
        const shortB = runHeadlessMatch({ seed: 101, maxGameMinutes: 2 });
        expect(shortA).toEqual(shortB);

        const [runA, runB] = await runHeadlessMatchesParallel([
            { seed: 101, maxGameMinutes: 12 },
            { seed: 101, maxGameMinutes: 12 }
        ]);
        expect(runA).toEqual(runB);
    }, 300000);

    test("runs 10 AI vs AI matches on real systems where both sides build and attack in each", async () => {
        const seeds = [101, 102, 103, 104, 105, 106, 107, 108, 109, 110];
        const batch = await runHeadlessBatchParallel(seeds, DATA_OPTIONS);
        expect(batch.matches).toHaveLength(10);

        for (const match of batch.matches) {
            expect(["victory", "draw", "timeout"]).toContain(match.outcome);
            for (const f of ["factionA", "factionB"]) {
                expect(match.stats[f].commandsIssued).toBeGreaterThan(0);
                expect(match.stats[f].buildingsBuilt).toBeGreaterThanOrEqual(3);
                expect(match.stats[f].unitsBuilt).toBeGreaterThanOrEqual(4);
                expect(match.stats[f].attacksIssued).toBeGreaterThan(0);
            }
            expect(match.stats.factionA.damageDealt + match.stats.factionB.damageDealt).toBeGreaterThan(0);
            expect(match.stats.factionA.unitsLost + match.stats.factionB.unitsLost).toBeGreaterThan(0);
        }
    }, 360000);

    test("on a map of the size people play, a building falls within half an hour (AI42)", async () => {
        const [match] = await runHeadlessMatchesParallel([
            { seed: 2, factions: ["factionC", "factionA"], mapTiles: 256, maxGameMinutes: 30 }
        ]);
        expect(match.stats.factionA.buildingsLost + match.stats.factionC.buildingsLost).toBeGreaterThan(0);
    }, 300000);

    test("supports 3 computer players fighting on the same map", async () => {
        const [match] = await runHeadlessMatchesParallel([
            {
                ...DATA_OPTIONS,
                seed: 77,
                factions: ["factionA", "factionB", "factionC"],
                maxGameMinutes: 10
            }
        ]);
        expect(match.factions).toEqual(["factionA", "factionB", "factionC"]);
        for (const f of ["factionA", "factionB", "factionC"]) {
            expect(match.stats[f].buildingsBuilt).toBeGreaterThanOrEqual(3);
            expect(match.stats[f].unitsBuilt).toBeGreaterThanOrEqual(2);
            expect(match.stats[f].attacksIssued).toBeGreaterThan(0);
        }
    }, 300000);
});

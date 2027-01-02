/**
 * @jest-environment node
 */
/**
 * Gate tests for AI07: Difficulty levels (Q25: Easy / Normal / Hard / Brutal).
 * - Profiles differ monotonically in reaction time, efficiency, aggression, and
 *   Brutal-only cheat bonuses.
 * - Win-rate ladder test across deterministic side-swapped headless matches
 *   verifies Normal > Easy, Brutal > Hard, and Brutal > Easy.
 * - Hard > Normal plays twelve matches, since four of them passed or failed by luck (AI53).
 */

import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { runHeadlessMatchesParallel } from "../../headless/HeadlessMatchRunner.js";
import {
    AI_DIFFICULTIES,
    DIFFICULTY_IDS,
    applyDifficultyStartingBonus,
    getDifficultyProfile,
    listDifficultyProfiles
} from "../AIDifficulty.js";

function buildPairJobs(lowerDiff, higherDiff, seeds) {
    const jobs = [];
    for (const seed of seeds) {
        // Side A: lower vs higher
        jobs.push({
            seed,
            maxGameMinutes: 14,
            difficulties: { factionA: lowerDiff, factionB: higherDiff }
        });
        // Side B (the same map with the sides swapped, so neither the map nor the faction favours a level)
        jobs.push({
            seed,
            maxGameMinutes: 14,
            difficulties: { factionA: higherDiff, factionB: lowerDiff }
        });
    }
    return jobs;
}

function tallyPair(results) {
    let lowerWins = 0;
    let higherWins = 0;
    for (let i = 0; i < results.length; i += 2) {
        const m1 = results[i];
        const m2 = results[i + 1];
        if (m1.winner === "factionB") higherWins++;
        else if (m1.winner === "factionA") lowerWins++;
        if (m2.winner === "factionA") higherWins++;
        else if (m2.winner === "factionB") lowerWins++;
    }
    return { lowerWins, higherWins, total: lowerWins + higherWins };
}

describe("AI difficulty profiles (AI07 / Q25)", () => {
    test("defines Easy / Normal / Hard / Brutal with monotonic reaction time and efficiency", () => {
        expect(DIFFICULTY_IDS).toEqual(["easy", "normal", "hard", "brutal"]);
        const profiles = listDifficultyProfiles();
        expect(profiles).toHaveLength(4);

        for (let i = 1; i < profiles.length; i++) {
            const prev = profiles[i - 1];
            const curr = profiles[i];
            expect(curr.decisionIntervalMs).toBeLessThan(prev.decisionIntervalMs);
            expect(curr.productionSpeedMultiplier).toBeGreaterThan(prev.productionSpeedMultiplier);
            expect(curr.incomeMultiplier).toBeGreaterThan(prev.incomeMultiplier);
            expect(curr.attackThreshold).toBeGreaterThan(prev.attackThreshold);
            // Easy breaks off a losing attack late, Brutal early (AI60)
            expect(curr.retreatOddsRatio).toBeGreaterThan(prev.retreatOddsRatio);
            expect(curr.retreatLossRatio).toBeLessThan(prev.retreatLossRatio);
        }

        expect(AI_DIFFICULTIES.easy.cheats).toBe(false);
        expect(AI_DIFFICULTIES.normal.cheats).toBe(false);
        expect(AI_DIFFICULTIES.hard.cheats).toBe(false);
        expect(AI_DIFFICULTIES.brutal.cheats).toBe(true);
        expect(AI_DIFFICULTIES.brutal.bonusResourcesPerSecond).toBeGreaterThan(0);
    });

    test("getDifficultyProfile falls back to normal and only Brutal gets starting bonus", () => {
        expect(getDifficultyProfile("unknown").id).toBe("normal");
        expect(getDifficultyProfile("BRUTAL").id).toBe("brutal");

        const match = createMatchState({ startingResources: { food: 25, concrete: 40, steel: 35, "dirty-energy": 12 } });
        expect(applyDifficultyStartingBonus(match, "factionA", "easy")).toBe(false);
        expect(applyDifficultyStartingBonus(match, "factionA", "normal")).toBe(false);
        expect(applyDifficultyStartingBonus(match, "factionA", "hard")).toBe(false);
        expect(getFactionResources(match, "factionA").steel).toBe(35);

        expect(applyDifficultyStartingBonus(match, "factionB", "brutal")).toBe(true);
        expect(getFactionResources(match, "factionB").steel).toBe(50);
        expect(getFactionResources(match, "factionB").concrete).toBe(55);
    });

    test("win-rate ladder: Normal > Easy, Brutal > Hard, Brutal > Easy", async () => {
        const specs = [
            ["easy", "normal", [1, 2, 3, 37, 41, 53]], // Easy wins about one match in twenty, so a few more of them
            ["hard", "brutal", [37]],
            ["easy", "brutal", [41]]
        ];
        const jobs = [];
        const slices = [];
        for (const [lo, hi, seeds] of specs) {
            const start = jobs.length;
            jobs.push(...buildPairJobs(lo, hi, seeds));
            slices.push({ start, end: jobs.length });
        }

        const results = await runHeadlessMatchesParallel(jobs);
        const easyVsNormal = tallyPair(results.slice(slices[0].start, slices[0].end));
        const hardVsBrutal = tallyPair(results.slice(slices[1].start, slices[1].end));
        const easyVsBrutal = tallyPair(results.slice(slices[2].start, slices[2].end));

        expect(easyVsNormal.higherWins).toBeGreaterThanOrEqual(Math.max(6, easyVsNormal.lowerWins * 3));
        expect(hardVsBrutal.higherWins).toBeGreaterThan(hardVsBrutal.lowerWins);
        expect(easyVsBrutal.total).toBeGreaterThan(0);
        expect(easyVsBrutal.higherWins).toBe(easyVsBrutal.total);
    }, 480000);

    // Two equal levels would share the wins: one of them takes three of every four in fewer than one run of ten
    test("win-rate ladder: Hard > Normal, by at least three to one over twelve matches", async () => {
        const normalVsHard = tallyPair(await runHeadlessMatchesParallel(buildPairJobs("normal", "hard", [23, 37, 41, 53, 61, 79])));
        expect(normalVsHard.total).toBeGreaterThanOrEqual(6);
        expect(normalVsHard.higherWins).toBeGreaterThanOrEqual(normalVsHard.lowerWins * 3);
    }, 480000);
});

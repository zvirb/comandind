/**
 * Gate tests for AI07: Difficulty levels (Q25: Easy / Normal / Hard / Brutal).
 * - Profiles differ monotonically in reaction time, efficiency, aggression, and
 *   Brutal-only cheat bonuses.
 * - Win-rate ladder test across deterministic side-swapped headless matches
 *   verifies Normal > Easy, Hard > Normal, Brutal > Hard, and Brutal > Easy.
 */

import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { runHeadlessMatch } from "../../headless/HeadlessMatchRunner.js";
import {
    AI_DIFFICULTIES,
    DIFFICULTY_IDS,
    applyDifficultyStartingBonus,
    getDifficultyProfile,
    listDifficultyProfiles
} from "../AIDifficulty.js";

function runLadderPair(lowerDiff, higherDiff, seeds = [11, 23, 37]) {
    let lowerWins = 0;
    let higherWins = 0;

    for (const seed of seeds) {
        // Side A: lower vs higher
        const m1 = runHeadlessMatch({
            seed,
            maxGameMinutes: 15,
            difficulties: { factionA: lowerDiff, factionB: higherDiff }
        });
        if (m1.winner === "factionB") higherWins++;
        else if (m1.winner === "factionA") lowerWins++;

        // Side B (swapped factions to cancel any seed/opening asymmetry)
        const m2 = runHeadlessMatch({
            seed: seed + 100,
            maxGameMinutes: 15,
            difficulties: { factionA: higherDiff, factionB: lowerDiff }
        });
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

    test("win-rate ladder: Normal > Easy, Hard > Normal, Brutal > Hard, Brutal > Easy", () => {
        const easyVsNormal = runLadderPair("easy", "normal");
        const normalVsHard = runLadderPair("normal", "hard");
        const hardVsBrutal = runLadderPair("hard", "brutal");
        const easyVsBrutal = runLadderPair("easy", "brutal", [17, 41]);

        expect(easyVsNormal.higherWins).toBeGreaterThan(easyVsNormal.lowerWins);
        expect(normalVsHard.higherWins).toBeGreaterThan(normalVsHard.lowerWins);
        expect(hardVsBrutal.higherWins).toBeGreaterThan(hardVsBrutal.lowerWins);
        expect(easyVsBrutal.higherWins).toBe(easyVsBrutal.total);
    });
});

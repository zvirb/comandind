/**
 * @jest-environment node
 */

import {
    CURE_RULES,
    advanceCureLab,
    advanceCureTrial,
    attackCureTrial,
    collectCureSample,
    createWinByTheCureState,
    deserializeWinByTheCure,
    getCureDeliveryTarget,
    getSickSoldierHealMultiplier,
    hashWinByTheCure,
    linkCurePartners,
    runCureVictoryHeadlessMatch,
    serializeWinByTheCure,
    stealCureNotes
} from "../winByTheCure.js";

describe("GM34 winByTheCure", () => {
    test("town delivery target scales for 2 to 8 sides (ceil 2/3)", () => {
        expect(getCureDeliveryTarget(2)).toEqual({ townsOnMap: 5, townsNeeded: 4 });
        expect(getCureDeliveryTarget(4)).toEqual({ townsOnMap: 7, townsNeeded: 5 });
        expect(getCureDeliveryTarget(6)).toEqual({ townsOnMap: 9, townsNeeded: 6 });
        expect(getCureDeliveryTarget(8)).toEqual({ townsOnMap: 11, townsNeeded: 8 });
    });

    test("full 4 steps, trial attack restarts & costs trust, saboteur saves max 1 step, step-3 heals 2x", () => {
        const towns = [1, 2, 3, 4, 5].map((n) => ({
            id: `t-${n}`,
            trust: { factionA: 70, factionB: 50 },
            hasDoctor: true,
            hasGuard: true
        }));
        const state = createWinByTheCureState({ startingSideCount: 2, towns });

        // Step 1
        collectCureSample(state, "factionA", { crystalFieldId: "cf-1" });
        collectCureSample(state, "factionA", { crystalFieldId: "cf-2" });
        collectCureSample(state, "factionA", { crystalFieldId: "cf-3", sickSample: true });
        expect(state.teams.factionA.step).toBe(1);

        // Step 2 (needs power, crystal, copper, time)
        expect(advanceCureLab(state, "factionA", { dtSec: 900, hasPower: false, crystal: 120, copper: 80 })).toBe(false);
        expect(advanceCureLab(state, "factionA", { dtSec: 900, hasPower: true, crystal: 120, copper: 80 })).toBe(true);
        expect(state.teams.factionA.step).toBe(2);

        // Saboteur steals notes -> saves at most 1 step once.
        expect(stealCureNotes(state, "factionB", "factionA")).toEqual({ stolen: true, stepsSaved: 1 });
        expect(state.teams.factionB.step).toBe(1);
        expect(stealCureNotes(state, "factionB", "factionA").stolen).toBe(false);

        // Step 3: attack resets trial progress & costs trust in every town.
        advanceCureTrial(state, "factionA", "t-1", 180);
        expect(state.revealedTrialTownIds).toContain("t-1");
        attackCureTrial(state, "factionA", "t-1", "factionB");
        expect(state.teams.factionA.trials["t-1"].progressSec).toBe(0);
        expect(state.towns[4].trust.factionB).toBe(50 - CURE_RULES.attackTrustPenalty);

        // Complete 3 trials -> step 3 unlocks 2x sick soldier healing.
        advanceCureTrial(state, "factionA", "t-1", 300);
        advanceCureTrial(state, "factionA", "t-2", 300);
        advanceCureTrial(state, "factionA", "t-3", 300);
        expect(state.teams.factionA.step).toBe(3);
        expect(getSickSoldierHealMultiplier(state, "factionA")).toBe(2);
    });

    test("partners share work and win together; campaign mode blocks cure; save/replay hash & >60m headless win", () => {
        const towns = [1, 2, 3, 4, 5].map((n) => ({ id: `t-${n}`, trust: { factionA: 80, factionB: 80 } }));
        const state = createWinByTheCureState({ startingSideCount: 2, towns });
        collectCureSample(state, "factionA", { crystalFieldId: "cf-1" });
        collectCureSample(state, "factionA", { crystalFieldId: "cf-2" });
        collectCureSample(state, "factionB", { crystalFieldId: "cf-3", sickSample: true });
        linkCurePartners(state, "factionA", "factionB");
        // Combined group can finish step 1 immediately.
        collectCureSample(state, "factionA", { crystalFieldId: "cf-4" });
        expect(state.teams.factionA.step).toBe(1);

        // Campaign mode never finds the cure.
        const camp = createWinByTheCureState({ campaignMode: true, towns });
        expect(collectCureSample(camp, "factionA", { crystalFieldId: "cf-1", sickSample: true })).toBe(false);

        // Headless match finishes after minute 60.
        const headless = runCureVictoryHeadlessMatch({ startingSideCount: 2 });
        expect(headless.finishedAtSec).toBeGreaterThanOrEqual(3600);
        expect(headless.state.winnerSides).toEqual(["factionA"]);

        // Save/load & online/replay hash determinism.
        const loaded = deserializeWinByTheCure(serializeWinByTheCure(headless.state));
        expect(hashWinByTheCure(loaded)).toBe(hashWinByTheCure(headless.state));
    });
});

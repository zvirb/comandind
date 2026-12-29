/**
 * @jest-environment node
 */

import {
    GUARD_FATIGUE_RULES,
    createGuardFatigueState,
    deserializeGuardFatigue,
    effectiveTiredness,
    getFirstShotDelayMs,
    getGuardFatigueIndicator,
    getGuardSightPermille,
    getHiddenSightPermille,
    hashGuardFatigue,
    isVeryTired,
    markGuardAttacked,
    maybeFireFalseAlarm,
    serializeGuardFatigue,
    shouldAiRestUnit,
    stepGuardFatigue,
    stepGuardGroup,
    watchCircleRadius
} from "../guardFatigue.js";

describe("U20 guardFatigue", () => {
    const nightMs = GUARD_FATIGUE_RULES.nightLengthMs;

    test("distance and reaction by rank over one full night", () => {
        const units = [0, 1, 2, 3, 4, 5].map((rank) => createGuardFatigueState({ id: rank + 1, rank }));
        for (const u of units) {
            stepGuardFatigue(u, nightMs, { simTimeMs: 0, isNight: true, onGuard: true, guardsAtPost: 1 });
            expect(u.tiredness).toBe(1000);
        }

        // Recruit drops to 60% sight (including hidden) and +1.5s first-shot delay.
        expect(getGuardSightPermille(units[0])).toBe(600);
        expect(getHiddenSightPermille(units[0])).toBe(600);
        expect(getFirstShotDelayMs(units[0])).toBe(1500);

        // Highest rank (5) drops only to 90% sight.
        expect(getGuardSightPermille(units[5])).toBe(900);
        expect(getHiddenSightPermille(units[5])).toBe(900);

        // Intermediate ranks lie strictly between.
        for (let r = 1; r < 5; r++) {
            expect(getGuardSightPermille(units[r])).toBeGreaterThan(getGuardSightPermille(units[r - 1]));
            expect(getGuardSightPermille(units[r])).toBeLessThan(getGuardSightPermille(units[5]));
            expect(getFirstShotDelayMs(units[r])).toBeLessThan(getFirstShotDelayMs(units[r - 1]));
        }
    });

    test("three or more guards at one post rotate and halve fatigue gain", () => {
        const solo = [createGuardFatigueState({ id: 1, x: 0, y: 0 })];
        const pair = [
            createGuardFatigueState({ id: 2, x: 10, y: 0 }),
            createGuardFatigueState({ id: 3, x: 11, y: 0 })
        ];
        const trio = [
            createGuardFatigueState({ id: 4, x: 30, y: 0 }),
            createGuardFatigueState({ id: 5, x: 31, y: 0 }),
            createGuardFatigueState({ id: 6, x: 32, y: 1 })
        ];

        stepGuardGroup([...solo, ...pair, ...trio], nightMs, { simTimeMs: 0, isNight: true, onGuard: true });

        expect(solo[0].tiredness).toBe(1000);
        expect(solo[0].rotating).toBe(false);
        expect(pair[0].tiredness).toBe(1000);
        expect(pair[0].rotating).toBe(false);
        expect(trio[0].tiredness).toBe(500);
        expect(trio[0].rotating).toBe(true);
        expect(trio[1].tiredness).toBe(500);
        expect(trio[2].tiredness).toBe(500);
    });

    test("waking up under attack makes the guard wide awake after 3 seconds", () => {
        const guard = createGuardFatigueState({ id: 1, rank: 0, tiredness: 1000 });
        expect(getGuardSightPermille(guard)).toBe(600);

        markGuardAttacked(guard, 10000);
        // After 2 seconds: still sleepy.
        stepGuardFatigue(guard, 2000, { simTimeMs: 10000, isNight: true, onGuard: true, inCombat: true });
        expect(guard.wideAwake).toBe(false);
        expect(getGuardSightPermille(guard)).toBe(600);

        // After 1 more second (total 3 s): wide awake.
        stepGuardFatigue(guard, 1000, { simTimeMs: 12000, isNight: true, onGuard: true, inCombat: true });
        expect(guard.wideAwake).toBe(true);
        expect(effectiveTiredness(guard)).toBe(0);
        expect(getGuardSightPermille(guard)).toBe(1000);
        expect(getFirstShotDelayMs(guard)).toBe(0);
    });

    test("resting at base recovers tiredness and friendly town rests twice as fast", () => {
        const baseRest = createGuardFatigueState({ id: 1, tiredness: 1000 });
        const townRest = createGuardFatigueState({ id: 2, tiredness: 1000 });
        const dayGuard = createGuardFatigueState({ id: 3, tiredness: 0 });
        const fighter = createGuardFatigueState({ id: 4, tiredness: 0 });

        const quarterNight = Math.trunc(nightMs / 4);
        stepGuardFatigue(baseRest, quarterNight, { restingAtBase: true });
        stepGuardFatigue(townRest, quarterNight, { restingInTown: true });
        stepGuardFatigue(dayGuard, nightMs, { isNight: false, onGuard: true });
        stepGuardFatigue(fighter, Math.trunc(nightMs / 2), { isNight: true, inCombat: true });

        expect(baseRest.tiredness).toBe(500);
        expect(townRest.tiredness).toBe(0);
        expect(dayGuard.tiredness).toBe(250);
        expect(fighter.tiredness).toBe(750);
    });

    test("tired recruits fire deterministic false alarms; ranked units never do", () => {
        const recruitA = createGuardFatigueState({ id: 1, rank: 0, tiredness: 950 });
        const recruitB = createGuardFatigueState({ id: 1, rank: 0, tiredness: 950 });
        const ranked = createGuardFatigueState({ id: 2, rank: 1, tiredness: 1000 });

        let seedA = 42;
        let seedB = 42;
        let seedR = 42;
        let firedA = [];
        let firedB = [];
        let firedR = 0;

        for (let step = 0; step < 60; step++) {
            const simTimeMs = step * 1000;
            const resA = maybeFireFalseAlarm(recruitA, { seed: seedA, simTimeMs, dtMs: 1000, isNight: true, onGuard: true });
            const resB = maybeFireFalseAlarm(recruitB, { seed: seedB, simTimeMs, dtMs: 1000, isNight: true, onGuard: true });
            const resR = maybeFireFalseAlarm(ranked, { seed: seedR, simTimeMs, dtMs: 1000, isNight: true, onGuard: true });
            seedA = resA.seed;
            seedB = resB.seed;
            seedR = resR.seed;
            if (resA.fired) firedA.push({ simTimeMs, angleDeg: resA.angleDeg });
            if (resB.fired) firedB.push({ simTimeMs, angleDeg: resB.angleDeg });
            if (resR.fired) firedR++;
        }

        expect(firedA.length).toBeGreaterThan(0);
        expect(firedA).toEqual(firedB);
        expect(firedR).toBe(0);
    });

    test("dawn raid: veterans spot hidden raiders earlier and return fire sooner than recruits", () => {
        // Veteran and recruit at separate posts (no rotation).
        const rSolo = createGuardFatigueState({ id: 10, rank: 0, x: 0, y: 0 });
        const vSolo = createGuardFatigueState({ id: 11, rank: 5, x: 50, y: 0 });
        stepGuardGroup([rSolo, vSolo], nightMs, { simTimeMs: 0, isNight: true, onGuard: true });

        const baseSight = 10;
        const rInd = getGuardFatigueIndicator(rSolo, baseSight);
        const vInd = getGuardFatigueIndicator(vSolo, baseSight);

        expect(rInd.watchRadiusTiles).toBeCloseTo(6, 5);
        expect(vInd.watchRadiusTiles).toBeCloseTo(9, 5);
        expect(rInd.showVeryTiredMark).toBe(true);
        expect(isVeryTired(vSolo)).toBe(true);
        expect(vInd.firstShotDelayMs).toBeLessThan(rInd.firstShotDelayMs);
        expect(watchCircleRadius(baseSight, rSolo)).toBe(6);
    });

    test("AI rests tired troops by day, plus save/load and replay hash determinism", () => {
        const guard = createGuardFatigueState({ id: 7, rank: 2, tiredness: 650 });
        expect(shouldAiRestUnit(guard, { isDay: true, inCombat: false })).toBe(true);
        expect(shouldAiRestUnit(guard, { isDay: false, inCombat: false })).toBe(false);
        expect(shouldAiRestUnit(guard, { isDay: true, inCombat: true })).toBe(false);

        const saved = serializeGuardFatigue(guard);
        const loaded = deserializeGuardFatigue(saved);
        expect(loaded).toEqual(guard);
        expect(hashGuardFatigue([guard])).toBe(hashGuardFatigue([loaded]));
    });
});

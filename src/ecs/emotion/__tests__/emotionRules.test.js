import fs from "fs";
import path from "path";
import {
    assertValidEmotionData,
    applyCombatModifierPermille,
    applyEmotionEvents,
    canUnitPanic,
    clampEmotion,
    computePanicLine,
    createInitialEmotionState,
    doesUnitFeel,
    getCombatEmotionModifiers,
    isCouncilTentBuildingType,
    restingPrideForRank,
    steadyNervePercent,
    stepEmotionState,
    validateEmotionData
} from "../index.js";

const EMOTIONS_PATH = path.resolve(__dirname, "../../../../public/assets/data/emotions.json");
const loadEmotions = () => JSON.parse(fs.readFileSync(EMOTIONS_PATH, "utf8"));

function permutations(items) {
    if (items.length <= 1) return [items];
    const out = [];
    for (let i = 0; i < items.length; i++) {
        const rest = [...items.slice(0, i), ...items.slice(i + 1)];
        for (const perm of permutations(rest)) {
            out.push([items[i], ...perm]);
        }
    }
    return out;
}

const clone = (value) => JSON.parse(JSON.stringify(value));

describe("EM01 emotion rules and numbers", () => {
    const rules = loadEmotions();

    test("ships a valid emotions.json and rejects malformed data files", () => {
        expect(validateEmotionData(rules)).toEqual([]);
        expect(() => assertValidEmotionData(rules)).not.toThrow();

        const badFloat = clone(rules);
        badFloat.events.friendDiesFear = 50.5;
        expect(validateEmotionData(badFloat).length).toBeGreaterThan(0);
        expect(() => assertValidEmotionData(badFloat)).toThrow(/Game data has/);

        const badUnknown = clone(rules);
        badUnknown.extraField = 123;
        expect(validateEmotionData(badUnknown).length).toBeGreaterThan(0);

        const badBounds = clone(rules);
        badBounds.bounds.min = 1000;
        badBounds.bounds.max = 500;
        expect(validateEmotionData(badBounds).some((e) => e.path === "bounds.min")).toBe(true);

        const badNerve = clone(rules);
        badNerve.steadyNerve.minPercent = 120;
        badNerve.steadyNerve.maxPercent = 80;
        expect(validateEmotionData(badNerve).some((e) => e.path === "steadyNerve.minPercent")).toBe(true);

        const missingSection = clone(rules);
        delete missingSection.combatModifiers;
        expect(validateEmotionData(missingSection).some((e) => e.path === "combatModifiers")).toBe(true);
    });

    test("each event moves the right feeling using exact section 5 integer numbers", () => {
        const base = { fear: 100, anger: 50, pride: 200, loyalty: 600, rank: 0, nervePercent: 100 };

        const hit = applyEmotionEvents(base, [{ type: "hit", damage: 25, maxHealth: 100 }], rules);
        expect(hit).toEqual({ fear: 325, anger: 50, pride: 200, loyalty: 600, rank: 0, nervePercent: 100 });

        const friendDied = applyEmotionEvents(base, [{ type: "friend_died" }], rules);
        expect(friendDied).toEqual({ fear: 150, anger: 140, pride: 200, loyalty: 600, rank: 0, nervePercent: 100 });

        const friendPanicked = applyEmotionEvents(base, [{ type: "friend_panicked" }], rules);
        expect(friendPanicked).toEqual({ fear: 120, anger: 50, pride: 200, loyalty: 600, rank: 0, nervePercent: 100 });

        const kill = applyEmotionEvents(base, [{ type: "own_kill" }], rules);
        expect(kill).toEqual({ fear: 20, anger: 50, pride: 320, loyalty: 600, rank: 0, nervePercent: 100 });

        const ranked = applyEmotionEvents(base, [{ type: "rank_gained", ranks: 2 }], rules);
        expect(ranked).toEqual({ fear: 100, anger: 50, pride: 280, loyalty: 640, rank: 2, nervePercent: 100 });
        expect(restingPrideForRank(2, rules)).toBe(280);
    });

    test("keeps all feelings strictly clamped to 0..1000 under extremes", () => {
        expect(clampEmotion(-500, rules)).toBe(0);
        expect(clampEmotion(1500, rules)).toBe(1000);

        const high = { fear: 980, anger: 990, pride: 990, loyalty: 995, rank: 4, nervePercent: 90 };
        const afterHigh = applyEmotionEvents(high, [
            { type: "hit", damage: 5000, maxHealth: 100 },
            { type: "friend_died" },
            { type: "own_kill" },
            { type: "rank_gained", ranks: 5 }
        ], rules);
        expect(afterHigh.fear).toBe(1000);
        expect(afterHigh.anger).toBe(1000);
        expect(afterHigh.pride).toBe(1000);
        expect(afterHigh.loyalty).toBe(1000);

        const low = { fear: 10, anger: 5, pride: 200, loyalty: 0, rank: 0, nervePercent: 100 };
        const afterLow = applyEmotionEvents(low, [
            { type: "own_kill" },
            { type: "own_kill" },
            { type: "loyalty", delta: -500 }
        ], rules);
        expect(afterLow.fear).toBe(0);
        expect(afterLow.loyalty).toBe(0);

        const faded = stepEmotionState(low, { enemyHealth: 0, friendHealth: 100, calmFriends: 4, enemiesNear: false }, rules);
        expect(faded.fear).toBe(0);
        expect(faded.anger).toBe(0);
    });

    test("same events in any order yield identical results", () => {
        const events = [
            { type: "hit", damage: 30, maxHealth: 100 },
            { type: "own_kill" },
            { type: "friend_died" },
            { type: "friend_panicked" }
        ];
        const allPerms = permutations(events);
        expect(allPerms).toHaveLength(24);

        const startingStates = [
            { fear: 30, anger: 0, pride: 200, loyalty: 600, rank: 0, nervePercent: 100 },
            { fear: 980, anger: 920, pride: 550, loyalty: 600, rank: 1, nervePercent: 92 },
            { fear: 150, anger: 100, pride: 650, loyalty: 800, rank: 2, nervePercent: 108 }
        ];

        for (const start of startingStates) {
            const expected = applyEmotionEvents(start, allPerms[0], rules);
            for (const perm of allPerms.slice(1)) {
                expect(applyEmotionEvents(start, perm, rules)).toEqual(expected);
            }
        }
    });

    test("panic line, strong pride fear reduction, and steady nerve use integer math", () => {
        expect(computePanicLine(0, rules)).toBe(650);
        expect(computePanicLine(600, rules)).toBe(830);
        expect(computePanicLine(1000, rules)).toBe(950);

        const nerves = Array.from({ length: 50 }, (_, idx) => steadyNervePercent(idx + 1, rules));
        for (const nerve of nerves) {
            expect(Number.isInteger(nerve)).toBe(true);
            expect(nerve).toBeGreaterThanOrEqual(90);
            expect(nerve).toBeLessThanOrEqual(110);
        }
        expect(new Set(nerves).size).toBeGreaterThan(5);

        const proud = { fear: 0, anger: 0, pride: 600, loyalty: 600, rank: 0, nervePercent: 100 };
        expect(applyEmotionEvents(proud, [{ type: "friend_died" }], rules).fear).toBe(37); // 50 * 75 / 100 = 37
    });

    test("step fading, outnumbered pressure, calm friends, and transport pause work", () => {
        const start = { fear: 200, anger: 100, pride: 260, loyalty: 600, rank: 0, nervePercent: 100 };
        const clear = stepEmotionState(start, { enemyHealth: 0, friendHealth: 100, calmFriends: 2, enemiesNear: false }, rules);
        expect(clear).toEqual({
            fear: 200 - 24 - 30,
            anger: 80,
            pride: 254,
            loyalty: 600,
            rank: 0,
            nervePercent: 100
        });

        const outnumbered = stepEmotionState(start, { enemyHealth: 300, friendHealth: 100, calmFriends: 5, enemiesNear: true }, rules);
        // outnumbered = trunc(45 * 200 / 400) = 22; calmFriends capped at 4 -> 4*6 = 24; fade = 10
        expect(outnumbered.fear).toBe(200 + 22 - 24 - 10);
        expect(outnumbered.anger).toBe(80);
        expect(outnumbered.pride).toBe(254);

        const paused = stepEmotionState(start, { enemyHealth: 500, friendHealth: 100, inTransport: true }, rules);
        expect(paused).toEqual(start);

        const fresh = createInitialEmotionState({ unitId: 7, rank: 1, rules });
        expect(fresh.fear).toBe(0);
        expect(fresh.anger).toBe(0);
        expect(fresh.pride).toBe(240);
        expect(fresh.loyalty).toBe(620);
    });

    test("combat modifiers combine feelings and rank and cap at +-25%", () => {
        const shaken = getCombatEmotionModifiers({ fear: 400, anger: 0, pride: 0, loyalty: 600 }, { rules });
        expect(shaken.rofDeltaPercent).toBe(-15);
        expect(shaken.damageDeltaPercent).toBe(0);
        expect(applyCombatModifierPermille(100, shaken.rofPermille)).toBe(85);

        const furiousProud = getCombatEmotionModifiers({ fear: 0, anger: 600, pride: 600, loyalty: 600 }, { rules });
        expect(furiousProud.rofDeltaPercent).toBe(15);
        expect(furiousProud.damageDeltaPercent).toBe(10);

        const cappedHigh = getCombatEmotionModifiers(
            { fear: 0, anger: 800, pride: 800, loyalty: 900 },
            { rankDamagePercent: 20, rankRofPercent: 20, rules }
        );
        expect(cappedHigh.damageDeltaPercent).toBe(25);
        expect(cappedHigh.rofDeltaPercent).toBe(25);

        const cappedLow = getCombatEmotionModifiers(
            { fear: 500, anger: 0, pride: 0, loyalty: 0 },
            { rankDamagePercent: -30, rankRofPercent: -20, rules }
        );
        expect(cappedLow.damageDeltaPercent).toBe(-25);
        expect(cappedLow.rofDeltaPercent).toBe(-25);
    });

    test("eligibility matches section 4 rules", () => {
        expect(doesUnitFeel({ id: "rifle", class: "infantry" }, rules)).toBe(true);
        expect(canUnitPanic({ id: "rifle", class: "infantry" }, rules)).toBe(true);
        expect(doesUnitFeel({ id: "main-tank", class: "vehicle" }, rules)).toBe(true);
        expect(doesUnitFeel({ id: "fighter", class: "air" }, rules)).toBe(true);
        expect(doesUnitFeel({ id: "commando", class: "infantry" }, rules)).toBe(true);
        expect(canUnitPanic({ id: "commando", class: "infantry" }, rules)).toBe(false);
        expect(canUnitPanic({ id: "ace", class: "infantry", capabilities: ["hero"] }, rules)).toBe(false);
        expect(doesUnitFeel({ id: "mobile-mine", class: "vehicle", unpacked: true }, rules)).toBe(false);
        expect(doesUnitFeel({ id: "hq", isBuilding: true }, rules)).toBe(false);
        expect(doesUnitFeel({ id: "cow", isAnimal: true }, rules)).toBe(false);
        expect(doesUnitFeel({ id: "landmine", class: "vehicle" }, rules)).toBe(false);
    });

    test("councilTent block validates and grants non-stacking fear fade and panic line bonuses (AB21)", () => {
        expect(validateEmotionData(rules)).toEqual([]);
        expect(isCouncilTentBuildingType("council-tent", rules)).toBe(true);
        expect(isCouncilTentBuildingType("hq", rules)).toBe(false);
        expect(isCouncilTentBuildingType(null, rules)).toBe(false);

        const badExtra = clone(rules);
        badExtra.councilTent.extraField = true;
        expect(validateEmotionData(badExtra).length).toBeGreaterThan(0);

        const badRadius = clone(rules);
        badRadius.councilTent.radiusTiles = 0;
        expect(validateEmotionData(badRadius).length).toBeGreaterThan(0);

        const start = { fear: 200, anger: 100, pride: 200, loyalty: 600, rank: 0, nervePercent: 100 };
        const clearBase = stepEmotionState(start, { enemyHealth: 0, friendHealth: 100, calmFriends: 0, enemiesNear: false }, rules);
        const clearNearTent = stepEmotionState(start, { enemyHealth: 0, friendHealth: 100, calmFriends: 0, enemiesNear: false, nearCouncilTent: true }, rules);
        expect(clearBase.fear - clearNearTent.fear).toBe(rules.councilTent.fearFadeBonus);

        const enemyBase = stepEmotionState(start, { enemyHealth: 100, friendHealth: 100, calmFriends: 0, enemiesNear: true }, rules);
        const enemyNearTent = stepEmotionState(start, { enemyHealth: 100, friendHealth: 100, calmFriends: 0, enemiesNear: true, nearCouncilTent: true }, rules);
        expect(enemyBase.fear - enemyNearTent.fear).toBe(rules.councilTent.fearFadeBonus);

        expect(computePanicLine(600, rules, { nearCouncilTent: false })).toBe(830);
        expect(computePanicLine(600, rules, { nearCouncilTent: true })).toBe(875);
        expect(computePanicLine(1000, rules, { nearCouncilTent: true })).toBe(995);
        expect(computePanicLine(1000, rules, { nearCouncilTent: true })).toBeLessThan(rules.bounds.max);
    });
});

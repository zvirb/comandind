/**
 * @jest-environment node
 */

import { GUARD_FATIGUE_RULES, createGuardFatigueState, stepGuardFatigue } from "../../ecs/guardFatigue.js";
import {
    TOWN_MEDICAL_REST_RULES,
    deserializeTownMedicalRest,
    hasTownDoctorAvailable,
    isTownFriendly,
    serializeTownMedicalRest,
    stepTownMedicalRest
} from "../townMedicalRest.js";

function makeTown(overrides = {}) {
    return {
        id: "town-aldorf",
        x: 10,
        y: 10,
        radiusTiles: 8,
        trust: { factionA: 75, factionB: 10 },
        hungry: false,
        dark: false,
        ...overrides
    };
}

function makeUnit(overrides = {}) {
    const id = overrides.id ?? 1;
    const unitClass = overrides.unitClass ?? "infantry";
    const fatigue = overrides.fatigue ?? createGuardFatigueState({ id, rank: overrides.rank ?? 0, unitClass, tiredness: overrides.tiredness ?? 800 });
    return {
        id,
        side: overrides.side ?? "factionA",
        unitClass,
        x: overrides.x ?? 10,
        y: overrides.y ?? 10,
        hp: overrides.hp ?? 40,
        maxHp: overrides.maxHp ?? 100,
        hasOrder: Boolean(overrides.hasOrder),
        healRemainderMilli: overrides.healRemainderMilli ?? 0,
        fatigue
    };
}

describe("GM13 townMedicalRest", () => {
    const quarterNightMs = Math.trunc(GUARD_FATIGUE_RULES.nightLengthMs / 4);

    test("tired troops rest twice as fast in a friendly town compared to a base", () => {
        const town = makeTown();
        const inTown = makeUnit({ id: 1, tiredness: 1000 });
        const atBase = createGuardFatigueState({ id: 2, tiredness: 1000 });

        stepTownMedicalRest(town, [inTown], quarterNightMs, { simTimeMs: 0 });
        stepGuardFatigue(atBase, quarterNightMs, { simTimeMs: 0, restingAtBase: true });

        expect(atBase.tiredness).toBe(500);
        expect(inTown.fatigue.tiredness).toBe(0);
    });

    test("idle wounded soldiers heal slowly; ordered soldiers and vehicles do not", () => {
        const town = makeTown();
        const idleSoldier = makeUnit({ id: 1, hp: 50, maxHp: 100, hasOrder: false });
        const orderedSoldier = makeUnit({ id: 2, hp: 50, maxHp: 100, hasOrder: true });
        const vehicle = makeUnit({ id: 3, unitClass: "vehicle", hp: 50, maxHp: 100, hasOrder: false });

        const res = stepTownMedicalRest(town, [idleSoldier, orderedSoldier, vehicle], 5000, { simTimeMs: 0 });

        expect(res.doctorAvailable).toBe(true);
        expect(res.healingIds).toEqual([1]);
        expect(idleSoldier.hp).toBe(50 + TOWN_MEDICAL_REST_RULES.healHpPerSec * 5);
        expect(orderedSoldier.hp).toBe(50);
        expect(vehicle.hp).toBe(50);
        // Vehicle crew still rests in town beds.
        expect(vehicle.fatigue.tiredness).toBeLessThan(800);
    });

    test("at most six wounded soldiers heal at once", () => {
        const town = makeTown();
        const squad = Array.from({ length: 8 }, (_, idx) => makeUnit({
            id: idx + 1,
            hp: 20 + idx * 5,
            maxHp: 100,
            hasOrder: false
        }));

        const res = stepTownMedicalRest(town, squad, 2000, { simTimeMs: 0 });

        expect(res.healingIds).toHaveLength(6);
        expect(res.healingIds).toEqual([1, 2, 3, 4, 5, 6]);
        expect(squad[0].hp).toBe(26);
        expect(squad[6].hp).toBe(50);
        expect(squad[7].hp).toBe(55);
    });

    test("hungry or dark town keeps beds for resting but has no doctor", () => {
        const hungryTown = makeTown({ hungry: true });
        const darkTown = makeTown({ dark: true });
        expect(hasTownDoctorAvailable(hungryTown)).toBe(false);
        expect(hasTownDoctorAvailable(darkTown)).toBe(false);

        const s1 = makeUnit({ id: 1, hp: 40, maxHp: 100, tiredness: 1000 });
        const s2 = makeUnit({ id: 2, hp: 40, maxHp: 100, tiredness: 1000 });

        const r1 = stepTownMedicalRest(hungryTown, [s1], quarterNightMs, { simTimeMs: 0 });
        const r2 = stepTownMedicalRest(darkTown, [s2], quarterNightMs, { simTimeMs: 0 });

        expect(r1.healingIds).toEqual([]);
        expect(r2.healingIds).toEqual([]);
        expect(s1.hp).toBe(40);
        expect(s2.hp).toBe(40);
        // Beds still rest troops 2x faster.
        expect(s1.fatigue.tiredness).toBe(0);
        expect(s2.fatigue.tiredness).toBe(0);
    });

    test("resting troops count as town guards with U20 fatigue sight range, and ignore untrusted sides", () => {
        const town = makeTown();
        const tiredFriendly = makeUnit({ id: 1, side: "factionA", rank: 0, tiredness: 1000 });
        const freshFriendly = makeUnit({ id: 2, side: "factionA", rank: 0, tiredness: 0 });
        const distrusted = makeUnit({ id: 3, side: "factionB", rank: 0, tiredness: 500 });

        expect(isTownFriendly(town, "factionA")).toBe(true);
        expect(isTownFriendly(town, "factionB")).toBe(false);

        const res = stepTownMedicalRest(town, [tiredFriendly, freshFriendly, distrusted], 0, { simTimeMs: 0 });
        expect(res.guards).toHaveLength(2);
        expect(res.guards.find((g) => g.id === 1).sightPermille).toBe(600);
        expect(res.guards.find((g) => g.id === 2).sightPermille).toBe(1000);
    });

    test("save and load preserve town medical rest state deterministically", () => {
        const town = makeTown({ hungry: true });
        const unit = makeUnit({ id: 9, hp: 55, maxHp: 100, tiredness: 420, healRemainderMilli: 500 });
        const saved = serializeTownMedicalRest(town, [unit]);
        const loaded = deserializeTownMedicalRest(JSON.parse(JSON.stringify(saved)));

        expect(loaded.town.hungry).toBe(true);
        expect(loaded.units[0].hp).toBe(55);
        expect(loaded.units[0].healRemainderMilli).toBe(500);
        expect(loaded.units[0].fatigue.tiredness).toBe(420);
    });
});

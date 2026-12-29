/**
 * @jest-environment node
 */

import {
    VOLUNTEER_RULES,
    createTownVolunteerState,
    deserializeTownVolunteers,
    getCurrentSquadIntervalSec,
    getProtectionStatus,
    getVolunteerHomeModifier,
    lendCivilianVehicle,
    recordTownHouseRaid,
    recordVolunteerFallen,
    serializeTownVolunteers,
    stepTownVolunteers
} from "../townVolunteers.js";

describe("GM11 townVolunteers", () => {
    test("checks each protection requirement individually and blocks hidden cells when protected", () => {
        const full = createTownVolunteerState({
            townSize: "big-town",
            trust: { factionA: 70 },
            hungry: false,
            dark: false,
            armedUnits: { factionA: 3 }
        });
        expect(getProtectionStatus(full, "factionA").protected).toBe(true);
        expect(getProtectionStatus(full, "factionA").cellEntryMultiplier).toBe(VOLUNTEER_RULES.cellEntryPenalty);

        expect(getProtectionStatus({ ...full, trust: { factionA: 20 } }, "factionA").missing).toContain("trust");
        expect(getProtectionStatus({ ...full, hungry: true }, "factionA").missing).toContain("food");
        expect(getProtectionStatus({ ...full, dark: true }, "factionA").missing).toContain("light");
        expect(getProtectionStatus({ ...full, armedUnits: { factionA: 2 }, defences: {} }, "factionA").missing).toContain("guards");

        // One defence satisfies the guard requirement too.
        expect(getProtectionStatus({ ...full, armedUnits: {}, defences: { factionA: 1 } }, "factionA").protected).toBe(true);
    });

    test("village sends two squads then runs short; fallen volunteers slow pace", () => {
        const village = createTownVolunteerState({
            townId: "andermatt",
            townSize: "village",
            trust: { factionA: 80 },
            armedUnits: { factionA: 3 }
        });

        const s1 = stepTownVolunteers(village, "factionA", VOLUNTEER_RULES.baseIntervalSec);
        expect(s1.spawned).toBe(true);
        expect(s1.squad).toHaveLength(3);
        expect(s1.squad[0].armband).toBe(true);
        expect(village.youthPool).toBe(3);

        // One volunteer falls -> next interval slows down.
        recordVolunteerFallen(village, s1.squad[0].id);
        expect(getCurrentSquadIntervalSec(village)).toBeGreaterThan(VOLUNTEER_RULES.baseIntervalSec);

        const s2 = stepTownVolunteers(village, "factionA", VOLUNTEER_RULES.baseIntervalSec);
        expect(s2.spawned).toBe(true);
        expect(village.youthPool).toBe(0);

        const s3 = stepTownVolunteers(village, "factionA", 600);
        expect(s3.spawned).toBe(false);
        expect(s3.reason).toBe("youth-exhausted");
    });

    test("near/far loyalty, raid trust loss, guards leaving, AB31 vehicle lending, and AI earning squad", () => {
        const town = createTownVolunteerState({
            townId: "zarqa",
            townSize: "small-town",
            x: 0,
            y: 0,
            trust: { factionB: 75 },
            armedUnits: { factionB: 4 },
            parkedVehicles: [{ id: "car-1", type: "pickup", occupied: false }]
        });

        // AI Front force earns a volunteer squad and borrows a pickup with 0 trust loss.
        const earned = stepTownVolunteers(town, "factionB", VOLUNTEER_RULES.baseIntervalSec);
        expect(earned.spawned).toBe(true);
        expect(lendCivilianVehicle(town, "factionB", "car-1")).toMatchObject({ lent: true, trustLoss: 0 });

        // Loyalty & night sight near vs far from home.
        expect(getVolunteerHomeModifier(town, { x: 5, y: 0 }).loyaltyDelta).toBeGreaterThan(0);
        expect(getVolunteerHomeModifier(town, { x: 5, y: 0 }).nightSightBonusPercent).toBeGreaterThan(0);
        expect(getVolunteerHomeModifier(town, { x: 40, y: 0 }).loyaltyDelta).toBeLessThan(0);

        // Guards leave -> existing volunteers remain, no new squad spawns.
        town.armedUnits.factionB = 0;
        const afterLeave = stepTownVolunteers(town, "factionB", 600);
        expect(afterLeave.spawned).toBe(false);
        expect(town.volunteers).toHaveLength(3);

        // Raid drops trust.
        recordTownHouseRaid(town, "factionB");
        expect(town.trust.factionB).toBe(60);

        // Save/load round-trip.
        const loaded = deserializeTownVolunteers(serializeTownVolunteers(town));
        expect(loaded.volunteers).toHaveLength(3);
        expect(loaded.trust.factionB).toBe(60);
    });
});

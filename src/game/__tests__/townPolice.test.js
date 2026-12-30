import {
    POLICE_LIMITS_BY_SIZE,
    clearPoliceIncident,
    deserializeTownPolice,
    initTownPoliceState,
    serializeTownPolice,
    stepTownPolice,
    triggerPoliceIncident
} from "../townPolice.js";

describe("TW15 town police", () => {
    test("enforces patrol limits by town size; handles noon/power-out crossing and night lantern duty", () => {
        for (const [size, limits] of Object.entries(POLICE_LIMITS_BY_SIZE)) {
            const st = initTownPoliceState({ size });
            expect(st.constableCount).toBe(limits.constables);
            expect(st.patrolCarCount).toBe(limits.patrolCars);
            expect(st.shootsSoldiers).toBe(false);
            expect(st.commandable).toBe(false);
            expect(st.blocksArmy).toBe(false);
        }

        const st = initTownPoliceState({ size: "big-town", hour: 12, powerOn: true });
        expect(stepTownPolice(st, 60, { hour: 12 }).trafficBoxActive).toBe(true);
        expect(stepTownPolice(st, 60, { hour: 16, powerOn: false }).trafficBoxActive).toBe(true);
        const night = stepTownPolice(st, 60, { hour: 23, powerOn: true, drunksPresent: true });
        expect(night.lanternWatchActive).toBe(true);
        expect(night.actions.some((a) => a.type === "send-drunks-home")).toBe(true);
    });

    test("handles accidents, pickpocket 2-corner chase, crowd, escort, disliked army tickets, never holds up army", () => {
        const st = initTownPoliceState({ size: "major-city" });
        expect(triggerPoliceIncident(st, "accident").ok).toBe(true);
        expect(st.activeIncident.blocksArmy).toBe(false);
        clearPoliceIncident(st);

        expect(triggerPoliceIncident(st, "pickpocket").incident.corners).toBe(2);
        expect(triggerPoliceIncident(st, "crowd").incident.ref).toBe("TW10");
        expect(triggerPoliceIncident(st, "escort", { target: "funeral" }).incident.target).toBe("funeral");

        const army = stepTownPolice(st, 10, { armyApproaching: true, armySideDisliked: true, armySideId: "b" });
        expect(army.blocksArmy).toBe(false);
        expect(st.parkingTicketsIssued).toBe(1);
    });

    test("destroyed station or hunger raises thefts and slows trust until rebuilt; saves round-trip", () => {
        const st = initTownPoliceState({ size: "small-town", stationIntact: false });
        const lost = stepTownPolice(st, 3600);
        expect(lost.thiefRatePerHour).toBeGreaterThan(1);
        expect(lost.trustGrowthMult).toBeLessThan(1);
        expect(st.storeLossTotal).toBeGreaterThan(0);

        const rebuilt = stepTownPolice(st, 60, { stationIntact: true });
        expect(rebuilt.trustGrowthMult).toBe(1);
        expect(deserializeTownPolice(serializeTownPolice(st))).toEqual(st);
    });
});

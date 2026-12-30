import {
    MAX_VISIBLE_VESSELS,
    deserializeMaritimeCivil,
    filterAutoFireCivilVessels,
    getLeisureBoatTargetCount,
    getVisibleCivilVessels,
    initMaritimeCivilState,
    issueAttackCivilVesselOrder,
    launchEvacuationLiner,
    scheduleLinerCall,
    serializeMaritimeCivil,
    stepMaritimeCivil
} from "../leisureBoatsAndLiners.js";

describe("TW47 civilian leisure boats and cruise ships", () => {
    test("leisure schedule obeys hour/weather/regatta and flees within 20 tiles of shots", () => {
        expect(getLeisureBoatTargetCount({ hour: 14, weather: "sunny" })).toBe(4);
        expect(getLeisureBoatTargetCount({ hour: 14, weather: "sunny", isRegatta: true })).toBe(6);
        expect(getLeisureBoatTargetCount({ hour: 14, weather: "storm" })).toBe(0);
        expect(getLeisureBoatTargetCount({ hour: 23, weather: "sunny" })).toBe(0);

        const st = initMaritimeCivilState({ seed: 7 });
        stepMaritimeCivil(st, 5, { hour: 14, weather: "sunny", isRegatta: false });
        expect(st.leisureBoats.filter((b) => b.status === "sailing").length).toBe(4);

        const flee = stepMaritimeCivil(st, 5, { hour: 14, weather: "sunny", nearestShotTiles: 15 });
        expect(flee.leisureFleeing).toBe(true);
        expect(flee.blocksMilitary).toBe(false);
        expect(st.leisureBoats.every((b) => b.status === "fleeing-to-marina")).toBe(true);
    });

    test("cruise liner timetable, berthing/income, evacuation, combat diversion, neutrality warning and graphics cap", () => {
        const st1 = initMaritimeCivilState({ seed: 19, hasDeepWaterEdge: true, hasCruiseTerminal: true });
        const st2 = initMaritimeCivilState({ seed: 19, hasDeepWaterEdge: true, hasCruiseTerminal: true });
        const c1 = scheduleLinerCall(st1);
        const c2 = scheduleLinerCall(st2);
        expect(c1.ok).toBe(true);
        expect(c1.liner.asset).toBe(c2.liner.asset);

        // Advance through berthing -> disembarking (gangways down + income & trust)
        stepMaritimeCivil(st1, 15, { hour: 14, weather: "sunny" });
        expect(st1.liners[0].phase).toBe("berthing");
        expect(st1.liners[0].gangwaysDown).toBe(true);
        stepMaritimeCivil(st1, 15, { hour: 14, weather: "sunny" });
        expect(st1.townIncomeEarned).toBeGreaterThan(0);
        expect(st1.townTrustEarned).toBeGreaterThan(0);

        // Lowest graphics shows docked liners only
        st1.graphicsLevel = "low";
        expect(getVisibleCivilVessels(st1).every((v) => v.gangwaysDown)).toBe(true);
        st1.graphicsLevel = "high";
        expect(getVisibleCivilVessels(st1).length).toBeLessThanOrEqual(MAX_VISIBLE_VESSELS);

        // Combat within 30 tiles diverts approaching liner
        const div = scheduleLinerCall(st1);
        stepMaritimeCivil(st1, 5, { nearestShotTiles: 25 });
        expect(div.liner.phase).toBe("diverted");

        // Auto-fire filter, explicit warning + severe trust loss + headline
        expect(filterAutoFireCivilVessels([st1.liners[0], { id: "dd", neutral: false }]).map((v) => v.id)).toEqual(["dd"]);
        expect(issueAttackCivilVesselOrder(st1, st1.liners[0].id, "b", { confirmed: false }).requiresWarning).toBe(true);
        const atk = issueAttackCivilVesselOrder(st1, st1.liners[0].id, "b", { confirmed: true, allTownIds: ["p1", "p2"] });
        expect(atk.trustLossByTown.p1).toBe(-30);
        expect(st1.newspaperHeadlines).toHaveLength(1);

        // Evacuation liner
        launchEvacuationLiner(st1, 100);
        expect(st1.evacuatedPeople).toBe(100);

        expect(deserializeMaritimeCivil(serializeMaritimeCivil(st1))).toEqual(st1);
    });
});

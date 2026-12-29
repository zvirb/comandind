import {
    QUIET_RESUME_SEC,
    deserializeHarbourBoats,
    filterAutoFireHarbourBoats,
    getHarbourBoatAllocation,
    initHarbourBoatsState,
    issueAttackHarbourBoatOrder,
    reportWaterfrontFire,
    serializeHarbourBoats,
    stepHarbourBoats
} from "../harbourBoats.js";

describe("TW46 harbour police boats and fireboats", () => {
    test("allocations, shore/pier/oil-slick extinguishing, gunfire hold-off, retreat and 15s resume", () => {
        expect(getHarbourBoatAllocation("big-town").fireboats).toBe(1);
        expect(getHarbourBoatAllocation("major-city").fireboats).toBe(2);

        const st = initHarbourBoatsState({ size: "big-town", pier: { x: 10, y: 10 } });
        const fb = st.vessels.find((v) => v.kind === "fireboat");
        expect(fb.needsHydrantRefill).toBe(false);
        expect(fb.neutral).toBe(true);
        expect(fb.commandable).toBe(false);
        expect(fb.autoFireTargetable).toBe(false);

        const fire = reportWaterfrontFire(st, { id: "oil-1", kind: "oil-slick", x: 16, y: 10, intensity: 50 });

        // Active gunfire within 10 tiles makes fireboat hold off
        stepHarbourBoats(st, 1, { gunfireSpots: [{ x: 18, y: 10 }] });
        expect(fb.status).toBe("holding-off");
        expect(fb.twinMonitorsActive).toBe(false);

        // Shot at -> retreats and resumes after 15 quiet seconds
        stepHarbourBoats(st, 1, { shotAtVesselIds: [fb.id] });
        expect(fb.status).toBe("retreating");
        stepHarbourBoats(st, QUIET_RESUME_SEC - 1, { gunfireSpots: [] });
        expect(fb.status).toBe("retreating");
        stepHarbourBoats(st, 1, { gunfireSpots: [] });
        expect(fb.status).toBe("spraying");

        // Twin water monitors extinguish oil slick offshore
        stepHarbourBoats(st, 4, { gunfireSpots: [] });
        expect(fire.extinguished).toBe(true);
        expect(fb.status).toBe("docked");
    });

    test("police boat clears lane for military, rescues swimmers (U42), neutrality warning + trust penalty, saves", () => {
        const st = initHarbourBoatsState({ size: "major-city" });
        const pb = st.vessels.find((v) => v.kind === "police-boat");
        expect(filterAutoFireHarbourBoats([...st.vessels, { id: "gunboat", neutral: false }]).map((v) => v.id)).toEqual(["gunboat"]);

        const swimmers = [{ id: "sw-1", rescued: false }];
        const res = stepHarbourBoats(st, 1, {
            militaryShipsNear: true,
            civilianCraftIds: ["sail-1", "row-2"],
            escortTargetId: "cruise-1",
            swimmers
        });
        expect(res.blocksMilitary).toBe(false);
        expect(pb.status).toBe("clearing-lane");
        expect(pb.clearedCivilianIds).toEqual(["sail-1", "row-2"]);
        expect(pb.escortingId).toBe("cruise-1");
        expect(res.rescuedSwimmersTotal).toBe(1);

        expect(issueAttackHarbourBoatOrder(st, pb.id, "a", { confirmed: false }).requiresWarning).toBe(true);
        const atk = issueAttackHarbourBoatOrder(st, pb.id, "a", { confirmed: true, allTownIds: ["t1", "t2"] });
        expect(atk.trustLossByTown.t1).toBeLessThan(0);
        expect(atk.trustLossByTown.t2).toBeLessThan(0);

        expect(deserializeHarbourBoats(serializeHarbourBoats(st))).toEqual(st);
    });
});

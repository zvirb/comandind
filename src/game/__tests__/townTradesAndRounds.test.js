import {
    MAX_ACTIVE_ROUND_VEHICLES_CITY,
    TOWN_SERVICE_TRADES,
    deserializeTownTrades,
    initTownTradesState,
    queueTownRepair,
    serializeTownTrades,
    stepTownTrades
} from "../townTradesAndRounds.js";

describe("TW17 people at work, delivery rounds and repairs", () => {
    test("every service trade has workplace and hours; morning/desert/winter/moving rounds activate accurately", () => {
        for (const t of TOWN_SERVICE_TRADES) {
            expect(t.workplace.length).toBeGreaterThan(0);
            expect(t.hours).toHaveLength(2);
        }

        const st = initTownTradesState({
            climate: "temperate",
            buildings: [{ id: "shop-1", staffCount: 0 }, { id: "bakery-1", staffCount: 2 }]
        });

        const morning = stepTownTrades(st, 10, { hour: 7, weather: "sunny", climate: "temperate" });
        const vehicles = morning.activeRounds.map((r) => r.vehicle).filter(Boolean);
        expect(vehicles).toContain("n-svc-milk-float");
        expect(vehicles).toContain("n-svc-bread-van");
        expect(vehicles).toContain("n-svc-newspaper-van");
        expect(vehicles).toContain("n-svc-dust-cart");
        expect(st.buildings[0].closed).toBe(true);
        expect(st.buildings[1].closed).toBe(false);

        const desert = stepTownTrades(st, 10, { hour: 12, weather: "heatwave", climate: "desert" });
        expect(desert.activeRounds.map((r) => r.vehicle)).toContain("n-svc-water-cart");
        expect(desert.activeRounds.map((r) => r.vehicle)).toContain("n-svc-ice-cart");

        const winter = stepTownTrades(st, 10, { hour: 10, weather: "snow", climate: "winter", activeEvent: "moving-house" });
        expect(winter.activeRounds.map((r) => r.vehicle)).toContain("n-svc-snow-plough");
        expect(winter.activeRounds.map((r) => r.vehicle)).toContain("n-svc-coal-lorry");
        expect(winter.activeRounds.map((r) => r.vehicle)).toContain("n-svc-removal-lorry");
    });

    test("repairs complete in quiet times, guarding earns trust, danger/hunger halts work, caps & saves hold", () => {
        const st = initTownTradesState({ maxVehicles: 25 });
        expect(st.maxVehicles).toBeLessThanOrEqual(MAX_ACTIVE_ROUND_VEHICLES_CITY);

        queueTownRepair(st, { id: "rep-wire", kind: "power-line", durationSec: 20 });
        expect(stepTownTrades(st, 20, { hour: 9, dangerActive: true }).haltedReason).toBe("danger");
        expect(st.repairs).toHaveLength(1);
        expect(stepTownTrades(st, 20, { hour: 9, hungry: true }).haltedReason).toBe("hungry");

        const done = stepTownTrades(st, 50, { hour: 9, dangerActive: false, hungry: false, guardedBySide: "a" });
        expect(done.repairsCompleted).toContain("rep-wire");
        expect(st.trustEarnedFromEscort).toBeGreaterThan(0);

        expect(deserializeTownTrades(serializeTownTrades(st))).toEqual(st);
    });
});

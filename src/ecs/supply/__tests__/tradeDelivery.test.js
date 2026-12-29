import {
    ENERGY_CONVERT_SEC,
    VEHICLE_FOR_GOODS,
    createTradeDelivery,
    getPendingTradeSummary,
    interceptTradeDelivery,
    queueEnergyConversion,
    selectTradeTransport,
    stepEnergyConversions,
    stepTradeDeliveries
} from "../tradeDelivery.js";

describe("EC40 goods you trade for arrive by vehicle", () => {
    test("matches EC56 vehicle per commodity, selects mode by route, deducts immediately and delivers after ETA", () => {
        expect(VEHICLE_FOR_GOODS.diesel).toBe("tanker-truck");
        expect(VEHICLE_FOR_GOODS.food).toBe("cooled-truck");
        expect(VEHICLE_FOR_GOODS.steel).toBe("cargo-truck");

        expect(selectTradeTransport({ hasRailToEdge: true }, "steel").mode).toBe("train");
        expect(selectTradeTransport({ hasRailToEdge: true }, "diesel").vehicleType).toBe("fuel-tank-car");
        expect(selectTradeTransport({ hasPort: true, hasRoadToEdge: false }, "concrete").mode).toBe("ship");
        expect(selectTradeTransport({ hasRoadToEdge: false }, "food")).toMatchObject({ mode: "air-drop", risk: "high" });

        const match = { resources: { factionA: { concrete: 40, food: 0 } } };
        const res = createTradeDelivery(match, {
            faction: "factionA",
            giveType: "concrete",
            giveAmount: 20,
            receiveType: "food",
            receiveAmount: 5,
            origin: { x: 0, y: 20 },
            dest: { x: 60, y: 20 },
            routeInfo: { hasRoadToEdge: true }
        });
        expect(res.ok).toBe(true);
        expect(res.delivery.vehicleType).toBe("cooled-truck");
        // Deduction is immediate; delivery is NOT instant
        expect(match.resources.factionA.concrete).toBe(20);
        expect(match.resources.factionA.food).toBe(0);

        stepTradeDeliveries(match, 30);
        const summary = getPendingTradeSummary(match, "factionA");
        expect(summary.totalPending).toBe(1);
        expect(summary.pending[0].progress).toBeCloseTo(0.5, 2);
        expect(match.resources.factionA.food).toBe(0);

        const done = stepTradeDeliveries(match, 30);
        expect(done.length).toBe(1);
        expect(match.resources.factionA.food).toBe(5);
        expect(getPendingTradeSummary(match, "factionA").totalPending).toBe(0);
    });

    test("enemy interception drops cargo as crates; cut-off base uses high-risk air drop", () => {
        const match = { resources: { factionA: { steel: 40, diesel: 0 } } };
        const { delivery } = createTradeDelivery(match, {
            faction: "factionA",
            giveType: "steel",
            giveAmount: 16,
            receiveType: "diesel",
            receiveAmount: 4,
            origin: { x: 0, y: 10 },
            dest: { x: 40, y: 10 },
            routeInfo: { hasRoadToEdge: true }
        });
        stepTradeDeliveries(match, 20);
        const hit = interceptTradeDelivery(match, delivery.id, "factionB");
        expect(hit.ok).toBe(true);
        expect(hit.crate.resourceType).toBe("diesel");
        expect(hit.crate.amount).toBe(4);
        expect(match.droppedCrates.length).toBe(1);

        stepTradeDeliveries(match, 60);
        expect(match.resources.factionA.diesel).toBe(0); // never arrived after interception

        // Cut-off base still trades via air-drop
        const cut = createTradeDelivery(match, {
            faction: "factionA",
            giveType: "steel",
            giveAmount: 12,
            receiveType: "diesel",
            receiveAmount: 3,
            routeInfo: { hasRoadToEdge: false, hasRailToEdge: false, hasPort: false }
        });
        expect(cut.delivery.mode).toBe("air-drop");
        expect(cut.delivery.risk).toBe("high");
        stepTradeDeliveries(match, 65);
        expect(match.resources.factionA.diesel).toBe(3);
    });

    test("energy conversion takes time (not instant) and AI uses identical trade delivery rule", () => {
        const match = { resources: { aiB: { food: 20, steel: 0 } } };
        const aiTrade = createTradeDelivery(match, {
            faction: "aiB",
            giveType: "food",
            giveAmount: 12,
            receiveType: "steel",
            receiveAmount: 3
        });
        expect(aiTrade.ok).toBe(true);
        expect(match.resources.aiB.steel).toBe(0);

        const q = queueEnergyConversion(match, { faction: "aiB", fromMode: "dirty", toMode: "clean", amount: 10 });
        expect(q.job.remainingSec).toBe(ENERGY_CONVERT_SEC);
        expect(stepEnergyConversions(match, 5)).toEqual([]);
        expect(stepEnergyConversions(match, ENERGY_CONVERT_SEC).length).toBe(1);
    });

    test("save/load round-trip mid-delivery and deterministic replay equivalence", () => {
        const make = () => ({ resources: { factionA: { concrete: 50, food: 0 } } });
        const m1 = make();
        const m2 = make();
        const args = {
            faction: "factionA",
            giveType: "concrete",
            giveAmount: 20,
            receiveType: "food",
            receiveAmount: 5,
            origin: { x: 0, y: 0 },
            dest: { x: 60, y: 30 }
        };
        createTradeDelivery(m1, args);
        createTradeDelivery(m2, args);
        stepTradeDeliveries(m1, 25);
        stepTradeDeliveries(m2, 25);

        const restored = JSON.parse(JSON.stringify(m1));
        stepTradeDeliveries(restored, 35);
        stepTradeDeliveries(m2, 35);
        expect(restored).toEqual(m2);
    });
});

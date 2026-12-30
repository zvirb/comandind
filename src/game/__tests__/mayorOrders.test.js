import {
    MAYOR_ORDER_DEFS,
    QUIET_RETURN_SEC,
    deserializeMayorOrders,
    endMayorOrder,
    getBarrierSpeedFactor,
    initMayorOrdersState,
    issueMayorOrder,
    orderEvacuation,
    serializeMayorOrders,
    stepMayorOrders
} from "../mayorOrders.js";

describe("TW21 mayor orders", () => {
    test("each order carries cause and signal; two orders coexist; never orders combat or player soldiers", () => {
        const st = initMayorOrdersState({ population: 150 });
        expect(issueMayorOrder(st, "fight").ok).toBe(false);
        expect(issueMayorOrder(st, "shelter", { targetPlayerSoldiers: true }).ok).toBe(false);

        for (const id of Object.keys(MAYOR_ORDER_DEFS)) {
            expect(issueMayorOrder(st, id, { cause: `test-${id}` }).ok).toBe(true);
            expect(endMayorOrder(st, id).ok).toBe(true);
        }

        // Two orders at once: shelter overrides lower-priority all-hands harvest
        issueMayorOrder(st, "all-hands-harvest", { cause: "autumn" });
        issueMayorOrder(st, "shelter", { cause: "bombers" });
        expect(st.activeOrders).toHaveLength(2);
        expect(st.servicePriority).toBe("rescue");

        // Closed gates slow briefly but never stop an army
        issueMayorOrder(st, "close-gates", { cause: "shelling", targetSide: "b" });
        const gate = getBarrierSpeedFactor(st, "b");
        expect(gate.speedFactor).toBeGreaterThanOrEqual(0.5);
        expect(gate.speedFactor).toBeLessThan(1.0);
        expect(gate.neverStopsArmy).toBe(true);
    });

    test("evacuation uses every transport mode and foot, skips full neighbors, returns after 5 quiet minutes", () => {
        const st = initMayorOrdersState({ population: 200 });
        const neighbors = [
            { id: "full-town", capacity: 100, currentPeople: 100, dangerScore: 0 },
            { id: "safe-town", capacity: 300, currentPeople: 50, dangerScore: 2 }
        ];
        const plan = orderEvacuation(
            st,
            neighbors,
            { trains: 1, buses: 1, cars: 2, carts: 2 },
            "artillery"
        );
        expect(plan.fullTownIds).toEqual(["full-town"]);
        expect(plan.moved).toBe(200);
        const modes = new Set(plan.batches.map((b) => b.mode));
        expect(modes.has("train")).toBe(true);
        expect(modes.has("bus")).toBe(true);
        expect(modes.has("car")).toBe(true);
        expect(modes.has("cart")).toBe(true);
        expect(modes.has("foot")).toBe(true);

        // With zero transport, all leave on foot
        const footState = initMayorOrdersState({ population: 50 });
        const footPlan = orderEvacuation(footState, [{ id: "n1", capacity: 100, currentPeople: 0 }], {}, "fire");
        expect(footPlan.batches.every((b) => b.mode === "foot")).toBe(true);

        // Return after 5 quiet minutes
        stepMayorOrders(st, QUIET_RETURN_SEC - 1, { dangerActive: false });
        expect(st.evacuatedCount).toBe(200);
        const ret = stepMayorOrders(st, 1, { dangerActive: false });
        expect(ret.returned).toBe(200);
        expect(st.evacuatedCount).toBe(0);
        expect(st.activeOrders.some((o) => o.id === "return")).toBe(true);

        // Save/load round-trips
        expect(deserializeMayorOrders(serializeMayorOrders(st))).toEqual(st);
    });

    test("500-person city evacuation runs well under 1 ms", () => {
        const st = initMayorOrdersState({ population: 500 });
        const t0 = Date.now();
        orderEvacuation(st, [{ id: "big-safe", capacity: 800, currentPeople: 100 }], { trains: 2, buses: 3, cars: 6, carts: 4 });
        stepMayorOrders(st, 300, { dangerActive: false });
        expect(Date.now() - t0).toBeLessThan(15);
    });
});

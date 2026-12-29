/**
 * @jest-environment node
 *
 * Tests for EC68: keep-ready material targets, leaveAtLeast giver protection,
 * inTransit double-send prevention, urgent build shortages first, opposing
 * marks on two materials, multi-hop BFS routing, unset defaultKeep buffers,
 * power line orders, readable text formatting, and legacy order compatibility.
 */

import {
    clearLineMaterialTarget,
    defaultKeepMarkFor,
    formatLineTargetText,
    lineOrder,
    planFlowWithTargets,
    planMultiHopRoute,
    setLineMaterialTarget,
    setLineOrder,
    setPowerLineOrder
} from "../lineOrders.js";
import { createMatchState } from "../matchState.js";

describe("EC68 Line orders with keep-ready targets", () => {
    test("ships until keep mark is reached, does not overshoot, and respects leaveAtLeast", () => {
        const target = { to: "b", keep: 40, leaveAtLeast: 20 };

        // Below mark, giver has plenty -> ships exact deficit (25)
        expect(planFlowWithTargets({
            stock: { a: 60, b: 15 },
            target
        })).toEqual({ amount: 25, urgent: false, blockedReason: null });

        // Mark already reached -> sends nothing
        expect(planFlowWithTargets({
            stock: { a: 60, b: 40 },
            target
        })).toEqual({ amount: 0, urgent: false, blockedReason: null });

        // Giver at reserve -> protected
        expect(planFlowWithTargets({
            stock: { a: 20, b: 10 },
            target
        })).toEqual({ amount: 0, urgent: false, blockedReason: "nothing_to_spare" });
    });

    test("counts in-transit goods so nothing is sent twice", () => {
        const target = { to: "b", keep: 40, leaveAtLeast: 0 };
        expect(planFlowWithTargets({
            stock: { a: 80, b: 15 },
            inTransit: { a: 0, b: 25 },
            target
        })).toEqual({ amount: 0, urgent: false, blockedReason: null });

        expect(planFlowWithTargets({
            stock: { a: 80, b: 15 },
            inTransit: { a: 0, b: 10 },
            target
        })).toEqual({ amount: 15, urgent: false, blockedReason: null });
    });

    test("prioritizes urgent build shortages before keep marks and handles opposing marks", () => {
        // Urgent build shortage at A overrides keep mark toward B
        expect(planFlowWithTargets({
            stock: { a: 5, b: 50 },
            need: { a: 20, b: 0 },
            target: { to: "b", keep: 80, leaveAtLeast: 0 }
        })).toEqual({ amount: -15, urgent: true, blockedReason: null });

        // Opposing marks stored independently per material on the same line
        const match = createMatchState();
        const line = { kind: "railway", from: 1, to: 2 };
        setLineMaterialTarget(match, "factionA", line, "steel", { to: "b", keep: 40 });
        setLineMaterialTarget(match, "factionA", line, "diesel", { to: "a", keep: 30 });
        const ord = lineOrder(match, "factionA", line);
        expect(ord.targets.steel).toEqual({ to: "b", keep: 40, leaveAtLeast: 0 });
        expect(ord.targets.diesel).toEqual({ to: "a", keep: 30, leaveAtLeast: 0 });

        expect(planFlowWithTargets({ stock: { a: 50, b: 10 }, target: ord.targets.steel }).amount).toBe(30);
        expect(planFlowWithTargets({ stock: { a: 10, b: 50 }, target: ord.targets.diesel }).amount).toBe(-20);

        clearLineMaterialTarget(match, "factionA", line, "steel");
        expect(lineOrder(match, "factionA", line).targets.steel).toBeUndefined();
    });

    test("routes across intermediate bases and reports disconnected/cut lines", () => {
        const edges = [
            { key: "railway:1:2", a: 1, b: 2, active: true },
            { key: "railway:2:3", a: 2, b: 3, active: true }
        ];
        expect(planMultiHopRoute(edges, 1, 3)).toEqual({
            connected: true,
            hops: [
                { key: "railway:1:2", from: 1, to: 2 },
                { key: "railway:2:3", from: 2, to: 3 }
            ]
        });

        const cutEdges = [
            { key: "railway:1:2", a: 1, b: 2, active: true },
            { key: "railway:2:3", a: 2, b: 3, active: false }
        ];
        expect(planMultiHopRoute(cutEdges, 1, 3)).toEqual({ connected: false, hops: [] });
    });

    test("unset lines keep tier-scaled default stock ahead of time; legacy orders stay compatible", () => {
        const tier1Steel = defaultKeepMarkFor(1, "steel");
        expect(tier1Steel).toBeGreaterThan(0);
        expect(planFlowWithTargets({
            stock: { a: 50, b: 0 },
            defaultKeep: tier1Steel
        })).toEqual({ amount: tier1Steel, urgent: false, blockedReason: null });

        const match = createMatchState();
        const line = { kind: "railway", from: 1, to: 2 };
        setLineOrder(match, "factionA", line, { mode: "forward", stopped: ["food"] });
        expect(lineOrder(match, "factionA", line)).toEqual({
            mode: "forward",
            stopped: ["food"],
            targets: {},
            power: null,
            fixedWagons: null
        });

        setPowerLineOrder(match, "factionA", line, { priority: "base-b", maxTransfer: 60, giverReserve: 20 });
        expect(lineOrder(match, "factionA", line).power).toEqual({
            priority: "base-b",
            maxTransfer: 60,
            giverReserve: 20
        });

        expect(formatLineTargetText({
            resource: "steel",
            fromName: "Headquarters 1",
            toName: "Headquarters 2",
            keep: 40,
            leaveAtLeast: 10
        })).toBe("Bring steel from Headquarters 1 to Headquarters 2, keep 40 there (leave at least 10)");
        expect(formatLineTargetText({
            resource: "diesel",
            fromName: "Base A",
            toName: "Base B",
            keep: Infinity
        })).toBe("Bring diesel from Base A to Base B, as much as fits");
    });
});

/**
 * Gate tests for B04: Production queues.
 * - Caps queue at 5 items per factory.
 * - Extra finished factories speed up production.
 * - Integrates EC04 step-by-step spending, named missing-resource pausing,
 *   automatic resume, and exact refunding on cancel (including clean-for-dirty).
 * - Halts production when all factories are lost without dropping queued items.
 */

import { createMatchState, addFactionResource, getFactionResources } from "../../../game/matchState.js";
import { BuildingComponent, World } from "../../index.js";
import {
    MAX_QUEUE_PER_FACTORY,
    ProductionQueue,
    countActiveFactories,
    productionSpeedMultiplier
} from "../ProductionQueue.js";

describe("ProductionQueue (B04 gate)", () => {
    test("queues up to 5 items per factory and rejects the 6th", () => {
        const q = new ProductionQueue({ faction: "factionA", producerType: "factory" });
        expect(MAX_QUEUE_PER_FACTORY).toBe(5);
        for (let i = 0; i < 5; i++) {
            expect(q.enqueue({ itemId: "light-tank", cost: { steel: 2 }, buildTimeMs: 4000 }).ok).toBe(true);
        }
        expect(q.length).toBe(5);
        expect(q.isFull).toBe(true);
        expect(q.enqueue({ itemId: "light-tank", cost: { steel: 2 }, buildTimeMs: 4000 })).toEqual({
            ok: false,
            reason: "queue-full",
            entry: null
        });
    });

    test("extra finished factories speed up production proportionally", () => {
        expect(productionSpeedMultiplier(0)).toBe(0);
        expect(productionSpeedMultiplier(1)).toBe(1);
        expect(productionSpeedMultiplier(2)).toBe(1.5);
        expect(productionSpeedMultiplier(3)).toBe(2);

        const runWithFactories = (factoryCount) => {
            const match = createMatchState({ startingResources: { steel: 20 } });
            const q = new ProductionQueue({ faction: "factionA", producerType: "factory" });
            q.enqueue({ itemId: "main-tank", costs: { steel: 6 }, buildTimeMs: 6000, totalSteps: 3 });

            let elapsed = 0;
            while (q.length > 0 && elapsed < 10000) {
                q.update(250, match, factoryCount);
                elapsed += 250;
            }
            return elapsed;
        };

        const one = runWithFactories(1);
        const two = runWithFactories(2);
        const three = runWithFactories(3);

        expect(one).toBe(6000);
        expect(two).toBe(4000);
        expect(three).toBe(3000);
    });

    test("pauses on missing resource with player-facing message and resumes when supplied", () => {
        const match = createMatchState({ startingResources: { steel: 2, copper: 0 } });
        const q = new ProductionQueue({ faction: "factionA", producerType: "factory" });
        q.enqueue({
            itemId: "artillery",
            costs: { steel: 2, copper: 2 },
            buildTimeMs: 4000,
            totalSteps: 2
        });

        const pausedRes = q.update(500, match, 1);
        expect(pausedRes.paused).not.toBeNull();
        expect(pausedRes.paused.paused).toBe(true);
        expect(pausedRes.paused.missingResource).toBe("copper");
        expect(pausedRes.paused.missingLabel).toBe("Copper");
        expect(pausedRes.paused.pausedMessage).toBe("Paused: waiting for Copper");
        expect(q.getStatus().active.paused).toBe(true);
        expect(getFactionResources(match, "factionA").steel).toBe(2);

        // Supply copper -> resumes and completes
        addFactionResource(match, "factionA", "copper", 2);
        let completed = [];
        for (let i = 0; i < 20 && completed.length === 0; i++) {
            completed = q.update(250, match, 1).completed;
        }
        expect(completed).toHaveLength(1);
        expect(completed[0].itemId).toBe("artillery");
        expect(getFactionResources(match, "factionA").steel).toBe(0);
        expect(getFactionResources(match, "factionA").copper).toBe(0);
    });

    test("cancel removes tail matching item and refunds exact paid resources including clean substitution", () => {
        const match = createMatchState({
            startingResources: { steel: 10, "dirty-energy": 1, "clean-energy": 3 }
        });
        const q = new ProductionQueue({ faction: "factionA", producerType: "factory" });
        q.enqueue({ itemId: "heavy-tank", costs: { steel: 4, "dirty-energy": 4 }, buildTimeMs: 4000, totalSteps: 2 });
        q.enqueue({ itemId: "heavy-tank", costs: { steel: 4, "dirty-energy": 4 }, buildTimeMs: 4000, totalSteps: 2 });

        // First item pays step 1 (steel 2, dirty 1, clean 1)
        q.update(100, match, 1);
        // Cancel tail (unpaid) item first
        const tailCancel = q.cancel(match, "heavy-tank");
        expect(tailCancel.ok).toBe(true);
        expect(q.length).toBe(1);
        expect(tailCancel.refunded.steel).toBe(0);

        // Cancel remaining active item -> exact refund of steel 2, dirty 1, clean 1
        const activeCancel = q.cancel(match, "heavy-tank");
        expect(activeCancel.ok).toBe(true);
        expect(q.length).toBe(0);
        expect(getFactionResources(match, "factionA")).toMatchObject({
            steel: 10,
            "dirty-energy": 1,
            "clean-energy": 3
        });
    });

    test("countActiveFactories ignores constructing, inactive, and enemy buildings; 0 factories halts queue", () => {
        const world = new World();
        const add = (type, faction, constructing = false, active = true) => {
            const e = world.createEntity();
            const b = new BuildingComponent(type, faction, 1000);
            b.constructing = constructing;
            e.active = active;
            e.addComponent(b);
            return e;
        };

        add("factory", "factionA", false, true);
        add("factory", "factionA", false, true);
        add("factory", "factionA", true, true); // constructing
        add("factory", "factionA", false, false); // inactive
        add("factory", "factionB", false, true); // enemy
        add("barracks", "factionA", false, true); // wrong producer

        expect(countActiveFactories(world.entities, "factionA", "factory")).toBe(2);

        const match = createMatchState({ startingResources: { steel: 4 } });
        const q = new ProductionQueue({ faction: "factionA", producerType: "factory" });
        q.enqueue({ itemId: "scout", costs: { steel: 2 }, buildTimeMs: 2000 });
        const halted = q.update(1000, match, 0);
        expect(halted.speedMultiplier).toBe(0);
        expect(halted.completed).toHaveLength(0);
        expect(q.length).toBe(1);
    });
});

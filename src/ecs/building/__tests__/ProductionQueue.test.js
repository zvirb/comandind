/**
 * Gate tests for B04: Production queues.
 * - Caps queue at 5 items per factory.
 * - A building makes one thing at a time; another one works beside it.
 * - Integrates EC04 step-by-step spending, named missing-resource pausing,
 *   automatic resume, and exact refunding on cancel (including clean-for-dirty).
 * - Halts production when all factories are lost without dropping queued items.
 */

import { createMatchState, addFactionResource, getFactionResources } from "../../../game/matchState.js";
import { BuildingComponent, World } from "../../index.js";
import {
    MAX_QUEUE_PER_FACTORY,
    ProductionQueue,
    activeProducers
} from "../ProductionQueue.js";

describe("ProductionQueue (B04 gate)", () => {
    test("queues up to 5 items per factory and rejects the 6th", () => {
        const q = new ProductionQueue({ faction: "factionA", producerType: "factory" });
        expect(MAX_QUEUE_PER_FACTORY).toBe(5);
        for (let i = 0; i < 5; i++) {
            expect(q.enqueue({ itemId: "light-tank", cost: { steel: 2 }, buildTimeMs: 4000 }).ok).toBe(true);
        }
        expect(q.length).toBe(5);
        expect(q.enqueue({ itemId: "light-tank", cost: { steel: 2 }, buildTimeMs: 4000 })).toEqual({
            ok: false,
            reason: "queue-full",
            entry: null
        });
        // Another building has a line of its own
        expect(q.enqueue({ itemId: "light-tank", cost: { steel: 2 }, buildTimeMs: 4000, payer: 2 }).ok).toBe(true);
    });

    test("each building makes one thing at a time, and a second one works beside it at the same speed", () => {
        const match = createMatchState({ startingResources: { steel: 40 } });
        const q = new ProductionQueue({ faction: "factionA", producerType: "factory" });
        const tank = (payer) => q.enqueue({ itemId: "main-tank", costs: { steel: 6 }, buildTimeMs: 6000, totalSteps: 3, payer }).entry;
        const [first, second, other] = [tank(1), tank(1), tank(2)];
        const run = (ms, producers) => {
            for (let t = 0; t < ms; t += 250) q.update(250, match, producers);
        };
        run(3000, [1, 2]);
        expect([first, second, other].map(({ progressMs }) => progressMs)).toEqual([3000, 0, 3000]);
        run(3000, [1, 2]);
        expect(q.items).toEqual([second]);
        expect(second.progressMs).toBe(0);
        // The second building has nothing in its line, and doesn't help the first
        run(3000, [1, 2]);
        expect(second.progressMs).toBe(3000);
    });

    test("a building without the materials doesn't hold up the others, and a lost one leaves its orders to the oldest", () => {
        const match = createMatchState({ startingResources: { steel: 6 } });
        const q = new ProductionQueue({ faction: "factionA", producerType: "factory" });
        const waiting = q.enqueue({ itemId: "artillery", costs: { copper: 2 }, buildTimeMs: 2000, payer: 1 }).entry;
        q.enqueue({ itemId: "scout", costs: { steel: 2 }, buildTimeMs: 2000, payer: 2 });
        const { completed } = q.update(2000, match, [1, 2]);
        expect(completed.map(({ itemId }) => itemId)).toEqual(["scout"]);
        expect(waiting.paused).toBe(true);

        const own = q.enqueue({ itemId: "scout", costs: { steel: 2 }, buildTimeMs: 2000, payer: 2 }).entry;
        expect(q.linesOf([2, 3]).get(2)).toEqual([own, waiting]);
        expect(q.freeProducer([2, 3])).toBe(3);
        expect(q.freeProducer([])).toBeNull();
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

        q.update(500, match, [1]);
        expect(q.items[0]).toMatchObject({
            paused: true, missingResource: "copper", missingLabel: "Copper", pausedMessage: "Paused: waiting for Copper"
        });
        expect(getFactionResources(match, "factionA").steel).toBe(2);

        // Supply copper -> resumes and completes
        addFactionResource(match, "factionA", "copper", 2);
        let completed = [];
        for (let i = 0; i < 20 && completed.length === 0; i++) {
            completed = q.update(250, match, [1]).completed;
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
        q.update(100, match, [1]);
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

    test("activeProducers ignores constructing, inactive, and enemy buildings; 0 factories halts queue", () => {
        const world = new World();
        const add = (type, faction, constructing = false, active = true) => {
            const e = world.createEntity();
            const b = new BuildingComponent(type, faction, 1000);
            b.constructing = constructing;
            e.active = active;
            e.addComponent(b);
            return e;
        };

        const active = [add("factory", "factionA"), add("factory", "factionA")];
        add("factory", "factionA", true, true); // constructing
        add("factory", "factionA", false, false); // inactive
        add("factory", "factionB", false, true); // enemy
        add("barracks", "factionA", false, true); // wrong producer

        expect(activeProducers([...world.entities.values()].reverse(), "factionA", "factory")).toEqual(active.map(({ id }) => id));

        const match = createMatchState({ startingResources: { steel: 4 } });
        const q = new ProductionQueue({ faction: "factionA", producerType: "factory" });
        q.enqueue({ itemId: "scout", costs: { steel: 2 }, buildTimeMs: 2000 });
        const halted = q.update(1000, match, []);
        expect(halted.completed).toHaveLength(0);
        expect(q.length).toBe(1);
    });
});

/**
 * Gate tests for AI01: AI framework (behaviour trees and blackboard).
 * - Blackboard stores, increments, snapshots, and clears shared AI state cleanly.
 * - Deterministic composites/decorators (Selector, Sequence, Inverter, Condition,
 *   Cooldown) run using simulation deltaTime with zero wall-clock calls.
 * - AIOpponent issues schema-valid, player-identical commands exclusively via
 *   CommandSystem.enqueue() and is deterministic across identical runs.
 */

import { COMMAND_TYPES, CommandSystem, validateCommand } from "../../../core/CommandSystem.js";
import {
    AIOpponent,
    Blackboard,
    ConditionNode,
    ContextSelector,
    ContextSequence,
    CooldownDecorator,
    InverterNode,
    NodeStatus,
    createSkirmishOpponentTree,
    runNode
} from "../index.js";

describe("Blackboard (AI01)", () => {
    test("stores, increments, snapshots deterministically, and clears", () => {
        const bb = new Blackboard({ b: 2, a: [1, 2] });
        expect(bb.get("b")).toBe(2);
        expect(bb.get("missing", 99)).toBe(99);
        expect(bb.has("a")).toBe(true);
        expect(bb.increment("score", 5)).toBe(5);
        expect(bb.increment("score", 3)).toBe(8);
        expect(bb.keys()).toEqual(["a", "b", "score"]);

        const snap = bb.snapshot();
        snap.a.push(3);
        expect(bb.get("a")).toEqual([1, 2]); // snapshot is isolated copy

        bb.delete("b");
        expect(bb.has("b")).toBe(false);
        bb.clear();
        expect(bb.keys()).toEqual([]);
    });
});

describe("Deterministic behaviour tree nodes (AI01)", () => {
    test("InverterNode and CooldownDecorator operate on simulation deltaTime", () => {
        const alwaysTrue = new ConditionNode(() => true);
        const inverted = new InverterNode(alwaysTrue);
        expect(runNode(inverted, 100, {})).toBe(NodeStatus.FAILURE);

        const cooled = new CooldownDecorator(alwaysTrue, 500);
        expect(runNode(cooled, 0, {})).toBe(NodeStatus.SUCCESS);
        expect(runNode(cooled, 200, {})).toBe(NodeStatus.FAILURE); // 300ms remaining
        expect(runNode(cooled, 300, {})).toBe(NodeStatus.SUCCESS); // cooldown elapsed
    });

    test("ContextSelector tries children in priority order; ContextSequence stops on failure", () => {
        const order = [];
        const tree = new ContextSelector("root", [
            new ContextSequence("first", [
                new ConditionNode(() => { order.push("c1"); return false; }),
                new ConditionNode(() => { order.push("c2"); return true; })
            ]),
            new ContextSequence("second", [
                new ConditionNode(() => { order.push("c3"); return true; }),
                new ConditionNode(() => { order.push("c4"); return true; })
            ])
        ]);
        expect(runNode(tree, 100, {})).toBe(NodeStatus.SUCCESS);
        expect(order).toEqual(["c1", "c3", "c4"]);
    });
});

describe("AIOpponent issuing player-identical commands (AI01 gate)", () => {
    test("defend, build, harvest, and attack branches emit valid CommandSystem commands", () => {
        const cs = new CommandSystem({ defaultPlayerId: "factionA" });
        const ai = new AIOpponent({
            playerId: "factionB",
            root: createSkirmishOpponentTree(),
            seed: 4242,
            decisionIntervalMs: 500
        });

        // 1. Defend base takes top priority
        ai.blackboard.set("baseThreat", { x: 200, y: 300 });
        ai.blackboard.set("idleCombatIds", [10, 11]);
        ai.blackboard.set("buildOrder", { itemId: "rifle", category: "unit", cost: 100 });
        let res = ai.update(500, { commandSystem: cs, tick: 1 });
        expect(res.status).toBe(NodeStatus.SUCCESS);
        expect(res.commands).toHaveLength(1);
        expect(res.commands[0].type).toBe(COMMAND_TYPES.ATTACK);
        expect(res.commands[0].playerId).toBe("factionB");
        expect(validateCommand(res.commands[0]).valid).toBe(true);

        // 2. Clear threat -> Build army
        ai.blackboard.set("baseThreat", null);
        // Decision interval gate: 200ms should not fire yet
        expect(ai.update(200, { commandSystem: cs, tick: 2 })).toBeNull();
        res = ai.update(300, { commandSystem: cs, tick: 3 });
        expect(res.commands[0].type).toBe(COMMAND_TYPES.BUILD);
        expect(res.commands[0].payload.itemId).toBe("rifle");
        expect(validateCommand(res.commands[0]).valid).toBe(true);

        // 3. Build order cleared -> Harvest resources
        ai.blackboard.set("idleHarvesterIds", [20]);
        ai.blackboard.set("resourceTarget", { x: 600, y: 400 });
        res = ai.update(500, { commandSystem: cs, tick: 4 });
        expect(res.commands[0].type).toBe(COMMAND_TYPES.HARVEST);
        expect(res.commands[0].payload.entityIds).toEqual([20]);
        expect(validateCommand(res.commands[0]).valid).toBe(true);

        // 4. Harvesters assigned -> Launch squad attack once threshold reached
        ai.blackboard.set("attackSquadIds", [31, 32, 33]);
        ai.blackboard.set("enemyTarget", { targetId: 99 });
        res = ai.update(500, { commandSystem: cs, tick: 5 });
        expect(res.commands[0].type).toBe(COMMAND_TYPES.ATTACK);
        expect(res.commands[0].payload.entityIds).toEqual([31, 32, 33]);
        expect(res.commands[0].payload.targetId).toBe(99);
        expect(validateCommand(res.commands[0]).valid).toBe(true);

        // All 4 commands live in the exact same CommandQueue used by human players
        expect(cs.queue.size()).toBe(4);
    });

    test("two identical AIOpponent runs emit the exact same canonical command JSON", () => {
        const runScenario = () => {
            const cs = new CommandSystem();
            const ai = new AIOpponent({ playerId: "factionB", seed: 1337, decisionIntervalMs: 250 });
            ai.blackboard.set("buildOrder", { itemId: "light-tank", category: "unit", cost: 600 });
            ai.blackboard.set("idleHarvesterIds", [5]);
            ai.blackboard.set("resourceTarget", { x: 400, y: 500 });
            ai.update(250, { commandSystem: cs, tick: 1 });
            ai.update(250, { commandSystem: cs, tick: 2 });
            return cs.queue.toJSON();
        };
        expect(runScenario()).toBe(runScenario());
    });
});

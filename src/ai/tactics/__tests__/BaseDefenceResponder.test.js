/**
 * Simulation gate tests for AI06: Base defence response.
 */

import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { AIOpponent, createBaseDefenceNode } from "../../behaviorTree/index.js";
import {
    BaseDefenceResponder,
    detectBaseThreats,
    selectDefenders
} from "../BaseDefenceResponder.js";

describe("BaseDefenceResponder (AI06)", () => {
    test("pulls units home when base is attacked, skips harvesters, and clears alert after hysteresis", () => {
        const commandSystem = new CommandSystem({ defaultPlayerId: "factionA" });
        const responder = new BaseDefenceResponder({
            threatRadius: 250,
            overmatchRatio: 1.5,
            holdAfterClearMs: 2000
        });
        const ai = new AIOpponent({
            playerId: "factionA",
            faction: "factionA",
            root: createBaseDefenceNode(responder),
            decisionIntervalMs: 100
        });

        const buildings = [
            { id: 1, type: "hq", x: 100, y: 100 },
            { id: 2, type: "refinery", x: 160, y: 100 }
        ];
        const friendlyUnits = [
            { id: 10, x: 120, y: 110, canAttack: false, strength: 0 }, // harvester -> never pulled
            { id: 11, x: 300, y: 120, canAttack: true, strength: 1.5 }, // closest defender
            { id: 12, x: 450, y: 140, canAttack: true, strength: 1.5 }, // second closest
            { id: 13, x: 900, y: 800, canAttack: true, strength: 2.0 } // far unit stays on offense
        ];

        // No enemy near base -> no alert, no command
        ai.blackboard.set("simTimeMs", 1000);
        ai.blackboard.set("friendlyBuildings", buildings);
        ai.blackboard.set("friendlyUnits", friendlyUnits);
        ai.blackboard.set("enemyUnits", [{ id: 99, x: 850, y: 800, strength: 1 }]);
        ai.update(100, { commandSystem, tick: 1 });
        expect(responder.alertActive).toBe(false);
        expect(commandSystem.queue.drainForTick(1)).toHaveLength(0);

        // Two raiders hit the HQ -> pulls units 11 and 12 home (never harvester 10, leaves far unit 13)
        ai.blackboard.set("simTimeMs", 2000);
        ai.blackboard.set("enemyUnits", [
            { id: 50, x: 140, y: 120, strength: 1.0 },
            { id: 51, x: 150, y: 130, strength: 1.0 }
        ]);
        ai.blackboard.set("damagingAttackerIds", new Set([50]));
        ai.update(100, { commandSystem, tick: 2 });
        expect(responder.alertActive).toBe(true);
        const cmds = commandSystem.queue.drainForTick(2);
        expect(cmds).toHaveLength(1);
        expect(cmds[0].type).toBe(COMMAND_TYPES.ATTACK);
        expect(cmds[0].payload.targetId).toBe(50);
        expect(cmds[0].payload.entityIds).toEqual([11, 12]);

        // Raiders defeated -> alert holds during hysteresis, clears afterwards
        ai.blackboard.set("simTimeMs", 3000);
        ai.blackboard.set("enemyUnits", []);
        ai.blackboard.set("damagingAttackerIds", null);
        ai.update(100, { commandSystem, tick: 3 });
        expect(responder.alertActive).toBe(true);

        ai.blackboard.set("simTimeMs", 5000);
        ai.update(100, { commandSystem, tick: 4 });
        expect(responder.alertActive).toBe(false);
    });

    test("detectBaseThreats prioritizes damaging attackers near high-value HQ", () => {
        const threats = detectBaseThreats({
            friendlyBuildings: [{ id: 1, type: "hq", x: 100, y: 100 }],
            enemyUnits: [
                { id: 20, x: 250, y: 100, strength: 1 },
                { id: 21, x: 130, y: 100, strength: 1 }
            ],
            damagingAttackerIds: [21]
        });
        expect(threats).toHaveLength(2);
        expect(threats[0].enemy.id).toBe(21);
        expect(selectDefenders({ friendlyUnits: [{ id: 1, x: 200, y: 100, strength: 2 }], threats })).toHaveLength(1);
    });
});

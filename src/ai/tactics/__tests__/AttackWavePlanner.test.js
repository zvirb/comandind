/**
 * Simulation gate tests for AI05: Attack waves, weak-point selection, and retreats.
 */

import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { AIOpponent, createAttackWaveNode } from "../../behaviorTree/index.js";
import {
    AttackWavePlanner,
    WAVE_STATES,
    selectWeakPointTarget
} from "../AttackWavePlanner.js";

describe("AttackWavePlanner (AI05)", () => {
    test("prefers undefended high-value refinery over fortified HQ", () => {
        const targets = [
            { id: 101, type: "hq", x: 900, y: 900, health: 1000, maxHealth: 1000 },
            { id: 102, type: "refinery", x: 600, y: 200, health: 900, maxHealth: 900 }
        ];
        const defenders = [
            { id: 201, x: 880, y: 860, strength: 1.5 },
            { id: 202, x: 920, y: 870, strength: 1.5 },
            { id: 203, x: 860, y: 920, strength: 1.5 }
        ];
        const picked = selectWeakPointTarget(targets, {
            enemyDefenders: defenders,
            rallyPoint: { x: 100, y: 100 }
        });
        expect(picked).not.toBeNull();
        expect(picked.target.id).toBe(102);
    });

    test("simulates full gather -> weak-point attack -> retreat -> regroup cycle via AI01", () => {
        const commandSystem = new CommandSystem({ defaultPlayerId: "factionA" });
        const planner = new AttackWavePlanner({
            minWaveSize: 4,
            retreatOddsRatio: 0.55,
            retreatLossRatio: 0.5,
            retreatArrivalDist: 50,
            regroupCooldownMs: 2000
        });
        const ai = new AIOpponent({
            playerId: "factionA",
            faction: "factionA",
            root: createAttackWaveNode(planner),
            decisionIntervalMs: 100
        });

        const rallyPoint = { x: 120, y: 120 };
        const enemyTargets = [
            { id: 10, type: "hq", x: 900, y: 900, health: 1000, maxHealth: 1000 },
            { id: 11, type: "refinery", x: 650, y: 260, health: 900, maxHealth: 900 }
        ];
        const hqDefenders = [
            { id: 50, x: 880, y: 870, strength: 2 },
            { id: 51, x: 910, y: 880, strength: 2 },
            { id: 52, x: 870, y: 910, strength: 2 }
        ];

        // 1. Gathering phase: only 2 units available -> holds, does not attack.
        ai.blackboard.set("simTimeMs", 1000);
        ai.blackboard.set("rallyPoint", rallyPoint);
        ai.blackboard.set("combatUnits", [
            { id: 1, x: 120, y: 120, strength: 1 },
            { id: 2, x: 130, y: 125, strength: 1 }
        ]);
        ai.blackboard.set("enemyTargets", enemyTargets);
        ai.blackboard.set("enemyDefenders", hqDefenders);
        ai.update(100, { commandSystem, tick: 1 });
        expect(planner.state).toBe(WAVE_STATES.GATHERING);
        expect(commandSystem.queue.drainForTick(1)).toHaveLength(0);

        // 2. Wave reaches minWaveSize=4 -> launches ATTACK on undefended refinery (id 11).
        ai.blackboard.set("simTimeMs", 2000);
        ai.blackboard.set("combatUnits", [
            { id: 1, x: 120, y: 120, strength: 1 },
            { id: 2, x: 130, y: 125, strength: 1 },
            { id: 3, x: 115, y: 130, strength: 1 },
            { id: 4, x: 125, y: 115, strength: 1 }
        ]);
        ai.update(100, { commandSystem, tick: 2 });
        expect(planner.state).toBe(WAVE_STATES.ATTACKING);
        const attackCmds = commandSystem.queue.drainForTick(2);
        expect(attackCmds).toHaveLength(1);
        expect(attackCmds[0].type).toBe(COMMAND_TYPES.ATTACK);
        expect(attackCmds[0].payload.targetId).toBe(11);
        expect(attackCmds[0].payload.entityIds).toEqual([1, 2, 3, 4]);

        // 3. Wave meets overwhelming enemy reinforcements & loses half its squad -> retreats.
        ai.blackboard.set("simTimeMs", 8000);
        ai.blackboard.set("combatUnits", [
            { id: 1, x: 620, y: 260, strength: 1 },
            { id: 2, x: 630, y: 270, strength: 1 }
        ]);
        ai.blackboard.set("enemyDefenders", [
            ...hqDefenders,
            { id: 60, x: 640, y: 250, strength: 3 },
            { id: 61, x: 650, y: 280, strength: 3 }
        ]);
        ai.update(100, { commandSystem, tick: 3 });
        expect(planner.state).toBe(WAVE_STATES.RETREATING);
        const retreatCmds = commandSystem.queue.drainForTick(3);
        expect(retreatCmds).toHaveLength(1);
        expect(retreatCmds[0].type).toBe(COMMAND_TYPES.MOVE);
        expect(retreatCmds[0].payload.x).toBe(rallyPoint.x);
        expect(retreatCmds[0].payload.y).toBe(rallyPoint.y);
        expect(retreatCmds[0].payload.entityIds).toEqual([1, 2]);

        // 4. Surviving units reach rally point -> returns to GATHERING.
        ai.blackboard.set("simTimeMs", 15000);
        ai.blackboard.set("combatUnits", [
            { id: 1, x: 125, y: 118, strength: 1 },
            { id: 2, x: 132, y: 122, strength: 1 }
        ]);
        ai.update(100, { commandSystem, tick: 4 });
        expect(planner.state).toBe(WAVE_STATES.GATHERING);
    });
});

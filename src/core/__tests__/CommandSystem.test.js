/**
 * Unit tests for E03: Serialisable command system for all player actions.
 * Verifies JSON round-trip for every command type, validation errors,
 * deterministic (tick, playerId, seq) ordering, queue persistence,
 * ECS execution per command type, and ownership enforcement.
 */

import {
    COMMAND_TYPES,
    CommandQueue,
    CommandSystem,
    compareCommands,
    createCommand,
    deserializeCommand,
    deserializeCommandBatch,
    executeCommand,
    serializeCommand,
    serializeCommandBatch,
    validateCommand
} from "../CommandSystem.js";
import { World } from "../../ecs/World.js";
import { Entity } from "../../ecs/Entity.js";
import {
    AIComponent,
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../ecs/Component.js";
import { createMatchState } from "../../game/matchState.js";

function createTestUnit(world, { faction = "factionA", x = 10, y = 20 } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y, 0));
    e.addComponent(new MovementComponent());
    e.addComponent(new CommandComponent());
    e.addComponent(new CombatComponent(15, 120, 1.0));
    e.addComponent(new HealthComponent(100));
    e.addComponent(new AIComponent("idle"));
    e.addComponent(new UnitComponent("main-tank", faction, 500));
    world.refreshEntity(e);
    return e;
}

function createTestBuilding(world, { faction = "factionA", cost = 1000, sellable = true } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(100, 100, 0));
    e.addComponent(new CommandComponent());
    e.addComponent(new HealthComponent(500));
    const b = new BuildingComponent("barracks", faction, cost);
    b.sellable = sellable;
    e.addComponent(b);
    world.refreshEntity(e);
    return e;
}

describe("CommandSystem JSON round-trip (E03 gate)", () => {
    const SAMPLE_COMMANDS = [
        [COMMAND_TYPES.MOVE, { entityIds: [3, 1, 1], x: 120.5, y: 240.25, queued: true, formation: "line" }],
        [COMMAND_TYPES.ATTACK, { entityIds: [2], targetId: 9, queued: false }],
        [COMMAND_TYPES.ATTACK, { entityIds: [2], x: 400, y: 300, queued: true }],
        [COMMAND_TYPES.STOP, { entityIds: [1, 2] }],
        [COMMAND_TYPES.GUARD, { entityIds: [4], x: 50, y: 60 }],
        [COMMAND_TYPES.PATROL, { entityIds: [5], x: 200, y: 150, queued: false }],
        [COMMAND_TYPES.STANCE, { entityIds: [1], stance: "hold" }],
        [COMMAND_TYPES.BUILD, { itemId: "main-tank", category: "unit", count: 2, buildingId: 10, cost: 800 }],
        [COMMAND_TYPES.CANCEL_BUILD, { itemId: "main-tank", count: 1, buildingId: 10 }],
        [COMMAND_TYPES.PLACE_BUILDING, { buildingType: "barracks", x: 192, y: 288, tileX: 4, tileY: 6, buildingId: 12, cost: 600 }],
        [COMMAND_TYPES.SELL, { entityId: 10 }],
        [COMMAND_TYPES.REPAIR, { entityId: 10, enabled: true }],
        [COMMAND_TYPES.SET_RALLY, { entityIds: [10], x: 300, y: 320 }],
        [COMMAND_TYPES.HARVEST, { entityIds: [7], targetId: 25 }],
        [COMMAND_TYPES.DEPLOY, { entityIds: [8], deployed: true }],
        [COMMAND_TYPES.SUPERWEAPON, { weaponId: "ion-strike", x: 960, y: 480 }]
    ];

    test("every command type round-trips identically through JSON", () => {
        for (const [idx, [type, payload]] of SAMPLE_COMMANDS.entries()) {
            const cmd = createCommand(type, payload, {
                tick: 10 + idx,
                playerId: "factionA",
                seq: idx
            });
            const json = serializeCommand(cmd);
            const restored = deserializeCommand(json);
            expect(restored).toEqual(cmd);
            expect(serializeCommand(restored)).toBe(json);
        }
    });

    test("normalizes entityIds (sorted, deduplicated) and produces canonical JSON", () => {
        const a = createCommand(COMMAND_TYPES.MOVE, { entityIds: [5, 2, 5, 1], x: 10, y: 20 }, { tick: 3, playerId: "factionA", seq: 0 });
        const b = createCommand(COMMAND_TYPES.MOVE, { y: 20, x: 10, entityIds: [1, 2, 5] }, { tick: 3, playerId: "factionA", seq: 0 });
        expect(a.payload.entityIds).toEqual([1, 2, 5]);
        expect(serializeCommand(a)).toBe(serializeCommand(b));
    });

    test("batch round-trip preserves deterministic (tick, playerId, seq) ordering", () => {
        const commands = [
            createCommand(COMMAND_TYPES.STOP, { entityIds: [1] }, { tick: 5, playerId: "factionB", seq: 0 }),
            createCommand(COMMAND_TYPES.STOP, { entityIds: [2] }, { tick: 5, playerId: "factionA", seq: 1 }),
            createCommand(COMMAND_TYPES.STOP, { entityIds: [3] }, { tick: 5, playerId: "factionA", seq: 0 }),
            createCommand(COMMAND_TYPES.STOP, { entityIds: [4] }, { tick: 2, playerId: "factionC", seq: 0 })
        ];

        const json = serializeCommandBatch(commands);
        const restored = deserializeCommandBatch(json);
        expect(restored.map((c) => c.payload.entityIds[0])).toEqual([4, 3, 2, 1]);
        expect(serializeCommandBatch(restored)).toBe(json);

        const sorted = [...commands].sort(compareCommands);
        expect(restored).toEqual(sorted);
    });

    test("rejects unknown types, non-finite coordinates, negative ticks, and missing fields", () => {
        expect(validateCommand({ type: "select", tick: 0, playerId: "factionA", seq: 0, payload: {} }).valid).toBe(false);
        expect(() => createCommand(COMMAND_TYPES.MOVE, { entityIds: [1], x: NaN, y: 10 }, { tick: 1, playerId: "factionA", seq: 0 })).toThrow();
        expect(() => createCommand(COMMAND_TYPES.MOVE, { entityIds: [], x: 10, y: 10 }, { tick: 1, playerId: "factionA", seq: 0 })).toThrow();
        expect(() => createCommand(COMMAND_TYPES.STOP, { entityIds: [1] }, { tick: -1, playerId: "factionA", seq: 0 })).toThrow();
        expect(() => createCommand(COMMAND_TYPES.STANCE, { entityIds: [1], stance: "reckless" }, { tick: 1, playerId: "factionA", seq: 0 })).toThrow();
        expect(() => createCommand(COMMAND_TYPES.SELL, { entityId: 0 }, { tick: 1, playerId: "factionA", seq: 0 })).toThrow();
        expect(() => createCommand(COMMAND_TYPES.BUILD, { itemId: "tank", category: "invalid" }, { tick: 1, playerId: "factionA", seq: 0 })).toThrow();
        expect(() => deserializeCommand("{\"type\":\"move\",\"tick\":0,\"playerId\":\"a\",\"seq\":0,\"payload\":{}}")).toThrow();
    });
});

describe("CommandQueue tick scheduling & persistence (E03)", () => {
    test("drains only due commands in deterministic order and persists through JSON", () => {
        const queue = new CommandQueue();
        queue.enqueue(COMMAND_TYPES.STOP, { entityIds: [1] }, { tick: 10, playerId: "factionB" });
        queue.enqueue(COMMAND_TYPES.MOVE, { entityIds: [2], x: 50, y: 60 }, { tick: 5, playerId: "factionA" });
        queue.enqueue(COMMAND_TYPES.STOP, { entityIds: [3] }, { tick: 5, playerId: "factionA" });
        queue.enqueue(COMMAND_TYPES.STOP, { entityIds: [4] }, { tick: 5, playerId: "factionB" });

        const snapshot = queue.toJSON();
        const restored = CommandQueue.fromJSON(snapshot);
        expect(restored.hash()).toBe(queue.hash());
        expect(restored.size()).toBe(4);

        const tick4 = restored.drainForTick(4);
        expect(tick4).toHaveLength(0);

        const tick5 = restored.drainForTick(5);
        expect(tick5.map((c) => `${c.playerId}:${c.seq}:${c.type}`)).toEqual([
            "factionA:0:move",
            "factionA:1:stop",
            "factionB:0:stop"
        ]);
        expect(restored.size()).toBe(1);

        const tick10 = restored.drainForTick(10);
        expect(tick10).toHaveLength(1);
        expect(tick10[0].tick).toBe(10);
        expect(restored.size()).toBe(0);
    });
});

describe("executeCommand per command type (E03 gate)", () => {
    let world;
    let match;
    let unitA;
    let enemyB;
    let buildingA;
    let events;

    beforeEach(() => {
        Entity.nextId = 1;
        world = new World();
        match = createMatchState({ startingCredits: 2000 });
        unitA = createTestUnit(world, { faction: "factionA", x: 10, y: 10 });
        enemyB = createTestUnit(world, { faction: "factionB", x: 200, y: 200 });
        buildingA = createTestBuilding(world, { faction: "factionA", cost: 1000 });
        events = [];
    });

    const ctx = (extra = {}) => ({
        world,
        match,
        onEvent: (e) => events.push(e),
        ...extra
    });

    test("MOVE sets movement target and command queue entry", () => {
        const cmd = createCommand(COMMAND_TYPES.MOVE, { entityIds: [unitA.id], x: 300, y: 400 }, { tick: 1, playerId: "factionA", seq: 0 });
        const res = executeCommand(cmd, ctx());
        expect(res.ok).toBe(true);
        expect(res.affectedIds).toEqual([unitA.id]);
        expect(unitA.getComponent(MovementComponent).targetX).toBe(300);
        expect(unitA.getComponent(MovementComponent).targetY).toBe(400);
        expect(unitA.getComponent(CommandComponent).currentCommand).toBe("move");
    });

    test("ATTACK targets an enemy entity or attack-moves ground coordinates", () => {
        const targetCmd = createCommand(COMMAND_TYPES.ATTACK, { entityIds: [unitA.id], targetId: enemyB.id }, { tick: 1, playerId: "factionA", seq: 0 });
        expect(executeCommand(targetCmd, ctx()).ok).toBe(true);
        expect(unitA.getComponent(CombatComponent).target).toBe(enemyB);
        expect(unitA.getComponent(AIComponent).behaviorType).toBe("attack");

        const groundCmd = createCommand(COMMAND_TYPES.ATTACK, { entityIds: [unitA.id], x: 500, y: 600 }, { tick: 2, playerId: "factionA", seq: 0 });
        expect(executeCommand(groundCmd, ctx()).ok).toBe(true);
        expect(unitA.getComponent(MovementComponent).targetX).toBe(500);
    });

    test("STOP halts movement, clears target, and resets AI to idle", () => {
        unitA.getComponent(MovementComponent).setTarget(99, 99);
        unitA.getComponent(CombatComponent).target = enemyB;
        unitA.getComponent(AIComponent).behaviorType = "attack";

        const cmd = createCommand(COMMAND_TYPES.STOP, { entityIds: [unitA.id] }, { tick: 1, playerId: "factionA", seq: 0 });
        expect(executeCommand(cmd, ctx()).ok).toBe(true);
        expect(unitA.getComponent(MovementComponent).isMoving).toBe(false);
        expect(unitA.getComponent(CombatComponent).target).toBeNull();
        expect(unitA.getComponent(CommandComponent).currentCommand).toBeNull();
        expect(unitA.getComponent(AIComponent).behaviorType).toBe("idle");
    });

    test("GUARD, PATROL, and STANCE update AI/movement/stance cleanly", () => {
        const guardCmd = createCommand(COMMAND_TYPES.GUARD, { entityIds: [unitA.id], x: 80, y: 90 }, { tick: 1, playerId: "factionA", seq: 0 });
        expect(executeCommand(guardCmd, ctx()).ok).toBe(true);
        expect(unitA.getComponent(AIComponent).behaviorType).toBe("guard");
        expect(unitA.getComponent(AIComponent).spawnX).toBe(80);

        const patrolCmd = createCommand(COMMAND_TYPES.PATROL, { entityIds: [unitA.id], x: 180, y: 190 }, { tick: 2, playerId: "factionA", seq: 0 });
        expect(executeCommand(patrolCmd, ctx()).ok).toBe(true);
        expect(unitA.getComponent(AIComponent).behaviorType).toBe("patrol");
        expect(unitA.getComponent(MovementComponent).targetX).toBe(180);

        const stanceCmd = createCommand(COMMAND_TYPES.STANCE, { entityIds: [unitA.id], stance: "hold" }, { tick: 3, playerId: "factionA", seq: 0 });
        expect(executeCommand(stanceCmd, ctx()).ok).toBe(true);
        expect(unitA.getComponent(CommandComponent).stance).toBe("hold");

        const returnFireCmd = createCommand(COMMAND_TYPES.STANCE, { entityIds: [unitA.id], stance: "return_fire" }, { tick: 4, playerId: "factionA", seq: 0 });
        expect(executeCommand(returnFireCmd, ctx()).ok).toBe(true);
        expect(unitA.getComponent(CommandComponent).stance).toBe("return_fire");

        const spacedCmd = createCommand(COMMAND_TYPES.STANCE, { entityIds: [unitA.id], stance: "return fire" }, { tick: 5, playerId: "factionA", seq: 0 });
        expect(executeCommand(spacedCmd, ctx()).ok).toBe(true);
        expect(spacedCmd.payload.stance).toBe("return_fire");
        expect(unitA.getComponent(CommandComponent).stance).toBe("return_fire");
    });

    test("BUILD deducts credits and emits event; rejects when insufficient credits", () => {
        const okCmd = createCommand(COMMAND_TYPES.BUILD, { itemId: "main-tank", category: "unit", count: 2, buildingId: buildingA.id, cost: 500 }, { tick: 1, playerId: "factionA", seq: 0 });
        expect(executeCommand(okCmd, ctx()).ok).toBe(true);
        expect(match.credits.factionA).toBe(1000);
        expect(events[0].type).toBe(COMMAND_TYPES.BUILD);

        const tooExpensive = createCommand(COMMAND_TYPES.BUILD, { itemId: "heavy-tank", category: "unit", count: 1, cost: 5000 }, { tick: 2, playerId: "factionA", seq: 0 });
        const failRes = executeCommand(tooExpensive, ctx());
        expect(failRes.ok).toBe(false);
        expect(failRes.reason).toBe("insufficient_credits");
        expect(match.credits.factionA).toBe(1000);
    });

    test("CANCEL_BUILD, PLACE_BUILDING, and SUPERWEAPON emit structured events", () => {
        const cancelCmd = createCommand(COMMAND_TYPES.CANCEL_BUILD, { itemId: "main-tank", buildingId: buildingA.id }, { tick: 1, playerId: "factionA", seq: 0 });
        const placeCmd = createCommand(COMMAND_TYPES.PLACE_BUILDING, { buildingType: "power", x: 96, y: 144, tileX: 2, tileY: 3, cost: 300 }, { tick: 2, playerId: "factionA", seq: 0 });
        const swCmd = createCommand(COMMAND_TYPES.SUPERWEAPON, { weaponId: "ion-strike", x: 400, y: 500 }, { tick: 3, playerId: "factionA", seq: 0 });

        expect(executeCommand(cancelCmd, ctx()).ok).toBe(true);
        expect(executeCommand(placeCmd, ctx()).ok).toBe(true);
        expect(executeCommand(swCmd, ctx()).ok).toBe(true);
        expect(events.map((e) => e.type)).toEqual([
            COMMAND_TYPES.CANCEL_BUILD,
            COMMAND_TYPES.PLACE_BUILDING,
            COMMAND_TYPES.SUPERWEAPON
        ]);
    });

    test("SELL deactivates sellable building and refunds credits", () => {
        const cmd = createCommand(COMMAND_TYPES.SELL, { entityId: buildingA.id }, { tick: 1, playerId: "factionA", seq: 0 });
        const res = executeCommand(cmd, ctx({ sellRefundRate: 0.5 }));
        expect(res.ok).toBe(true);
        expect(res.details.refund).toBe(500);
        expect(buildingA.active).toBe(false);
        expect(match.credits.factionA).toBe(2500);
    });

    test("SELL leaves the building to the match when it has its own way of selling", () => {
        const cmd = createCommand(COMMAND_TYPES.SELL, { entityId: buildingA.id }, { tick: 1, playerId: "factionA", seq: 0 });
        const sellBuilding = jest.fn(() => true);
        expect(executeCommand(cmd, ctx({ sellBuilding })).ok).toBe(true);
        expect(sellBuilding).toHaveBeenCalledWith(buildingA);
        expect(buildingA.active).toBe(true);
        expect(match.credits.factionA).toBe(2000);
        expect(executeCommand(cmd, ctx({ sellBuilding: () => false }))).toMatchObject({ ok: false, reason: "not_sellable" });
    });

    test("REPAIR toggles repairing flag on building", () => {
        const onCmd = createCommand(COMMAND_TYPES.REPAIR, { entityId: buildingA.id, enabled: true }, { tick: 1, playerId: "factionA", seq: 0 });
        expect(executeCommand(onCmd, ctx()).ok).toBe(true);
        expect(buildingA.getComponent(BuildingComponent).repairing).toBe(true);

        const offCmd = createCommand(COMMAND_TYPES.REPAIR, { entityId: buildingA.id, enabled: false }, { tick: 2, playerId: "factionA", seq: 0 });
        expect(executeCommand(offCmd, ctx()).ok).toBe(true);
        expect(buildingA.getComponent(BuildingComponent).repairing).toBe(false);
    });

    test("SET_RALLY, HARVEST, and DEPLOY update building/unit state", () => {
        const rallyCmd = createCommand(COMMAND_TYPES.SET_RALLY, { entityIds: [buildingA.id], x: 250, y: 260 }, { tick: 1, playerId: "factionA", seq: 0 });
        expect(executeCommand(rallyCmd, ctx()).ok).toBe(true);
        expect(buildingA.getComponent(CommandComponent).rallyPoint).toEqual({ x: 250, y: 260 });

        const harvestCmd = createCommand(COMMAND_TYPES.HARVEST, { entityIds: [unitA.id], x: 77, y: 88 }, { tick: 2, playerId: "factionA", seq: 0 });
        expect(executeCommand(harvestCmd, ctx()).ok).toBe(true);
        expect(unitA.getComponent(AIComponent).behaviorType).toBe("harvest");
        expect(unitA.getComponent(MovementComponent).targetX).toBe(77);

        const deployCmd = createCommand(COMMAND_TYPES.DEPLOY, { entityIds: [unitA.id], deployed: true }, { tick: 3, playerId: "factionA", seq: 0 });
        expect(executeCommand(deployCmd, ctx()).ok).toBe(true);
        expect(unitA.deployed).toBe(true);
    });

    test("enforces faction ownership when enforceOwnership is enabled", () => {
        const hijack = createCommand(COMMAND_TYPES.SELL, { entityId: buildingA.id }, { tick: 1, playerId: "factionB", seq: 0 });
        const denied = executeCommand(hijack, ctx({ enforceOwnership: true }));
        expect(denied.ok).toBe(false);
        expect(denied.reason).toBe("not_owner");
        expect(buildingA.active).toBe(true);

        const moveEnemy = createCommand(COMMAND_TYPES.MOVE, { entityIds: [enemyB.id], x: 1, y: 1 }, { tick: 1, playerId: "factionA", seq: 0 });
        const deniedMove = executeCommand(moveEnemy, ctx({ enforceOwnership: true }));
        expect(deniedMove.ok).toBe(false);
        expect(enemyB.getComponent(MovementComponent).isMoving).toBe(false);
    });

    test("CommandSystem processes scheduled ticks and records replay history", () => {
        const system = new CommandSystem({ defaultPlayerId: "factionA", enforceOwnership: true, recordHistory: true });
        system.enqueue(COMMAND_TYPES.MOVE, { entityIds: [unitA.id], x: 120, y: 140 }, { tick: 2 });
        system.enqueue(COMMAND_TYPES.STOP, { entityIds: [unitA.id] }, { tick: 4 });

        expect(system.processTick(1, ctx())).toHaveLength(0);
        expect(unitA.getComponent(MovementComponent).isMoving).toBe(false);

        const tick2 = system.processTick(2, ctx());
        expect(tick2).toHaveLength(1);
        expect(tick2[0].ok).toBe(true);
        expect(unitA.getComponent(MovementComponent).isMoving).toBe(true);

        expect(system.processTick(3, ctx())).toHaveLength(0);
        const tick4 = system.processTick(4, ctx());
        expect(tick4).toHaveLength(1);
        expect(unitA.getComponent(MovementComponent).isMoving).toBe(false);
        expect(system.history).toHaveLength(2);
    });
});

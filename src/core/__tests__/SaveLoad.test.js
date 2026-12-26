/**
 * Gate tests for E06: Save and load a match.
 * - Save at tick N, load into a fresh World + CommandSystem, continue to tick 2N:
 *   must produce the EXACT same simulation state hash at every subsequent tick
 *   as an uninterrupted run.
 * - Preserves fixed-point coordinates, CombatComponent entity refs, queued
 *   commands, matchState 8-resource pools & pollution, Entity.nextId, and TileMap.
 */

import { SAVE_FORMAT_VERSION, deserializeMatch, serializeMatch } from "../SaveLoad.js";
import { COMMAND_TYPES, CommandSystem } from "../CommandSystem.js";
import { DEFAULT_SIM_TICK_HZ } from "../GameLoop.js";
import { createSeededRng, hashSimState } from "../fixedPoint.js";
import { World } from "../../ecs/World.js";
import { Entity } from "../../ecs/Entity.js";
import {
    AIComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../../ecs/Component.js";
import { AISystem, CombatSystem, MovementSystem, UnitMovementSystem } from "../../ecs/System.js";
import { burnFactionDiesel, createMatchState } from "../../game/matchState.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";

function createSimWorld() {
    const world = new World();
    world.addSystem(new MovementSystem(world));
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(new CombatSystem(world));
    world.addSystem(new AISystem(world));
    return world;
}

function setupInitialMatch(seed) {
    Entity.nextId = 1;
    const world = createSimWorld();
    const match = createMatchState({
        startingCredits: 3000,
        startingResources: { food: 20, concrete: 20, steel: 20, diesel: 12, copper: 8, crystal: 6, "dirty-energy": 10, "clean-energy": 4 }
    });
    const commandSystem = new CommandSystem({ defaultPlayerId: "factionA" });
    const tileMap = new TileMap({ width: 16, height: 12, biome: "desert" });
    tileMap.setTerrain(5, 5, TERRAIN.CRYSTAL);

    const rng = createSeededRng(seed);
    const units = [];
    for (let i = 0; i < 6; i++) {
        const e = world.createEntity();
        const faction = i < 3 ? "factionA" : "factionB";
        e.addComponent(new TransformComponent(50 + Math.floor(rng() * 120), 50 + Math.floor(rng() * 120), 0));
        e.addComponent(new VelocityComponent(0, 0, 120));
        const m = new MovementComponent();
        m.speed = 65;
        e.addComponent(m);
        e.addComponent(new HealthComponent(120));
        e.addComponent(new CombatComponent(12, 95, 1.0));
        e.addComponent(new CommandComponent());
        e.addComponent(new AIComponent(i % 2 === 0 ? "guard" : "idle"));
        e.addComponent(new UnitComponent("main-tank", faction, 500));
        world.refreshEntity(e);
        units.push(e);
    }

    // Schedule commands both before AND after the save tick (N = 20)
    commandSystem.enqueue(COMMAND_TYPES.MOVE, { entityIds: [units[0].id], x: 240, y: 180 }, { tick: 2, playerId: "factionA" });
    commandSystem.enqueue(COMMAND_TYPES.ATTACK, { entityIds: [units[1].id], targetId: units[4].id }, { tick: 5, playerId: "factionA" });
    commandSystem.enqueue(COMMAND_TYPES.MOVE, { entityIds: [units[2].id], x: 90, y: 260 }, { tick: 25, playerId: "factionA" });
    commandSystem.enqueue(COMMAND_TYPES.STOP, { entityIds: [units[0].id] }, { tick: 32, playerId: "factionA" });

    return { world, match, commandSystem, tileMap };
}

function stepNTicks(state, startTick, endTick) {
    const dt = 1 / DEFAULT_SIM_TICK_HZ;
    const hashes = [];
    for (let t = startTick; t <= endTick; t++) {
        state.commandSystem.processTick(state.world.tick + 1, {
            world: state.world,
            match: state.match
        });
        state.world.stepFixedTick(dt);
        if (t === 12) {
            burnFactionDiesel(state.match, "factionA");
        }
        hashes.push(hashSimState(state.world));
    }
    return hashes;
}

describe("Save and load a match (E06 gate)", () => {
    test("save at tick 20, load into fresh world, continue to tick 40 matches uninterrupted hash identically", () => {
        const seed = 7777;

        // Run A: uninterrupted ticks 1..40
        const runA = setupInitialMatch(seed);
        stepNTicks(runA, 1, 20);
        const hashesAfter20A = stepNTicks(runA, 21, 40);
        const finalHashA = hashSimState(runA.world);

        // Run B: run 1..20, save to JSON, restore into brand-new World/CommandSystem, run 21..40
        const runB = setupInitialMatch(seed);
        stepNTicks(runB, 1, 20);
        const savedJson = serializeMatch({
            world: runB.world,
            match: runB.match,
            commandSystem: runB.commandSystem,
            seed,
            tileMap: runB.tileMap,
            meta: { mode: "skirmish" }
        });

        const parsed = JSON.parse(savedJson);
        expect(parsed.version).toBe(SAVE_FORMAT_VERSION);
        expect(parsed.world.tick).toBe(20);
        expect(parsed.commandQueue.length).toBe(2); // ticks 25 and 32 still queued

        const freshWorld = createSimWorld();
        const freshCmds = new CommandSystem({ defaultPlayerId: "factionA" });
        const restored = deserializeMatch(savedJson, { world: freshWorld, commandSystem: freshCmds });
        expect(restored.seed).toBe(seed);
        expect(restored.tileMap.hash()).toBe(runB.tileMap.hash());
        expect(restored.meta).toEqual({ mode: "skirmish" });

        // Entity reference (CombatComponent.target) resolved back to live restored Entity
        const unit1 = freshWorld.getEntityById(2);
        const target = unit1.getComponent(CombatComponent).target;
        expect(target).not.toBeNull();
        expect(target.world).toBe(freshWorld);

        const hashesAfter20B = stepNTicks(
            { world: freshWorld, match: restored.match, commandSystem: freshCmds },
            21,
            40
        );
        const finalHashB = hashSimState(freshWorld);

        expect(hashesAfter20B).toEqual(hashesAfter20A);
        expect(finalHashB).toBe(finalHashA);
        expect(restored.match).toEqual(runA.match);

        // New entities created after load do not collide with restored IDs
        const extra = freshWorld.createEntity();
        expect(extra.id).toBeGreaterThan(6);
    });

    test("rejects unsupported save format version and malformed payloads", () => {
        const world = new World();
        expect(() => deserializeMatch(JSON.stringify({ version: 999, world: { entities: [] } }), { world })).toThrow("Unsupported save format version");
        expect(() => deserializeMatch(JSON.stringify({ version: SAVE_FORMAT_VERSION }), { world })).toThrow("Invalid save data");
        expect(() => deserializeMatch(123, { world })).toThrow("expects a JSON string");
    });
});

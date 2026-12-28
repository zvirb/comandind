/**
 * Gate tests for E07: Replay recording and playback.
 * - Record seed + command log + hash checkpoints from a live match.
 * - Replay at 0.5x, 1x, 4x, and variable speed with pause/resume.
 * - Every replay must end with the EXACT same simulation hash as the live match.
 */

import {
    REPLAY_FORMAT_VERSION,
    REPLAY_SPEEDS,
    ReplayPlayer,
    ReplayRecorder,
    parseReplay
} from "../ReplaySystem.js";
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
import { createMatchState } from "../../game/matchState.js";

function setupMatchWorld(seed) {
    Entity.nextId = 1;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(new CombatSystem(world));
    world.addSystem(new AISystem(world));

    const match = createMatchState({ startingCredits: 2500 });
    const rng = createSeededRng(seed);
    const units = [];
    for (let i = 0; i < 6; i++) {
        const e = world.createEntity();
        e.addComponent(new TransformComponent(60 + Math.floor(rng() * 140), 60 + Math.floor(rng() * 140), 0));
        e.addComponent(new VelocityComponent(0, 0, 120));
        const m = new MovementComponent();
        m.speed = 60 + Math.floor(rng() * 20);
        e.addComponent(m);
        e.addComponent(new HealthComponent(100));
        e.addComponent(new CombatComponent(10, 90, 1.0));
        e.addComponent(new CommandComponent());
        e.addComponent(new AIComponent(i % 2 === 0 ? "guard" : "idle"));
        e.addComponent(new UnitComponent("main-tank", i < 3 ? "factionA" : "factionB", 500));
        world.refreshEntity(e);
        units.push(e);
    }
    return { world, match, units };
}

function recordLiveMatch(seed, totalTicks = 40) {
    const { world, match, units } = setupMatchWorld(seed);
    const cmdSystem = new CommandSystem({ defaultPlayerId: "factionA", recordHistory: true });
    const recorder = new ReplayRecorder({
        seed,
        tickHz: DEFAULT_SIM_TICK_HZ,
        biome: "desert",
        playerCount: 2,
        meta: { mode: "skirmish" }
    });

    cmdSystem.enqueue(COMMAND_TYPES.MOVE, { entityIds: [units[0].id], x: 260, y: 120 }, { tick: 1, playerId: "factionA" });
    cmdSystem.enqueue(COMMAND_TYPES.ATTACK, { entityIds: [units[1].id], targetId: units[4].id }, { tick: 6, playerId: "factionA" });
    cmdSystem.enqueue(COMMAND_TYPES.PATROL, { entityIds: [units[2].id], x: 200, y: 240 }, { tick: 14, playerId: "factionA" });
    cmdSystem.enqueue(COMMAND_TYPES.STANCE, { entityIds: [units[0].id], stance: "hold" }, { tick: 22, playerId: "factionA" });
    cmdSystem.enqueue(COMMAND_TYPES.STOP, { entityIds: [units[0].id] }, { tick: 30, playerId: "factionA" });

    const dt = 1 / DEFAULT_SIM_TICK_HZ;
    for (let t = 1; t <= totalTicks; t++) {
        cmdSystem.processTick(world.tick + 1, { world, match });
        world.stepFixedTick(dt);
        if (t % 10 === 0) {
            recorder.recordCheckpoint(t, hashSimState(world));
        }
    }

    recorder.recordCommands(cmdSystem.history);
    const finalHash = hashSimState(world);
    recorder.finish({ finalTick: totalTicks, finalHash });
    return { json: recorder.toJSON(), finalHash, totalTicks };
}

describe("Replay recording and playback (E07 gate)", () => {
    const SEED = 20261226;

    test("JSON replay ends with identical hash as live match across 0.5x, 1x, 4x, and pause/resume speeds", () => {
        const live = recordLiveMatch(SEED, 40);
        const parsed = parseReplay(live.json);
        expect(parsed.version).toBe(REPLAY_FORMAT_VERSION);
        expect(parsed.seed).toBe(SEED);
        expect(parsed.commands).toHaveLength(5);
        expect(parsed.checkpoints).toHaveLength(4);
        expect(REPLAY_SPEEDS).toContain(0.5);
        expect(REPLAY_SPEEDS).toContain(8);

        for (const speed of [0.5, 1, 4]) {
            const { world, match } = setupMatchWorld(SEED);
            const player = new ReplayPlayer(live.json, { speed });
            while (!player.finished) {
                player.stepFrame({ world, match });
            }
            expect(player.currentTick).toBe(live.totalTicks);
            expect(player.getProgress()).toBe(1);
            expect(player.desyncs).toEqual([]);
            expect(hashSimState(world)).toBe(live.finalHash);
        }

        // Variable speed + pause/resume mid-match
        const { world, match } = setupMatchWorld(SEED);
        const player = new ReplayPlayer(live.json, { speed: 2 });
        player.stepFrame({ world, match }); // 2 ticks
        player.pause();
        expect(player.isPaused()).toBe(true);
        expect(player.stepFrame({ world, match })).toBe(0);
        expect(player.currentTick).toBe(2);
        player.resume();
        player.setSpeed(8);
        const result = player.runToEnd({ world, match });
        expect(result.matchesExpected).toBe(true);
        expect(result.finalHash).toBe(live.finalHash);
        expect(result.desyncs).toEqual([]);
    });

    test("detects checkpoint desync and rejects unsupported replay versions", () => {
        const live = recordLiveMatch(SEED, 20);
        const tampered = JSON.parse(live.json);
        tampered.checkpoints[0].hash = "deadbeef";
        const { world, match } = setupMatchWorld(SEED);
        const player = new ReplayPlayer(tampered, { verifyChecksum: false });
        const result = player.runToEnd({ world, match });
        expect(result.desyncs.length).toBeGreaterThanOrEqual(1);
        expect(result.desyncs[0].expected).toBe("deadbeef");

        expect(() => parseReplay({ version: 99, seed: 1, commands: [] })).toThrow("Unsupported replay format version");
        expect(() => parseReplay({ version: REPLAY_FORMAT_VERSION, seed: "bad", commands: [] })).toThrow("missing numeric seed");
    });

    test("clamps speed settings within [0, 8]", () => {
        const live = recordLiveMatch(SEED, 10);
        const player = new ReplayPlayer(live.json);
        expect(player.setSpeed(-3)).toBe(0);
        expect(player.setSpeed(99)).toBe(8);
        expect(player.togglePause()).toBe(true);
        expect(player.togglePause()).toBe(false);
    });
});

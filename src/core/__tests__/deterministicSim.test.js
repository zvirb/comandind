/**
 * Unit tests for E01: Fixed-tick deterministic simulation loop, integer
 * fixed-point positions/math, render interpolation, and identical state hashes
 * across 3 independent runs with different frame-timing jitter.
 */

import { GameLoop, DEFAULT_SIM_TICK_HZ } from "../GameLoop.js";
import {
    FP_SCALE,
    createSeededRng,
    fpDiv,
    fpDistance,
    fpMul,
    fpStepTowards,
    fromFixed,
    hashSimState,
    isqrt,
    toFixed
} from "../fixedPoint.js";
import { World } from "../../ecs/World.js";
import { Entity } from "../../ecs/Entity.js";
import {
    TransformComponent,
    VelocityComponent,
    MovementComponent,
    HealthComponent,
    CombatComponent,
    AIComponent,
    UnitComponent
} from "../../ecs/Component.js";
import { MovementSystem, UnitMovementSystem, CombatSystem, AISystem } from "../../ecs/System.js";

function runDeterministicScenario({ seed, commands, frameScheduleMs }) {
    // Reset entity id sequence so each run starts identically.
    Entity.nextId = 1;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(new CombatSystem(world));
    world.addSystem(new AISystem(world));

    const rng = createSeededRng(seed);
    const units = [];
    for (let i = 0; i < 6; i++) {
        const e = world.createEntity();
        const x = Math.floor(rng() * 400);
        const y = Math.floor(rng() * 400);
        e.addComponent(new TransformComponent(x, y, 0));
        e.addComponent(new VelocityComponent(0, 0, 120));
        const move = new MovementComponent();
        move.speed = 60 + Math.floor(rng() * 40);
        e.addComponent(move);
        e.addComponent(new HealthComponent(100));
        e.addComponent(new CombatComponent(10, 90, 1.0));
        e.addComponent(new UnitComponent("main-tank", i < 3 ? "factionA" : "factionB"));
        e.addComponent(new AIComponent(i % 2 === 0 ? "guard" : "idle"));
        world.refreshEntity(e);
        units.push(e);
    }

    const commandMap = new Map();
    for (const cmd of commands) {
        if (!commandMap.has(cmd.tick)) commandMap.set(cmd.tick, []);
        commandMap.get(cmd.tick).push(cmd);
    }

    const tickHashes = [];
    const interpolations = [];

    const loop = new GameLoop(
        (dtSeconds) => {
            const tick = world.tick + 1;
            const due = commandMap.get(tick) || [];
            for (const cmd of due) {
                const target = units[cmd.unitIndex];
                if (!target || !target.active) continue;
                const move = target.getComponent(MovementComponent);
                if (cmd.type === "move") {
                    move.setTarget(cmd.x, cmd.y);
                } else if (cmd.type === "stop") {
                    move.stop();
                }
            }
            world.stepFixedTick(dtSeconds);
            tickHashes.push(hashSimState(world));
        },
        (alpha) => {
            interpolations.push(alpha);
        },
        DEFAULT_SIM_TICK_HZ
    );

    // Drive GameLoop manually with arbitrary wall-clock frame jitter
    loop.isRunning = true;
    loop.lastTime = 0;
    loop.lastFPSUpdate = 0;
    const origRaf = global.requestAnimationFrame;
    global.requestAnimationFrame = () => 1;
    try {
        let now = 0;
        for (const dtMs of frameScheduleMs) {
            now += dtMs;
            loop.loop(now);
        }
    } finally {
        global.requestAnimationFrame = origRaf;
    }

    return {
        finalHash: hashSimState(world),
        tickCount: world.tick,
        simTimeMs: world.simTimeMs,
        tickHashes,
        interpolations,
        units
    };
}

describe("fixedPoint math (E01)", () => {
    test("quantizes and converts positions with FP_SCALE = 1000", () => {
        expect(FP_SCALE).toBe(1000);
        expect(toFixed(12.3456)).toBe(12346);
        expect(fromFixed(12346)).toBeCloseTo(12.346, 6);
        expect(Number.isInteger(toFixed(99.9))).toBe(true);
    });

    test("fpMul, fpDiv, isqrt, fpDistance and fpStepTowards are deterministic integer ops", () => {
        expect(fpMul(toFixed(2.5), toFixed(4))).toBe(toFixed(10));
        expect(fpDiv(toFixed(10), toFixed(4))).toBe(toFixed(2.5));
        expect(isqrt(144)).toBe(12);
        expect(fpDistance(0, 0, 3000, 4000)).toBe(5000);

        const step = fpStepTowards(0, 0, 3000, 4000, 2500);
        expect(step).toEqual({ fx: 1500, fy: 2000, arrived: false });
        const arrive = fpStepTowards(1500, 2000, 3000, 4000, 3000);
        expect(arrive).toEqual({ fx: 3000, fy: 4000, arrived: true });
    });
});

describe("exact square roots", () => {
    const exact = (n, root) => {
        const r = BigInt(root);
        return r * r <= n && (r + 1n) * (r + 1n) > n;
    };

    test("isqrt is the exact floor next to every kind of square and past 2^53", () => {
        const rng = createSeededRng(5);
        const values = [0, 1, 2, 3, Number.MAX_SAFE_INTEGER, 2 ** 53, 2 ** 60];
        for (let i = 0; i < 20000; i++) {
            const root = Math.floor(rng() * 94906265);
            values.push(root * root - 1, root * root, root * root + 1, Math.floor(rng() * Number.MAX_SAFE_INTEGER));
        }
        const wrong = values.filter((n) => n >= 0 && !exact(BigInt(n), isqrt(n)));
        expect(wrong).toEqual([]);
        expect(isqrt(-4)).toBe(0);
    });

    test("fpDistance is the exact floor on the largest map and far beyond it", () => {
        for (const [dx, dy] of [[1, 1], [49152000, 49152000], [94906265, 3], [9e8, 7e8]]) {
            expect(exact(BigInt(dx) ** 2n + BigInt(dy) ** 2n, fpDistance(0, 0, dx, dy))).toBe(true);
        }
    });
});

describe("TransformComponent fixed-point & interpolation (E01)", () => {
    test("stores integer fixed-point coordinates and interpolates smoothly", () => {
        const t = new TransformComponent(10.25, 20.5, 0.5);
        expect(Number.isInteger(t.fx)).toBe(true);
        expect(Number.isInteger(t.fy)).toBe(true);
        expect(Number.isInteger(t.fRotation)).toBe(true);

        t.storePrevious();
        t.x = 30.25;
        t.y = 40.5;
        t.rotation = 1.5;

        const mid = t.getInterpolated(0.5);
        expect(mid.x).toBeCloseTo(20.25, 5);
        expect(mid.y).toBeCloseTo(30.5, 5);
        expect(mid.rotation).toBeCloseTo(1.0, 5);
    });
});

describe("Deterministic fixed-tick simulation loop (E01 gate)", () => {
    const COMMANDS = [
        { tick: 1, unitIndex: 0, type: "move", x: 350, y: 120 },
        { tick: 1, unitIndex: 1, type: "move", x: 100, y: 300 },
        { tick: 5, unitIndex: 2, type: "move", x: 220, y: 220 },
        { tick: 12, unitIndex: 0, type: "stop" },
        { tick: 15, unitIndex: 3, type: "move", x: 50, y: 50 }
    ];

    test("same seed and commands produce identical state hash across 3 runs with different frame jitter", () => {
        // Three integer frame schedules that each total exactly 2040ms (30 fixed 15Hz ticks)
        const scheduleA = Array(120).fill(17); // steady ~59 FPS
        const scheduleB = Array(60).fill(34);  // steady ~29 FPS
        const scheduleC = [
            50, 12, 80, 16, 40, 22, 100, 10, 66, 34,
            70, 30, 50, 50, 90, 10, 45, 55, 85, 15,
            60, 40, 35, 65, 75, 25, 55, 45, 80, 20,
            64, 36, 48, 52, 72, 28, 38, 62, 100, 100, 10
        ]; // sum = 2040ms jittery

        const run1 = runDeterministicScenario({ seed: 4242, commands: COMMANDS, frameScheduleMs: scheduleA });
        const run2 = runDeterministicScenario({ seed: 4242, commands: COMMANDS, frameScheduleMs: scheduleB });
        const run3 = runDeterministicScenario({ seed: 4242, commands: COMMANDS, frameScheduleMs: scheduleC });

        expect(run1.tickCount).toBe(30);
        expect(run1.tickCount).toBe(run2.tickCount);
        expect(run1.tickCount).toBe(run3.tickCount);
        expect(run1.finalHash).toBe(run2.finalHash);
        expect(run1.finalHash).toBe(run3.finalHash);
        expect(run1.tickHashes).toEqual(run2.tickHashes);
        expect(run1.tickHashes).toEqual(run3.tickHashes);

        // Render interpolation values stay strictly within [0, 1]
        for (const alpha of [...run1.interpolations, ...run2.interpolations, ...run3.interpolations]) {
            expect(alpha).toBeGreaterThanOrEqual(0);
            expect(alpha).toBeLessThanOrEqual(1);
        }
    });

    test("different commands produce a different state hash", () => {
        const schedule = Array(60).fill(34);
        const runA = runDeterministicScenario({ seed: 4242, commands: COMMANDS, frameScheduleMs: schedule });
        const runB = runDeterministicScenario({
            seed: 4242,
            commands: [{ tick: 1, unitIndex: 0, type: "move", x: 10, y: 10 }],
            frameScheduleMs: schedule
        });
        expect(runA.finalHash).not.toBe(runB.finalHash);
    });

    test("ESLint config bans Date.now and performance.now in src/ecs/*.js", () => {
        const eslintCfg = jest.requireActual("../../../.eslintrc.cjs");
        const simOverride = eslintCfg.overrides.find((o) => (o.files || []).includes("src/ecs/*.js"));
        expect(simOverride).toBeDefined();
        const rule = simOverride.rules["no-restricted-properties"];
        expect(rule[0]).toBe("error");
        expect(rule.slice(1).map((r) => `${r.object}.${r.property}`)).toEqual(
            expect.arrayContaining(["Date.now", "performance.now"])
        );
    });
});

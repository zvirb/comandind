import { DEFAULT_SIM_TICK_HZ } from "../GameLoop.js";
import { hashSimState } from "../fixedPoint.js";
import {
    DEFAULT_SPEED_ID,
    SPEED_PRESETS,
    clampSpeed,
    effectiveTickRate,
    formatSpeedLabel,
    getSpeedPreset,
    isPauseKey,
    nextSpeedPreset
} from "../gameSpeed.js";
import {
    createMatchState,
    setMatchPaused,
    setMatchSpeed,
    stepInterpolation,
    takeWorldSteps,
    toggleMatchPause
} from "../../game/matchState.js";
import { World } from "../../ecs/World.js";
import { MovementSystem } from "../../ecs/index.js";
import { Entity } from "../../ecs/Entity.js";
import {
    MovementComponent,
    TransformComponent,
    VelocityComponent
} from "../../ecs/Component.js";

function runStepsForTicks(match, ticks) {
    let total = 0;
    for (let i = 0; i < ticks; i++) {
        total += takeWorldSteps(match);
    }
    return total;
}

function simulateWorldAtSpeed(speed, { totalSimSteps = 60, pauseAtTick = null, pauseTicks = 0 } = {}) {
    Entity.nextId = 1;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    const unit = world.createEntity();
    unit.addComponent(new TransformComponent(100, 120));
    unit.addComponent(new VelocityComponent(3, -1));
    unit.addComponent(new MovementComponent(5));

    const match = createMatchState({ speed });
    const dt = 1 / DEFAULT_SIM_TICK_HZ;
    let simSteps = 0;
    let tick = 0;

    while (simSteps < totalSimSteps) {
        if (pauseAtTick !== null && tick === pauseAtTick) {
            setMatchPaused(match, true);
            for (let p = 0; p < pauseTicks; p++) {
                expect(takeWorldSteps(match)).toBe(0);
            }
            setMatchPaused(match, false);
        }
        const steps = takeWorldSteps(match);
        for (let s = 0; s < steps && simSteps < totalSimSteps; s++) {
            world.update(dt);
            simSteps++;
        }
        tick++;
    }

    return hashSimState(world);
}

describe("E08 game speed presets and pause", () => {
    test("defaults to medium (1x) per Q26 and cycles through all presets", () => {
        expect(DEFAULT_SPEED_ID).toBe("medium");
        expect(getSpeedPreset()).toEqual({ id: "medium", label: "Medium", multiplier: 1 });
        expect(getSpeedPreset("unknown").id).toBe("medium");
        expect(getSpeedPreset(1.25).id).toBe("fast");
        expect(formatSpeedLabel("slow")).toBe("Slow (0.75x)");

        const order = [];
        let current = SPEED_PRESETS[0];
        for (let i = 0; i < SPEED_PRESETS.length; i++) {
            order.push(current.id);
            current = nextSpeedPreset(current.id);
        }
        expect(order).toEqual(["slow", "medium", "fast", "very-fast"]);
        expect(current.id).toBe("slow");
    });

    test.each([
        ["slow", 0.75, 11.25, 45],
        ["medium", 1, 15, 60],
        ["fast", 1.25, 18.75, 75],
        ["very-fast", 1.5, 22.5, 90]
    ])("%s (%sx) runs at %s Hz and %i steps over 60 loop ticks", (id, multiplier, expectedHz, expectedSteps) => {
        const preset = getSpeedPreset(id);
        expect(preset.multiplier).toBe(multiplier);
        expect(effectiveTickRate(DEFAULT_SIM_TICK_HZ, preset.multiplier, false)).toBeCloseTo(expectedHz);
        expect(effectiveTickRate(DEFAULT_SIM_TICK_HZ, preset.multiplier, true)).toBe(0);

        const match = createMatchState({ speed: preset.multiplier });
        expect(runStepsForTicks(match, 60)).toBe(expectedSteps);
    });

    test("pause halts simulation ticks without losing carried fractional steps", () => {
        const match = createMatchState({ speed: 0.75 });
        expect(takeWorldSteps(match)).toBe(0); // stepCarry = 0.75
        expect(match.stepCarry).toBeCloseTo(0.75);

        expect(toggleMatchPause(match)).toBe(true);
        expect(runStepsForTicks(match, 20)).toBe(0);
        expect(match.stepCarry).toBeCloseTo(0.75);
        expect(stepInterpolation(match, 0.9)).toBeCloseTo(0.75);

        expect(toggleMatchPause(match)).toBe(false);
        expect(takeWorldSteps(match)).toBe(1); // 0.75 + 0.75 = 1.5 -> 1 step, 0.5 carry
        expect(match.stepCarry).toBeCloseTo(0.5);
    });

    test("same simulation state hash across speeds and mid-match pause", () => {
        const baseline = simulateWorldAtSpeed(1, { totalSimSteps: 60 });
        expect(simulateWorldAtSpeed(0.75, { totalSimSteps: 60, pauseAtTick: 15, pauseTicks: 10 })).toBe(baseline);
        expect(simulateWorldAtSpeed(1.25, { totalSimSteps: 60, pauseAtTick: 8, pauseTicks: 5 })).toBe(baseline);
        expect(simulateWorldAtSpeed(1.5, { totalSimSteps: 60, pauseAtTick: 4, pauseTicks: 12 })).toBe(baseline);
    });

    test("clamps finite speeds and rejects non-finite speeds", () => {
        const match = createMatchState();
        expect(clampSpeed(-2)).toBe(0);
        expect(clampSpeed(99)).toBe(8);
        expect(setMatchSpeed(match, 99)).toBe(8);
        expect(setMatchSpeed(match, -5)).toBe(0);
        expect(() => setMatchSpeed(match, NaN)).toThrow();
        expect(() => createMatchState({ speed: Infinity })).toThrow();
    });

    test("pause key binding respects debug flag", () => {
        expect(isPauseKey("Pause", false)).toBe(true);
        expect(isPauseKey("Pause", true)).toBe(true);
        expect(isPauseKey("p", false)).toBe(true);
        expect(isPauseKey("P", false)).toBe(true);
        expect(isPauseKey("p", true)).toBe(false);
        expect(isPauseKey("P", true)).toBe(false);
        expect(isPauseKey(" ", false)).toBe(false);
    });
});

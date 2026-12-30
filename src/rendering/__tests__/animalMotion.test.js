import { advanceAnimalMotion, animalFallAnimation, animalMotionPicture, startAnimalMotion } from "../animalMotion.js";

const count = (name) => ({ graze: 4, idle: 2, walk: 6, run: 6, death: 4 }[name] ?? 0);

describe("animalMotion", () => {
    test("pause (ms === 0) does not advance phase or heading", () => {
        const motion = startAnimalMotion({ x: 100, y: 100, heading: 0, now: 1000, seed: 3 });
        const before = { ...motion };
        advanceAnimalMotion(motion, { x: 120, y: 120, now: 1000, course: Math.PI / 2, moving: true, stridePx: 20 });
        expect(motion.phase).toBe(before.phase);
        expect(motion.heading).toBe(before.heading);
    });

    test("distance-paced walk uses oblique depth scaling and selects walk/run frames", () => {
        const m = startAnimalMotion({ x: 0, y: 0, heading: 0, now: 0, seed: 0 });
        // Moving right by 10 px advances phase by 10 / 20 = 0.5
        advanceAnimalMotion(m, { x: 10, y: 0, now: 200, course: 0, moving: true, fleeing: false, stridePx: 20 });
        expect(m.phase).toBeCloseTo(0.5, 5);
        expect(animalMotionPicture(m, count)).toEqual({ animation: "walk", frame: 3 });

        // Moving vertically uses oblique DEPTH = sin(50 deg) so phase advances faster per screen px
        const startPhase = m.phase;
        advanceAnimalMotion(m, { x: 10, y: 10, now: 400, course: Math.PI / 2, moving: true, fleeing: true, stridePx: 20 });
        const delta = (m.phase - startPhase + 1) % 1;
        expect(delta).toBeCloseTo(10 / (20 * Math.sin((50 * Math.PI) / 180)), 5);
        expect(delta).toBeGreaterThan(0.5);
        expect(animalMotionPicture(m, count).animation).toBe("run");
    });

    test("turns smoothly toward course instead of snapping 180 degrees in one frame", () => {
        const m = startAnimalMotion({ x: 0, y: 0, heading: 0, now: 0, seed: 0 });
        advanceAnimalMotion(m, { x: 4, y: 0, now: 50, course: Math.PI, moving: true, stridePx: 20 });
        expect(Math.abs(m.heading)).toBeGreaterThan(0);
        expect(Math.abs(m.heading)).toBeLessThan(Math.PI);
    });

    test("stationary animals cycle deterministically between graze and idle", () => {
        const m = startAnimalMotion({ x: 0, y: 0, heading: 0, now: 0, seed: 0 });
        const seen = new Set();
        for (let t = 0; t <= 11000; t += 500) {
            advanceAnimalMotion(m, { x: 0, y: 0, now: t, moving: false });
            seen.add(animalMotionPicture(m, count).animation);
        }
        expect(seen).toEqual(new Set(["graze", "idle"]));
    });

    test("falls back from graze to eat and from death to fall for GV* sheets", () => {
        const gvCount = (name) => ({ eat: 2, idle: 2, walk: 4, run: 4, fall: 3 }[name] ?? 0);
        const m = startAnimalMotion({ x: 0, y: 0, heading: 0, now: 0, seed: 0 });
        const seen = new Set();
        for (let t = 0; t <= 11000; t += 500) {
            advanceAnimalMotion(m, { x: 0, y: 0, now: t, moving: false });
            seen.add(animalMotionPicture(m, gvCount).animation);
        }
        expect(seen).toEqual(new Set(["eat", "idle"]));
        expect(animalFallAnimation(count)).toBe("death");
        expect(animalFallAnimation(gvCount)).toBe("fall");
        expect(animalFallAnimation(() => 0)).toBeNull();
    });
});

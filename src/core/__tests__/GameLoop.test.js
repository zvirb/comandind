/**
 * Unit tests for GameLoop (src/core/GameLoop.js), the fixed-timestep loop the
 * game entry (src/index.js) runs on.
 *
 * Time is fully faked: jest fake timers drive requestAnimationFrame, and
 * performance.now() reads the faked Date, so the suite runs in milliseconds.
 */

import { GameLoop } from "../GameLoop.js";

const STEP_MS = 1000 / 60;

describe("GameLoop", () => {
    let update;
    let render;
    let loop;
    let originalRaf;
    let originalCaf;
    let originalNow;

    beforeEach(() => {
        // Keep the global performance object (tests/setupTests.js mocks performance.now).
        originalNow = performance.now;
        jest.useFakeTimers({ doNotFake: ["performance"] });
        originalRaf = global.requestAnimationFrame;
        originalCaf = global.cancelAnimationFrame;

        // rAF fires every ~16 ms of fake time and passes a timestamp, like a browser.
        global.requestAnimationFrame = jest.fn((cb) => setTimeout(() => cb(performance.now()), 16));
        global.cancelAnimationFrame = jest.fn((id) => clearTimeout(id));
        performance.now = jest.fn(() => Date.now());

        update = jest.fn();
        render = jest.fn();
        loop = new GameLoop(update, render);
    });

    afterEach(() => {
        if (loop.isRunning) loop.stop();
        jest.clearAllTimers();
        jest.useRealTimers();
        global.requestAnimationFrame = originalRaf;
        global.cancelAnimationFrame = originalCaf;
        performance.now = originalNow;
    });

    describe("construction", () => {
        test("defaults to 60 FPS with a fixed step of 1000/60 ms", () => {
            expect(loop.targetFPS).toBe(60);
            expect(loop.fixedDeltaTime).toBeCloseTo(STEP_MS, 5);
            expect(loop.maxUpdateSteps).toBe(5);
            expect(loop.isRunning).toBe(false);
            expect(loop.getFrameCount()).toBe(0);
            expect(loop.accumulator).toBe(0);
        });

        test("accepts a custom target FPS", () => {
            const slow = new GameLoop(update, render, 30);
            expect(slow.targetFPS).toBe(30);
            expect(slow.fixedDeltaTime).toBeCloseTo(1000 / 30, 5);
        });

        test("setTargetFPS changes the fixed step", () => {
            loop.setTargetFPS(20);
            expect(loop.targetFPS).toBe(20);
            expect(loop.fixedDeltaTime).toBe(50);
        });
    });

    describe("start and stop", () => {
        test("start schedules the first frame", () => {
            loop.start();
            expect(loop.isRunning).toBe(true);
            expect(global.requestAnimationFrame).toHaveBeenCalledTimes(1);
        });

        test("start twice warns and does not schedule a second loop", () => {
            const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
            loop.start();
            loop.start();
            expect(warn).toHaveBeenCalledWith("Game loop is already running");
            expect(global.requestAnimationFrame).toHaveBeenCalledTimes(1);
        });

        test("stop cancels the pending frame", () => {
            loop.start();
            loop.stop();
            expect(loop.isRunning).toBe(false);
            expect(loop.rafId).toBeNull();
            expect(global.cancelAnimationFrame).toHaveBeenCalled();

            jest.advanceTimersByTime(200);
            expect(update).not.toHaveBeenCalled();
            expect(render).not.toHaveBeenCalled();
        });

        test("stop when not running only warns", () => {
            const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
            loop.stop();
            expect(warn).toHaveBeenCalledWith("Game loop is not running");
        });

        test("repeated start/stop cycles leave no pending frames", () => {
            for (let i = 0; i < 10; i++) {
                loop.start();
                jest.advanceTimersByTime(50);
                loop.stop();
            }
            expect(jest.getTimerCount()).toBe(0);
        });
    });

    describe("running on fake time", () => {
        test("one second of frames gives about 60 updates with dt in seconds", () => {
            loop.start();
            jest.advanceTimersByTime(1000);

            expect(update.mock.calls.length).toBeGreaterThanOrEqual(55);
            expect(update.mock.calls.length).toBeLessThanOrEqual(62);
            for (const [dt] of update.mock.calls) {
                expect(dt).toBeCloseTo(STEP_MS / 1000, 6);
            }
            expect(render).toHaveBeenCalled();
            expect(loop.getFrameCount()).toBe(render.mock.calls.length);
        });

        test("FPS counter settles near 60 after a second", () => {
            loop.start();
            jest.advanceTimersByTime(1100);
            expect(loop.getFPS()).toBeGreaterThanOrEqual(55);
            expect(loop.getFPS()).toBeLessThanOrEqual(65);
            expect(loop.getFrameTime()).toBeCloseTo(1000 / loop.getFPS(), 5);
        });
    });

    describe("fixed timestep (driving loop() directly)", () => {
        beforeEach(() => {
            loop.isRunning = true;
            loop.lastTime = 1000;
            loop.lastFPSUpdate = 1000;
        });

        test("a frame shorter than one step renders without updating", () => {
            loop.loop(1000 + STEP_MS / 2);
            expect(update).not.toHaveBeenCalled();
            expect(render).toHaveBeenCalledTimes(1);
            expect(render.mock.calls[0][0]).toBeCloseTo(0.5, 5);
        });

        test("a frame of three steps runs three updates", () => {
            loop.loop(1000 + STEP_MS * 3 + 1);
            expect(update).toHaveBeenCalledTimes(3);
            expect(render).toHaveBeenCalledTimes(1);
        });

        test("leftover time carries over in the accumulator", () => {
            loop.loop(1000 + STEP_MS * 1.5);
            expect(update).toHaveBeenCalledTimes(1);
            expect(loop.accumulator).toBeCloseTo(STEP_MS * 0.5, 5);
            expect(render.mock.calls[0][0]).toBeCloseTo(0.5, 5);

            loop.loop(1000 + STEP_MS * 2 + 0.001);
            expect(update).toHaveBeenCalledTimes(2);
            expect(loop.accumulator).toBeCloseTo(0, 2);
        });

        test("a long stall is capped: at most maxUpdateSteps updates, accumulator reset, no console noise", () => {
            const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
            loop.loop(1000 + 10000);
            expect(update).toHaveBeenCalledTimes(loop.maxUpdateSteps);
            expect(loop.accumulator).toBe(0);
            expect(warn).not.toHaveBeenCalled();
        });

        test("a computer that is too slow draws after each step and runs the match evenly slower (P10)", () => {
            let now = 1100;
            performance.now = jest.fn(() => now);
            loop.setTargetFPS(15);
            update.mockImplementation(() => { now += 100; }); // a step takes longer than the time it stands for
            for (let frame = 0; frame < 20; frame++) loop.loop(now += 10);
            expect(render).toHaveBeenCalledTimes(20);
            expect(update.mock.calls.length).toBe(20); // one each
            expect(loop.accumulator).toBeLessThan(loop.fixedDeltaTime);
        });

        test("a match that works its steps out between pictures never gets two steps without one (P12)", () => {
            loop.setTargetFPS(15);
            const stepsIn = (answer) => {
                update.mockClear();
                update.mockReturnValue(answer);
                loop.accumulator = 0;
                loop.loop(loop.lastTime + 210);
                return update.mock.calls.length;
            };
            expect(stepsIn(undefined)).toBe(3);
            expect(stepsIn(true)).toBe(1);
        });

        test("does nothing once stopped", () => {
            loop.isRunning = false;
            loop.loop(2000);
            expect(update).not.toHaveBeenCalled();
            expect(render).not.toHaveBeenCalled();
        });
    });

    describe("errors in callbacks", () => {
        beforeEach(() => {
            jest.spyOn(console, "error").mockImplementation(() => {});
            jest.spyOn(console, "warn").mockImplementation(() => {});
        });

        test("an update error stops the loop without rendering and reports onError", () => {
            const onError = jest.fn();
            const safeLoop = new GameLoop(update, render, 60, { onError });
            update.mockImplementation(() => { throw new Error("boom"); });
            safeLoop.start();
            safeLoop.loop(safeLoop.lastTime + STEP_MS * 2);
            expect(safeLoop.isRunning).toBe(false);
            expect(render).not.toHaveBeenCalled();
            expect(console.error).toHaveBeenCalled();
            expect(onError).toHaveBeenCalledTimes(1);
            expect(onError.mock.calls[0][1]).toMatchObject({ phase: "step", countAsStep: true });
            expect(jest.getTimerCount()).toBe(0);
        });

        test("a render error skips that frame and carries on; a clean frame resets the streak", () => {
            const onError = jest.fn();
            const safeLoop = new GameLoop(update, render, 60, { onError });
            let fail = true;
            render.mockImplementation(() => {
                if (fail) throw new Error("draw blip");
            });
            safeLoop.start();
            safeLoop.loop(safeLoop.lastTime + STEP_MS / 2);
            expect(safeLoop.isRunning).toBe(true);
            expect(safeLoop.consecutiveRenderErrors).toBe(1);
            expect(onError).not.toHaveBeenCalled();

            fail = false;
            safeLoop.loop(safeLoop.lastTime + STEP_MS / 2);
            expect(safeLoop.consecutiveRenderErrors).toBe(0);
            expect(safeLoop.isRunning).toBe(true);
            expect(onError).not.toHaveBeenCalled();
            safeLoop.stop();
        });

        test("30 consecutive render errors escalate to a step-level crash stop", () => {
            const onError = jest.fn();
            const safeLoop = new GameLoop(update, render, 60, { onError });
            render.mockImplementation(() => { throw new Error("persistent gpu fault"); });
            safeLoop.start();
            for (let i = 0; i < 29; i++) {
                const prevRaf = safeLoop.rafId;
                safeLoop.loop(safeLoop.lastTime + STEP_MS / 2);
                if (prevRaf) global.cancelAnimationFrame(prevRaf);
                expect(safeLoop.isRunning).toBe(true);
            }
            expect(onError).not.toHaveBeenCalled();

            safeLoop.loop(safeLoop.lastTime + STEP_MS / 2);
            expect(safeLoop.isRunning).toBe(false);
            expect(onError).toHaveBeenCalledTimes(1);
            expect(onError.mock.calls[0][1]).toMatchObject({
                phase: "render",
                countAsStep: true,
                consecutiveRenderErrors: 30
            });
            expect(jest.getTimerCount()).toBe(0);
        });
    });

    describe("pause, resume and resetTiming", () => {
        test("pause stops updates; resume continues", () => {
            loop.start();
            jest.advanceTimersByTime(200);
            loop.pause();
            const updatesAtPause = update.mock.calls.length;
            expect(loop.isRunning).toBe(false);

            jest.advanceTimersByTime(500);
            expect(update.mock.calls.length).toBe(updatesAtPause);

            loop.resume();
            jest.advanceTimersByTime(200);
            expect(loop.isRunning).toBe(true);
            expect(update.mock.calls.length).toBeGreaterThan(updatesAtPause);
        });

        test("resume does not catch up on the paused time", () => {
            loop.start();
            loop.pause();
            jest.advanceTimersByTime(5000);
            loop.resume();
            jest.advanceTimersByTime(20);
            // One frame after resume: at most one or two steps, not 5 s worth.
            expect(update.mock.calls.length).toBeLessThanOrEqual(2);
        });

        test("resetTiming clears accumulated time", () => {
            loop.accumulator = 40;
            loop.framesThisSecond = 12;
            loop.resetTiming();
            expect(loop.accumulator).toBe(0);
            expect(loop.framesThisSecond).toBe(0);
            expect(loop.lastTime).toBe(performance.now());
        });
    });
});

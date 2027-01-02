/**
 * E13: a hidden tab or a lost window doesn't spoil the match.
 */
import { Camera } from "../../core/Camera.js";
import { DEFAULT_SIM_TICK_HZ, GameLoop } from "../../core/GameLoop.js";
import { InputHandler } from "../../core/InputHandler.js";
import { SelectionSystem } from "../../ecs/SelectionSystem.js";
import { createSettings } from "../../ui/settingsStore.js";
import { cameraScroll } from "../cameraScroll.js";
import { MatchAttention } from "../matchAttention.js";

const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };

/** A page with a loop, whose time and frames the test drives. */
function setup({ canPause = true, seen = false } = {}) {
    const state = { canPause, seen, paused: false, now: 1000, beat: null, clocks: 0, stopped: 0, letGo: 0, left: 0 };
    jest.spyOn(performance, "now").mockImplementation(() => state.now);
    jest.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    jest.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
    const doc = new EventTarget();
    doc.hidden = false;
    const win = new EventTarget();
    const loop = new GameLoop(() => { if (!state.paused) state.steps = (state.steps ?? 0) + 1; }, () => {}, DEFAULT_SIM_TICK_HZ);
    loop.start();
    const attention = new MatchAttention({
        loop: () => loop,
        canPause: () => state.canPause,
        isSeenElsewhere: () => state.seen,
        pause: () => (state.paused ? false : (state.paused = true)),
        resume: () => { state.paused = false; },
        letGo: () => state.letGo++,
        leave: () => state.left++
    }, { doc, win, startClock: async (onTick) => { state.clocks++; state.beat = onTick; return () => { state.stopped++; state.beat = null; }; } });
    const setHidden = async (hidden) => {
        doc.hidden = hidden;
        doc.dispatchEvent(new Event("visibilitychange"));
        await flush();
    };
    return { state, loop, attention, win, setHidden };
}

/** Steps of a minute, by drawn frames or by the worker's beats. */
function minute(state, beatMs, beat) {
    const before = state.steps ?? 0;
    const start = state.now;
    while (state.now < start + 60000) {
        state.now = Math.min(start + 60000, state.now + beatMs);
        beat();
    }
    return (state.steps ?? 0) - before;
}

afterEach(() => jest.restoreAllMocks());

describe("a hidden tab", () => {
    test("pauses a match against the computer, and the match goes on when the player is back", async () => {
        const { state, loop, setHidden } = setup();
        await setHidden(true);
        expect(state.paused).toBe(true);
        expect(minute(state, 1000 / 15, () => state.beat())).toBe(0);
        await setHidden(false);
        expect(state.paused).toBe(false);
        expect(state.stopped).toBe(1);
        // No jump of the clock: the first frame after a minute away is one like any other
        state.now += 1000 / 60;
        loop.loop(state.now);
        expect(state.steps ?? 0).toBeLessThanOrEqual(1);
    });

    test("leaves a match paused that the player had paused", async () => {
        const { state, setHidden } = setup();
        state.paused = true;
        await setHidden(true);
        await setHidden(false);
        expect(state.paused).toBe(true);
    });

    test("online, or with the setting off, as many steps are made in a minute as in sight", async () => {
        const { state, loop, setHidden } = setup({ canPause: false });
        const inSight = minute(state, 1000 / 60, () => loop.loop(state.now));
        await setHidden(true);
        const hidden = minute(state, 1000 / 15, () => state.beat());
        await setHidden(false);
        expect(inSight).toBeGreaterThanOrEqual(899);
        expect(Math.abs(hidden - inSight)).toBeLessThanOrEqual(1);
        // Late beats make up for the time they missed
        await setHidden(true);
        expect(Math.abs(minute(state, 200, () => state.beat()) - inSight)).toBeLessThanOrEqual(3);
    });

    test("goes on while a battlefield window shows the match, and pauses when that is closed", async () => {
        const { state, setHidden } = setup({ seen: true });
        await setHidden(true);
        expect(state.paused).toBe(false);
        state.seen = false;
        state.beat();
        expect(state.paused).toBe(true);
    });

    test("has one clock, and none after coming back while it was still starting", async () => {
        const { state, attention, setHidden } = setup();
        const quick = setHidden(true);
        setHidden(false);
        await quick;
        expect(state.clocks).toBe(1);
        expect(state.stopped).toBe(1);
        await setHidden(true);
        attention.destroy();
        expect(state.stopped).toBe(2);
    });

    test("the pause can be switched off, and is on for settings from before", () => {
        expect(createSettings({ controls: { scrollSpeed: 1 } }).controls.pauseWhenHidden).toBe(true);
        expect(createSettings({ controls: { pauseWhenHidden: false } }).controls.pauseWhenHidden).toBe(false);
    });
});

describe("a lost window", () => {
    test("lets go of what was held without pausing", () => {
        const { state, win } = setup();
        win.dispatchEvent(new Event("blur"));
        expect(state).toMatchObject({ letGo: 1, left: 0, paused: false });
    });

    test("no key or button stays held, and the map stops scrolling", () => {
        const canvas = document.createElement("canvas");
        const input = new InputHandler(canvas);
        canvas.dispatchEvent(new MouseEvent("mousedown", { button: 1 }));
        input.keys.add("w");
        input.releaseAll();
        expect(input.isKeyPressed("w")).toBe(false);
        expect(input.isMouseButtonPressed(1)).toBe(false);
        input.destroy?.();

        const camera = new Camera({ scale: {} }, 800, 600);
        const scroll = cameraScroll(camera, canvas);
        scroll.key("x", 5);
        expect(camera.velocity.x).toBe(5);
        scroll.reset();
        expect(camera.velocity.x).toBe(0);
        scroll.destroy();
    });

    test("a selection box is dropped without selecting anything", () => {
        const selection = Object.create(SelectionSystem.prototype);
        Object.assign(selection, { isBoxSelecting: true, selectionBoxGraphic: { visible: true }, selectEntitiesInBox: jest.fn() });
        selection.cancelDrags();
        selection.handleLeftMouseUp({});
        expect(selection.selectionBoxGraphic.visible).toBe(false);
        expect(selection.selectEntitiesInBox).not.toHaveBeenCalled();
    });
});

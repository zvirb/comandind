import {
    DOUBLE_TAP_MS,
    HOLD_BOX_MS,
    SYNTHETIC_MOUSE_WINDOW_MS,
    VIBRATE_BOX_MS,
    TouchGestureTracker,
    createGestureState,
    shouldDropSyntheticMouse,
    stepTouchGesture
} from "../touchGestures.js";
import { InputHandler } from "../InputHandler.js";

function runSteps(events, initialState = createGestureState()) {
    let state = initialState;
    const actions = [];
    for (const ev of events) {
        const res = stepTouchGesture(state, ev);
        state = res.state;
        actions.push(...res.actions);
    }
    return { state, actions };
}

describe("touchGestures pure recogniser (UI16 / DS30 §3)", () => {
    test("recognises shaky and slow taps within tolerance", () => {
        const shaky = runSteps([
            { type: "touchstart", touches: [{ id: 1, x: 100, y: 100 }], timeMs: 0 },
            { type: "touchmove", touches: [{ id: 1, x: 108, y: 106 }], timeMs: 60 },
            { type: "touchend", touches: [], changedTouches: [{ id: 1, x: 108, y: 106 }], timeMs: 120 }
        ]);
        expect(shaky.actions).toEqual([{ type: "tap", x: 100, y: 100, timeMs: 120 }]);

        const slow = runSteps([
            { type: "touchstart", touches: [{ id: 1, x: 50, y: 60 }], timeMs: 100 },
            { type: "touchend", touches: [], changedTouches: [{ id: 1, x: 52, y: 61 }], timeMs: 100 + HOLD_BOX_MS - 40 }
        ]);
        expect(slow.actions).toEqual([{ type: "tap", x: 50, y: 60, timeMs: 100 + HOLD_BOX_MS - 40 }]);

        const verySlow = runSteps([
            { type: "touchstart", touches: [{ id: 4, x: 70, y: 80 }], timeMs: 200 },
            { type: "timer", timeMs: 200 + HOLD_BOX_MS },
            { type: "touchend", touches: [], changedTouches: [{ id: 4, x: 72, y: 81 }], timeMs: 700 }
        ]);
        expect(verySlow.actions.map((a) => a.type)).toEqual(["boxReady", "boxStart", "cancel", "tap"]);
        expect(verySlow.actions[3]).toEqual({ type: "tap", x: 70, y: 80, timeMs: 700 });
    });

    test("recognises double-tap inside window and radius, separate taps outside", () => {
        const dbl = runSteps([
            { type: "touchstart", touches: [{ id: 1, x: 100, y: 100 }], timeMs: 0 },
            { type: "touchend", touches: [], changedTouches: [{ id: 1, x: 100, y: 100 }], timeMs: 60 },
            { type: "touchstart", touches: [{ id: 2, x: 112, y: 108 }], timeMs: 60 + DOUBLE_TAP_MS - 50 },
            { type: "touchend", touches: [], changedTouches: [{ id: 2, x: 112, y: 108 }], timeMs: 60 + DOUBLE_TAP_MS - 10 }
        ]);
        expect(dbl.actions.map((a) => a.type)).toEqual(["tap", "doubleTap"]);

        const tooSlow = runSteps([
            { type: "touchstart", touches: [{ id: 1, x: 100, y: 100 }], timeMs: 0 },
            { type: "touchend", touches: [], changedTouches: [{ id: 1, x: 100, y: 100 }], timeMs: 50 },
            { type: "touchstart", touches: [{ id: 2, x: 100, y: 100 }], timeMs: 50 + DOUBLE_TAP_MS + 40 },
            { type: "touchend", touches: [], changedTouches: [{ id: 2, x: 100, y: 100 }], timeMs: 50 + DOUBLE_TAP_MS + 80 }
        ]);
        expect(tooSlow.actions.map((a) => a.type)).toEqual(["tap", "tap"]);
    });

    test("drag emits 1:1 pan deltas, fast release emits flick, slow stop does not", () => {
        const flick = runSteps([
            { type: "touchstart", touches: [{ id: 1, x: 100, y: 100 }], timeMs: 0 },
            { type: "touchmove", touches: [{ id: 1, x: 120, y: 100 }], timeMs: 20 },
            { type: "touchmove", touches: [{ id: 1, x: 160, y: 100 }], timeMs: 45 },
            { type: "touchend", touches: [], changedTouches: [{ id: 1, x: 185, y: 100 }], timeMs: 65 }
        ]);
        const pans = flick.actions.filter((a) => a.type === "pan");
        expect(pans.reduce((sum, a) => sum + a.dx, 0)).toBe(60);
        const flickAction = flick.actions.find((a) => a.type === "flick");
        expect(flickAction).toBeDefined();
        expect(flickAction.vx).toBeGreaterThan(1000);

        const slowStop = runSteps([
            { type: "touchstart", touches: [{ id: 1, x: 100, y: 100 }], timeMs: 0 },
            { type: "touchmove", touches: [{ id: 1, x: 150, y: 100 }], timeMs: 20 },
            { type: "touchmove", touches: [{ id: 1, x: 151, y: 100 }], timeMs: 140 },
            { type: "touchend", touches: [], changedTouches: [{ id: 1, x: 151, y: 100 }], timeMs: 200 }
        ]);
        expect(slowStop.actions.find((a) => a.type === "flick")).toBeUndefined();
    });

    test("hold 333 ms vibrates and opens a box, boxArmed drags immediately or taps to cancel/pick", () => {
        const emitted = [];
        const vibrated = [];
        let scheduledFn = null;
        let now = 100;
        const tracker = new TouchGestureTracker({
            onAction: (a) => emitted.push(a),
            now: () => now,
            schedule: (fn) => { scheduledFn = fn; return 1; },
            unschedule: () => { scheduledFn = null; },
            vibrate: (ms) => vibrated.push(ms)
        });

        tracker.handle({ type: "touchstart", touches: [{ id: 1, x: 80, y: 90 }], timeMs: 100 });
        expect(scheduledFn).not.toBeNull();
        now = 100 + HOLD_BOX_MS;
        scheduledFn();
        expect(vibrated).toEqual([VIBRATE_BOX_MS]);
        expect(emitted.map((a) => a.type)).toEqual(["boxReady", "boxStart"]);

        tracker.handle({ type: "touchmove", touches: [{ id: 1, x: 180, y: 160 }], timeMs: now + 30 });
        tracker.handle({ type: "touchend", touches: [], changedTouches: [{ id: 1, x: 180, y: 160 }], timeMs: now + 50 });
        expect(emitted.map((a) => a.type)).toEqual(["boxReady", "boxStart", "boxUpdate", "boxEnd"]);

        const armedDrag = runSteps([
            { type: "touchstart", touches: [{ id: 2, x: 40, y: 40 }], boxArmed: true, timeMs: 500 },
            { type: "touchmove", touches: [{ id: 2, x: 55, y: 60 }], timeMs: 520 },
            { type: "touchend", touches: [], changedTouches: [{ id: 2, x: 90, y: 80 }], timeMs: 550 }
        ]);
        expect(armedDrag.actions.map((a) => a.type)).toEqual(["boxStart", "boxUpdate", "boxEnd"]);

        const armedTap = runSteps([
            { type: "touchstart", touches: [{ id: 3, x: 40, y: 40 }], boxArmed: true, timeMs: 600 },
            { type: "touchend", touches: [], changedTouches: [{ id: 3, x: 43, y: 42 }], timeMs: 660 }
        ]);
        expect(armedTap.actions).toEqual([{ type: "tap", x: 40, y: 40, timeMs: 660, fromBoxArmed: true }]);
    });

    test("two-finger pinch-pan zooms smoothly and never fires a tap when lifting", () => {
        const res = runSteps([
            { type: "touchstart", touches: [{ id: 1, x: 100, y: 100 }], timeMs: 0 },
            { type: "touchstart", touches: [{ id: 1, x: 100, y: 100 }, { id: 2, x: 200, y: 100 }], timeMs: 25 },
            { type: "touchmove", touches: [{ id: 1, x: 80, y: 110 }, { id: 2, x: 240, y: 110 }], timeMs: 60 },
            { type: "touchend", touches: [{ id: 1, x: 80, y: 110 }], changedTouches: [{ id: 2, x: 240, y: 110 }], timeMs: 90 },
            { type: "touchend", touches: [], changedTouches: [{ id: 1, x: 80, y: 110 }], timeMs: 120 }
        ]);
        const pinch = res.actions.find((a) => a.type === "pinchPan");
        expect(pinch).toBeDefined();
        expect(pinch.scaleFactor).toBeCloseTo(1.6, 5);
        expect(pinch.cx).toBeCloseTo(160, 5);
        expect(pinch.panDy).toBeCloseTo(10, 5);
        expect(res.actions.find((a) => a.type === "tap")).toBeUndefined();
    });

    test("second finger mid-box, touchcancel, and tracker cancel abort without orders", () => {
        const res = runSteps([
            { type: "touchstart", touches: [{ id: 1, x: 10, y: 10 }], timeMs: 0 },
            { type: "timer", timeMs: HOLD_BOX_MS },
            { type: "touchstart", touches: [{ id: 1, x: 10, y: 10 }, { id: 2, x: 90, y: 10 }], timeMs: HOLD_BOX_MS + 10 },
            { type: "touchcancel", touches: [], timeMs: HOLD_BOX_MS + 20 }
        ]);
        expect(res.actions.map((a) => a.type)).toEqual(["boxReady", "boxStart", "cancel", "cancel"]);
        expect(res.actions.find((a) => a.type === "tap" || a.type === "boxEnd")).toBeUndefined();

        expect(shouldDropSyntheticMouse(1000, 1000 + SYNTHETIC_MOUSE_WINDOW_MS - 10)).toBe(true);
        expect(shouldDropSyntheticMouse(1000, 1000 + SYNTHETIC_MOUSE_WINDOW_MS + 10)).toBe(false);
    });

    test("InputHandler drops synthetic mouse events after touch and cancels on blur", () => {
        const listeners = new Map();
        const el = {
            addEventListener: (name, fn) => listeners.set(name, fn),
            removeEventListener: (name) => listeners.delete(name),
            focus: jest.fn(),
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 400 })
        };
        const handler = new InputHandler(el);
        const gestures = [];
        const mouseDowns = [];
        handler.on("touchgesture", (a) => gestures.push(a));
        handler.on("mousedown", (e) => mouseDowns.push(e));

        const preventDefault = jest.fn();
        listeners.get("touchstart")({
            touches: [{ identifier: 1, clientX: 50, clientY: 50 }],
            changedTouches: [{ identifier: 1, clientX: 50, clientY: 50 }],
            preventDefault
        });
        listeners.get("touchend")({
            touches: [],
            changedTouches: [{ identifier: 1, clientX: 50, clientY: 50 }],
            preventDefault
        });
        expect(preventDefault).toHaveBeenCalled();
        expect(gestures.map((g) => g.type)).toEqual(["tap"]);

        // Synthetic mouse event immediately after touch must be dropped
        listeners.get("mousedown")({ clientX: 50, clientY: 50, button: 0, target: el, preventDefault: jest.fn(), stopPropagation: jest.fn() });
        expect(mouseDowns).toHaveLength(0);

        // Starting a touch and blurring cancels it
        listeners.get("touchstart")({
            touches: [{ identifier: 2, clientX: 90, clientY: 90 }],
            changedTouches: [{ identifier: 2, clientX: 90, clientY: 90 }],
            preventDefault: jest.fn()
        });
        window.dispatchEvent(new Event("blur"));
        expect(gestures[gestures.length - 1].type).toBe("cancel");
        handler.destroy();
    });
});

import { InputConfig } from "../InputConfig.js";
import { InputHandler } from "../InputHandler.js";
import { KEY_ACTIONS } from "../keyMap.js";

function makeWheelEvent(overrides = {}) {
    return {
        deltaX: 0,
        deltaY: -100,
        deltaMode: 0,
        ctrlKey: false,
        metaKey: false,
        clientX: 400,
        clientY: 300,
        preventDefault: jest.fn(),
        ...overrides
    };
}

describe("InputHandler mouse wheel zoom and InputConfig trackpad detection", () => {
    let canvas;
    let handler;

    beforeEach(() => {
        canvas = document.createElement("canvas");
        handler = new InputHandler(canvas);
        handler.inputConfig.reset();
    });

    afterEach(() => {
        handler.destroy();
    });

    afterAll(() => {
        // Ensure singleton InputConfig timers/listeners don't keep Jest open
        const cfg = new InputHandler(document.createElement("canvas")).inputConfig;
        cfg.cleanup();
    });

    test("mouse wheel scroll prevents default and emits wheelzoom instead of trackpadpan", () => {
        const wheelzoom = jest.fn();
        const trackpadpan = jest.fn();
        handler.on("wheelzoom", wheelzoom);
        handler.on("trackpadpan", trackpadpan);

        const up = makeWheelEvent({ deltaY: -100, deltaMode: 0, clientX: 320, clientY: 240 });
        handler.handleWheel(up);

        expect(up.preventDefault).toHaveBeenCalledTimes(1);
        expect(wheelzoom).toHaveBeenCalledWith({
            delta: 100 * handler.inputConfig.config.camera.wheelZoomSpeed,
            clientX: 320,
            clientY: 240
        });
        expect(trackpadpan).not.toHaveBeenCalled();

        const down = makeWheelEvent({ deltaY: 120, deltaMode: 0, clientX: 320, clientY: 240 });
        handler.handleWheel(down);

        expect(down.preventDefault).toHaveBeenCalledTimes(1);
        expect(wheelzoom).toHaveBeenLastCalledWith({
            delta: -120 * handler.inputConfig.config.camera.wheelZoomSpeed,
            clientX: 320,
            clientY: 240
        });
        expect(trackpadpan).not.toHaveBeenCalled();
    });

    test("repeated pixel-mode mouse wheel events do not flip a Windows desktop into trackpad mode", () => {
        const config = new InputConfig();
        try {
            config.detectionConfidence.trackpad = 0;
            config.isTrackpad = false;

            for (let i = 0; i < 10; i++) {
                config.updateTrackpadDetection({ deltaX: 0, deltaY: i % 2 === 0 ? -100 : 100, deltaMode: 0 });
            }

            expect(config.isTrackpad).toBe(false);
        } finally {
            config.cleanup();
        }
    });

    test("wheel still zooms when isTrackpad is true unless twoFingerPanEnabled is explicitly turned on", () => {
        const wheelzoom = jest.fn();
        const trackpadpan = jest.fn();
        handler.on("wheelzoom", wheelzoom);
        handler.on("trackpadpan", trackpadpan);

        handler.inputConfig.isTrackpad = true;
        handler.inputConfig.detectionConfidence.trackpad = 100;
        handler.handleWheel(makeWheelEvent({ deltaY: -100 }));
        expect(wheelzoom).toHaveBeenCalledTimes(1);
        expect(trackpadpan).not.toHaveBeenCalled();

        handler.inputConfig.config.camera.twoFingerPanEnabled = true;
        handler.handleWheel(makeWheelEvent({ deltaX: 10, deltaY: 20 }));
        expect(trackpadpan).toHaveBeenCalledTimes(1);
        expect(wheelzoom).toHaveBeenCalledTimes(1);
    });

    test("ctrl+wheel emits pinchzoom and prevents default", () => {
        const pinchzoom = jest.fn();
        const wheelzoom = jest.fn();
        handler.on("pinchzoom", pinchzoom);
        handler.on("wheelzoom", wheelzoom);

        const event = makeWheelEvent({ ctrlKey: true, deltaY: -50, clientX: 500, clientY: 350 });
        handler.handleWheel(event);

        expect(event.preventDefault).toHaveBeenCalledTimes(1);
        expect(pinchzoom).toHaveBeenCalledTimes(1);
        expect(wheelzoom).not.toHaveBeenCalled();
    });

    test("pure horizontal wheel without two-finger pan does not emit a zero-delta wheelzoom", () => {
        const wheelzoom = jest.fn();
        handler.on("wheelzoom", wheelzoom);

        handler.handleWheel(makeWheelEvent({ deltaX: 40, deltaY: 0 }));
        expect(wheelzoom).not.toHaveBeenCalled();
    });
});

test("every Ctrl key of the game's own table reaches the game, and those of the browser don't", () => {
    const handler = new InputHandler(document.createElement("canvas"));
    const heard = [];
    handler.on("keydown", ({ code }) => heard.push(code));
    const press = (chord) => {
        const code = chord.split("+").at(-1);
        const key = code.replace(/^(Key|Digit)/, "");
        const shiftKey = chord.includes("Shift");
        handler.eventListeners.get("keydown")({ code, key: shiftKey ? key : key.toLowerCase(), ctrlKey: true, shiftKey, altKey: false, metaKey: false });
    };
    const chords = KEY_ACTIONS.flatMap(({ keys = [], alt = [] }) => [...keys, ...alt]).filter((chord) => chord.startsWith("Ctrl+"));
    expect(chords).toContain("Ctrl+KeyG");
    chords.forEach(press);
    expect(heard).toHaveLength(chords.length);
    ["Ctrl+KeyF", "Ctrl+KeyT"].forEach(press);
    expect(heard).toHaveLength(chords.length);
    handler.destroy();
});

test("a button that is let go over a panel counts once, and only when it went down on the map", () => {
    const canvas = document.body.appendChild(document.createElement("canvas"));
    const panel = document.body.appendChild(document.createElement("button"));
    const handler = new InputHandler(canvas);
    const up = jest.fn();
    handler.on("mouseup", up);
    const mouse = (target, kind) => target.dispatchEvent(new MouseEvent(kind, { button: 0, bubbles: true }));
    mouse(panel, "mousedown");
    mouse(panel, "mouseup");
    expect(up).not.toHaveBeenCalled();
    mouse(canvas, "mousedown");
    mouse(panel, "mouseup");
    expect(up).toHaveBeenCalledTimes(1);
    mouse(canvas, "mousedown");
    mouse(canvas, "mouseup");
    expect(up).toHaveBeenCalledTimes(2);
    handler.destroy();
    mouse(panel, "mouseup");
    expect(up).toHaveBeenCalledTimes(2);
    canvas.remove();
    panel.remove();
});

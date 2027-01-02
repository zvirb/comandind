import { createDeviceProfile } from "../../core/deviceProfile.js";
import { cameraScroll } from "../cameraScroll.js";

test("menus stop edge drift without cancelling held keys, blur and teardown clear both", () => {
    const canvas = document.body.appendChild(document.createElement("canvas"));
    const panel = document.body.appendChild(document.createElement("aside"));
    const camera = { x: 42, targetX: 20, velocity: { x: 0, y: 0 }, getEffectiveEdgeSpeed: () => 5, edgeScrollMarginPx: 16 };
    const profile = createDeviceProfile({ win: window, doc: document, setting: "mouse" });
    const input = cameraScroll(camera, canvas, window, () => false, { deviceProfile: profile });
    const move = (node, x) => node.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: x, clientY: 100 }));
    move(canvas, 15);
    expect(camera.velocity.x).toBe(-5);
    move(panel, 2);
    expect(camera.velocity.x).toBe(0);
    expect(camera.targetX).toBe(42);
    move(panel, 1);
    expect(camera.velocity.x).toBe(-5);
    input.key("x", 10);
    move(panel, 10);
    expect(camera.velocity.x).toBe(10);
    window.dispatchEvent(new Event("blur"));
    expect(camera.velocity.x).toBe(0);
    input.destroy();
    profile.destroy();
    move(canvas, 1);
    expect(camera.velocity.x).toBe(0);
    canvas.remove();
    panel.remove();
});

test("behind an open menu the edges don't move the map", () => {
    const camera = { x: 42, targetX: 42, velocity: { x: 0, y: 0 }, getEffectiveEdgeSpeed: () => 5, edgeScrollMarginPx: 16 };
    let menuOpen = true;
    const profile = createDeviceProfile({ win: window, doc: document, setting: "mouse" });
    const input = cameraScroll(camera, null, window, () => menuOpen, { deviceProfile: profile });
    const toEdge = () => document.body.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 0, clientY: 100 }));
    toEdge();
    expect(camera.velocity.x).toBe(0);
    menuOpen = false;
    toEdge();
    expect(camera.velocity.x).toBe(-5);
    input.destroy();
    profile.destroy();
});

test("touch controls and synthetic post-tap mouse events near edges never drift the camera", () => {
    const listeners = new Map();
    const win = {
        innerWidth: 863,
        innerHeight: 360,
        screen: { width: 863, height: 360 },
        document: { documentElement: { dataset: {} } },
        matchMedia: (q) => ({ matches: q === "(pointer: coarse)", addEventListener() {}, removeEventListener() {} }),
        PointerEvent: class PointerEvent {},
        addEventListener(type, fn) {
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type).add(fn);
        },
        removeEventListener(type, fn) {
            listeners.get(type)?.delete(fn);
        },
        dispatch(type, event) {
            for (const fn of [...(listeners.get(type) || [])]) fn(event);
        }
    };
    const canvas = { addEventListener() {}, removeEventListener() {} };
    const camera = { x: 100, y: 100, targetX: 100, targetY: 100, velocity: { x: 0, y: 0 }, getEffectiveEdgeSpeed: () => 12, edgeScrollMarginPx: 24 };
    const input = cameraScroll(camera, canvas, win);

    win.dispatch("touchstart", { touches: [{ clientX: 855, clientY: 350 }] });
    win.dispatch("mouseover", { clientX: 860, clientY: 355, target: canvas });
    win.dispatch("mousemove", { clientX: 0, clientY: 0, target: canvas });
    win.dispatch("mousemove", { clientX: 860, clientY: 355, target: canvas });
    expect(camera.velocity).toEqual({ x: 0, y: 0 });
    expect(camera.targetX).toBe(100);
    expect(camera.targetY).toBe(100);

    // Real mouse pointer movement on a desktop-sized fine-pointer window still edge-scrolls.
    win.dispatch("pointermove", { pointerType: "mouse", clientX: 5, clientY: 180 });
    win.dispatch("mousemove", { clientX: 5, clientY: 180, target: canvas });
    expect(camera.velocity.x).toBe(-12);

    input.destroy();
});

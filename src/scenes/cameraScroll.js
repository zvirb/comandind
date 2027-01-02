import { createDeviceProfile, getDeviceProfile } from "../core/deviceProfile.js";
import { edgeScrollVelocity } from "./gameInput.js";

/**
 * Track the pointer across DOM panels, independently of held movement keys.
 * While `isStill()`, such as behind an open menu, the edges don't move the map.
 * Touch controls never edge-scroll, and synthetic post-tap mouse events are ignored.
 */
export function cameraScroll(camera, canvas, win = window, isStill = () => false, options = {}) {
    const existing = options.deviceProfile || getDeviceProfile(win);
    const profile = existing || createDeviceProfile({ win, doc: win?.document });
    const ownsProfile = !existing;
    const keys = { x: 0, y: 0 };
    let edge = { x: 0, y: 0 };
    function apply() {
        for (const axis of ["x", "y"]) {
            const speed = keys[axis] || edge[axis];
            // Stop interpolating towards an old edge target on entry to a panel.
            if (!speed && camera.velocity[axis]) {
                if (axis === "x") camera.targetX = camera.x;
                else camera.targetY = camera.y;
            }
            camera.velocity[axis] = speed;
        }
    }
    const unsubscribeProfile = profile.subscribe(({ controls }) => {
        if (controls === "touch" && (edge.x || edge.y)) {
            edge = { x: 0, y: 0 };
            apply();
        }
    });
    function move(event) {
        if (profile.getControls() === "touch" || profile.isSyntheticTouchMouse(event)) {
            if (edge.x || edge.y) {
                edge = { x: 0, y: 0 };
                apply();
            }
            return;
        }
        edge = isStill() ? { x: 0, y: 0 } : edgeScrollVelocity(event.clientX, event.clientY, win.innerWidth, win.innerHeight,
            camera.getEffectiveEdgeSpeed(), event.target === canvas ? camera.edgeScrollMarginPx : 2);
        apply();
    }
    function leave(event) {
        if (!event.relatedTarget) {
            edge = { x: 0, y: 0 };
            apply();
        }
    }
    function reset() {
        keys.x = keys.y = 0;
        edge = { x: 0, y: 0 };
        apply();
    }
    const listeners = { mousemove: move, mouseover: move, mouseout: leave, blur: reset };
    for (const [name, fn] of Object.entries(listeners)) win.addEventListener(name, fn, name !== "blur");
    canvas?.addEventListener?.("blur", reset);
    return {
        reset,
        key(axis, value) {
            keys[axis] = value;
            apply();
        },
        destroy() {
            unsubscribeProfile();
            if (ownsProfile) profile.destroy();
            for (const [name, fn] of Object.entries(listeners)) win.removeEventListener(name, fn, name !== "blur");
            canvas?.removeEventListener?.("blur", reset);
            reset();
        }
    };
}

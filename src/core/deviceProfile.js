/**
 * Device layout and active control-mode detection (UI60 / DS30 section 2).
 *
 * Uses pointer precision and screen short side, never navigator.userAgent or
 * navigator.platform. Pure ESM with no top-level DOM side effects so every
 * classification rule runs directly in Node tests.
 */

export const CONTROL_MODES = Object.freeze(["auto", "touch", "mouse"]);
export const DEVICE_LAYOUTS = Object.freeze(["computer", "tablet", "phone"]);
export const TABLET_MIN_SHORT_SIDE_PX = 600;
export const SYNTHETIC_MOUSE_GUARD_MS = 800;

const SYNTHETIC_MOUSE_RADIUS_PX = 24;
const profilesByWindow = new WeakMap();
let defaultProfile = null;

/** Normalize a stored controls preference to `"auto" | "touch" | "mouse"`. */
export function sanitizeControlMode(mode) {
    return CONTROL_MODES.includes(mode) ? mode : "auto";
}

/**
 * Classify layout from primary pointer precision and viewport dimensions.
 * Fine pointer -> `"computer"`; coarse with short side >= 600 px -> `"tablet"`;
 * coarse with short side < 600 px -> `"phone"`.
 */
export function classifyDeviceLayout({ coarse = false, width = 1280, height = 720 } = {}) {
    if (!coarse) return "computer";
    const safeW = Math.max(0, Number(width) || 0);
    const safeH = Math.max(0, Number(height) || 0);
    const shortSide = Math.min(safeW, safeH);
    return shortSide >= TABLET_MIN_SHORT_SIDE_PX ? "tablet" : "phone";
}

/** Resolve active controls (`"touch" | "mouse"`) from preference, last input, and primary pointer. */
export function resolveActiveControls({ setting = "auto", lastInput = null, coarse = false } = {}) {
    const mode = sanitizeControlMode(setting);
    if (mode === "touch") return "touch";
    if (mode === "mouse") return "mouse";
    if (lastInput === "touch" || lastInput === "mouse") return lastInput;
    return coarse ? "touch" : "mouse";
}

/** Read pointer coarseness and viewport dimensions without inspecting the user agent. */
export function readWindowSignals(win = null) {
    const target = win ?? (typeof window !== "undefined" ? window : null);
    const coarse = Boolean(target?.matchMedia?.("(pointer: coarse)")?.matches);
    const width = Number(target?.innerWidth) || Number(target?.screen?.width) || 1280;
    const height = Number(target?.innerHeight) || Number(target?.screen?.height) || 720;
    return { coarse, width, height };
}

function isEditableTarget(target) {
    if (!target || typeof target !== "object") return false;
    const tag = String(target.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
    return target.isContentEditable === true || target.getAttribute?.("contenteditable") === "true";
}

function isGameSurfaceTarget(target) {
    if (!target || typeof target !== "object") return false;
    const tag = String(target.tagName || "").toUpperCase();
    if (tag === "CANVAS") return true;
    if (typeof target.closest === "function" && target.closest("#game-container")) return true;
    return target.id === "game-container";
}

/**
 * Create a live device-profile controller bound to `win` and `doc`.
 * `controls` updates immediately with the last real input; `layout` changes
 * only on screen/pointer media changes so panels never jump during play.
 */
export function createDeviceProfile({
    win = typeof window !== "undefined" ? window : null,
    doc = win?.document ?? (typeof document !== "undefined" ? document : null),
    setting = "auto",
    now = () => Date.now()
} = {}) {
    let mode = sanitizeControlMode(setting);
    let signals = readWindowSignals(win);
    let layout = classifyDeviceLayout(signals);
    let orientation = signals.width >= signals.height ? "landscape" : "portrait";
    let lastInput = null;
    let controls = resolveActiveControls({ setting: mode, lastInput, coarse: signals.coarse });
    let lastTouchAt = -Infinity;
    let lastTouchX = NaN;
    let lastTouchY = NaN;
    const listeners = new Set();

    function applyDataset() {
        const root = doc?.documentElement;
        if (root?.dataset) {
            root.dataset.layout = layout;
            root.dataset.controls = controls;
        }
    }

    function getState() {
        return {
            layout,
            controls,
            orientation,
            setting: mode,
            coarse: signals.coarse,
            width: signals.width,
            height: signals.height,
            lastInput
        };
    }

    function emit() {
        const snapshot = getState();
        for (const listener of [...listeners]) {
            try {
                listener(snapshot);
            } catch {
                // Keep notifying remaining listeners
            }
        }
    }

    function updateControlsOnly() {
        const nextControls = resolveActiveControls({ setting: mode, lastInput, coarse: signals.coarse });
        if (nextControls !== controls) {
            controls = nextControls;
            applyDataset();
            emit();
        }
    }

    function recordTouch(event) {
        const point = event?.touches?.[0] ?? event?.changedTouches?.[0] ?? event;
        lastTouchAt = now();
        if (Number.isFinite(point?.clientX) && Number.isFinite(point?.clientY)) {
            lastTouchX = point.clientX;
            lastTouchY = point.clientY;
        }
        lastInput = "touch";
        updateControlsOnly();
    }

    function isSyntheticTouchMouse(event) {
        if (event?.sourceCapabilities?.firesTouchEvents) return true;
        const age = now() - lastTouchAt;
        if (age >= 0 && age < SYNTHETIC_MOUSE_GUARD_MS) {
            if (!Number.isFinite(event?.clientX) || !Number.isFinite(event?.clientY)) return true;
            if (event.clientX === 0 && event.clientY === 0) return true;
            if (Number.isFinite(lastTouchX) && Math.hypot(event.clientX - lastTouchX, event.clientY - lastTouchY) <= SYNTHETIC_MOUSE_RADIUS_PX) {
                return true;
            }
        }
        return false;
    }

    function onTouch(event) {
        recordTouch(event);
    }

    function onPointer(event) {
        const type = event?.pointerType;
        if (type === "touch" || type === "pen") {
            recordTouch(event);
        } else if (type === "mouse" && !isSyntheticTouchMouse(event)) {
            lastTouchAt = -Infinity;
            lastInput = "mouse";
            updateControlsOnly();
        }
    }

    function onMouse(event) {
        if (typeof win?.PointerEvent === "function" && lastTouchAt > -Infinity) return;
        if (isSyntheticTouchMouse(event)) return;
        lastInput = "mouse";
        updateControlsOnly();
    }

    function onContextMenu(event) {
        if (controls !== "touch") return;
        if (isEditableTarget(event?.target)) return;
        if (isGameSurfaceTarget(event?.target)) {
            event.preventDefault();
        }
    }

    function onScreenChange() {
        signals = readWindowSignals(win);
        const nextLayout = classifyDeviceLayout(signals);
        const nextOrientation = signals.width >= signals.height ? "landscape" : "portrait";
        const nextControls = resolveActiveControls({ setting: mode, lastInput, coarse: signals.coarse });
        if (nextLayout !== layout || nextOrientation !== orientation || nextControls !== controls) {
            layout = nextLayout;
            orientation = nextOrientation;
            controls = nextControls;
            applyDataset();
            emit();
        }
    }

    applyDataset();

    const coarseMedia = win?.matchMedia?.("(pointer: coarse)") ?? null;
    const passiveCapture = { capture: true, passive: true };
    if (win?.addEventListener) {
        win.addEventListener("touchstart", onTouch, passiveCapture);
        win.addEventListener("touchmove", onTouch, passiveCapture);
        win.addEventListener("touchend", onTouch, passiveCapture);
        win.addEventListener("pointerdown", onPointer, passiveCapture);
        win.addEventListener("pointermove", onPointer, passiveCapture);
        win.addEventListener("mousedown", onMouse, passiveCapture);
        win.addEventListener("mousemove", onMouse, passiveCapture);
        win.addEventListener("contextmenu", onContextMenu, true);
        win.addEventListener("resize", onScreenChange);
        win.addEventListener("orientationchange", onScreenChange);
    }
    coarseMedia?.addEventListener?.("change", onScreenChange);

    return {
        getState,
        getControls: () => controls,
        getLayout: () => layout,
        getSetting: () => mode,
        setSetting(nextMode) {
            const clean = sanitizeControlMode(nextMode);
            if (clean === mode) return;
            mode = clean;
            const nextControls = resolveActiveControls({ setting: mode, lastInput, coarse: signals.coarse });
            if (nextControls !== controls) {
                controls = nextControls;
                applyDataset();
            }
            emit();
        },
        isSyntheticTouchMouse,
        subscribe(listener) {
            if (typeof listener !== "function") return () => {};
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        destroy() {
            listeners.clear();
            if (win?.removeEventListener) {
                win.removeEventListener("touchstart", onTouch, true);
                win.removeEventListener("touchmove", onTouch, true);
                win.removeEventListener("touchend", onTouch, true);
                win.removeEventListener("pointerdown", onPointer, true);
                win.removeEventListener("pointermove", onPointer, true);
                win.removeEventListener("mousedown", onMouse, true);
                win.removeEventListener("mousemove", onMouse, true);
                win.removeEventListener("contextmenu", onContextMenu, true);
                win.removeEventListener("resize", onScreenChange);
                win.removeEventListener("orientationchange", onScreenChange);
            }
            coarseMedia?.removeEventListener?.("change", onScreenChange);
        }
    };
}

/** Install (or update) the singleton device profile for `win`. */
export function installDeviceProfile({
    win = typeof window !== "undefined" ? window : null,
    doc = win?.document ?? (typeof document !== "undefined" ? document : null),
    setting = undefined
} = {}) {
    if (win && profilesByWindow.has(win)) {
        const existing = profilesByWindow.get(win);
        if (setting !== undefined) existing.setSetting(setting);
        return existing;
    }
    if (!win && defaultProfile) {
        if (setting !== undefined) defaultProfile.setSetting(setting);
        return defaultProfile;
    }
    const profile = createDeviceProfile({ win, doc, setting: setting ?? "auto" });
    if (win && (typeof win === "object" || typeof win === "function")) {
        profilesByWindow.set(win, profile);
    }
    if (!defaultProfile || (typeof window !== "undefined" && win === window)) {
        defaultProfile = profile;
    }
    return profile;
}

/** Return the installed device profile for `win`, or `null`. */
export function getDeviceProfile(win = typeof window !== "undefined" ? window : null) {
    if (win && profilesByWindow.has(win)) return profilesByWindow.get(win);
    if (!win || (typeof window !== "undefined" && win === window)) return defaultProfile;
    return null;
}

/** Current layout (`"computer" | "tablet" | "phone"`). */
export function getDeviceLayout(win = typeof window !== "undefined" ? window : null) {
    const profile = getDeviceProfile(win);
    if (profile) return profile.getLayout();
    return classifyDeviceLayout(readWindowSignals(win));
}

/** Current active controls (`"touch" | "mouse"`). */
export function getActiveControls(win = typeof window !== "undefined" ? window : null) {
    const profile = getDeviceProfile(win);
    if (profile) return profile.getControls();
    return resolveActiveControls({ coarse: readWindowSignals(win).coarse });
}

/** Apply the user's `Controls` setting (`"auto" | "touch" | "mouse"`) to the installed profile. */
export function setControlModePreference(mode, win = typeof window !== "undefined" ? window : null) {
    getDeviceProfile(win)?.setSetting(mode);
}

/** Subscribe to layout/controls/orientation changes on the installed profile. */
export function subscribeDeviceProfile(listener, win = typeof window !== "undefined" ? window : null) {
    return getDeviceProfile(win)?.subscribe(listener) ?? (() => {});
}

/**
 * Persistent game settings model: controls, hotkeys, sound, display,
 * accessibility, and advisor (UI09, DS21, DS22, AU01, M08).
 *
 * Pure module: no DOM, CSS, or PixiJS imports so every validation, rebind,
 * swap, and persistence rule is unit-tested in Node.
 */

import {
    AUDIO_BUSES,
    DEFAULT_BUS_VOLUMES,
    clampVolume,
    saveAudioSettings
} from "../audio/audioSettings.js";
import { clampScrollMultiplier } from "../core/cameraMath.js";
import { UI_SCALES } from "../theme/layout.js";

export const SETTINGS_STORAGE_KEY = "cit.settings.v1";

export const SETTINGS_TABS = Object.freeze([
    Object.freeze({ id: "controls", label: "Controls" }),
    Object.freeze({ id: "hotkeys", label: "Hotkeys" }),
    Object.freeze({ id: "sound", label: "Sound" }),
    Object.freeze({ id: "display", label: "Display" }),
    Object.freeze({ id: "accessibility", label: "Accessibility" }),
    Object.freeze({ id: "advisor", label: "Advisor" })
]);

export const QUALITY_LEVELS = Object.freeze(["low", "medium", "high"]);
export const COLOR_VISION_MODES = Object.freeze(["off", "deuteranopia", "protanopia", "tritanopia", "grey"]);
export const HEALTH_BAR_MODES = Object.freeze(["smart", "always", "damaged"]);

export const DEFAULT_HOTKEYS = Object.freeze({
    pause: "KeyP",
    attackMove: "KeyA",
    stop: "KeyS",
    hold: "KeyH",
    guard: "KeyG",
    centerHq: "KeyQ",
    mute: "KeyM",
    tabBase: "F1",
    tabDefence: "F2",
    tabInfantry: "F3",
    tabVehicle: "F4",
    tabAir: "F5"
});

export const HOTKEY_LABELS = Object.freeze({
    pause: "Pause match",
    attackMove: "Attack-move",
    stop: "Stop units",
    hold: "Hold position",
    guard: "Guard area",
    centerHq: "Center on HQ",
    mute: "Mute all audio",
    tabBase: "Build tab: Base",
    tabDefence: "Build tab: Defence",
    tabInfantry: "Build tab: Infantry",
    tabVehicle: "Build tab: Vehicle",
    tabAir: "Build tab: Air"
});

export function defaultSection(section) {
    switch (section) {
    case "controls":
        return { scrollSpeed: 1.0, edgeScroll: true, invertZoom: false };
    case "hotkeys":
        return { ...DEFAULT_HOTKEYS };
    case "sound":
        return { muted: false, volumes: { ...DEFAULT_BUS_VOLUMES } };
    case "display":
        return { uiScale: 1, quality: "high", showFps: false };
    case "accessibility":
        return { colorVision: "off", healthBars: "smart", reducedMotion: false, shapeCues: true };
    case "advisor":
        return { enabled: true, endpoint: "http://localhost:11434" };
    default:
        throw new Error(`Unknown settings section: ${String(section)}`);
    }
}

/** Create a sanitized complete settings object merging defaults. */
export function createSettings(raw = {}) {
    const src = raw && typeof raw === "object" ? raw : {};

    const c = src.controls || {};
    const controls = {
        scrollSpeed: Number(clampScrollMultiplier(Number(c.scrollSpeed ?? 1)).toFixed(2)),
        edgeScroll: c.edgeScroll !== false,
        invertZoom: Boolean(c.invertZoom)
    };

    const hk = src.hotkeys || {};
    const hotkeys = {};
    for (const action of Object.keys(DEFAULT_HOTKEYS)) {
        const val = hk[action];
        hotkeys[action] = typeof val === "string" && val.length > 0 ? val : DEFAULT_HOTKEYS[action];
    }

    const s = src.sound || {};
    const rawVolumes = s.volumes || {};
    const volumes = {};
    for (const bus of AUDIO_BUSES) {
        volumes[bus] = clampVolume(rawVolumes[bus], DEFAULT_BUS_VOLUMES[bus]);
    }
    const sound = {
        muted: Boolean(s.muted),
        volumes
    };

    const d = src.display || {};
    const uiScale = UI_SCALES.includes(Number(d.uiScale)) ? Number(d.uiScale) : 1;
    const display = {
        uiScale,
        quality: QUALITY_LEVELS.includes(d.quality) ? d.quality : "high",
        showFps: Boolean(d.showFps)
    };

    const a = src.accessibility || {};
    const accessibility = {
        colorVision: COLOR_VISION_MODES.includes(a.colorVision) ? a.colorVision : "off",
        healthBars: HEALTH_BAR_MODES.includes(a.healthBars) ? a.healthBars : "smart",
        reducedMotion: Boolean(a.reducedMotion),
        shapeCues: a.shapeCues !== false
    };

    const adv = src.advisor || {};
    const advisor = {
        enabled: adv.enabled !== false,
        endpoint: typeof adv.endpoint === "string" && adv.endpoint.trim() ? adv.endpoint.trim() : "http://localhost:11434"
    };

    return { controls, hotkeys, sound, display, accessibility, advisor };
}

/** Reset a single settings tab (`Reset this page`, DS21). */
export function resetSettingsSection(settings, section) {
    const next = createSettings(settings);
    next[section] = defaultSection(section);
    return next;
}

/** Check if `keyCode` is already bound to another hotkey action. */
export function findHotkeyConflict(hotkeys, action, keyCode) {
    for (const [otherAction, boundKey] of Object.entries(hotkeys || {})) {
        if (otherAction !== action && boundKey === keyCode) {
            return otherAction;
        }
    }
    return null;
}

/**
 * Attempt to rebind `action` to `keyCode`.
 * Returns `{ ok: true, conflict: null }` on success, or
 * `{ ok: false, conflict: otherAction, keyCode }` without mutating when duplicated.
 */
export function rebindHotkey(settings, action, keyCode) {
    if (!(action in DEFAULT_HOTKEYS)) {
        throw new Error(`Unknown hotkey action: ${String(action)}`);
    }
    if (typeof keyCode !== "string" || keyCode.length === 0) {
        return { ok: false, conflict: null, keyCode: null };
    }
    const conflict = findHotkeyConflict(settings.hotkeys, action, keyCode);
    if (conflict) {
        return { ok: false, conflict, keyCode };
    }
    settings.hotkeys[action] = keyCode;
    return { ok: true, conflict: null, keyCode };
}

/** Swap the bound keys of two hotkey actions (DS21 conflict resolution). */
export function swapHotkeys(settings, actionA, actionB) {
    if (!(actionA in DEFAULT_HOTKEYS) || !(actionB in DEFAULT_HOTKEYS)) {
        throw new Error(`Unknown hotkey action(s): ${String(actionA)}, ${String(actionB)}`);
    }
    const tmp = settings.hotkeys[actionA];
    settings.hotkeys[actionA] = settings.hotkeys[actionB];
    settings.hotkeys[actionB] = tmp;
    return settings;
}

/** Format a KeyboardEvent `code` into a concise player-facing key cap label. */
export function formatKeyLabel(code) {
    if (!code) return "";
    if (code.startsWith("Key")) return code.slice(3);
    if (code.startsWith("Digit")) return code.slice(5);
    return code;
}

/** Load persisted settings from Storage safely, recovering defaults on errors. */
export function loadSettings(storage = (typeof localStorage !== "undefined" ? localStorage : null)) {
    if (!storage || typeof storage.getItem !== "function") {
        return createSettings();
    }
    try {
        const raw = storage.getItem(SETTINGS_STORAGE_KEY);
        if (!raw) return createSettings();
        return createSettings(JSON.parse(raw));
    } catch {
        return createSettings();
    }
}

/** Persist settings to Storage and mirror sound settings into AU01's key. */
export function saveSettings(settings, storage = (typeof localStorage !== "undefined" ? localStorage : null)) {
    const clean = createSettings(settings);
    if (!storage || typeof storage.setItem !== "function") return false;
    try {
        storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(clean));
        saveAudioSettings(clean.sound, storage);
        return true;
    } catch {
        return false;
    }
}

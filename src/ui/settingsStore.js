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
import {
    DEFAULT_KEY_SET,
    KEY_SETS,
    canChangeKey,
    changedKeys,
    changesFromOldKeys,
    fixedOwner,
    isBrowserChord,
    isKeySet,
    keyConflict,
    resolveKeys
} from "../core/keyMap.js";
import { CONTROL_MODES, sanitizeControlMode } from "../core/deviceProfile.js";
import { CUTSCENE_MODES } from "../campaign/cutsceneTiming.js";
import { PICTURE_SET_CHOICES } from "../rendering/phoneBudget.js";
import { UI_SCALES } from "../theme/layout.js";
import { DEFAULT_OLLAMA, SERVICE_IDS, cleanEndpoint } from "../ai/commander/modelServices.js";

export { CONTROL_MODES, PICTURE_SET_CHOICES };

export const SETTINGS_STORAGE_KEY = "cit.settings.v1";

export const SETTINGS_TABS = Object.freeze([
    Object.freeze({ id: "controls", label: "Controls" }),
    Object.freeze({ id: "hotkeys", label: "Hotkeys" }),
    Object.freeze({ id: "sound", label: "Sound" }),
    Object.freeze({ id: "display", label: "Display" }),
    Object.freeze({ id: "accessibility", label: "Accessibility" }),
    Object.freeze({ id: "advisor", label: "AI models" })
]);

export const QUALITY_LEVELS = Object.freeze(["low", "medium", "high"]);
export const COLOR_VISION_MODES = Object.freeze(["off", "deuteranopia", "protanopia", "tritanopia", "grey"]);
export const HEALTH_BAR_MODES = Object.freeze(["smart", "always", "damaged"]);
export const SHORTAGE_WARNING_MODES = Object.freeze(["voice", "text", "off"]);
/** How often you overhear people in towns (VO12). */
export const TALK_MODES = Object.freeze(["often", "seldom", "off"]);

/** So many answers of a model in one match. */
export const MODEL_LIMITS = Object.freeze([50, 100, 200, 500, 1000]);

/** Every key that a player can change, by action (core/keyMap.js). */
export const DEFAULT_HOTKEYS = KEY_SETS[DEFAULT_KEY_SET].keys;

export function defaultSection(section) {
    switch (section) {
    case "controls":
        return { mode: "auto", scrollSpeed: 1.0, edgeScroll: true, invertZoom: false, pauseWhenHidden: true };
    case "hotkeys":
        return { ...DEFAULT_HOTKEYS };
    case "sound":
        return { muted: false, volumes: { ...DEFAULT_BUS_VOLUMES }, shortageWarnings: "voice", talk: "often" };
    case "display":
        return { uiScale: 1, quality: "high", pictureSet: "auto", showFps: false, cutscenes: "auto", cutsceneText: true };
    case "accessibility":
        return { colorVision: "off", healthBars: "smart", reducedMotion: false, shapeCues: true };
    case "advisor":
        return { service: "off", endpoint: DEFAULT_OLLAMA, model: "", limit: 200 };
    default:
        throw new Error(`Unknown settings section: ${String(section)}`);
    }
}

/** Create a sanitized complete settings object merging defaults. */
export function createSettings(raw = {}) {
    const src = raw && typeof raw === "object" ? raw : {};

    const c = src.controls || {};
    const controls = {
        mode: sanitizeControlMode(c.mode),
        scrollSpeed: Number(clampScrollMultiplier(Number(c.scrollSpeed ?? 1)).toFixed(2)),
        edgeScroll: c.edgeScroll !== false,
        invertZoom: Boolean(c.invertZoom),
        pauseWhenHidden: c.pauseWhenHidden !== false
    };

    // Settings from before the key map have no set, and write down every key under its old name
    const keySet = isKeySet(src.keySet) ? src.keySet : DEFAULT_KEY_SET;
    const hotkeys = resolveKeys(keySet, src.keySet === undefined ? changesFromOldKeys(src.hotkeys) : src.hotkeys);

    const s = src.sound || {};
    const rawVolumes = s.volumes || {};
    const volumes = {};
    for (const bus of AUDIO_BUSES) {
        volumes[bus] = clampVolume(rawVolumes[bus], DEFAULT_BUS_VOLUMES[bus]);
    }
    const sound = {
        muted: Boolean(s.muted),
        volumes,
        shortageWarnings: SHORTAGE_WARNING_MODES.includes(s.shortageWarnings) ? s.shortageWarnings : "voice",
        talk: TALK_MODES.includes(s.talk) ? s.talk : "often"
    };

    const d = src.display || {};
    const uiScale = UI_SCALES.includes(Number(d.uiScale)) ? Number(d.uiScale) : 1;
    const display = {
        uiScale,
        quality: QUALITY_LEVELS.includes(d.quality) ? d.quality : "high",
        pictureSet: PICTURE_SET_CHOICES.includes(d.pictureSet) ? d.pictureSet : "auto",
        showFps: Boolean(d.showFps),
        cutscenes: CUTSCENE_MODES.includes(d.cutscenes) ? d.cutscenes : "auto",
        cutsceneText: d.cutsceneText !== false
    };

    const a = src.accessibility || {};
    const accessibility = {
        colorVision: COLOR_VISION_MODES.includes(a.colorVision) ? a.colorVision : "off",
        healthBars: HEALTH_BAR_MODES.includes(a.healthBars) ? a.healthBars : "smart",
        reducedMotion: Boolean(a.reducedMotion),
        shapeCues: a.shapeCues !== false
    };

    const adv = src.advisor || {};
    // A key is never here: src/ai/commander/modelKeys.js keeps it apart
    const advisor = {
        service: SERVICE_IDS.includes(adv.service) ? adv.service : "off",
        endpoint: cleanEndpoint(adv.endpoint) ?? DEFAULT_OLLAMA,
        model: typeof adv.model === "string" ? adv.model.trim().slice(0, 120) : "",
        limit: MODEL_LIMITS.includes(Number(adv.limit)) ? Number(adv.limit) : 200
    };

    return { controls, keySet, hotkeys, sound, display, accessibility, advisor };
}

/** Reset a single settings tab (`Reset this page`, DS21). */
export function resetSettingsSection(settings, section) {
    const next = createSettings(settings);
    next[section] = defaultSection(section);
    if (section === "hotkeys") next.keySet = DEFAULT_KEY_SET;
    return next;
}

/** Take over a ready-made set of keys. It replaces the player's own changes. */
export function chooseKeySet(settings, keySet) {
    if (!isKeySet(keySet)) throw new Error(`Unknown key set: ${String(keySet)}`);
    settings.keySet = keySet;
    settings.hotkeys = resolveKeys(keySet);
    return settings;
}

/**
 * Attempt to give `action` the chord `keyCode`. Returns `{ ok: true }`, or without a change
 * `{ ok: false }` with `conflict`, the action that has the key and may swap, or with
 * `reason`: "browser" when the game never gets that key, "fixed" when `owner` always keeps it.
 */
export function rebindHotkey(settings, action, keyCode) {
    if (!canChangeKey(action)) {
        throw new Error(`Unknown hotkey action: ${String(action)}`);
    }
    if (typeof keyCode !== "string" || keyCode.length === 0) {
        return { ok: false, conflict: null, keyCode: null };
    }
    if (isBrowserChord(keyCode)) return { ok: false, conflict: null, reason: "browser", keyCode };
    const owner = fixedOwner(action, keyCode);
    if (owner) return { ok: false, conflict: null, reason: "fixed", owner, keyCode };
    const conflict = keyConflict(settings.hotkeys, action, keyCode);
    if (conflict) {
        return { ok: false, conflict, keyCode };
    }
    settings.hotkeys[action] = keyCode;
    return { ok: true, conflict: null, keyCode };
}

/** Swap the bound keys of two hotkey actions (DS21 conflict resolution). */
export function swapHotkeys(settings, actionA, actionB) {
    if (!canChangeKey(actionA) || !canChangeKey(actionB)) {
        throw new Error(`Unknown hotkey action(s): ${String(actionA)}, ${String(actionB)}`);
    }
    const tmp = settings.hotkeys[actionA];
    settings.hotkeys[actionA] = settings.hotkeys[actionB];
    settings.hotkeys[actionB] = tmp;
    return settings;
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

/** Persist settings to Storage, mirror sound settings into AU01's key, and notify live listeners. */
export function saveSettings(settings, storage = (typeof localStorage !== "undefined" ? localStorage : null)) {
    const clean = createSettings(settings);
    let saved = false;
    if (storage && typeof storage.setItem === "function") {
        try {
            storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ ...clean, hotkeys: changedKeys(clean.keySet, clean.hotkeys) }));
            saveAudioSettings(clean.sound, storage);
            saved = true;
        } catch {
            saved = false;
        }
    }
    notifySettings(clean);
    return saved;
}

const settingsListeners = new Set();

/** Subscribe to live settings changes across menus, match, and editor. Returns unsubscribe fn. */
export function subscribeSettings(listener) {
    if (typeof listener !== "function") return () => {};
    settingsListeners.add(listener);
    return () => settingsListeners.delete(listener);
}

/** Broadcast sanitized settings to every live subscriber. */
export function notifySettings(settings) {
    const clean = createSettings(settings);
    for (const listener of [...settingsListeners]) {
        try {
            listener(clean);
        } catch {
            // Keep notifying remaining listeners
        }
    }
    return clean;
}

/** Shape cues stay forced on whenever a colour-vision mode is active (DS22 / UI29). */
export function effectiveShapeCues(settings) {
    const a = settings?.accessibility;
    if (!a) return true;
    return Boolean(a.shapeCues) || (Boolean(a.colorVision) && a.colorVision !== "off");
}

/** Every live stored setting leaf path and the runtime consumer that reads it (UI29 gate). */
export const SETTING_READERS = Object.freeze({
    "advisor.service": "src/scenes/groupCommands.js",
    "advisor.endpoint": "src/ai/commander/modelServices.js",
    "advisor.model": "src/scenes/groupCommands.js",
    "advisor.limit": "src/ai/commander/Commander.js",
    "controls.mode": "setControlModePreference + SettingsScreen + GameScene.applySettings -> deviceProfile",
    "controls.scrollSpeed": "GameScene.applySettings -> Camera.setScrollSpeedMultiplier",
    "controls.edgeScroll": "GameScene.applySettings -> Camera.setEdgeScrollEnabled",
    "controls.invertZoom": "GameScene.applySettings -> GameScene.invertZoom wheelzoom handler",
    "controls.pauseWhenHidden": "GameScene.applySettings -> GameScene.pauseWhenHidden (MatchAttention)",
    keySet: "SettingsScreen / keyMap preset selector",
    "hotkeys.*": "GameScene.applySettings -> keyMap.use",
    "sound.muted": "GameAudio.applySettings -> AudioEngine.setMuted",
    "sound.volumes.master": "GameAudio.applySettings -> AudioEngine.setVolume('master')",
    "sound.volumes.music": "GameAudio.applySettings -> AudioEngine.setVolume('music')",
    "sound.volumes.effects": "GameAudio.applySettings -> AudioEngine.setVolume('effects')",
    "sound.volumes.nature": "GameAudio.applySettings -> AudioEngine.setVolume('nature')",
    "sound.volumes.voice": "GameAudio.applySettings -> AudioEngine.setVolume('voice')",
    "sound.volumes.ui": "GameAudio.applySettings -> AudioEngine.setVolume('ui')",
    "sound.shortageWarnings": "GameScene.applySettings -> shortageMode (playShortageAudio)",
    "sound.talk": "GameScene.applySettings -> TownTalkView",
    "display.uiScale": "applyTheme + PanelManager.setScale + Minimap.resize + MapEditorScreen",
    "display.pictureSet": "src/index.js + SettingsScreen + GameScene -> TextureAtlasManager.setPictureSet",
    "display.showFps": "GameScene.applySettings -> #fps-counter overlay",
    "display.cutscenes": "CutsceneScene -> chooseCutsceneForm",
    "display.cutsceneText": "CutsceneScene -> CutscenePlayer captions",
    "accessibility.colorVision": "applyTheme + theme/colors palettes + ResourceBar + players + SelectionSystem",
    "accessibility.healthBars": "GameScene.applySettings -> SelectionSystem.setHealthBarMode",
    "accessibility.reducedMotion": "applyTheme + Camera.setReducedMotion + Minimap.setReducedMotion",
    "accessibility.shapeCues": "effectiveShapeCues -> SelectionSystem.setShapeCues + Minimap.setShapeCues + setup/results tables"
});

/** Stored settings explicitly deferred to another queue row (hidden or pending). */
export const DEFERRED_SETTINGS = Object.freeze({
    "display.quality": "P04"
});

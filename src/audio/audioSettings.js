/**
 * Pure audio bus definitions, DS18 gain defaults, ducking math, and settings
 * persistence helpers (AU01, DS18).
 *
 * No Howler or DOM globals required so every calculation is unit-tested in Node.
 */

export const AUDIO_STORAGE_KEY = "cit.audio.settings.v1";

export const AUDIO_BUSES = Object.freeze([
    "master",
    "music",
    "effects",
    "nature",
    "voice",
    "ui"
]);

export const MAX_WORLD_SFX_VOICES = 24;
export const MIN_WEAPON_RETRIGGER_MS = 65;

/** Convert decibels to linear gain multiplier. */
export function dbToGain(db) {
    if (!Number.isFinite(db)) return 0;
    return Math.pow(10, db / 20);
}

/** Clamp a linear volume value to `[0, 1]`. */
export function clampVolume(value, fallback = 1) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(1, Math.max(0, num));
}

/** DS18 section 1 mix architecture defaults and ducking specs. */
export const DS18_BUS_SPECS = Object.freeze({
    master: Object.freeze({ defaultVolume: 0.8, defaultGainDb: 0, peakCeilingDb: -1.0, duckedBy: Object.freeze([]) }),
    effects: Object.freeze({
        defaultVolume: Number(dbToGain(-3).toFixed(2)), // 0.71
        defaultGainDb: -3,
        peakCeilingDb: -3.0,
        duckedBy: Object.freeze(["voice", "alert"])
    }),
    nature: Object.freeze({
        defaultVolume: Number(dbToGain(-9).toFixed(2)), // 0.35
        defaultGainDb: -9,
        peakCeilingDb: -6.0,
        duckedBy: Object.freeze(["voice", "alert"])
    }),
    ui: Object.freeze({
        defaultVolume: Number(dbToGain(-6).toFixed(2)), // 0.50
        defaultGainDb: -6,
        peakCeilingDb: -8.0,
        duckedBy: Object.freeze([])
    }),
    voice: Object.freeze({
        defaultVolume: 1.0,
        defaultGainDb: 0,
        peakCeilingDb: -2.0,
        duckedBy: Object.freeze([])
    }),
    music: Object.freeze({
        defaultVolume: Number(dbToGain(-12).toFixed(2)), // 0.25
        defaultGainDb: -12,
        peakCeilingDb: -10.0,
        duckedBy: Object.freeze(["voice", "alert"])
    })
});

export const DEFAULT_BUS_VOLUMES = Object.freeze(
    Object.fromEntries(AUDIO_BUSES.map((bus) => [bus, DS18_BUS_SPECS[bus].defaultVolume]))
);

export const DUCK_GAIN_DB = Object.freeze({
    musicUnderVoiceOrAlert: -6,
    natureUnderVoiceOrAlert: -6,
    effectsUnderVoice: -3,
    effectsUnderAlert: -4
});

/** Create a sanitized audio settings object merging defaults. */
export function createAudioSettings(overrides = {}) {
    const rawVolumes = overrides && typeof overrides.volumes === "object" ? overrides.volumes : {};
    const volumes = {};
    for (const bus of AUDIO_BUSES) {
        volumes[bus] = clampVolume(rawVolumes[bus], DEFAULT_BUS_VOLUMES[bus]);
    }
    return {
        muted: Boolean(overrides?.muted),
        volumes
    };
}

/**
 * Compute effective linear output gain for a bus given master volume, mute
 * state, and active DS18 ducking flags (`{ voiceActive, alertActive }`).
 * Note: UI SFX is NEVER ducked per DS18.
 */
export function computeEffectiveBusGain(bus, volumes, muted = false, ducking = {}) {
    if (muted || !AUDIO_BUSES.includes(bus)) return 0;
    const master = clampVolume(volumes?.master, DEFAULT_BUS_VOLUMES.master);
    if (bus === "master") return master;

    const base = clampVolume(volumes?.[bus], DEFAULT_BUS_VOLUMES[bus]);
    let duckMultiplier = 1;
    const voiceActive = Boolean(ducking?.voiceActive);
    const alertActive = Boolean(ducking?.alertActive);

    if (bus === "music" && (voiceActive || alertActive)) {
        duckMultiplier = dbToGain(DUCK_GAIN_DB.musicUnderVoiceOrAlert);
    } else if (bus === "nature" && (voiceActive || alertActive)) {
        duckMultiplier = dbToGain(DUCK_GAIN_DB.natureUnderVoiceOrAlert);
    } else if (bus === "effects") {
        if (alertActive) {
            duckMultiplier = dbToGain(DUCK_GAIN_DB.effectsUnderAlert);
        } else if (voiceActive) {
            duckMultiplier = dbToGain(DUCK_GAIN_DB.effectsUnderVoice);
        }
    }

    return master * base * duckMultiplier;
}

/** Load persisted audio settings safely from Storage (returns defaults on error). */
export function loadAudioSettings(storage = (typeof localStorage !== "undefined" ? localStorage : null)) {
    if (!storage || typeof storage.getItem !== "function") {
        return createAudioSettings();
    }
    try {
        const raw = storage.getItem(AUDIO_STORAGE_KEY);
        if (!raw) return createAudioSettings();
        return createAudioSettings(JSON.parse(raw));
    } catch {
        return createAudioSettings();
    }
}

/** Persist audio settings safely to Storage. Returns true on success. */
export function saveAudioSettings(settings, storage = (typeof localStorage !== "undefined" ? localStorage : null)) {
    if (!storage || typeof storage.setItem !== "function") return false;
    try {
        storage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(createAudioSettings(settings)));
        return true;
    } catch {
        return false;
    }
}

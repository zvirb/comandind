/**
 * Howler-backed audio engine and bus mixer (AU01, DS18).
 *
 * Exposes `master`, `music`, `effects`, `voice`, and `ui` buses with live
 * volume updates, DS18 ducking, mute toggle, persistent settings, browser
 * autoplay unlock, and world-SFX voice capping.
 */

import { Howl, Howler } from "howler";
import {
    AUDIO_BUSES,
    MAX_WORLD_SFX_VOICES,
    clampVolume,
    computeEffectiveBusGain,
    createAudioSettings,
    loadAudioSettings,
    saveAudioSettings
} from "./audioSettings.js";

export class AudioEngine {
    constructor({
        howler = Howler,
        createHowl = (opts) => new Howl(opts),
        storage = (typeof localStorage !== "undefined" ? localStorage : null),
        settings = null,
        maxWorldVoices = MAX_WORLD_SFX_VOICES
    } = {}) {
        this.howler = howler;
        this.createHowl = createHowl;
        this.storage = storage;
        this.maxWorldVoices = Math.max(1, Math.trunc(Number(maxWorldVoices) || MAX_WORLD_SFX_VOICES));

        this.settings = settings ? createAudioSettings(settings) : loadAudioSettings(this.storage);
        this.ducking = { voiceActive: false, alertActive: false };
        this.unlocked = false;

        this.sounds = new Map(); // id -> { id, bus, baseVolume, loop, howl }
        this.activeEffectInstances = []; // world sounds under way, oldest first: { id, soundId, howl, scale, priority }

        this.syncAllGains();
    }

    /** Get effective linear output gain for a bus (`master`..`ui`). */
    getEffectiveGain(bus) {
        return computeEffectiveBusGain(bus, this.settings.volumes, this.settings.muted, this.ducking);
    }

    /** Get configured slider volume `[0, 1]` for a bus. */
    getVolume(bus) {
        if (!AUDIO_BUSES.includes(bus)) {
            throw new Error(`Unknown audio bus: ${String(bus)}`);
        }
        return this.settings.volumes[bus];
    }

    /** Set a bus volume `[0, 1]`, sync active sounds, and persist settings. */
    setVolume(bus, volume) {
        if (!AUDIO_BUSES.includes(bus)) {
            throw new Error(`Unknown audio bus: ${String(bus)}`);
        }
        this.settings.volumes[bus] = clampVolume(volume, this.settings.volumes[bus]);
        this.syncAllGains();
        saveAudioSettings(this.settings, this.storage);
        return this.settings.volumes[bus];
    }

    /** Mute or unmute all audio and persist settings. */
    setMuted(muted) {
        this.settings.muted = Boolean(muted);
        this.syncAllGains();
        saveAudioSettings(this.settings, this.storage);
        return this.settings.muted;
    }

    toggleMute() {
        return this.setMuted(!this.settings.muted);
    }

    isMuted() {
        return this.settings.muted;
    }

    hasSound(id) {
        return this.sounds.has(id);
    }

    getBusOf(id) {
        return this.sounds.get(id)?.bus ?? null;
    }

    /** Update DS18 ducking flags (e.g. voice or P0 alert active). */
    setDucking({ voiceActive, alertActive } = {}) {
        if (voiceActive !== undefined) this.ducking.voiceActive = Boolean(voiceActive);
        if (alertActive !== undefined) this.ducking.alertActive = Boolean(alertActive);
        this.syncAllGains();
    }

    /** Return a JSON-safe snapshot of mixer state for UI / Settings screens. */
    getState() {
        return {
            muted: this.settings.muted,
            unlocked: this.unlocked,
            volumes: { ...this.settings.volumes },
            effectiveGains: Object.fromEntries(AUDIO_BUSES.map((b) => [b, this.getEffectiveGain(b)])),
            ducking: { ...this.ducking }
        };
    }

    /** Unlock Web Audio context after first user gesture (safe in headless/Node). */
    unlock() {
        this.unlocked = true;
        try {
            if (this.howler?.ctx && this.howler.ctx.state === "suspended" && typeof this.howler.ctx.resume === "function") {
                const maybePromise = this.howler.ctx.resume();
                if (maybePromise && typeof maybePromise.catch === "function") {
                    maybePromise.catch(() => {});
                }
            }
        } catch {
            // Safe no-op in environments without Web Audio
        }
        return this.unlocked;
    }

    /** Register a sound onto one of the 5 buses. */
    register(id, { bus = "effects", src = [], loop = false, volume = 1, howl = null, ...rest } = {}) {
        if (!id) throw new Error("Audio sound id is required");
        if (!AUDIO_BUSES.includes(bus) || bus === "master") {
            throw new Error(`Sound "${id}" must use bus music, effects, nature, voice, or ui (got "${String(bus)}")`);
        }
        const baseVolume = clampVolume(volume, 1);
        const instance = howl || this.createHowl({
            src: Array.isArray(src) ? src : [src],
            loop: Boolean(loop),
            volume: baseVolume * this.getEffectiveGain(bus),
            ...rest
        });
        const entry = { id, bus, baseVolume, loop: Boolean(loop), howl: instance };
        this.sounds.set(id, entry);
        return entry;
    }

    /**
     * Play a registered sound on its bus. When all world voices are in use, the
     * least important one makes room, among equals the quietest and then the
     * oldest; a sound that matters less than all of them is not played.
     */
    play(id, { volumeScale = 1, pan = null, priority = 1 } = {}) {
        const entry = this.sounds.get(id);
        if (!entry || !entry.howl) return null;

        const scale = clampVolume(volumeScale, 1);
        if (entry.bus === "effects" && this.activeEffectInstances.length >= this.maxWorldVoices) {
            const least = this.activeEffectInstances.reduce((a, b) => (
                b.priority < a.priority || (b.priority === a.priority && b.scale < a.scale) ? b : a
            ));
            if (priority < least.priority) return null;
            this.dropInstance(least);
            if (typeof least.howl.stop === "function") least.howl.stop(least.soundId);
        }

        const soundId = typeof entry.howl.play === "function" ? entry.howl.play() : 0;
        if (typeof entry.howl.volume === "function") {
            entry.howl.volume(entry.baseVolume * scale * this.getEffectiveGain(entry.bus), soundId);
        }
        if (pan !== null && Number.isFinite(pan) && typeof entry.howl.stereo === "function") {
            const clampedPan = Math.min(1, Math.max(-1, pan));
            entry.howl.stereo(clampedPan, soundId);
        }
        if (entry.bus === "effects" && soundId !== null && soundId !== undefined) {
            const instance = { id, soundId, howl: entry.howl, scale, priority };
            this.activeEffectInstances.push(instance);
            if (!entry.loop && typeof entry.howl.once === "function") entry.howl.once("end", () => this.dropInstance(instance), soundId);
        }
        return soundId;
    }

    dropInstance(instance) {
        this.activeEffectInstances = this.activeEffectInstances.filter((other) => other !== instance);
    }

    /** Stop one registered sound. */
    stop(id) {
        const entry = this.sounds.get(id);
        if (!entry?.howl || typeof entry.howl.stop !== "function") return;
        entry.howl.stop();
        if (entry.bus === "effects") {
            this.activeEffectInstances = this.activeEffectInstances.filter((inst) => inst.id !== id);
        }
    }

    /** Stop all sounds registered on a given bus. */
    stopBus(bus) {
        for (const entry of this.sounds.values()) {
            if (entry.bus === bus) {
                this.stop(entry.id);
            }
        }
    }

    /** Synchronize Howler global volume/mute and every registered sound's bus gain. */
    syncAllGains() {
        try {
            if (this.howler && typeof this.howler.mute === "function") {
                this.howler.mute(this.settings.muted);
            }
            if (this.howler && typeof this.howler.volume === "function") {
                this.howler.volume(this.settings.muted ? 0 : 1);
            }
        } catch {
            // Safe no-op in headless/mocked environments
        }

        // Sounds receive bus gain * baseVolume (master is applied via howler.volume when available,
        // or baked directly into sound.volume when running without a live master mixer).
        for (const entry of this.sounds.values()) {
            const busGain = this.settings.muted
                ? 0
                : this.getEffectiveGain(entry.bus);
            if (entry.howl && typeof entry.howl.volume === "function") {
                entry.howl.volume(entry.baseVolume * busGain);
            }
        }
        // What is far away stays quieter than the rest
        for (const { id, soundId, howl, scale } of this.activeEffectInstances) {
            if (scale < 1 && typeof howl.volume === "function") {
                howl.volume(this.sounds.get(id).baseVolume * scale * this.getEffectiveGain("effects"), soundId);
            }
        }
    }

    /** Unload all Howl instances and clear internal registries. */
    destroy() {
        for (const entry of this.sounds.values()) {
            if (entry.howl && typeof entry.howl.unload === "function") {
                entry.howl.unload();
            }
        }
        this.sounds.clear();
        this.activeEffectInstances = [];
    }
}

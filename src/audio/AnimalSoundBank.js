/**
 * Lazy-loaded open-source animal & nature sample bank with strict 5-voice cap
 * and non-repeating take selection (AU24, AU16, AU23).
 *
 * Uses `BASE_URL` so GitHub Pages `./` builds resolve audio files cleanly.
 */

import { BASE_URL } from "../utils/buildInfo.js";
import { createPan } from "./synth/webAudio.js";
import { ANIMAL_SPECIES_META, MAX_ANIMAL_VOICES, resolveAnimalSound } from "./animalSoundCatalog.js";

const FADE_STOP_SECONDS = 0.04;

function canPlayOpus() {
    if (typeof Audio !== "function") return true;
    try {
        return new Audio().canPlayType("audio/ogg; codecs=opus") !== "";
    } catch {
        return false;
    }
}

export class AnimalSoundBank {
    constructor({
        context = null,
        destination = null,
        engine = null,
        fetchImpl = (typeof fetch === "function" ? fetch.bind(globalThis) : null),
        baseUrl = BASE_URL,
        maxVoices = MAX_ANIMAL_VOICES,
        random = Math.random,
        useOpus = canPlayOpus()
    } = {}) {
        Object.assign(this, { context, destination, engine, fetchImpl, baseUrl, maxVoices, random, useOpus });
        this.manifest = null;
        this.manifestPromise = null;
        this.clipById = new Map();
        this.buffers = new Map(); // clipId -> AudioBuffer
        this.loading = new Map(); // clipId -> Promise<AudioBuffer | null>
        this.lastTake = new Map(); // "species:event" -> clipId
        this.active = []; // { clipId, source, gain, pan, priority, volume, startedAt }
        this.nextVoiceId = 1;
        this.destroyed = false;

        this.busGain = null;
        this.busLevel = 1;
        if (context && destination && typeof context.createGain === "function") {
            this.busGain = context.createGain();
            this.busGain.gain.value = 1;
            this.busGain.connect(destination);
            if (engine && typeof engine.register === "function") {
                engine.register("nature-animals", {
                    bus: "nature",
                    volume: 1,
                    loop: true,
                    howl: {
                        volume: (level) => this.setBusLevel(level),
                        stop: () => this.stopAll(),
                        unload: () => this.destroy()
                    }
                });
            }
        }
    }

    setBusLevel(level) {
        this.busLevel = Number.isFinite(level) ? Math.max(0, level) : 0;
        if (this.busGain?.gain) {
            if (typeof this.busGain.gain.setTargetAtTime === "function" && this.context) {
                this.busGain.gain.setTargetAtTime(this.busLevel, this.context.currentTime, 0.02);
            } else {
                this.busGain.gain.value = this.busLevel;
            }
        }
    }

    /** Load `assets/audio/animals/manifest.json` once on demand. */
    ensureManifest() {
        if (this.manifest) return Promise.resolve(this.manifest);
        if (this.manifestPromise) return this.manifestPromise;
        if (!this.fetchImpl) return Promise.resolve(null);
        const url = `${this.baseUrl}assets/audio/animals/manifest.json`;
        this.manifestPromise = this.fetchImpl(url)
            .then((res) => (res?.ok ? res.json() : null))
            .then((doc) => {
                if (!doc || this.destroyed) return null;
                this.manifest = doc;
                this.clipById.clear();
                for (const clip of doc.clips || []) {
                    this.clipById.set(clip.id, clip);
                }
                return doc;
            })
            .catch(() => null);
        return this.manifestPromise;
    }

    /** Pick a clip id for `(species, event)`, falling back gracefully to `herd-graze`/`herd-walk`/`call`. */
    pickClipId(species, event = "call") {
        if (!this.manifest?.species) return null;
        const bucket = this.manifest.species[species];
        let ids = bucket?.[event];
        if ((!ids || ids.length === 0) && event === "answer") {
            ids = bucket?.call;
        }
        if ((!ids || ids.length === 0) && event === "graze") {
            ids = this.manifest.species["herd-graze"]?.graze;
        }
        if ((!ids || ids.length === 0) && event === "walk") {
            ids = this.manifest.species["herd-walk"]?.walk;
        }
        if ((!ids || ids.length === 0) && event === "fright") {
            ids = bucket?.call;
        }
        if ((!ids || ids.length === 0) && bucket) {
            ids = Object.values(bucket).find((arr) => Array.isArray(arr) && arr.length > 0);
        }
        if (!ids || ids.length === 0) return null;

        const key = `${species}:${event}`;
        const prev = this.lastTake.get(key);
        const choices = ids.length > 1 ? ids.filter((id) => id !== prev) : ids;
        const picked = choices[Math.floor(Math.min(0.999999, Math.max(0, this.random())) * choices.length)];
        this.lastTake.set(key, picked);
        return picked;
    }

    loadBuffer(clipId) {
        if (this.buffers.has(clipId)) return Promise.resolve(this.buffers.get(clipId));
        if (this.loading.has(clipId)) return this.loading.get(clipId);
        const meta = this.clipById.get(clipId);
        if (!meta || !this.fetchImpl || !this.context?.decodeAudioData) return Promise.resolve(null);

        const rel = this.useOpus ? meta.ogg : meta.m4a;
        const url = `${this.baseUrl}${rel}`;
        const p = this.fetchImpl(url)
            .then((res) => (res?.ok ? res.arrayBuffer() : null))
            .then((arr) => (arr && !this.destroyed ? this.context.decodeAudioData(arr) : null))
            .then((buf) => {
                if (buf && !this.destroyed) this.buffers.set(clipId, buf);
                this.loading.delete(clipId);
                return buf;
            })
            .catch(() => {
                this.loading.delete(clipId);
                return null;
            });
        this.loading.set(clipId, p);
        return p;
    }

    /** Play a species (or `n-*` sprite id) event through the capped `nature` bus. */
    playSpecies(speciesOrSpriteId, event = "call", { volume = 1, pan = 0, pitch = 1, priority = 1 } = {}) {
        if (this.destroyed || !this.context || !this.busGain) return false;
        const resolved = resolveAnimalSound(speciesOrSpriteId);
        if (!resolved) return false;
        const spec = ANIMAL_SPECIES_META[resolved.species];
        const finalVol = Math.max(0, Math.min(1.5, volume * (spec?.volume ?? 0.72)));
        const finalPitch = Math.max(0.5, Math.min(2.0, pitch * resolved.pitchScale));

        if (!this.manifest) {
            this.ensureManifest();
            return false;
        }
        const clipId = this.pickClipId(resolved.species, event);
        if (!clipId) return false;

        return this.playClip(clipId, { volume: finalVol, pan, pitch: finalPitch, priority });
    }

    /** Play a specific mastered clip by ID, enforcing the 5-voice cap. */
    playClip(clipId, { volume = 0.72, pan = 0, pitch = 1, priority = 1 } = {}) {
        if (this.destroyed || !this.context || !this.busGain) return false;
        const buf = this.buffers.get(clipId);
        if (!buf) {
            this.loadBuffer(clipId);
            return false;
        }

        if (this.active.length >= this.maxVoices) {
            let victim = this.active[0];
            for (let i = 1; i < this.active.length; i++) {
                const cand = this.active[i];
                if (cand.priority < victim.priority
                    || (cand.priority === victim.priority && cand.volume < victim.volume)
                    || (cand.priority === victim.priority && cand.volume === victim.volume && cand.startedAt < victim.startedAt)) {
                    victim = cand;
                }
            }
            if (priority < victim.priority) return false;
            this.evictVoice(victim);
        }

        const voiceId = this.nextVoiceId++;
        const source = this.context.createBufferSource();
        source.buffer = buf;
        source.playbackRate.value = Math.max(0.5, Math.min(2.0, pitch));

        const gain = this.context.createGain();
        gain.gain.value = Math.max(0, Math.min(1.5, volume));

        const panNode = createPan(this.context, Math.max(-1, Math.min(1, pan)));
        source.connect(gain).connect(panNode).connect(this.busGain);

        const entry = {
            voiceId,
            clipId,
            source,
            gain,
            pan: panNode,
            priority,
            volume,
            startedAt: this.context.currentTime ?? 0
        };
        source.onended = () => this.finishVoice(voiceId);
        source.start();
        this.active.push(entry);
        return true;
    }

    /** Short sample when the player adjusts the `Nature & animals` slider. */
    playSample() {
        if (this.destroyed || !this.context || !this.busGain) return false;
        const tryPlayNow = () => (
            this.playSpecies("kookaburra", "call", { volume: 0.9, pan: 0, pitch: 1, priority: 3 })
            || this.playSpecies("cow", "call", { volume: 0.9, pan: 0, pitch: 1, priority: 3 })
        );
        if (this.manifest) {
            const clipId = this.pickClipId("kookaburra", "call") || this.pickClipId("cow", "call");
            if (!clipId) return false;
            if (this.buffers.has(clipId)) {
                return this.playClip(clipId, { volume: 0.9, pan: 0, pitch: 1, priority: 3 });
            }
            this.loadBuffer(clipId).then((buf) => {
                if (buf && !this.destroyed) {
                    this.playClip(clipId, { volume: 0.9, pan: 0, pitch: 1, priority: 3 });
                }
            });
            return true;
        }
        this.ensureManifest().then((doc) => {
            if (!doc || this.destroyed) return;
            const clipId = this.pickClipId("kookaburra", "call") || this.pickClipId("cow", "call");
            if (!clipId) return;
            this.loadBuffer(clipId).then((buf) => {
                if (buf && !this.destroyed && !tryPlayNow()) {
                    this.playClip(clipId, { volume: 0.9, pan: 0, pitch: 1, priority: 3 });
                }
            });
        });
        return true;
    }

    evictVoice(entry) {
        this.active = this.active.filter((v) => v !== entry);
        try {
            if (entry.gain?.gain?.setTargetAtTime && this.context) {
                entry.gain.gain.setTargetAtTime(0, this.context.currentTime, 0.01);
            }
            entry.source.stop((this.context?.currentTime ?? 0) + FADE_STOP_SECONDS);
        } catch {
            // Safe if source already stopped
        }
    }

    finishVoice(voiceId) {
        const entry = this.active.find((v) => v.voiceId === voiceId);
        if (!entry) return;
        this.active = this.active.filter((v) => v.voiceId !== voiceId);
        try {
            entry.pan?.disconnect?.();
        } catch {
            // Safe cleanup
        }
    }

    stopAll() {
        for (const entry of [...this.active]) {
            this.evictVoice(entry);
        }
        this.active = [];
    }

    destroy() {
        this.destroyed = true;
        this.stopAll();
        try {
            this.busGain?.disconnect?.();
        } catch {
            // Safe cleanup
        }
        this.buffers.clear();
        this.loading.clear();
    }
}

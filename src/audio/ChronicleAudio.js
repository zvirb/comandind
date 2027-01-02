/**
 * War Chronicle voiceover and procedural foley player (AU09, AU01, DS18).
 *
 * Routes spoken voiceovers through `AudioEngine`'s `voice` bus ("voice-chronicle")
 * and synthesized storyboard/broadcast foley through `AudioEngine`'s `ui` bus
 * ("ui-chronicle-foley"), exposing live subtitle cue sync callbacks.
 *
 * Uses `BASE_URL` with leading-slash stripping so `./` builds fetch cleanly.
 */

import { BASE_URL } from "../utils/buildInfo.js";
import {
    CHRONICLE_BY_ID,
    CHRONICLE_VOICE_IDS,
    activeSubtitleAt,
    buildSubtitleTimeline
} from "./chronicleCatalog.js";
import { CHRONICLE_FOLEY_CUES, renderChronicleFoley } from "./chronicleFoley.js";

function canPlayOpus() {
    if (typeof Audio !== "function") return true;
    try {
        return new Audio().canPlayType("audio/ogg; codecs=opus") !== "";
    } catch {
        return false;
    }
}

function joinUrl(baseUrl, rawPath) {
    const base = baseUrl ? (baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`) : "/";
    const rel = String(rawPath || "").replace(/^\/+/, "");
    return `${base}${rel}`;
}

export class ChronicleAudio {
    constructor({
        context = null,
        destination = null,
        engine = null,
        fetchImpl = (typeof fetch === "function" ? fetch.bind(globalThis) : null),
        baseUrl = BASE_URL,
        useOpus = canPlayOpus(),
        onSubtitle = null,
        onStateChange = null,
        onDuckChange = null
    } = {}) {
        Object.assign(this, {
            context,
            destination,
            engine,
            fetchImpl,
            baseUrl,
            useOpus,
            onSubtitle,
            onStateChange,
            onDuckChange
        });
        this.manifest = null;
        this.manifestPromise = null;
        this.clipById = new Map();
        this.voiceBuffers = new Map();
        this.foleyBuffers = new Map();
        this.loading = new Map();
        this.activeVoice = null;
        this.activeFoley = [];
        this.currentEntry = null;
        this.currentTimeline = [];
        this.currentSubtitle = null;
        this.subtitleTimer = null;
        this.startedAtCtx = 0;
        this.destroyed = false;

        this.voiceGain = null;
        this.foleyGain = null;
        if (context && destination && typeof context.createGain === "function") {
            this.voiceGain = context.createGain();
            this.voiceGain.gain.value = 1;
            this.voiceGain.connect(destination);

            this.foleyGain = context.createGain();
            this.foleyGain.gain.value = 1;
            this.foleyGain.connect(destination);

            if (engine && typeof engine.register === "function") {
                engine.register("voice-chronicle", {
                    bus: "voice",
                    volume: 1,
                    loop: true,
                    howl: {
                        volume: (level) => this._setGain(this.voiceGain, level),
                        stop: () => this.stopVoice(),
                        unload: () => this.destroy()
                    }
                });
                engine.register("ui-chronicle-foley", {
                    bus: "ui",
                    volume: 1,
                    loop: true,
                    howl: {
                        volume: (level) => this._setGain(this.foleyGain, level),
                        stop: () => this.stopFoley(),
                        unload: () => this.destroy()
                    }
                });
            }
        }
    }

    _setGain(node, level) {
        const val = Number.isFinite(level) ? Math.max(0, level) : 0;
        if (!node?.gain) return;
        if (typeof node.gain.setTargetAtTime === "function" && this.context) {
            node.gain.setTargetAtTime(val, this.context.currentTime, 0.02);
        } else {
            node.gain.value = val;
        }
    }

    ensureManifest() {
        if (this.manifest) return Promise.resolve(this.manifest);
        if (this.manifestPromise) return this.manifestPromise;
        if (!this.fetchImpl || this.destroyed) return Promise.resolve(null);
        const url = joinUrl(this.baseUrl, "assets/audio/voices/manifest.json");
        this.manifestPromise = this.fetchImpl(url)
            .then((res) => (res?.ok ? res.json() : null))
            .then((doc) => {
                if (!doc || this.destroyed) return null;
                this.manifest = doc;
                this.clipById.clear();
                for (const entry of doc.lines || []) {
                    if (CHRONICLE_VOICE_IDS.has(entry?.id) || entry?.id?.startsWith("cs-")) {
                        this.clipById.set(entry.id, entry);
                    }
                }
                return doc;
            })
            .catch(() => null);
        return this.manifestPromise;
    }

    loadVoiceBuffer(voiceId) {
        if (!voiceId) return Promise.resolve(null);
        if (this.voiceBuffers.has(voiceId)) return Promise.resolve(this.voiceBuffers.get(voiceId));
        if (this.loading.has(voiceId)) return this.loading.get(voiceId);
        const meta = this.clipById.get(voiceId);
        if (!meta || !this.fetchImpl || !this.context?.decodeAudioData || this.destroyed) {
            return Promise.resolve(null);
        }
        const rawPath = this.useOpus ? meta.ogg : meta.m4a;
        const url = joinUrl(this.baseUrl, rawPath);
        const p = this.fetchImpl(url)
            .then((res) => (res?.ok ? res.arrayBuffer() : null))
            .then((arr) => (arr && !this.destroyed ? this.context.decodeAudioData(arr) : null))
            .then((buf) => {
                if (buf && !this.destroyed) this.voiceBuffers.set(voiceId, buf);
                this.loading.delete(voiceId);
                return buf;
            })
            .catch(() => {
                this.loading.delete(voiceId);
                return null;
            });
        this.loading.set(voiceId, p);
        return p;
    }

    getFoleyBuffer(foleyId, seed = 1) {
        if (!this.context?.createBuffer || !CHRONICLE_FOLEY_CUES[foleyId]) return null;
        const key = `${foleyId}:${seed}`;
        if (this.foleyBuffers.has(key)) return this.foleyBuffers.get(key);
        const rendered = renderChronicleFoley(foleyId, seed);
        const buf = this.context.createBuffer(1, rendered.samples.length, rendered.sampleRate);
        if (typeof buf.copyToChannel === "function") {
            buf.copyToChannel(rendered.samples, 0);
        } else if (typeof buf.getChannelData === "function") {
            buf.getChannelData(0).set(rendered.samples);
        }
        this.foleyBuffers.set(key, buf);
        return buf;
    }

    /** Play one procedural chronicle foley cue routed on the `ui` mixer bus. */
    playFoley(foleyId, { volume = 0.85, seed = 1 } = {}) {
        if (this.destroyed || !this.context || !this.foleyGain || !CHRONICLE_FOLEY_CUES[foleyId]) {
            return false;
        }
        const buf = this.getFoleyBuffer(foleyId, seed);
        if (!buf) return false;
        const source = this.context.createBufferSource();
        source.buffer = buf;
        const gainNode = this.context.createGain();
        gainNode.gain.value = Math.max(0, Math.min(1.2, volume));
        source.connect(gainNode).connect(this.foleyGain);
        const record = { foleyId, source, gain: gainNode };
        source.onended = () => {
            this.activeFoley = this.activeFoley.filter((item) => item !== record);
            try { gainNode.disconnect?.(); } catch { /* safe */ }
        };
        this.activeFoley.push(record);
        source.start();
        return true;
    }

    /**
     * Play a chronicle entry (Storyboard I/II panel, ending branch, or C&C transmission)
     * with synchronized subtitle cues and optional paired foley.
     */
    async playEntry(entryOrId, { includeFoley = true, foleyVolume = 0.45, voiceVolume = 1 } = {}) {
        const entry = typeof entryOrId === "string" ? CHRONICLE_BY_ID[entryOrId] : entryOrId;
        if (!entry || this.destroyed || !this.context) return false;
        this.stop();

        this.currentEntry = entry;
        let durationSec = entry.defaultDurationSec;
        let voiceBuf = null;

        if (entry.voiceId) {
            if (!this.voiceBuffers.has(entry.voiceId)) {
                await this.ensureManifest();
                voiceBuf = await this.loadVoiceBuffer(entry.voiceId);
            } else {
                voiceBuf = this.voiceBuffers.get(entry.voiceId);
            }
            if (this.destroyed || this.currentEntry !== entry) return false;
            if (voiceBuf && Number.isFinite(voiceBuf.duration) && voiceBuf.duration > 0) {
                durationSec = voiceBuf.duration;
            }
        }

        this.currentTimeline = buildSubtitleTimeline(entry, durationSec);
        this.startedAtCtx = this.context.currentTime ?? 0;
        this._updateSubtitle(0);

        if (includeFoley && entry.foleyIds?.length) {
            const firstFoley = entry.foleyIds[0];
            this.playFoley(firstFoley, { volume: entry.voiceId ? foleyVolume : 0.85 });
        }

        if (voiceBuf && this.voiceGain) {
            const source = this.context.createBufferSource();
            source.buffer = voiceBuf;
            const gainNode = this.context.createGain();
            gainNode.gain.value = Math.max(0, Math.min(1.5, voiceVolume));
            source.connect(gainNode).connect(this.voiceGain);
            const active = { entry, source, gain: gainNode };
            this.activeVoice = active;
            this._syncDucking(true);
            source.onended = () => {
                if (this.activeVoice !== active) return;
                this.activeVoice = null;
                this._clearSubtitleTimer();
                this._syncDucking(false);
                try { gainNode.disconnect?.(); } catch { /* safe */ }
                this._emitState();
            };
            source.start();
            this._startSubtitleLoop(durationSec);
            this._emitState();
            return true;
        }

        // Silent panel or headless playback: advance subtitles over entry duration
        this._startSubtitleLoop(durationSec);
        this._emitState();
        return includeFoley && entry.foleyIds?.length > 0;
    }

    /** Load one clip and say how long it is, or null where there is none (story scenes, CM17). */
    async clipSeconds(voiceId) {
        await this.ensureManifest();
        return (await this.loadVoiceBuffer(voiceId))?.duration ?? null;
    }

    /** Play a loaded clip on its own, from a moment inside it. */
    playClip(voiceId, offsetSec = 0) {
        this.stopVoice();
        const buffer = this.voiceBuffers.get(voiceId);
        if (this.destroyed || !buffer || !this.voiceGain || offsetSec >= buffer.duration) return false;
        const source = this.context.createBufferSource();
        source.buffer = buffer;
        source.connect(this.voiceGain);
        const active = { source };
        this.activeVoice = active;
        source.onended = () => {
            if (this.activeVoice !== active) return;
            this.activeVoice = null;
            this._syncDucking(false);
        };
        source.start(0, offsetSec);
        this._syncDucking(true);
        return true;
    }

    /** Give the memory of everything that was loaded back. It loads again when it is played again. */
    releaseBuffers() {
        this.stopVoice();
        this.stopFoley();
        this.voiceBuffers.clear();
        this.foleyBuffers.clear();
    }

    _updateSubtitle(elapsedSec) {
        const next = activeSubtitleAt(this.currentTimeline, elapsedSec);
        const changed = next?.index !== this.currentSubtitle?.index
            || next?.text !== this.currentSubtitle?.text;
        this.currentSubtitle = next;
        if (changed && typeof this.onSubtitle === "function") {
            this.onSubtitle(next, this.currentEntry);
        }
    }

    _startSubtitleLoop(durationSec) {
        this._clearSubtitleTimer();
        if (typeof setInterval !== "function" || this.currentTimeline.length === 0) return;
        this.subtitleTimer = setInterval(() => {
            if (this.destroyed || !this.currentEntry) {
                this._clearSubtitleTimer();
                return;
            }
            const elapsed = Math.max(0, (this.context?.currentTime ?? 0) - this.startedAtCtx);
            this._updateSubtitle(elapsed);
            if (!this.activeVoice && elapsed >= durationSec) {
                this._clearSubtitleTimer();
            }
        }, 120);
    }

    _clearSubtitleTimer() {
        if (this.subtitleTimer !== null) {
            clearInterval(this.subtitleTimer);
            this.subtitleTimer = null;
        }
    }

    _syncDucking(active) {
        if (typeof this.onDuckChange === "function") {
            this.onDuckChange({ voiceActive: active });
        } else {
            this.engine?.setDucking?.({ voiceActive: active });
        }
    }

    _emitState() {
        if (typeof this.onStateChange === "function") {
            this.onStateChange(this.getState());
        }
    }

    getState() {
        return {
            entryId: this.currentEntry?.id ?? null,
            title: this.currentEntry?.title ?? null,
            voicePlaying: Boolean(this.activeVoice),
            foleyCount: this.activeFoley.length,
            subtitle: this.currentSubtitle,
            timeline: this.currentTimeline
        };
    }

    stopVoice() {
        const active = this.activeVoice;
        if (!active) return;
        this.activeVoice = null;
        try {
            active.source.onended = null;
            active.source.stop();
        } catch { /* safe */ }
        try { active.gain?.disconnect?.(); } catch { /* safe */ }
        this._syncDucking(false);
    }

    stopFoley() {
        for (const item of [...this.activeFoley]) {
            try {
                item.source.onended = null;
                item.source.stop();
            } catch { /* safe */ }
            try { item.gain?.disconnect?.(); } catch { /* safe */ }
        }
        this.activeFoley = [];
    }

    stop() {
        this._clearSubtitleTimer();
        this.stopVoice();
        this.stopFoley();
        this.currentEntry = null;
        this.currentTimeline = [];
        this.currentSubtitle = null;
        if (typeof this.onSubtitle === "function") {
            this.onSubtitle(null, null);
        }
        this._emitState();
    }

    destroy() {
        this.destroyed = true;
        this.stop();
        try { this.voiceGain?.disconnect?.(); } catch { /* safe */ }
        try { this.foleyGain?.disconnect?.(); } catch { /* safe */ }
        this.voiceBuffers.clear();
        this.foleyBuffers.clear();
        this.loading.clear();
    }
}

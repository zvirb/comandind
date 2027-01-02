/**
 * Lazy-loaded tactical announcer voice player on the `voice` mixer bus (AU05, DS18).
 *
 * Implements the DS18 section 5 4-tier priority scheduler:
 * - P0 (Critical): interrupts P1-P3 immediately, 15 s cooldown, engages alert ducking
 * - P1 (Urgent): interrupts P2-P3, queues behind P0 ahead of P2, 20 s cooldown
 * - P2 (Production): queues behind P0/P1, drops if > 2 queued, 5 s cooldown
 * - P3 (Info): drops if busy, 4 s cooldown
 *
 * Uses `BASE_URL` so GitHub Pages `./` builds resolve voice files cleanly.
 */

import { BASE_URL } from "../utils/buildInfo.js";
import {
    ANNOUNCER_LINES,
    ANNOUNCER_LINE_LIST,
    ANNOUNCER_MAX_P2_QUEUE,
    ANNOUNCER_TIER_RULES,
    resolveAnnouncerId
} from "./announcerCatalog.js";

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

export class AnnouncerVoice {
    constructor({
        context = null,
        destination = null,
        engine = null,
        fetchImpl = (typeof fetch === "function" ? fetch.bind(globalThis) : null),
        baseUrl = BASE_URL,
        now = () => performance.now(),
        useOpus = canPlayOpus(),
        onStateChange = null,
        onDuckChange = null
    } = {}) {
        Object.assign(this, {
            context,
            destination,
            engine,
            fetchImpl,
            baseUrl,
            now,
            useOpus,
            onStateChange,
            onDuckChange
        });
        this.manifest = null;
        this.manifestPromise = null;
        this.clipById = new Map();
        this.buffers = new Map();
        this.loading = new Map();
        this.lastPlayedAt = new Map();
        this.current = null;
        this.queue = [];
        this.lastEvent = "";
        this.destroyed = false;

        this.busGain = null;
        this.busLevel = 1;
        if (context && destination && typeof context.createGain === "function") {
            this.busGain = context.createGain();
            this.busGain.gain.value = 1;
            this.busGain.connect(destination);
            if (engine && typeof engine.register === "function") {
                engine.register("voice-announcer", {
                    bus: "voice",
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

    knows(id) {
        return Boolean(resolveAnnouncerId(id));
    }

    /** True only when the decoded AudioBuffer is already in memory (zero-wait fallback contract). */
    isReady(id) {
        const lineId = resolveAnnouncerId(id);
        if (!lineId) return false;
        if (this.buffers.has(lineId)) return true;
        this.warm(lineId);
        return false;
    }

    /** Load `assets/audio/voices/manifest.json` once on demand. */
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
                    if (entry?.role === "announcer-hq" || ANNOUNCER_LINES[entry?.id]) {
                        this.clipById.set(entry.id, entry);
                    }
                }
                return doc;
            })
            .catch(() => null);
        return this.manifestPromise;
    }

    loadBuffer(id) {
        const lineId = resolveAnnouncerId(id) || id;
        if (this.buffers.has(lineId)) return Promise.resolve(this.buffers.get(lineId));
        if (this.loading.has(lineId)) return this.loading.get(lineId);
        const meta = this.clipById.get(lineId);
        if (!meta || !this.fetchImpl || !this.context?.decodeAudioData || this.destroyed) {
            return Promise.resolve(null);
        }
        const rawPath = this.useOpus ? meta.ogg : meta.m4a;
        const url = joinUrl(this.baseUrl, rawPath);
        const p = this.fetchImpl(url)
            .then((res) => (res?.ok ? res.arrayBuffer() : null))
            .then((arr) => (arr && !this.destroyed ? this.context.decodeAudioData(arr) : null))
            .then((buf) => {
                if (buf && !this.destroyed) {
                    this.buffers.set(lineId, buf);
                    this._emitState();
                }
                this.loading.delete(lineId);
                return buf;
            })
            .catch(() => {
                this.loading.delete(lineId);
                return null;
            });
        this.loading.set(lineId, p);
        return p;
    }

    warm(id) {
        const lineId = resolveAnnouncerId(id);
        if (!lineId || this.buffers.has(lineId) || this.loading.has(lineId)) return;
        if (!this.fetchImpl || !this.context?.decodeAudioData || this.destroyed) return;
        if (this.clipById.has(lineId)) {
            this.loadBuffer(lineId);
            return;
        }
        this.ensureManifest().then((doc) => {
            if (!doc || this.destroyed || !this.clipById.has(lineId)) return;
            this.loadBuffer(lineId);
        });
    }

    preloadAll() {
        if (!this.fetchImpl || !this.context?.decodeAudioData || this.destroyed) {
            return Promise.resolve([]);
        }
        return this.ensureManifest().then((doc) => {
            if (!doc || this.destroyed) return [];
            return Promise.all(
                ANNOUNCER_LINE_LIST
                    .filter((line) => this.clipById.has(line.id))
                    .map((line) => this.loadBuffer(line.id))
            );
        });
    }

    /**
     * Play or queue an announcer alert under DS18 section 5 rules.
     * @returns {boolean} true if played immediately or accepted into queue; false if dropped/unavailable
     */
    play(id, { volume = 1, priority = null, ignoreCooldown = false } = {}) {
        const lineId = resolveAnnouncerId(id);
        if (!lineId || this.destroyed || !this.context || !this.busGain) return false;
        const spec = ANNOUNCER_LINES[lineId];
        if (!this.buffers.has(lineId)) {
            this.warm(lineId);
            return false;
        }

        const prio = Number.isInteger(priority) && ANNOUNCER_TIER_RULES[priority] ? priority : spec.priority;
        const tier = ANNOUNCER_TIER_RULES[prio];
        const now = this.now();
        if (!ignoreCooldown && now - (this.lastPlayedAt.get(lineId) ?? -Infinity) < spec.cooldownMs) {
            this.lastEvent = `Cooldown active for ${spec.title} (${Math.round(spec.cooldownMs / 1000)} s).`;
            this._emitState();
            return false;
        }

        const item = { lineId, spec, priority: prio, volume: Math.max(0, Math.min(1.5, volume)) };

        if (!this.current) {
            this.lastPlayedAt.set(lineId, now);
            this.lastEvent = `Playing ${tier.code}: ${spec.title}.`;
            this._startClip(item);
            return true;
        }

        // Currently speaking: apply DS18 section 5 preemption / queueing / drop rules
        if (prio === 3) {
            this.lastEvent = `Dropped ${tier.code} (${spec.title}) because announcer is busy.`;
            this._emitState();
            return false;
        }

        if (prio === 0) {
            if (this.current.priority >= 1) {
                const preempted = this.current.spec.title;
                const preemptedCode = ANNOUNCER_TIER_RULES[this.current.priority].code;
                this._stopCurrent();
                this.lastPlayedAt.set(lineId, now);
                this.lastEvent = `P0 (${spec.title}) interrupted ${preemptedCode} (${preempted}).`;
                this._startClip(item);
                return true;
            }
            const queuedP0 = this.queue.filter((q) => q.priority === 0).length;
            if (queuedP0 >= tier.maxQueued || this.queue.some((q) => q.lineId === lineId)) {
                this.lastEvent = `Dropped duplicate/excess P0 (${spec.title}).`;
                this._emitState();
                return false;
            }
            this._insertSorted(item);
            this.lastPlayedAt.set(lineId, now);
            this.lastEvent = `Queued P0 (${spec.title}) ahead of lower alerts.`;
            this._emitState();
            return true;
        }

        if (prio === 1) {
            if (this.current.priority >= 2) {
                const preempted = this.current.spec.title;
                const preemptedCode = ANNOUNCER_TIER_RULES[this.current.priority].code;
                this._stopCurrent();
                this.lastPlayedAt.set(lineId, now);
                this.lastEvent = `P1 (${spec.title}) interrupted ${preemptedCode} (${preempted}).`;
                this._startClip(item);
                return true;
            }
            const queuedP1 = this.queue.filter((q) => q.priority === 1).length;
            if (queuedP1 >= tier.maxQueued || this.queue.some((q) => q.lineId === lineId)) {
                this.lastEvent = `Dropped excess P1 (${spec.title}).`;
                this._emitState();
                return false;
            }
            this._insertSorted(item);
            this.lastPlayedAt.set(lineId, now);
            this.lastEvent = `Queued P1 (${spec.title}) behind active alert.`;
            this._emitState();
            return true;
        }

        // P2 — Production
        const queuedP2 = this.queue.filter((q) => q.priority === 2).length;
        if (queuedP2 >= ANNOUNCER_MAX_P2_QUEUE) {
            this.lastEvent = `Dropped P2 (${spec.title}): P2 queue full (max ${ANNOUNCER_MAX_P2_QUEUE}).`;
            this._emitState();
            return false;
        }
        this.queue.push(item);
        this.lastPlayedAt.set(lineId, now);
        this.lastEvent = `Queued P2 (${spec.title}) (${queuedP2 + 1}/${ANNOUNCER_MAX_P2_QUEUE}).`;
        this._emitState();
        return true;
    }

    _insertSorted(item) {
        const idx = this.queue.findIndex((q) => q.priority > item.priority);
        if (idx === -1) this.queue.push(item);
        else this.queue.splice(idx, 0, item);
    }

    _startClip(item) {
        const buf = this.buffers.get(item.lineId);
        if (!buf || this.destroyed || !this.context || !this.busGain) {
            this.current = null;
            this._syncDucking();
            this._emitState();
            return false;
        }
        const source = this.context.createBufferSource();
        source.buffer = buf;

        const gain = this.context.createGain();
        gain.gain.value = item.volume;
        source.connect(gain).connect(this.busGain);

        const active = { ...item, source, gain };
        this.current = active;
        source.onended = () => this._onClipEnded(active);
        this._syncDucking();
        this._emitState();
        source.start();
        return true;
    }

    _stopCurrent() {
        const active = this.current;
        if (!active) return;
        this.current = null;
        try {
            active.source.onended = null;
            active.source.stop();
        } catch {
            // Safe if source already stopped
        }
        try {
            active.gain?.disconnect?.();
        } catch {
            // Safe cleanup
        }
    }

    _onClipEnded(active) {
        if (this.current !== active) return;
        this.current = null;
        try {
            active.gain?.disconnect?.();
        } catch {
            // Safe cleanup
        }
        if (!this.destroyed && this.queue.length > 0) {
            const next = this.queue.shift();
            this.lastEvent = `Playing queued ${ANNOUNCER_TIER_RULES[next.priority].code}: ${next.spec.title}.`;
            this._startClip(next);
            return;
        }
        this._syncDucking();
        this._emitState();
    }

    _syncDucking() {
        const voiceActive = Boolean(this.current);
        const alertActive = Boolean(this.current && this.current.priority === 0);
        if (typeof this.onDuckChange === "function") {
            this.onDuckChange({ voiceActive, alertActive });
        } else {
            this.engine?.setDucking?.({ voiceActive, alertActive });
        }
    }

    _emitState() {
        if (typeof this.onStateChange === "function") {
            this.onStateChange(this.getState());
        }
    }

    /** Short sample when the player releases the `Voices & Announcer` slider (UI29). */
    playSample() {
        if (this.destroyed || !this.context || !this.busGain) return false;
        const id = "announcer-unit-ready";
        if (this.buffers.has(id)) {
            return this.play(id, { volume: 1, ignoreCooldown: true });
        }
        if (!this.fetchImpl || !this.context.decodeAudioData) return false;
        this.ensureManifest().then((doc) => {
            if (!doc || this.destroyed) return;
            this.loadBuffer(id).then((buf) => {
                if (buf && !this.destroyed) {
                    this.play(id, { volume: 1, ignoreCooldown: true });
                }
            });
        });
        return true;
    }

    resetCooldowns() {
        this.lastPlayedAt.clear();
        this.lastEvent = "Cooldowns cleared.";
        this._emitState();
    }

    getState() {
        return {
            current: this.current
                ? {
                    id: this.current.lineId,
                    title: this.current.spec.title,
                    text: this.current.spec.text,
                    priority: this.current.priority,
                    code: ANNOUNCER_TIER_RULES[this.current.priority].code
                }
                : null,
            queue: this.queue.map((q) => ({
                id: q.lineId,
                title: q.spec.title,
                priority: q.priority,
                code: ANNOUNCER_TIER_RULES[q.priority].code
            })),
            readyCount: this.buffers.size,
            totalCount: ANNOUNCER_LINE_LIST.length,
            lastEvent: this.lastEvent
        };
    }

    stopAll() {
        this.queue = [];
        this._stopCurrent();
        this.lastEvent = "Stopped.";
        this._syncDucking();
        this._emitState();
    }

    destroy() {
        this.destroyed = true;
        this.queue = [];
        this._stopCurrent();
        this._syncDucking();
        try {
            this.busGain?.disconnect?.();
        } catch {
            // Safe cleanup
        }
        this.buffers.clear();
        this.loading.clear();
    }
}

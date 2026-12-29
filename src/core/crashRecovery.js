/**
 * Pure crash-recovery coordinator (E12).
 *
 * Keeps a small ring of clean tick-boundary in-memory checkpoints (one per
 * minute of match time) alongside UI20 persisted saves so a single step error
 * or 30 consecutive draw errors never freeze the match silently or resume from
 * half-finished state.
 */

import { materializeCheckpoint, validateSavePayload } from "./SaveLoad.js";
import { formatPlayTime } from "./saveStore.js";

export const MEMORY_CHECKPOINT_INTERVAL_MS = 60 * 1000;
export const MAX_MEMORY_CHECKPOINTS = 3;
export const REPEAT_ERROR_WINDOW_MS = 10 * 1000;

export function errorSignature(error) {
    const name = error?.name || "Error";
    const firstLine = String(error?.message || "unknown").split("\n")[0].trim() || "unknown";
    return `${name}:${firstLine}`;
}

export function describeCrashOneSentence(error, info = {}) {
    const raw = String(error?.message || "").split("\n")[0].trim();
    const detail = raw ? (raw.length > 80 ? `${raw.slice(0, 77)}...` : raw) : "unexpected fault";
    if (info?.phase === "render") {
        const count = Number(info?.consecutiveRenderErrors) || 30;
        return `Drawing the match failed ${count} frames in a row (${detail}), so the clock was stopped to protect your progress.`;
    }
    return `An error stopped a match step (${detail}), so the clock was stopped before half-finished state could corrupt your game.`;
}

export function formatSaveCandidateLabel(cand) {
    if (!cand) return "Saved game";
    const time = formatPlayTime(cand.playTimeMs ?? 0);
    const base = cand.name || (cand.kind === "memory" ? "In-memory copy" : (cand.kind === "autosave" ? "Autosave" : (cand.mapName || "Saved game")));
    return `${base} (${time})`;
}

export class CrashRecoveryController {
    constructor({
        listPersistedMetas = () => Promise.resolve([]),
        loadPersistedSlot = () => Promise.resolve(null),
        validatePayload = validateSavePayload,
        now = () => (typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now()),
        maxMemoryCheckpoints = MAX_MEMORY_CHECKPOINTS,
        repeatWindowMs = REPEAT_ERROR_WINDOW_MS
    } = {}) {
        this.listPersistedMetas = listPersistedMetas;
        this.loadPersistedSlot = loadPersistedSlot;
        this.validatePayload = validatePayload;
        this.now = now;
        this.maxMemoryCheckpoints = Math.max(1, Math.trunc(Number(maxMemoryCheckpoints) || MAX_MEMORY_CHECKPOINTS));
        this.repeatWindowMs = Math.max(0, Number(repeatWindowMs) || REPEAT_ERROR_WINDOW_MS);

        this.memoryCheckpoints = [];
        this.bannedSaveIdsBySig = new Map();
        this.corruptSaveIds = new Set();
        this.lastResume = null;
    }

    resetForNewMatch() {
        this.memoryCheckpoints = [];
        this.bannedSaveIdsBySig.clear();
        this.corruptSaveIds.clear();
        this.lastResume = null;
    }

    recordMemoryCheckpoint({
        checkpoint,
        mapName = "Skirmish",
        biome = "temperate",
        faction = "factionA",
        playTimeMs = 0,
        tick = 0,
        savedAt = Date.now()
    } = {}) {
        if (!checkpoint) return null;
        const entry = {
            id: `mem-${Math.trunc(tick)}-${Math.trunc(savedAt)}`,
            name: "In-memory copy",
            kind: "memory",
            savedAt,
            playTimeMs: Math.max(0, Math.round(Number(playTimeMs) || 0)),
            tick: Math.max(0, Math.trunc(Number(tick) || 0)),
            mapName: mapName || biome || "Skirmish",
            biome: biome || "temperate",
            faction: faction || "factionA",
            checkpoint,
            cachedJson: null
        };
        this.memoryCheckpoints.unshift(entry);
        if (this.memoryCheckpoints.length > this.maxMemoryCheckpoints) {
            this.memoryCheckpoints.length = this.maxMemoryCheckpoints;
        }
        return entry;
    }

    notifyResumedOnMatch() {
        if (this.lastResume && this.lastResume.resumedAtMs === null) {
            this.lastResume.resumedAtMs = this.now();
        }
    }

    _getBannedSet(sig) {
        let set = this.bannedSaveIdsBySig.get(sig);
        if (!set) {
            set = new Set();
            this.bannedSaveIdsBySig.set(sig, set);
        }
        return set;
    }

    async prepareCrashState(error, info = {}) {
        const sig = errorSignature(error);
        const nowMs = this.now();
        let skippedRepeatSaveLabel = null;
        const bannedSet = this._getBannedSet(sig);

        if (
            this.lastResume
            && this.lastResume.sig === sig
            && this.lastResume.resumedAtMs !== null
            && (nowMs - this.lastResume.resumedAtMs) <= this.repeatWindowMs
        ) {
            bannedSet.add(this.lastResume.saveId);
            const floorPlayTime = this.lastResume.savePlayTimeMs;
            this.memoryCheckpoints = this.memoryCheckpoints.filter((m) => m.playTimeMs < floorPlayTime);
            skippedRepeatSaveLabel = this.lastResume.saveLabel;
        }
        this.lastResume = null;

        const memCandidates = this.memoryCheckpoints.map((entry) => ({
            id: entry.id,
            name: entry.name,
            kind: entry.kind,
            savedAt: entry.savedAt,
            playTimeMs: entry.playTimeMs,
            tick: entry.tick,
            mapName: entry.mapName,
            biome: entry.biome,
            faction: entry.faction,
            getPayload: async () => {
                if (!entry.cachedJson) {
                    entry.cachedJson = materializeCheckpoint(entry.checkpoint);
                }
                return entry.cachedJson;
            }
        }));

        let persistedMetas = [];
        try {
            const loaded = await this.listPersistedMetas();
            if (Array.isArray(loaded)) persistedMetas = loaded;
        } catch {
            persistedMetas = [];
        }

        const persistedCandidates = persistedMetas.map((meta) => ({
            id: meta.id,
            name: meta.name,
            kind: meta.kind || "manual",
            savedAt: meta.savedAt ?? 0,
            playTimeMs: Math.max(0, Math.round(Number(meta.playTimeMs) || 0)),
            tick: Math.max(0, Math.trunc(Number(meta.tick) || 0)),
            mapName: meta.mapName || meta.biome || "Skirmish",
            biome: meta.biome || "temperate",
            faction: meta.faction || "factionA",
            getPayload: async () => {
                const record = await this.loadPersistedSlot(meta.id);
                return record?.payload ?? null;
            }
        }));

        const all = [...memCandidates, ...persistedCandidates].sort((a, b) => (
            (b.savedAt ?? 0) - (a.savedAt ?? 0)
            || (b.playTimeMs ?? 0) - (a.playTimeMs ?? 0)
            || (b.tick ?? 0) - (a.tick ?? 0)
        ));

        const seenTicks = new Set();
        const candidates = [];
        for (const cand of all) {
            const dedupeKey = `${cand.tick}:${cand.playTimeMs}`;
            if (seenTicks.has(dedupeKey)) continue;
            seenTicks.add(dedupeKey);
            candidates.push(cand);
        }

        const eligibleCandidates = candidates.filter(
            (cand) => !this.corruptSaveIds.has(cand.id) && !bannedSet.has(cand.id)
        );

        let reportSavePayload = null;
        for (const cand of eligibleCandidates) {
            try {
                const raw = await cand.getPayload();
                if (raw) {
                    reportSavePayload = raw;
                    break;
                }
            } catch {
                // Keep looking for a clean copy for the report.
            }
        }

        return {
            sig,
            sentence: describeCrashOneSentence(error, info),
            candidates,
            eligibleCandidates,
            skippedRepeatSaveLabel,
            reportSavePayload
        };
    }

    async recoverNextWorkingSave(crashState, applyLoadedSave) {
        const failedSaves = [];
        const list = crashState?.eligibleCandidates || [];
        for (const cand of list) {
            const label = formatSaveCandidateLabel(cand);
            try {
                const payload = await cand.getPayload();
                if (!payload) {
                    throw new Error("save data is missing");
                }
                this.validatePayload(payload);
                this.lastResume = {
                    sig: crashState.sig,
                    saveId: cand.id,
                    saveLabel: label,
                    savePlayTimeMs: cand.playTimeMs ?? 0,
                    resumedAtMs: null
                };
                await applyLoadedSave(cand, payload, failedSaves);
                return {
                    ok: true,
                    loaded: cand,
                    loadedLabel: label,
                    failedSaves
                };
            } catch (err) {
                this.lastResume = null;
                this.corruptSaveIds.add(cand.id);
                failedSaves.push({
                    id: cand.id,
                    label,
                    reason: err?.userMessage || err?.message || "save could not be loaded"
                });
            }
        }
        return {
            ok: false,
            loaded: null,
            loadedLabel: null,
            failedSaves
        };
    }
}

/**
 * IndexedDB browser save store for named match saves and autosaves (UI10, UI20).
 *
 * Keeps manual named slots alongside up to `MAX_AUTOSAVES` rotating autosaves
 * (periodic every 5 minutes plus a synchronous page-close stash flushed on the
 * next boot) and reports quota/storage-full failures in plain language.
 */

import { packSave, unpackSave } from "./savePack.js";

export const SAVE_DB_NAME = "cit.saves.v1";
export const SAVE_DB_VERSION = 1;
export const SAVE_STORE_NAME = "slots";
export const LATEST_SAVE_SLOT = "latest";
export const MAX_AUTOSAVES = 3;
export const AUTOSAVE_INTERVAL_MS = 5 * 60 * 1000;
export const UNLOAD_AUTOSAVE_STORAGE_KEY = "cit.autosave.unload.v1";

function isQuotaError(error) {
    if (!error) return false;
    const name = String(error.name || "");
    const message = String(error.message || "");
    return name === "QuotaExceededError"
        || name === "NS_ERROR_DOM_QUOTA_REACHED"
        || error.code === 22
        || error.code === 1014
        || /quota|no space|storage full|no room/i.test(message);
}

function normalizeSaveError(error, fallback = "write failed") {
    if (isQuotaError(error)) {
        const err = new Error("Could not save match: browser storage has no room left (Quota exceeded). Delete an old saved game to make room.");
        err.code = "QUOTA_EXCEEDED";
        return err;
    }
    const detail = error?.message || fallback;
    return new Error(detail.startsWith("Could not save match") ? detail : `Could not save match: ${detail}`);
}

function openSaveDatabase(idb = globalThis.indexedDB) {
    return new Promise((resolve, reject) => {
        if (!idb || typeof idb.open !== "function") {
            reject(new Error("Could not save match: browser storage (IndexedDB) is unavailable."));
            return;
        }
        let req;
        try {
            req = idb.open(SAVE_DB_NAME, SAVE_DB_VERSION);
        } catch (error) {
            reject(normalizeSaveError(error, "could not open browser save storage"));
            return;
        }
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(SAVE_STORE_NAME)) {
                db.createObjectStore(SAVE_STORE_NAME, { keyPath: "id" });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(new Error(`Could not open browser save storage: ${req.error?.message || "unknown error"}`));
    });
}

function toMeta(record) {
    if (!record) return null;
    const kind = record.kind === "autosave" || String(record.id).startsWith("autosave") ? "autosave" : "manual";
    const mapName = record.mapName || record.biome || "Skirmish";
    const fallbackName = kind === "autosave"
        ? (record.reason === "close" ? "Autosave (session closed)" : "Autosave")
        : mapName;
    const name = typeof record.name === "string" && record.name.trim() ? record.name.trim() : fallbackName;
    return {
        id: record.id,
        name,
        kind,
        reason: record.reason || null,
        savedAt: record.savedAt ?? null,
        mapName,
        biome: record.biome || "temperate",
        faction: record.faction || "factionA",
        playTimeMs: Math.max(0, Math.round(Number(record.playTimeMs) || 0)),
        tick: Math.max(0, Math.trunc(Number(record.tick) || 0))
    };
}

function sortMetasNewestFirst(metas) {
    return [...metas].sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0) || String(b.id).localeCompare(String(a.id)));
}

async function listAllMetasRaw(idb = globalThis.indexedDB) {
    if (!idb || typeof idb.open !== "function") return [];
    const db = await openSaveDatabase(idb);
    try {
        const records = await new Promise((resolve, reject) => {
            const tx = db.transaction(SAVE_STORE_NAME, "readonly");
            const store = tx.objectStore(SAVE_STORE_NAME);
            if (typeof store.getAll === "function") {
                const req = store.getAll();
                req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
                req.onerror = () => reject(new Error(`Could not list saved matches: ${req.error?.message || "read failed"}`));
                return;
            }
            if (typeof store.openCursor === "function") {
                const collected = [];
                const req = store.openCursor();
                req.onsuccess = () => {
                    const cursor = req.result;
                    if (!cursor) {
                        resolve(collected);
                        return;
                    }
                    if (cursor.value) collected.push(cursor.value);
                    cursor.continue();
                };
                req.onerror = () => reject(new Error(`Could not list saved matches: ${req.error?.message || "cursor failed"}`));
                return;
            }
            resolve([]);
        });
        return sortMetasNewestFirst(records.map(toMeta).filter(Boolean));
    } finally {
        db.close?.();
    }
}

function makeSlotSuffix() {
    return Math.random().toString(36).slice(2, 6);
}

/** A save is the JSON text of a match, or that text packed by `packSave`. */
const isSavePayload = (payload) => (typeof payload === "string" || payload instanceof Uint8Array) && payload.length > 0;

/**
 * Save a match into IndexedDB, packed (E11). `payload` is its JSON text or what `packInBackground` made of it.
 * Rejects with a plain human-readable Error on any storage failure.
 */
export async function saveMatchSlot(
    {
        payload,
        name = "",
        kind = null,
        reason = null,
        mapName = "",
        biome = "temperate",
        faction = "factionA",
        playTimeMs = 0,
        tick = 0,
        savedAt = Date.now()
    } = {},
    { slotId = LATEST_SAVE_SLOT, idb = globalThis.indexedDB, pack = true } = {}
) {
    if (!isSavePayload(payload)) {
        throw new Error("Could not save match: save data is empty.");
    }
    const packed = pack ? await packSave(payload) : payload;
    const db = await openSaveDatabase(idb);
    const resolvedKind = kind === "autosave" || String(slotId).startsWith("autosave") ? "autosave" : "manual";
    const record = {
        id: slotId,
        name: typeof name === "string" ? name.trim() : "",
        kind: resolvedKind,
        reason: reason || null,
        savedAt,
        mapName: mapName || biome || "Skirmish",
        biome: biome || "temperate",
        faction: faction || "factionA",
        playTimeMs: Math.max(0, Math.round(Number(playTimeMs) || 0)),
        tick: Math.max(0, Math.trunc(Number(tick) || 0)),
        payload: packed
    };

    try {
        await new Promise((resolve, reject) => {
            const tx = db.transaction(SAVE_STORE_NAME, "readwrite");
            const store = tx.objectStore(SAVE_STORE_NAME);
            const putReq = store.put(record);
            putReq.onerror = () => reject(normalizeSaveError(putReq.error, "write failed"));
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(normalizeSaveError(tx.error, "transaction failed"));
            tx.onabort = () => reject(normalizeSaveError(tx.error, "storage aborted"));
        });
    } finally {
        db.close?.();
    }
    return toMeta(record);
}

/** Save a named manual skirmish slot (creates a new slot or overwrites `slotId`). */
export async function saveNamedMatch(
    {
        name = "",
        slotId = null,
        payload,
        mapName = "",
        biome = "temperate",
        faction = "factionA",
        playTimeMs = 0,
        tick = 0,
        savedAt = Date.now()
    } = {},
    { idb = globalThis.indexedDB } = {}
) {
    const label = mapName || biome || "Skirmish";
    const finalName = String(name || "").trim() || `${label} — ${formatPlayTime(playTimeMs)}`;
    const targetId = slotId || `slot-${savedAt}-${makeSlotSuffix()}`;
    return saveMatchSlot(
        { payload, name: finalName, kind: "manual", mapName: label, biome, faction, playTimeMs, tick, savedAt },
        { slotId: targetId, idb }
    );
}

/**
 * Write an autosave and prune older autosaves so at most `maxAutosaves` remain.
 * Manual named slots are never pruned.
 */
export async function saveAutosave(
    {
        payload,
        reason = "periodic",
        mapName = "",
        biome = "temperate",
        faction = "factionA",
        playTimeMs = 0,
        tick = 0,
        savedAt = Date.now()
    } = {},
    { idb = globalThis.indexedDB, maxAutosaves = MAX_AUTOSAVES, pack = true } = {}
) {
    const slotId = `autosave-${savedAt}-${makeSlotSuffix()}`;
    const name = reason === "close" ? "Autosave (session closed)" : "Autosave";
    const meta = await saveMatchSlot(
        { payload, name, kind: "autosave", reason, mapName, biome, faction, playTimeMs, tick, savedAt },
        { slotId, idb, pack }
    );
    try {
        const metas = await listAllMetasRaw(idb);
        const autosaves = metas.filter((m) => m.kind === "autosave");
        const limit = Math.max(1, Math.trunc(Number(maxAutosaves) || MAX_AUTOSAVES));
        for (const old of autosaves.slice(limit)) {
            await deleteMatchSlot({ slotId: old.id, idb });
        }
    } catch {
        // Keep the freshly written autosave even if pruning fails.
    }
    return meta;
}

/**
 * Move any pending synchronous page-close autosave from localStorage into IndexedDB.
 * Safe to call repeatedly; skips duplicates matching an existing autosave tick+timestamp.
 */
export async function flushUnloadAutosave({
    idb = globalThis.indexedDB,
    storage = (typeof localStorage !== "undefined" ? localStorage : null),
    maxAutosaves = MAX_AUTOSAVES
} = {}) {
    if (!storage || typeof storage.getItem !== "function") return null;
    let raw = null;
    try {
        raw = storage.getItem(UNLOAD_AUTOSAVE_STORAGE_KEY);
        if (!raw) return null;
        storage.removeItem?.(UNLOAD_AUTOSAVE_STORAGE_KEY);
    } catch {
        return null;
    }
    let stashed = null;
    try {
        stashed = JSON.parse(raw);
    } catch {
        return null;
    }
    if (!stashed || typeof stashed.payload !== "string" || stashed.payload.length === 0) return null;
    if (!idb || typeof idb.open !== "function") return null;

    try {
        const existing = await listAllMetasRaw(idb);
        const duplicate = existing.some((m) => (
            m.kind === "autosave"
            && m.savedAt === stashed.savedAt
            && m.tick === stashed.tick
        ));
        if (duplicate) return null;
        return await saveAutosave({ ...stashed, reason: "close" }, { idb, maxAutosaves });
    } catch {
        return null;
    }
}

/**
 * Synchronous page-close autosave helper: stashes the save in localStorage so it
 * survives abrupt reloads/tab closes, and also attempts the async IndexedDB write.
 */
export function stashUnloadAutosave(
    { payload, mapName = "", biome = "temperate", faction = "factionA", playTimeMs = 0, tick = 0, savedAt = Date.now() } = {},
    { storage = (typeof localStorage !== "undefined" ? localStorage : null), idb = globalThis.indexedDB, maxAutosaves = MAX_AUTOSAVES } = {}
) {
    if (typeof payload !== "string" || payload.length === 0) return false;
    const record = { payload, reason: "close", mapName, biome, faction, playTimeMs, tick, savedAt };
    let stashed = false;
    if (storage && typeof storage.setItem === "function") {
        try {
            storage.setItem(UNLOAD_AUTOSAVE_STORAGE_KEY, JSON.stringify(record));
            stashed = true;
        } catch {
            stashed = false;
        }
    }
    // A save too large for the stash has only this write, which has to start before the page is gone: no packing then
    saveAutosave(record, { idb, maxAutosaves, pack: stashed })
        .then(() => {
            if (stashed) {
                try { storage?.removeItem?.(UNLOAD_AUTOSAVE_STORAGE_KEY); } catch { /* ignore */ }
            }
        })
        .catch(() => {});
    return stashed;
}

/** List metadata for all saved games (manual + autosaves), newest first. */
export async function listSaveMetas({
    idb = globalThis.indexedDB,
    storage = (typeof localStorage !== "undefined" ? localStorage : null)
} = {}) {
    try {
        await flushUnloadAutosave({ idb, storage });
        return await listAllMetasRaw(idb);
    } catch {
        return [];
    }
}

/** Load a full saved match record (with `payload` unpacked to its JSON text) or null if missing. */
export async function loadMatchSlot({
    slotId = null,
    idb = globalThis.indexedDB,
    storage = (typeof localStorage !== "undefined" ? localStorage : null)
} = {}) {
    if (!idb || typeof idb.open !== "function") return null;
    await flushUnloadAutosave({ idb, storage });
    let targetId = slotId;
    if (!targetId) {
        const metas = await listAllMetasRaw(idb).catch(() => []);
        targetId = metas[0]?.id || LATEST_SAVE_SLOT;
    }
    const db = await openSaveDatabase(idb);
    let record;
    try {
        record = await new Promise((resolve, reject) => {
            const tx = db.transaction(SAVE_STORE_NAME, "readonly");
            const store = tx.objectStore(SAVE_STORE_NAME);
            const req = store.get(targetId);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(new Error(`Could not load match: ${req.error?.message || "read failed"}`));
        });
    } finally {
        db.close?.();
    }
    return record && { ...record, payload: await unpackSave(record.payload) };
}

/** Read metadata only for the Continue button (returns null safely if unavailable). */
export async function getLatestSaveMeta({
    slotId = null,
    idb = globalThis.indexedDB,
    storage = (typeof localStorage !== "undefined" ? localStorage : null)
} = {}) {
    try {
        const record = await loadMatchSlot({ slotId, idb, storage });
        return toMeta(record);
    } catch {
        return null;
    }
}

/** Delete a saved match slot from IndexedDB. */
export async function deleteMatchSlot({ slotId = LATEST_SAVE_SLOT, idb = globalThis.indexedDB } = {}) {
    if (!idb || typeof idb.open !== "function") return false;
    const db = await openSaveDatabase(idb);
    try {
        await new Promise((resolve, reject) => {
            const tx = db.transaction(SAVE_STORE_NAME, "readwrite");
            const store = tx.objectStore(SAVE_STORE_NAME);
            const req = store.delete(slotId);
            req.onerror = () => reject(new Error(`Could not delete save: ${req.error?.message || "delete failed"}`));
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(new Error(`Could not delete save: ${tx.error?.message || "transaction failed"}`));
        });
        return true;
    } finally {
        db.close?.();
    }
}

/** Format play time in ms as `MM:SS` or `H:MM:SS`. */
export function formatPlayTime(ms) {
    const totalSeconds = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

/** Format a save timestamp into a concise local date/time string. */
export function formatSaveDate(timestamp) {
    if (!timestamp) return "";
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return "";
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getDate()} ${months[date.getMonth()]} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Format saved match metadata for the Main Menu Continue button. */
export function formatContinueMeta(meta) {
    if (!meta) return "";
    const parts = [];
    const mapLabel = meta.mapName || meta.biome;
    if (meta.name && meta.name !== mapLabel && meta.name !== meta.biome) {
        parts.push(meta.name);
    }
    if (mapLabel) parts.push(mapLabel);
    parts.push(formatPlayTime(meta.playTimeMs));
    const dateText = formatSaveDate(meta.savedAt);
    if (dateText) parts.push(dateText);
    return parts.join(" · ");
}

/**
 * IndexedDB single-slot browser save store for match saves (UI10, UI20).
 *
 * Designed so UI20 can add named slots and autosaves to the same object store.
 */

export const SAVE_DB_NAME = "cit.saves.v1";
export const SAVE_DB_VERSION = 1;
export const SAVE_STORE_NAME = "slots";
export const LATEST_SAVE_SLOT = "latest";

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
            reject(new Error(`Could not open browser save storage: ${error?.message || String(error)}`));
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
    return {
        id: record.id,
        savedAt: record.savedAt ?? null,
        mapName: record.mapName || record.biome || "Skirmish",
        biome: record.biome || "temperate",
        faction: record.faction || "factionA",
        playTimeMs: Math.max(0, Math.round(Number(record.playTimeMs) || 0)),
        tick: Math.max(0, Math.trunc(Number(record.tick) || 0))
    };
}

/**
 * Save a serialized match JSON string into IndexedDB.
 * Rejects with a plain human-readable Error on any storage failure.
 */
export async function saveMatchSlot(
    { payload, mapName = "", biome = "temperate", faction = "factionA", playTimeMs = 0, tick = 0, savedAt = Date.now() } = {},
    { slotId = LATEST_SAVE_SLOT, idb = globalThis.indexedDB } = {}
) {
    if (typeof payload !== "string" || payload.length === 0) {
        throw new Error("Could not save match: save data is empty.");
    }
    const db = await openSaveDatabase(idb);
    const record = {
        id: slotId,
        savedAt,
        mapName: mapName || biome || "Skirmish",
        biome: biome || "temperate",
        faction: faction || "factionA",
        playTimeMs: Math.max(0, Math.round(Number(playTimeMs) || 0)),
        tick: Math.max(0, Math.trunc(Number(tick) || 0)),
        payload
    };

    try {
        await new Promise((resolve, reject) => {
            const tx = db.transaction(SAVE_STORE_NAME, "readwrite");
            const store = tx.objectStore(SAVE_STORE_NAME);
            const putReq = store.put(record);
            putReq.onerror = () => reject(new Error(`Could not save match: ${putReq.error?.message || "write failed"}`));
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(new Error(`Could not save match: ${tx.error?.message || "transaction failed"}`));
            tx.onabort = () => reject(new Error(`Could not save match: ${tx.error?.message || "storage aborted"}`));
        });
    } finally {
        db.close?.();
    }
    return toMeta(record);
}

/** Load a full saved match record (including `payload`) or null if missing. */
export async function loadMatchSlot({ slotId = LATEST_SAVE_SLOT, idb = globalThis.indexedDB } = {}) {
    if (!idb || typeof idb.open !== "function") return null;
    const db = await openSaveDatabase(idb);
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(SAVE_STORE_NAME, "readonly");
            const store = tx.objectStore(SAVE_STORE_NAME);
            const req = store.get(slotId);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(new Error(`Could not load match: ${req.error?.message || "read failed"}`));
        });
    } finally {
        db.close?.();
    }
}

/** Read metadata only for the Continue button (returns null safely if unavailable). */
export async function getLatestSaveMeta({ slotId = LATEST_SAVE_SLOT, idb = globalThis.indexedDB } = {}) {
    try {
        const record = await loadMatchSlot({ slotId, idb });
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
    if (meta.mapName || meta.biome) parts.push(meta.mapName || meta.biome);
    parts.push(formatPlayTime(meta.playTimeMs));
    const dateText = formatSaveDate(meta.savedAt);
    if (dateText) parts.push(dateText);
    return parts.join(" · ");
}

/**
 * The recordings of the last matches, in the browser's storage (E15). The newest few stay by themselves; the ones the
 * player saved stay until they are deleted.
 */

import { packSave, unpackSave } from "./savePack.js";

const DB_NAME = "cit.replays.v1";
const STORE = "replays";
export const RECENT_REPLAYS = 5;

function openDatabase(idb) {
    return new Promise((resolve, reject) => {
        if (!idb?.open) {
            reject(new Error("This browser keeps no replays."));
            return;
        }
        const req = idb.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

/** Runs `use(store)` and gives the result of the request it returns, once everything is written. */
async function withStore(idb, mode, use) {
    const db = await openDatabase(idb);
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, mode);
            const req = use(tx.objectStore(STORE));
            tx.oncomplete = () => resolve(req?.result);
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
        });
    } finally {
        db.close?.();
    }
}

const withoutPayload = ({ payload: _payload, ...meta }) => meta;

/** All recordings without their contents, newest first. An empty list where the browser keeps none. */
export async function listReplays({ idb = globalThis.indexedDB } = {}) {
    try {
        const records = await withStore(idb, "readonly", (store) => store.getAll());
        return records.map(withoutPayload).sort((a, b) => b.savedAt - a.savedAt);
    } catch {
        return [];
    }
}

/**
 * Keep the recording of a match that just ended, and let go of the oldest ones nobody saved.
 * @param {string} json
 * @param {{ mapName: string, biome: string, faction: string, playTimeMs: number, outcome: string|null }} about
 * @returns {Promise<string>} its id
 */
export async function storeReplay(json, about, { idb = globalThis.indexedDB, savedAt = Date.now() } = {}) {
    const id = `replay-${savedAt}`;
    const payload = await packSave(json);
    await withStore(idb, "readwrite", (store) => store.put({ ...about, id, savedAt, kind: "replay", isKept: false, payload }));
    const old = (await listReplays({ idb })).filter((meta) => !meta.isKept).slice(RECENT_REPLAYS);
    for (const meta of old) await deleteReplay(meta.id, { idb });
    return id;
}

/** The JSON text of one recording, or null where it is gone. */
export async function loadReplay(id, { idb = globalThis.indexedDB } = {}) {
    const record = await withStore(idb, "readonly", (store) => store.get(id));
    return record ? unpackSave(record.payload) : null;
}

/** From now on this one stays until the player deletes it. */
export async function keepReplay(id, { idb = globalThis.indexedDB } = {}) {
    const record = await withStore(idb, "readonly", (store) => store.get(id));
    if (!record) throw new Error("This replay is no longer on this computer.");
    await withStore(idb, "readwrite", (store) => store.put({ ...record, isKept: true }));
}

export async function deleteReplay(id, { idb = globalThis.indexedDB } = {}) {
    await withStore(idb, "readwrite", (store) => store.delete(id));
}

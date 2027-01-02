/**
 * Tests for IndexedDB single-slot save store (`src/core/saveStore.js`).
 */

import {
    LATEST_SAVE_SLOT,
    MAX_AUTOSAVES,
    UNLOAD_AUTOSAVE_STORAGE_KEY,
    deleteMatchSlot,
    flushUnloadAutosave,
    formatContinueMeta,
    formatPlayTime,
    getLatestSaveMeta,
    listSaveMetas,
    loadMatchSlot,
    saveAutosave,
    saveMatchSlot,
    saveNamedMatch,
    stashUnloadAutosave
} from "../saveStore.js";

function createFakeStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v)),
        removeItem: (k) => map.delete(k),
        map
    };
}

function createFakeIndexedDB({ failPut = null } = {}) {
    const store = new Map();
    return {
        _store: store,
        open() {
            const req = {
                result: {
                    objectStoreNames: { contains: () => true },
                    createObjectStore: () => {},
                    close: () => {},
                    transaction() {
                        const tx = {
                            error: null,
                            oncomplete: null,
                            onerror: null,
                            onabort: null,
                            objectStore() {
                                return {
                                    put(record) {
                                        const putReq = { onerror: null, error: null };
                                        queueMicrotask(() => {
                                            if (failPut) {
                                                putReq.error = failPut instanceof Error ? failPut : new Error(failPut);
                                                tx.error = putReq.error;
                                                putReq.onerror?.();
                                                tx.onerror?.();
                                                return;
                                            }
                                            store.set(record.id, { ...record });
                                            tx.oncomplete?.();
                                        });
                                        return putReq;
                                    },
                                    get(id) {
                                        const getReq = { result: undefined, onsuccess: null, onerror: null };
                                        queueMicrotask(() => {
                                            getReq.result = store.get(id) || null;
                                            getReq.onsuccess?.();
                                        });
                                        return getReq;
                                    },
                                    getAll() {
                                        const allReq = { result: undefined, onsuccess: null, onerror: null };
                                        queueMicrotask(() => {
                                            allReq.result = [...store.values()].map((v) => ({ ...v }));
                                            allReq.onsuccess?.();
                                        });
                                        return allReq;
                                    },
                                    delete(id) {
                                        const delReq = { onerror: null, error: null };
                                        queueMicrotask(() => {
                                            store.delete(id);
                                            tx.oncomplete?.();
                                        });
                                        return delReq;
                                    }
                                };
                            }
                        };
                        return tx;
                    }
                },
                onsuccess: null,
                onerror: null,
                onupgradeneeded: null
            };
            queueMicrotask(() => {
                req.onupgradeneeded?.();
                req.onsuccess?.();
            });
            return req;
        }
    };
}

describe("saveStore (UI10)", () => {
    test("saves, reads metadata, loads full payload, and deletes a slot", async () => {
        const idb = createFakeIndexedDB();
        const meta = await saveMatchSlot({
            payload: "{\"version\":1}",
            mapName: "Four Corners",
            biome: "temperate",
            faction: "factionA",
            playTimeMs: 135000,
            tick: 2025,
            savedAt: new Date(2026, 11, 28, 14, 30).getTime()
        }, { idb });

        expect(meta.id).toBe(LATEST_SAVE_SLOT);
        expect(meta.mapName).toBe("Four Corners");
        expect(meta.playTimeMs).toBe(135000);
        expect(meta.payload).toBeUndefined();

        const loadedMeta = await getLatestSaveMeta({ idb });
        expect(loadedMeta.tick).toBe(2025);

        const full = await loadMatchSlot({ idb });
        expect(full.payload).toBe("{\"version\":1}");

        await deleteMatchSlot({ idb });
        expect(await loadMatchSlot({ idb })).toBeNull();
    });

    test("rejects with a plain error message when IndexedDB write fails or is unavailable", async () => {
        const failing = createFakeIndexedDB({ failPut: "Quota exceeded" });
        await expect(saveMatchSlot({ payload: "{}" }, { idb: failing })).rejects.toThrow(/Could not save match.*Quota exceeded/);
        await expect(saveMatchSlot({ payload: "{}" }, { idb: null })).rejects.toThrow(/unavailable/);
        expect(await getLatestSaveMeta({ idb: null })).toBeNull();
    });

    test("formats play time and Continue button metadata cleanly", () => {
        expect(formatPlayTime(135000)).toBe("02:15");
        expect(formatPlayTime(3725000)).toBe("1:02:05");
        const text = formatContinueMeta({
            mapName: "Red Canyon",
            playTimeMs: 135000,
            savedAt: new Date(2026, 11, 28, 14, 30).getTime()
        });
        expect(text).toContain("Red Canyon");
        expect(text).toContain("02:15");
        expect(text).toContain("28 Dec 14:30");
    });
});

describe("saveStore named slots, autosaves, and quota messages (UI20)", () => {
    test("saves multiple named slots, overwrites by id, deletes, and lists newest first", async () => {
        const idb = createFakeIndexedDB();
        const first = await saveNamedMatch({
            name: "Sitting 1",
            payload: "{\"tick\":10}",
            mapName: "Four Corners",
            playTimeMs: 60000,
            tick: 10,
            savedAt: 1000
        }, { idb });
        const second = await saveNamedMatch({
            name: "Sitting 2",
            payload: "{\"tick\":20}",
            mapName: "Red Canyon",
            playTimeMs: 180000,
            tick: 20,
            savedAt: 2000
        }, { idb });

        let metas = await listSaveMetas({ idb, storage: null });
        expect(metas.map((m) => m.name)).toEqual(["Sitting 2", "Sitting 1"]);
        expect(formatContinueMeta(metas[0])).toContain("Sitting 2");

        await saveNamedMatch({
            slotId: first.id,
            name: "Sitting 1 Updated",
            payload: "{\"tick\":30}",
            mapName: "Four Corners",
            playTimeMs: 300000,
            tick: 30,
            savedAt: 3000
        }, { idb });

        metas = await listSaveMetas({ idb, storage: null });
        expect(metas.map((m) => m.name)).toEqual(["Sitting 1 Updated", "Sitting 2"]);
        expect((await loadMatchSlot({ slotId: first.id, idb, storage: null })).payload).toBe("{\"tick\":30}");

        await deleteMatchSlot({ slotId: second.id, idb });
        metas = await listSaveMetas({ idb, storage: null });
        expect(metas.map((m) => m.id)).toEqual([first.id]);
    });

    test("saveAutosave keeps only the last 3 autosaves while preserving manual named slots", async () => {
        const idb = createFakeIndexedDB();
        await saveNamedMatch({ name: "My Campaign", payload: "{\"m\":1}", mapName: "Alpine", savedAt: 100 }, { idb });
        for (let i = 1; i <= 5; i++) {
            await saveAutosave({
                payload: JSON.stringify({ auto: i }),
                mapName: "Alpine",
                playTimeMs: i * 300000,
                tick: i * 100,
                savedAt: 1000 + i * 10
            }, { idb });
        }
        const metas = await listSaveMetas({ idb, storage: null });
        const autos = metas.filter((m) => m.kind === "autosave");
        const manuals = metas.filter((m) => m.kind === "manual");
        expect(autos).toHaveLength(MAX_AUTOSAVES);
        expect(autos.map((a) => a.tick)).toEqual([500, 400, 300]);
        expect(manuals).toHaveLength(1);
        expect(manuals[0].name).toBe("My Campaign");
    });

    test("stashUnloadAutosave + flushUnloadAutosave recovers close autosave without duplicates", async () => {
        const idb = createFakeIndexedDB();
        const storage = createFakeStorage();
        const ok = stashUnloadAutosave({
            payload: "{\"tick\":777}",
            mapName: "Harbour",
            playTimeMs: 420000,
            tick: 777,
            savedAt: 9999
        }, { storage, idb: null });
        expect(ok).toBe(true);
        expect(storage.getItem(UNLOAD_AUTOSAVE_STORAGE_KEY)).toBeTruthy();

        const metas = await listSaveMetas({ idb, storage });
        expect(metas).toHaveLength(1);
        expect(metas[0].kind).toBe("autosave");
        expect(metas[0].name).toContain("session closed");
        expect(metas[0].tick).toBe(777);
        expect(storage.getItem(UNLOAD_AUTOSAVE_STORAGE_KEY)).toBeNull();

        // Re-flushing the same timestamp+tick does not duplicate
        storage.setItem(UNLOAD_AUTOSAVE_STORAGE_KEY, JSON.stringify({
            payload: "{\"tick\":777}",
            mapName: "Harbour",
            playTimeMs: 420000,
            tick: 777,
            savedAt: 9999
        }));
        expect(await flushUnloadAutosave({ idb, storage })).toBeNull();
        expect(await listSaveMetas({ idb, storage })).toHaveLength(1);
    });

    test("normalizes DOM QuotaExceededError to a plain storage-full message with code", async () => {
        const quotaErr = new Error("The quota has been exceeded.");
        quotaErr.name = "QuotaExceededError";
        const failing = createFakeIndexedDB({ failPut: quotaErr });
        let caught = null;
        try {
            await saveMatchSlot({ payload: "{}" }, { idb: failing });
        } catch (err) {
            caught = err;
        }
        expect(caught).toBeTruthy();
        expect(caught.code).toBe("QUOTA_EXCEEDED");
        expect(caught.message).toMatch(/no room left/i);
        expect(caught.message).toContain("Quota exceeded");
    });
});

/**
 * Tests for IndexedDB single-slot save store (`src/core/saveStore.js`).
 */

import {
    LATEST_SAVE_SLOT,
    deleteMatchSlot,
    formatContinueMeta,
    formatPlayTime,
    getLatestSaveMeta,
    loadMatchSlot,
    saveMatchSlot
} from "../saveStore.js";

function createFakeIndexedDB({ failPut = null } = {}) {
    const store = new Map();
    return {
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
                                                putReq.error = new Error(failPut);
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

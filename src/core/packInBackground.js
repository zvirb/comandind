import { materializeCheckpoint, packSave } from "./savePack.js";
import { log } from "../utils/logger.js";

/**
 * Turns a captured match (`captureFastCheckpoint`) into the save to store, on a worker thread, or on this one where
 * workers are not available.
 */
export async function packInBackground(checkpoint) {
    if (typeof Worker === "undefined") return packSave(materializeCheckpoint(checkpoint));
    let worker;
    try {
        const { createSaveWorker } = await import("./createSaveWorker.js");
        worker = createSaveWorker();
        return await new Promise((resolve, reject) => {
            worker.onmessage = ({ data }) => {
                if (data.save) resolve(data.save);
                else reject(new Error(data.error));
            };
            worker.onerror = (event) => reject(new Error(event.message || "save worker failed to start"));
            worker.postMessage({ checkpoint });
        });
    } catch (error) {
        log.warn("Save worker failed, packing on the main thread:", error);
        return packSave(materializeCheckpoint(checkpoint));
    } finally {
        worker?.terminate();
    }
}

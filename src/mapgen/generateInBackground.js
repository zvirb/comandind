import { createCompetitiveGenerator } from "./index.js";
import { log } from "../utils/logger.js";

export const createMapWorker = () => new Worker(new URL("./map.worker.js", import.meta.url), { type: "module" });

async function generateHere(playerCount, options, onProgress) {
    const generator = createCompetitiveGenerator(playerCount, options);
    generator.onProgress = onProgress;
    return generator.generateMap({ seed: options.seed });
}

/**
 * Generate a skirmish map on a worker thread, or on this one where workers are
 * not available. `onProgress` hears how far along it is, from 0 to 1.
 */
export async function generateInBackground(playerCount, options, onProgress = () => {}) {
    let worker;
    try {
        worker = createMapWorker();
        return await new Promise((resolve, reject) => {
            worker.onmessage = ({ data }) => {
                if (data.map) resolve(data.map);
                else if (data.error) reject(new Error(data.error));
                else onProgress(data.progress);
            };
            worker.onerror = (event) => reject(new Error(event.message || "map worker failed to start"));
            worker.postMessage({ playerCount, options });
        });
    } catch (error) {
        log.warn("Map worker failed, generating on the main thread:", error);
        return generateHere(playerCount, options, onProgress);
    } finally {
        if (worker) worker.terminate();
    }
}

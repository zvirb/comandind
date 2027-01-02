/**
 * Makes the map of the settings on the setup screen beside the page (UI99). Only the last request counts:
 * a new one stops the worker of the one before. Never on the page's own thread, so a browser
 * without workers gets no picture, and the match makes its map while it loads.
 */
import { log } from "../utils/logger.js";
import { createMapWorker } from "./generateInBackground.js";

/** So long do the settings have to rest: a held key or a quick row of presses makes one map. */
export const REST_MS = 150;

export class MapPreviewMaker {
    constructor({ createWorker = createMapWorker } = {}) {
        this.createWorker = createWorker;
        this.worker = null;
        this.timer = null;
        this.key = null;
    }

    /** False if this map is made or on its way already. `onDone({ key, map, picture })` once the map is there, or `onDone({ key, error })`. */
    ask({ key, playerCount, options }, picture, onDone) {
        if (key === this.key) return false;
        this.stop();
        this.key = key;
        const finish = (result) => {
            this.worker?.terminate();
            this.worker = null;
            onDone({ key, ...result });
        };
        this.timer = setTimeout(() => {
            try {
                this.worker = this.createWorker();
                this.worker.onmessage = ({ data }) => {
                    if (data.map) finish({ map: data.map, picture: data.picture });
                    else if (data.error) finish({ error: data.error });
                };
                this.worker.onerror = (event) => finish({ error: event.message || "map worker failed to start" });
                this.worker.postMessage({ playerCount, options, picture });
            } catch (error) {
                log.warn("No small map:", error);
                finish({ error: error.message });
            }
        }, REST_MS);
        return true;
    }

    stop() {
        clearTimeout(this.timer);
        this.worker?.terminate();
        this.worker = null;
        this.key = null;
    }
}

import { renderJob } from "./render.js";
import { startAudioWorker } from "./startAudioWorker.js";
import { log } from "../../utils/logger.js";

const pause = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Has sounds made in the background: `make(jobs)` resolves to a Map from each
 * job's key to its channels. Orders are worked off one after the other. Where
 * workers are not available this thread makes them, one at a time.
 */
export class SoundMaker {
    constructor({ createWorker = startAudioWorker } = {}) {
        this.createWorker = createWorker;
        this.worker = null;
        this.waiting = new Map(); // id -> { jobs, resolve, reject }
        this.nextId = 1;
        this.broken = false;
        this.destroyed = false;
    }

    start() {
        if (this.worker || this.broken) return;
        try {
            this.worker = this.createWorker();
            this.worker.onmessage = ({ data: { id, sounds, error } }) => {
                const order = this.waiting.get(id);
                this.waiting.delete(id);
                if (!order) return;
                if (error) order.reject(new Error(error));
                else order.resolve(new Map(sounds.map(({ key, channels }) => [key, channels])));
            };
            this.worker.onerror = (event) => this.fallBack(event.message);
        } catch (error) {
            this.fallBack(error.message);
        }
    }

    /** The worker doesn't start, so everything it still owes is made here. */
    fallBack(reason) {
        if (this.broken) return;
        log.debug("Audio worker not available, making sounds on the main thread:", reason);
        this.broken = true;
        this.worker?.terminate();
        this.worker = null;
        const orders = [...this.waiting.values()];
        this.waiting.clear();
        for (const { jobs, resolve, reject } of orders) this.makeHere(jobs).then(resolve, reject);
    }

    async makeHere(jobs) {
        const sounds = new Map();
        for (const job of jobs) {
            if (this.destroyed) break;
            sounds.set(job.key, renderJob(job));
            await pause();
        }
        return sounds;
    }

    make(jobs) {
        this.start();
        if (!this.worker) return this.makeHere(jobs);
        return new Promise((resolve, reject) => {
            const id = this.nextId++;
            this.waiting.set(id, { jobs, resolve, reject });
            this.worker.postMessage({ id, jobs });
        });
    }

    destroy() {
        this.destroyed = true;
        this.worker?.terminate();
        this.worker = null;
        this.broken = true;
        this.waiting.clear();
    }
}

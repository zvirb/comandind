import { renderJob } from "./render.js";

/** Makes sounds on its own thread, so the game never waits for them. */
self.onmessage = ({ data: { id, jobs } }) => {
    try {
        const sounds = jobs.map((job) => ({ key: job.key, channels: renderJob(job) }));
        self.postMessage({ id, sounds }, sounds.flatMap(({ channels }) => channels.map(({ buffer }) => buffer)));
    } catch (error) {
        self.postMessage({ id, error: error.message });
    }
};

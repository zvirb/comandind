import { createCompetitiveGenerator } from "./index.js";

/** Builds a map on its own thread, so the loading screen keeps moving. */
self.onmessage = async ({ data: { playerCount, options } }) => {
    try {
        const generator = createCompetitiveGenerator(playerCount, options);
        generator.onProgress = (done) => self.postMessage({ progress: done });
        self.postMessage({ map: await generator.generateMap({ seed: options.seed }) });
    } catch (error) {
        self.postMessage({ error: error.message });
    }
};

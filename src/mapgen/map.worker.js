import { createCompetitiveGenerator } from "./index.js";
import { paintMapPicture } from "./mapPicture.js";

/** Builds a map on its own thread, so the page keeps moving. With `picture` (a size in pixels, and the town rules) it paints the small map too. */
self.onmessage = async ({ data: { playerCount, options, picture } }) => {
    try {
        const generator = createCompetitiveGenerator(playerCount, options);
        generator.onProgress = (done) => self.postMessage({ progress: done });
        const map = await generator.generateMap({ seed: options.seed });
        self.postMessage({ map, picture: picture ? paintMapPicture(map, picture) : null });
    } catch (error) {
        self.postMessage({ error: error.message });
    }
};

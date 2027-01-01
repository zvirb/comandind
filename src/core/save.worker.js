import { materializeCheckpoint, packSave } from "./savePack.js";

/** Writes out, checks and packs a captured match on a thread of its own, so the match goes on meanwhile. */
self.onmessage = async ({ data: { checkpoint } }) => {
    try {
        const save = await packSave(materializeCheckpoint(checkpoint));
        self.postMessage({ save }, typeof save === "string" ? [] : [save.buffer]);
    } catch (error) {
        self.postMessage({ error: error.message });
    }
};

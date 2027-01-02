/** Which story scenes a player has seen: the main menu can show those again (CM18). */

const KEY = "cit.cutscenes.seen.v1";
const browserStorage = () => (typeof localStorage === "undefined" ? null : localStorage);

/** @returns {Set<string>} */
export function loadSeenCutscenes(storage = browserStorage()) {
    try {
        const ids = JSON.parse(storage.getItem(KEY));
        return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : []);
    } catch {
        return new Set();
    }
}

export function markCutsceneSeen(id, storage = browserStorage()) {
    const seen = loadSeenCutscenes(storage);
    if (seen.has(id)) return;
    try {
        storage.setItem(KEY, JSON.stringify([...seen, id]));
    } catch {
        // Full or closed storage: the scene is only missing from the list in the main menu
    }
}

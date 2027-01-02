/**
 * The player's keys for online models. They stay in this browser under a name of their own, so nothing that reads
 * or exports the settings, a save, a replay or a problem report ever holds one.
 */
const STORAGE = "cit.modelKeys.v1";

const stored = () => {
    try {
        return globalThis.localStorage ?? null;
    } catch {
        return null;
    }
};

function readAll(storage) {
    try {
        const all = JSON.parse(storage?.getItem(STORAGE) ?? "{}");
        return all && typeof all === "object" ? all : {};
    } catch {
        return {};
    }
}

export function keyOf(service, storage = stored()) {
    const key = readAll(storage)[service];
    return typeof key === "string" ? key : "";
}

/** Keep a key, or forget it with an empty one. Returns whether the browser kept it. */
export function keepKey(service, key, storage = stored()) {
    const all = readAll(storage);
    const clean = String(key ?? "").trim();
    if (clean) all[service] = clean;
    else delete all[service];
    try {
        storage.setItem(STORAGE, JSON.stringify(all));
        return true;
    } catch {
        return false;
    }
}

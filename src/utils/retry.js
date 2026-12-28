/** Waits between tries of a download, in milliseconds. */
export const RETRY_DELAYS = [500, 1500, 4000, 8000];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs `load` again after each delay while it fails; the last failure is thrown. */
export async function withRetries(load, delays = RETRY_DELAYS) {
    for (const delay of delays) {
        try {
            return await load();
        } catch {
            await wait(delay);
        }
    }
    return load();
}

/** A server that is busy for a moment (HTTP 429 or 5xx) or a dropped connection; a missing file (404) stays missing. */
export function fetchWithRetries(url, options, delays = RETRY_DELAYS) {
    let last = null;
    return withRetries(async () => {
        last = null;
        last = await fetch(url, options);
        if (last.status === 429 || last.status >= 500) throw new Error(`HTTP ${last.status}`);
        return last;
    }, delays).catch((error) => {
        if (last) return last;
        throw error;
    });
}

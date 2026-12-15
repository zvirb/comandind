/**
 * Leveled logger and the `?debug=1` switch.
 *
 * - `error`: something broke.
 * - `warn`: unexpected, but the game carries on.
 * - `info`: rare one-off messages worth seeing in a normal session.
 * - `debug`: everything else (startup details, per-frame or per-unit messages).
 *
 * Normal sessions show `info` and above; `?debug=1` shows everything.
 * `?log=<level>` picks a level without the debug overlays.
 */
const LEVELS = { silent: 0, error: 1, warn: 2, info: 3, debug: 4 };
const DEFAULT_LEVEL = "info";

const noop = () => {};

/** True when the page was opened with `?debug=1`. */
export function isDebugMode(search = currentSearch()) {
    return new URLSearchParams(search).get("debug") === "1";
}

/** Log level for a query string: `?log=` first, then `?debug=1`, then the default. */
export function resolveLogLevel(search = currentSearch()) {
    const requested = new URLSearchParams(search).get("log");
    if (Object.keys(LEVELS).includes(requested)) return requested;
    return isDebugMode(search) ? "debug" : DEFAULT_LEVEL;
}

/**
 * The methods are getters that hand back the console's own function, so the
 * browser shows the caller's file and line instead of this file.
 * `debug` uses console.log because browsers hide console.debug by default.
 */
export function createLogger(level = DEFAULT_LEVEL) {
    const threshold = LEVELS[level];
    const method = (name, consoleName) =>
        // eslint-disable-next-line no-console
        threshold >= LEVELS[name] ? console[consoleName].bind(console) : noop;
    return {
        level,
        get error() { return method("error", "error"); },
        get warn() { return method("warn", "warn"); },
        get info() { return method("info", "info"); },
        get debug() { return method("debug", "log"); }
    };
}

function currentSearch() {
    return typeof window !== "undefined" && window.location ? window.location.search : "";
}

export const log = createLogger(resolveLogLevel());

/**
 * Phone match display helpers (UI62 / DS30 section 5):
 * - Requests fullscreen and landscape orientation lock synchronously from the
 *   player's tap on Start match (phones only, silent on refusal or unsupported
 *   browsers such as iPhone Safari).
 * - Holds a screen wake lock while a match is open and visible, releasing it
 *   cleanly on exit.
 *
 * Pure injectable doc/win/nav with zero top-level DOM side effects so every
 * path is unit-testable in Node.
 */

import { getDeviceLayout } from "./deviceProfile.js";

function callSilently(fn) {
    try {
        const result = fn();
        if (result && typeof result.then === "function") {
            return result.then(() => true, () => false);
        }
        return Promise.resolve(Boolean(result));
    } catch {
        return Promise.resolve(false);
    }
}

/**
 * Ask the browser for fullscreen + landscape orientation lock when starting a
 * match on a phone. All refusals and missing APIs fail silently so iPhone and
 * strict browsers keep working normally.
 */
export function enterPhoneMatchDisplay({
    doc = typeof document !== "undefined" ? document : null,
    win = typeof window !== "undefined" ? window : null
} = {}) {
    if (getDeviceLayout(win) !== "phone") {
        return { fullscreen: false, locked: false };
    }

    const rootEl = doc?.documentElement ?? null;
    const lockFn = win?.screen?.orientation?.lock;
    const tryLock = () => {
        if (typeof lockFn !== "function") return Promise.resolve(false);
        return callSilently(() => lockFn.call(win.screen.orientation, "landscape"));
    };

    const canFullscreen = typeof rootEl?.requestFullscreen === "function" && !doc?.fullscreenElement;
    let fullscreen = false;
    let locked = false;

    if (canFullscreen) {
        fullscreen = true;
        callSilently(() => rootEl.requestFullscreen({ navigationUI: "hide" })).then(() => {
            tryLock();
        });
    }

    if (typeof lockFn === "function") {
        locked = true;
        tryLock();
    }

    return { fullscreen, locked };
}

/**
 * Screen wake lock holder for the lifetime of an active match. Re-acquires
 * automatically when the player returns from a backgrounded tab/app.
 */
export class MatchWakeLock {
    constructor({
        doc = typeof document !== "undefined" ? document : null,
        nav = typeof navigator !== "undefined" ? navigator : null
    } = {}) {
        this.doc = doc;
        this.nav = nav;
        this.active = false;
        this.sentinel = null;
        this.pending = false;
        this._onVisibility = () => {
            if (this.active && !this.doc?.hidden && !this.sentinel) {
                this._request();
            }
        };
        this._onRelease = () => {
            this.sentinel = null;
        };
    }

    acquire() {
        if (!this.active) {
            this.active = true;
            this.doc?.addEventListener?.("visibilitychange", this._onVisibility);
        }
        return this._request();
    }

    async _request() {
        if (!this.active || this.doc?.hidden || this.sentinel || this.pending) return false;
        const request = this.nav?.wakeLock?.request;
        if (typeof request !== "function") return false;
        this.pending = true;
        try {
            const sentinel = await request.call(this.nav.wakeLock, "screen");
            if (!this.active) {
                sentinel?.release?.()?.catch?.(() => {});
                return false;
            }
            this.sentinel = sentinel;
            this.sentinel?.addEventListener?.("release", this._onRelease);
            return true;
        } catch {
            return false;
        } finally {
            this.pending = false;
        }
    }

    release() {
        this.active = false;
        this.doc?.removeEventListener?.("visibilitychange", this._onVisibility);
        const current = this.sentinel;
        this.sentinel = null;
        if (current) {
            current.removeEventListener?.("release", this._onRelease);
            try {
                const res = current.release?.();
                if (res && typeof res.catch === "function") res.catch(() => {});
            } catch {
                // Ignore silent release errors
            }
        }
    }

    destroy() {
        this.release();
    }
}

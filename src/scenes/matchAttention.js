import { log } from "../utils/logger.js";

async function startWorkerClock(onTick) {
    const { createHiddenClock } = await import("../core/createHiddenClock.js");
    const worker = createHiddenClock();
    worker.onmessage = onTick;
    return () => worker.terminate();
}

/**
 * What a match does while nobody looks at it (E13).
 *
 * Browsers draw no frames in a hidden tab, so the match would stand still without a word. Against the computer
 * it is paused instead, and goes on when the player is back. Online, or with that setting off, the steps go on
 * by the clock of a worker. A battlefield window on another screen counts as looking.
 *
 * Losing the focus alone never pauses. It only lets go of what was held, because the key or button is released
 * in another window and this one never hears of it.
 */
export class MatchAttention {
    /**
     * @param {object} host
     * @param {() => boolean} host.canPause - one player, and the setting is on
     * @param {() => boolean} host.isSeenElsewhere - another window shows the match
     * @param {() => boolean} host.pause - pauses the match; false if it stood still already
     * @param {() => void} host.resume
     * @param {() => void} host.letGo - forget held keys and drags
     * @param {() => void} host.leave - the tab was left: put away what the pointer carried as well
     * @param {() => object} host.loop - the GameLoop
     */
    constructor(host, { doc = document, win = window, startClock = startWorkerClock } = {}) {
        this.host = host;
        this.doc = doc;
        this.win = win;
        this.startClock = startClock;
        this.paused = false;
        this.stopClock = null;
        this.clockRun = 0;
        this.onVisibility = () => (this.doc.hidden ? this.hide() : this.show());
        this.onBlur = () => this.host.letGo();
        doc.addEventListener("visibilitychange", this.onVisibility);
        win.addEventListener("blur", this.onBlur);
        if (doc.hidden) this.hide();
    }

    hide() {
        this.host.letGo();
        this.host.leave();
        this.tick();
        this.runClock();
    }

    show() {
        this.haltClock();
        this.host.loop()?.resetTiming();
        if (!this.paused) return;
        this.paused = false;
        this.host.resume();
    }

    /** One beat of the hidden page. What allows a pause can change in between, like a second window being closed. */
    tick() {
        if (!this.doc.hidden) return;
        if (this.host.canPause() && !this.host.isSeenElsewhere()) {
            if (this.host.pause()) this.paused = true;
            return;
        }
        if (this.paused) {
            this.paused = false;
            this.host.resume();
        }
        this.host.loop()?.wake();
    }

    /** The player pressed pause or resume: that counts, not what the hidden tab did. */
    forgetPause() {
        this.paused = false;
    }

    async runClock() {
        if (this.stopClock) return;
        const run = ++this.clockRun;
        try {
            const stop = await this.startClock(() => this.tick());
            if (run !== this.clockRun) stop();
            else this.stopClock = stop;
        } catch (error) {
            // Without a worker the match stands still while hidden, as it did before
            log.warn("No clock for the hidden tab:", error);
        }
    }

    haltClock() {
        this.clockRun++;
        this.stopClock?.();
        this.stopClock = null;
    }

    destroy() {
        this.haltClock();
        this.doc.removeEventListener("visibilitychange", this.onVisibility);
        this.win.removeEventListener("blur", this.onBlur);
    }
}

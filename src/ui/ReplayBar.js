import { formatPlayTime } from "../core/saveStore.js";
import { button, el } from "./kit/controls.js";

const SPEEDS = [1, 2, 4, 8];

/** What stands at the top while a recording plays: how far it is, its speed, and the way out (E15). */
export class ReplayBar {
    constructor({ seconds, onSpeed, onPause, onAgain, onLeave }) {
        this.seconds = seconds;
        this.time = el("span", { class: "replay-bar__time" });
        this.note = el("span", { class: "replay-bar__note", role: "status" });
        this.fill = el("i");
        this.track = el("div", { class: "replay-bar__track", role: "progressbar", "aria-label": "Replay", "aria-valuemin": 0, "aria-valuemax": 100 }, this.fill);
        this.pauseBtn = button({ label: "Pause", onClick: onPause });
        this.speedBtns = SPEEDS.map((speed) => button({ label: `${speed}x`, pressed: speed === 1, onClick: () => onSpeed(speed) }));
        this.againBtn = button({ label: "Watch again", kind: "primary", onClick: onAgain });
        this.againBtn.hidden = true;
        this.element = el("section", { id: "replay-bar", class: "ui ui-panel replay-bar", "aria-label": "Replay" },
            el("b", {}, "Replay"), this.track, this.time, this.note,
            el("div", { class: "replay-bar__buttons" }, this.pauseBtn, ...this.speedBtns, this.againBtn, button({ label: "Leave", onClick: onLeave })));
        document.body.appendChild(this.element);
    }

    /** @param {{ played: number, speed: number, isPaused: boolean, isOver: boolean, differsFrom: number|null }} state - times in seconds */
    update({ played, speed, isPaused, isOver, differsFrom }) {
        const time = `${formatPlayTime(played * 1000)} / ${formatPlayTime(this.seconds * 1000)}`;
        if (this.time.textContent !== time) {
            this.time.textContent = time;
            const percent = Math.round(100 * played / Math.max(1, this.seconds));
            this.fill.style.width = `${percent}%`;
            this.track.setAttribute("aria-valuenow", percent);
        }
        SPEEDS.forEach((value, i) => this.speedBtns[i].setAttribute("aria-pressed", String(value === speed)));
        const label = isPaused ? "Play" : "Pause";
        if (this.pauseBtn.textContent !== label) this.pauseBtn.textContent = label;
        this.pauseBtn.hidden = isOver;
        for (const btn of this.speedBtns) btn.hidden = isOver;
        this.againBtn.hidden = !isOver;
        const note = [
            isOver ? "The recording ends here." : "",
            differsFrom === null ? "" : `From ${formatPlayTime(differsFrom * 1000)} on it differs from the match you played.`
        ].filter(Boolean).join(" ");
        if (this.note.textContent !== note) this.note.textContent = note;
    }

    destroy() {
        this.element.remove();
    }
}

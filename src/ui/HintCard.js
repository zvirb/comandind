/**
 * The card with a hint (UI91): a card of the HUD like the alerts, which names a thing on the map and
 * shows it. It looks for a place where it covers neither another panel nor what it speaks of, and goes
 * by itself after 20 seconds. The button "Hints" in the list of alerts opens it again.
 */
import { button, el, icon, toggle } from "./kit/controls.js";

export const HINT_OPEN_MS = 20000;
const MARGIN = 8;
/** Room that stays free round the place on the map, in px of the screen. */
const PLACE_PX = 72;

const overlap = (a, b) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
    * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/**
 * Where the card goes: `{ x, y }`. `blocked` are the rects of other panels and `place` the point on the
 * screen it speaks of, or null. It stays where it is (`now`) as long as that covers nothing.
 */
export function placeHintCard({ width, height }, { vw, vh }, blocked = [], place = null, now = null) {
    const avoid = place ? { x: place.x - PLACE_PX, y: place.y - PLACE_PX, width: 2 * PLACE_PX, height: 2 * PLACE_PX } : null;
    // Covering the place is worse than covering a corner of a panel
    const covers = (at) => {
        const own = { ...at, width, height };
        return blocked.reduce((sum, rect) => sum + overlap(own, rect), 0) + (avoid ? 20 * overlap(own, avoid) : 0);
    };
    const columns = [MARGIN, vw - width - MARGIN, Math.round((vw - width) / 2)].map((x) => Math.max(MARGIN, x));
    const rows = [];
    for (let y = vh - height - MARGIN; y > 48; y -= 24) rows.push(y);
    const spots = [...(now ? [now] : []), ...columns.flatMap((x) => rows.map((y) => ({ x, y })))];
    let best = spots[0] ?? { x: MARGIN, y: MARGIN };
    let least = Infinity;
    for (const spot of spots) {
        if (spot.x < 0 || spot.y < 0 || spot.x + width > vw || spot.y + height > vh) continue;
        const area = covers(spot);
        if (area < least) [best, least] = [spot, area];
        if (area === 0) break;
    }
    return { x: best.x, y: best.y };
}

export class HintCard {
    /** `getBlocked()` gives the rects of the other panels, `getPlace(hint)` the point on the screen or null. */
    constructor({ hints, tracker, faction = "factionA", getBlocked = () => [], getPlace = () => null, onShowPlace = () => {}, openMs = HINT_OPEN_MS, doc = document, parent = doc.body } = {}) {
        Object.assign(this, { hints, tracker, faction, getBlocked, getPlace, onShowPlace, openMs, doc, parent });
        this.hint = null;
        this.root = null;
        this.at = null;
        this.timer = null;
    }

    isOpen() {
        return this.root !== null;
    }

    /** The next hint that was not read yet, if the player wants hints. */
    showNext() {
        const hint = this.tracker.getNextHint();
        if (hint) this.show(hint);
        else this.close();
    }

    /** From the list: the last one shown, also when hints don't come by themselves. */
    reopen() {
        this.show(this.lastShown ?? this.tracker.getNextHint() ?? this.hints[0]);
    }

    show(hint) {
        this.close();
        this.hint = hint;
        this.lastShown = hint;
        const index = this.hints.indexOf(hint);
        const next = this.hints[index + 1];
        const stop = (event) => event.stopPropagation();
        this.root = el("aside", {
            id: "hint-card", class: "ui hint-card", role: "status", "aria-label": `Hint: ${hint.title}`, "data-faction": this.faction,
            onmousedown: stop, onpointerdown: stop,
            onpointerenter: () => clearTimeout(this.timer), onpointerleave: () => this.wait(),
            onfocusin: () => clearTimeout(this.timer), onfocusout: () => this.wait()
        },
        el("div", { class: "hint-card__head" },
            icon("radio"),
            el("h2", { class: "hint-card__title" }, hint.title),
            el("span", { class: "hint-card__count" }, `${index + 1}/${this.hints.length}`),
            el("button", { type: "button", class: "hint-card__close", "aria-label": "Close hint", title: "Close hint (Esc)", onclick: () => this.finish() }, icon("close"))),
        el("p", { class: "hint-card__body" }, hint.body),
        el("div", { class: "hint-card__actions" },
            this.showButton = button({ label: hint.show, iconId: "move", kind: "primary", onClick: () => this.onShowPlace(this.hint) }),
            next ? button({ label: "Next hint", onClick: () => { this.tracker.markSeen(hint.id); this.show(next); } }) : null),
        toggle({ label: "Show hints", on: !this.tracker.isDisabled(), onChange: (on) => this.tracker.setDisabled(!on) }));
        this.parent.append(this.root);
        this.update();
        this.wait();
    }

    wait() {
        clearTimeout(this.timer);
        if (this.root) this.timer = setTimeout(() => this.finish(), this.openMs);
    }

    /** Keep clear of panels that open and of the place on the map, which moves with the view. */
    update() {
        if (!this.root) return;
        const place = this.getPlace(this.hint);
        this.showButton.hidden = !place;
        const { innerWidth: vw, innerHeight: vh } = this.doc.defaultView;
        const { width, height } = this.root.getBoundingClientRect();
        const at = placeHintCard({ width, height }, { vw, vh }, this.getBlocked(), place, this.at);
        if (at.x === this.at?.x && at.y === this.at?.y) return;
        this.at = at;
        Object.assign(this.root.style, { left: `${at.x}px`, top: `${at.y}px` });
    }

    /** The step is done: this hint need not come again, and the next one is due. */
    stepDone(id) {
        const isNew = this.tracker.markSeen(id);
        if (!isNew && this.hint?.id !== id) return;
        if (this.hint?.id === id || !this.isOpen()) this.showNext();
    }

    /** Read, or open long enough. */
    finish() {
        if (this.hint) this.tracker.markSeen(this.hint.id);
        this.close();
    }

    close() {
        clearTimeout(this.timer);
        this.root?.remove();
        this.root = null;
        this.hint = null;
        this.at = null;
    }
}

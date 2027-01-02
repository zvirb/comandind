/**
 * Post-defeat modal and persistent Watcher/Helper HUD bar (GM28, DS21).
 *
 * When a player is beaten in a match that goes on:
 * - Shows `#defeat-continue-dialog` with place (`3rd of 3`), way it ended,
 *   who did it, and buttons: `Watch match`, `Help allies` (only when living
 *   allies remain), and `Leave match`.
 * - Once watching or helping, renders a compact `#post-defeat-bar` with:
 *   - Watcher vs computer: speed controls (`Pause`, `0.75×`, `1×`, `2×`, `4×`, `8×`) + `Leave match`.
 *   - Online Watcher: sight badge (`Allied sight` or `Full map`) + `Leave match`.
 *   - Helper: `Mark map (X)`, `Hand over stores` (plus ally selector if >1 ally), and `Leave match`.
 */

import { KeyMap } from "../core/keyMap.js";
import { button, el } from "./kit/controls.js";
import { openDialog } from "./kit/dialog.js";
import { ordinalPlace } from "../game/winConditions.js";
import { STORED_IDS } from "../game/baseStocks.js";
import { keepFocus } from "./kit/keepPlace.js";

const STYLE_ID = "post-defeat-overlay-styles";
const SPEED_OPTIONS = Object.freeze([0.75, 1, 2, 4, 8]);

const CSS = `
#defeat-continue-dialog .ui-dialog {
    width: min(30rem, calc(100vw - 2rem));
}
.pd-summary {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
}
.pd-rank-badge {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    padding: 0.25rem 0.65rem;
    border-radius: 3px;
    border: 1px solid rgba(245, 158, 11, 0.7);
    background: rgba(245, 158, 11, 0.16);
    color: #fcd34d;
    font: 700 0.9rem/1.1 var(--font-mono, monospace);
    letter-spacing: 0.04em;
    text-transform: uppercase;
}
.pd-message {
    margin: 0;
    color: var(--hud-ink, #f2efe6);
    font: 500 0.95rem/1.4 var(--font-body, system-ui, sans-serif);
}
.pd-hint {
    margin: 0;
    color: var(--hud-ink-secondary, #b8b3a6);
    font: 400 0.8125rem/1.35 var(--font-body, system-ui, sans-serif);
}
#post-defeat-bar {
    position: fixed;
    top: 48px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 902;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    padding: 0.4rem 0.75rem;
    border: 1px solid rgba(245, 158, 11, 0.55);
    border-radius: 6px;
    background: rgba(15, 23, 42, 0.92);
    color: #f8fafc;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
    font: 600 0.78rem/1.2 var(--font-display, system-ui, sans-serif);
}
#post-defeat-bar[hidden] { display: none; }
.pd-bar__badge {
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: #fcd34d;
    padding-right: 0.4rem;
    border-right: 1px solid rgba(255, 255, 255, 0.16);
}
.pd-bar__sight {
    font: 500 0.75rem/1.2 var(--font-mono, monospace);
    color: #cbd5e1;
}
.pd-bar__group {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
}
.pd-bar__select {
    background: rgba(30, 41, 59, 0.95);
    color: #f8fafc;
    border: 1px solid rgba(148, 163, 184, 0.45);
    border-radius: 4px;
    padding: 0.2rem 0.35rem;
    font: 500 0.75rem/1.2 var(--font-body, system-ui, sans-serif);
}
.pd-speed-btn.is-active {
    border-color: #f59e0b;
    background: rgba(245, 158, 11, 0.28);
    color: #fef3c7;
}
`;

function injectStyles(doc) {
    if (!doc?.head || doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CSS;
    doc.head.appendChild(style);
}

/** Sum the remaining transferable materials & credits held by `side`. */
export function remainingStoresTotal(match, side) {
    let goods = 0;
    const pool = match?.resources?.[side];
    if (pool) {
        for (const id of STORED_IDS) {
            goods += Math.max(0, Number(pool[id]) || 0);
        }
    }
    const credits = Math.max(0, Number(match?.credits?.[side]) || 0);
    return { goods: Math.round(goods), credits: Math.round(credits), total: Math.round(goods + credits) };
}

export class PostDefeatOverlay {
    constructor({
        doc = document,
        onWatch = () => {},
        onHelp = () => {},
        onLeave = () => {},
        onSpeed = () => {},
        onTogglePause = () => {},
        onArmMark = () => {},
        onHandOverStores = () => {},
        keyMap = new KeyMap()
    } = {}) {
        this.doc = doc;
        this.keyMap = keyMap; // the bar is drawn anew with every change of the match
        this.onWatch = onWatch;
        this.onHelp = onHelp;
        this.onLeave = onLeave;
        this.onSpeed = onSpeed;
        this.onTogglePause = onTogglePause;
        this.onArmMark = onArmMark;
        this.onHandOverStores = onHandOverStores;
        this.dialog = null;
        this.barEl = null;
        this.selectedAllySide = null;
        injectStyles(this.doc);
    }

    isDialogOpen() {
        return Boolean(this.dialog);
    }

    /** Show the post-defeat choice modal when `this.playerId` is out and the match goes on. */
    showChoice({
        entry,
        livingAllies = [],
        online = false
    }) {
        this.closeDialog();
        const placeText = `${ordinalPlace(entry?.place ?? 1)} of ${entry?.totalSides ?? 2}`;
        const hasAllies = livingAllies.length > 0;
        const watchHint = online && hasAllies
            ? "Watch the rest of the match using your living allies' sight."
            : "Watch the whole map and adjust match speed while the others fight on.";

        const body = el(
            "div",
            { class: "pd-summary" },
            el("span", { class: "pd-rank-badge", id: "defeat-rank-badge" }, placeText),
            el("p", { class: "pd-message", id: "defeat-summary-message" }, entry?.selfMessage || `You finished ${placeText}.`),
            el("p", { class: "pd-hint" }, watchHint),
            hasAllies
                ? el("p", { class: "pd-hint" }, "Or stay as a helper: share your allies' sight, place marks, and hand over your remaining stores. You command nothing.")
                : null
        );

        const actions = [
            {
                id: "defeat-watch-btn",
                label: "Watch match",
                kind: "primary",
                onClick: () => {
                    this.closeDialog();
                    this.onWatch();
                }
            }
        ];
        if (hasAllies) {
            actions.push({
                id: "defeat-help-btn",
                label: "Help allies",
                kind: "secondary",
                onClick: () => {
                    this.closeDialog();
                    this.onHelp();
                }
            });
        }
        actions.push({
            id: "defeat-leave-btn",
            label: "Leave match",
            kind: "ghost",
            onClick: () => {
                this.closeDialog();
                this.onLeave();
            }
        });

        this.dialog = openDialog({
            id: "defeat-continue-dialog",
            title: "Defeated",
            body,
            actions,
            role: "alertdialog",
            closeOnEscape: false,
            initialFocusSelector: "#defeat-watch-btn",
            doc: this.doc,
            onClose: () => {
                this.dialog = null;
            }
        });
    }

    closeDialog() {
        if (this.dialog) {
            const d = this.dialog;
            this.dialog = null;
            d.close("replaced");
        }
    }

    /** Render or update the compact persistent Watcher / Helper bar. */
    showBar(state) {
        keepFocus(this.barEl, () => this.drawBar(state));
    }

    drawBar({
        role,
        entry,
        canChangeSpeed = false,
        speed = 1,
        paused = false,
        wholeMap = true,
        livingAllies = [],
        allyLabels = {},
        storesRemaining = { goods: 0, credits: 0, total: 0 },
        markArmed = false
    }) {
        if (!this.doc?.body) return;
        if (!this.barEl) {
            this.barEl = el("div", { id: "post-defeat-bar", role: "region", "aria-label": "Post-defeat controls" });
            this.doc.body.appendChild(this.barEl);
        }
        this.barEl.hidden = false;
        this.barEl.innerHTML = "";

        const placeText = `${ordinalPlace(entry?.place ?? 1)} of ${entry?.totalSides ?? 2}`;
        const label = role === "helping"
            ? `Helping allies · ${placeText}`
            : `Watching · ${placeText}`;
        this.barEl.appendChild(el("span", { class: "pd-bar__badge" }, label));

        if (role === "watching") {
            this.barEl.appendChild(el("span", { class: "pd-bar__sight" }, wholeMap ? "Full map" : "Allied sight"));
            if (canChangeSpeed) {
                const group = el("div", { class: "pd-bar__group" });
                const pauseBtn = button({
                    label: paused ? "Resume" : "Pause",
                    kind: "secondary",
                    onClick: () => this.onTogglePause()
                });
                pauseBtn.id = "pd-pause-btn";
                if (paused) pauseBtn.classList.add("is-active");
                group.appendChild(pauseBtn);
                for (const opt of SPEED_OPTIONS) {
                    const btn = button({
                        label: `${opt}×`,
                        kind: "secondary",
                        onClick: () => this.onSpeed(opt)
                    });
                    btn.classList.add("pd-speed-btn");
                    btn.dataset.speed = String(opt);
                    if (!paused && Math.abs(speed - opt) < 0.01) btn.classList.add("is-active");
                    group.appendChild(btn);
                }
                this.barEl.appendChild(group);
            }
        } else if (role === "helping") {
            this.barEl.appendChild(el("span", { class: "pd-bar__sight" }, "Allied sight · No command"));
            const markBtn = button({
                label: this.keyMap.hint("Mark map", "mapMark"),
                kind: markArmed ? "primary" : "secondary",
                pressed: Boolean(markArmed),
                onClick: () => this.onArmMark()
            });
            markBtn.id = "pd-mark-btn";
            this.barEl.appendChild(markBtn);

            if (livingAllies.length > 1) {
                if (!this.selectedAllySide || !livingAllies.includes(this.selectedAllySide)) {
                    this.selectedAllySide = livingAllies[0];
                }
                const select = el("select", { class: "pd-bar__select", id: "pd-ally-select", "aria-label": "Ally to receive stores" });
                for (const side of livingAllies) {
                    const opt = el("option", { value: side }, allyLabels[side] || side);
                    if (side === this.selectedAllySide) opt.selected = true;
                    select.appendChild(opt);
                }
                select.addEventListener("change", () => {
                    this.selectedAllySide = select.value;
                });
                this.barEl.appendChild(select);
            } else {
                this.selectedAllySide = livingAllies[0] ?? null;
            }

            const storeLabel = storesRemaining.total > 0
                ? `Hand over stores (${storesRemaining.total})`
                : "Stores handed over";
            const handBtn = button({
                label: storeLabel,
                kind: "secondary",
                disabled: storesRemaining.total <= 0 || livingAllies.length === 0,
                onClick: () => this.onHandOverStores(this.selectedAllySide)
            });
            handBtn.id = "pd-handover-btn";
            this.barEl.appendChild(handBtn);
        }

        const leaveBtn = button({
            label: "Leave match",
            kind: "ghost",
            onClick: () => this.onLeave()
        });
        leaveBtn.id = "pd-leave-btn";
        this.barEl.appendChild(leaveBtn);
    }

    hideBar() {
        if (this.barEl) this.barEl.hidden = true;
    }

    destroy() {
        this.closeDialog();
        if (this.barEl?.parentNode) {
            this.barEl.parentNode.removeChild(this.barEl);
        }
        this.barEl = null;
    }
}

/**
 * DS21 named save-slot and load-game modal dialog (UI20).
 *
 * Uses shared `openDialog`, `button`, and `el` controls so keyboard focus
 * trapping, Escape handling, and theming match the rest of the menus.
 */

import { formatUserRefusal } from "../core/formatEnvelope.js";
import { formatPlayTime, formatSaveDate } from "../core/saveStore.js";
import { button, el } from "./kit/controls.js";
import { openDialog } from "./kit/dialog.js";
import { keepPlace, restorePlace } from "./kit/keepPlace.js";

/** What the dialog says in each mode. "replay" lists recordings to watch (E15). */
const WORDS = {
    save: { id: "save-game-dialog", title: "Save game", list: "Saved games", none: "No saved games yet.", gone: "Saved game deleted." },
    load: { id: "load-game-dialog", title: "Load game", list: "Saved games", none: "No saved games yet.", gone: "Saved game deleted.", open: "Load" },
    replay: {
        id: "replay-dialog", title: "Replays", list: "Replays", gone: "Replay deleted.", open: "Watch",
        none: "No replays yet. Every match you play records itself, and the last five stay here."
    }
};
const OUTCOMES = { won: "Won", lost: "Lost" };

const STYLE_ID = "save-load-dialog-styles";

const SAVE_LOAD_CSS = `
.ui-dialog.save-load-dialog {
    width: min(40rem, calc(100vw - 2rem));
}
.save-load-body {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
}
.save-name-form {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
}
.save-name-label {
    font: 600 0.8125rem/1.2 var(--font-ui);
    color: var(--hud-ink-secondary);
}
.save-name-row {
    display: flex;
    gap: var(--space-2);
    align-items: stretch;
}
.save-name-input {
    flex: 1 1 auto;
    min-width: 0;
    padding: 0.45rem 0.65rem;
    background: var(--hud-surface-inset, rgba(0, 0, 0, 0.35));
    color: var(--hud-ink-primary);
    border: var(--border-hairline) solid var(--hud-border);
    border-radius: var(--radius-sm, 2px);
    font: 500 0.9375rem/1.2 var(--font-ui);
}
.save-name-input:focus {
    outline: 2px solid var(--hud-accent);
    outline-offset: 1px;
}
.save-slot-list {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    max-height: min(21rem, 48vh);
    overflow-y: auto;
    padding-right: 2px;
}
.save-slot-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    background: var(--hud-surface-raised, rgba(255, 255, 255, 0.03));
    border: var(--border-hairline) solid var(--hud-border);
    border-radius: var(--radius-sm, 2px);
}
.save-slot-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1 1 auto;
}
.save-slot-info--selectable {
    cursor: pointer;
}
.save-slot-title {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
    font: 600 0.9375rem/1.25 var(--font-ui);
    color: var(--hud-ink-primary);
}
.save-slot-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.save-slot-badge {
    flex: 0 0 auto;
    padding: 1px 6px;
    border: var(--border-hairline) solid var(--hud-accent);
    border-radius: 2px;
    color: var(--hud-accent);
    font: 700 0.625rem/1.4 var(--font-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
}
.save-slot-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    font: 500 0.75rem/1.25 var(--font-mono);
    color: var(--hud-ink-secondary);
}
.save-slot-actions {
    display: flex;
    flex: 0 0 auto;
    gap: var(--space-2);
}
.save-slot-empty {
    margin: 0;
    padding: var(--space-3);
    text-align: center;
    font: 500 0.875rem/1.4 var(--font-ui);
    color: var(--hud-ink-secondary);
    border: var(--border-hairline) dashed var(--hud-border);
    border-radius: var(--radius-sm, 2px);
}
.ui-dialog__status.is-error {
    color: var(--status-danger, #f87171);
}
`;

function injectStyles(doc) {
    if (!doc?.head || doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement("style");
    style.id = STYLE_ID;
    style.textContent = SAVE_LOAD_CSS;
    doc.head.appendChild(style);
}

function buildMetaLine(meta) {
    const parts = [];
    if (OUTCOMES[meta.outcome]) parts.push(OUTCOMES[meta.outcome]);
    if (meta.mapName || meta.biome) parts.push(meta.mapName || meta.biome);
    parts.push(formatPlayTime(meta.playTimeMs));
    const dateText = formatSaveDate(meta.savedAt);
    if (dateText) parts.push(dateText);
    return parts.join(" · ");
}

export class SaveLoadDialog {
    constructor({
        mode = "load",
        defaultName = "",
        listSlots = () => Promise.resolve([]),
        onSaveNew = null,
        onOverwriteSlot = null,
        onLoadSlot = null,
        onDeleteSlot = null,
        onClose = null,
        trigger = null,
        doc = document
    } = {}) {
        this.mode = WORDS[mode] ? mode : "load";
        this.defaultName = defaultName;
        this.listSlots = listSlots;
        this.onSaveNew = onSaveNew;
        this.onOverwriteSlot = onOverwriteSlot;
        this.onLoadSlot = onLoadSlot;
        this.onDeleteSlot = onDeleteSlot;
        this.onClose = onClose;
        this.trigger = trigger;
        this.doc = doc;

        this.dialog = null;
        this.listEl = null;
        this.statusEl = null;
        this.nameInput = null;
        this.busy = false;
        this.disposed = false;
        injectStyles(this.doc);
    }

    isOpen() {
        return Boolean(this.dialog?.isOpen?.());
    }

    setStatus(text, isError = false) {
        if (!this.statusEl) return;
        this.statusEl.textContent = text || "";
        this.statusEl.classList.toggle("is-error", Boolean(isError));
        if (isError) this.statusEl.setAttribute("role", "alert");
        else this.statusEl.setAttribute("role", "status");
    }

    async refresh() {
        if (!this.listEl || this.disposed) return [];
        let metas = [];
        try {
            metas = await this.listSlots();
        } catch (error) {
            this.setStatus(error?.message || "Could not read saved games.", true);
            metas = [];
        }
        if (this.disposed || !this.listEl) return metas;
        const slots = Array.isArray(metas) ? metas : [];
        keepPlace(this.listEl, () => this.renderSlots(slots));
        return metas;
    }

    renderSlots(metas) {
        this.listEl.replaceChildren();
        if (!metas.length) {
            this.listEl.appendChild(el("p", { class: "save-slot-empty" }, WORDS[this.mode].none));
            return;
        }
        metas.forEach((meta, idx) => {
            const isAutosave = meta.kind === "autosave";
            const infoProps = this.mode === "save" && !isAutosave
                ? {
                    class: "save-slot-info save-slot-info--selectable",
                    onclick: () => {
                        if (this.nameInput) this.nameInput.value = meta.name || meta.mapName || "";
                    }
                }
                : { class: "save-slot-info" };
            const info = el(
                "div",
                infoProps,
                el(
                    "div",
                    { class: "save-slot-title" },
                    el("span", { class: "save-slot-name" }, meta.name || meta.mapName || "Skirmish"),
                    isAutosave ? el("span", { class: "save-slot-badge" }, "Autosave") : null,
                    meta.isKept ? el("span", { class: "save-slot-badge" }, "Saved") : null
                ),
                el("div", { class: "save-slot-meta" }, buildMetaLine(meta))
            );

            const actions = [];
            if (this.mode !== "save") {
                const loadBtn = button({
                    label: WORDS[this.mode].open,
                    kind: idx === 0 ? "primary" : "secondary",
                    onClick: () => this.runAction(async () => {
                        await this.onLoadSlot?.(meta.id);
                    }, "Could not load saved match.")
                });
                loadBtn.setAttribute("data-action", "load");
                actions.push(loadBtn);
            } else if (!isAutosave && typeof this.onOverwriteSlot === "function") {
                const overwriteBtn = button({
                    label: "Overwrite",
                    kind: "secondary",
                    onClick: () => this.runAction(async () => {
                        const chosenName = this.nameInput?.value?.trim() || meta.name;
                        await this.onOverwriteSlot(meta.id, chosenName);
                        this.close("saved");
                    }, "Could not save match.")
                });
                overwriteBtn.setAttribute("data-action", "overwrite");
                actions.push(overwriteBtn);
            }

            if (typeof this.onDeleteSlot === "function") {
                const delBtn = button({
                    label: "Delete",
                    kind: "danger",
                    onClick: () => this.runAction(async () => {
                        await this.onDeleteSlot(meta.id);
                        this.setStatus(WORDS[this.mode].gone, false);
                        await this.refresh();
                        // The next one took its place in the list
                        const rest = this.listEl?.querySelectorAll("[data-action=\"delete\"]") ?? [];
                        rest[Math.min(idx, rest.length - 1)]?.focus({ preventScroll: true });
                    }, "Could not delete saved game.")
                });
                delBtn.setAttribute("data-action", "delete");
                actions.push(delBtn);
            }

            this.listEl.appendChild(el(
                "div",
                {
                    class: "save-slot-row",
                    role: "listitem",
                    "data-slot-id": meta.id,
                    "data-slot-kind": meta.kind
                },
                info,
                el("div", { class: "save-slot-actions" }, ...actions)
            ));
        });
    }

    async runAction(fn, fallbackMsg) {
        if (this.busy || this.disposed) return false;
        this.busy = true;
        try {
            await fn();
            return true;
        } catch (error) {
            this.setStatus(error?.message ? formatUserRefusal(error) : fallbackMsg, true);
            return false;
        } finally {
            this.busy = false;
        }
    }

    async saveNew() {
        const name = this.nameInput?.value?.trim() || this.defaultName;
        await this.runAction(async () => {
            await this.onSaveNew?.(name);
            this.close("saved");
        }, "Could not save match.");
    }

    open() {
        if (this.isOpen()) return this;
        this.disposed = false;
        this.statusEl = el("div", { id: "save-dialog-status", class: "ui-dialog__status", role: "status", "aria-live": "polite" });
        this.listEl = el("div", { class: "save-slot-list", role: "list", "aria-label": WORDS[this.mode].list });

        let saveForm = null;
        if (this.mode === "save") {
            const saveBtn = button({
                label: "Save",
                kind: "primary",
                onClick: () => this.saveNew()
            });
            saveBtn.id = "save-slot-confirm-btn";
            this.nameInput = el("input", {
                id: "save-slot-name-input",
                class: "save-name-input",
                type: "text",
                maxlength: "60",
                value: this.defaultName,
                placeholder: "Name this saved game",
                onkeydown: (event) => {
                    if (event.key === "Enter") {
                        event.preventDefault();
                        this.saveNew();
                    }
                }
            });
            saveForm = el(
                "div",
                { class: "save-name-form" },
                el("label", { class: "save-name-label", for: "save-slot-name-input" }, "Save name"),
                el("div", { class: "save-name-row" }, this.nameInput, saveBtn)
            );
        } else {
            this.nameInput = null;
        }

        const body = el("div", { class: "save-load-body" }, saveForm, this.listEl, this.statusEl);
        this.dialog = openDialog({
            id: WORDS[this.mode].id,
            title: WORDS[this.mode].title,
            panelClass: "save-load-dialog",
            placeId: `saves/${this.mode}`,
            body,
            initialFocusSelector: this.mode === "save" ? "#save-slot-name-input" : ".save-slot-row .ui-button--primary",
            actions: [
                {
                    id: "save-dialog-close-btn",
                    label: "Back",
                    kind: "secondary",
                    onClick: () => this.close("back")
                }
            ],
            onClose: (reason) => {
                this.dialog = null;
                this.listEl = null;
                this.statusEl = null;
                this.nameInput = null;
                this.onClose?.(reason);
                if (this.trigger?.isConnected) {
                    try { this.trigger.focus(); } catch { /* ignore */ }
                }
            },
            doc: this.doc
        });
        const { panel } = this.dialog;
        this.refresh().then(() => restorePlace(`saves/${this.mode}`, panel));
        return this;
    }

    close(reason = "close") {
        if (!this.dialog) return;
        const dlg = this.dialog;
        this.dialog = null;
        this.disposed = true;
        dlg.close(reason);
    }

    destroy() {
        this.disposed = true;
        if (this.dialog) {
            const dlg = this.dialog;
            this.dialog = null;
            dlg.close("destroy");
        }
    }
}

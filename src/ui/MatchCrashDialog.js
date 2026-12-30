/**
 * Crash recovery dialog opened when a simulation step throws or 30 draw frames
 * fail in a row (E12).
 *
 * Works completely independently of the stopped match scene and never closes
 * on accidental Escape so the player always has a working way out.
 */

import { formatSaveCandidateLabel } from "../core/crashRecovery.js";
import { el } from "./kit/controls.js";
import { openDialog } from "./kit/dialog.js";

const STYLE_ID = "match-crash-dialog-styles";

const CRASH_CSS = `
.ui-dialog.match-crash-dialog {
    width: min(34rem, calc(100vw - 2rem));
}
.match-crash-body {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
}
.match-crash-sentence {
    margin: 0;
    font: 500 0.9375rem/1.45 var(--font-ui);
    color: var(--hud-ink-primary);
}
.match-crash-status {
    margin: 0;
    font: 500 0.8125rem/1.4 var(--font-ui);
    color: var(--hud-ink-secondary);
}
.match-crash-status.is-error {
    color: var(--status-danger, #f87171);
}
`;

function injectStyles(doc) {
    if (!doc?.head || doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CRASH_CSS;
    doc.head.appendChild(style);
}

export class MatchCrashDialog {
    constructor({
        crashState,
        onRecover = null,
        onSaveReport = null,
        onMainMenu = null,
        doc = document
    } = {}) {
        this.crashState = crashState || {
            sentence: "An error stopped the match, so the clock was stopped to protect your progress.",
            eligibleCandidates: [],
            skippedRepeatSaveLabel: null
        };
        this.onRecover = onRecover;
        this.onSaveReport = onSaveReport;
        this.onMainMenu = onMainMenu;
        this.doc = doc;
        this.dialog = null;
        this.statusEl = null;
        this.busy = false;
        injectStyles(this.doc);
    }

    isOpen() {
        return Boolean(this.dialog?.isOpen?.());
    }

    setStatus(text, isError = false) {
        if (!this.statusEl) return;
        this.statusEl.textContent = text || "";
        this.statusEl.classList.toggle("is-error", Boolean(isError));
        this.statusEl.setAttribute("role", isError ? "alert" : "status");
    }

    initialStatusText() {
        const next = this.crashState.eligibleCandidates?.[0] || null;
        const nextLabel = next ? formatSaveCandidateLabel(next) : null;
        if (this.crashState.skippedRepeatSaveLabel) {
            return nextLabel
                ? `"${this.crashState.skippedRepeatSaveLabel}" hit the same error within 10 seconds, so "${nextLabel}" is offered instead.`
                : `"${this.crashState.skippedRepeatSaveLabel}" hit the same error within 10 seconds, and no earlier save is available.`;
        }
        return nextLabel
            ? `Newest save ready: ${nextLabel}.`
            : "No saved copy of this match is available yet.";
    }

    open() {
        if (this.isOpen()) return this;
        const hasSave = (this.crashState.eligibleCandidates?.length || 0) > 0;
        const sentenceEl = el("p", { id: "crash-dialog-sentence", class: "match-crash-sentence" }, this.crashState.sentence);
        this.statusEl = el("p", {
            id: "crash-dialog-status",
            class: "match-crash-status",
            role: "status",
            "aria-live": "polite"
        }, this.initialStatusText());

        const body = el("div", { class: "match-crash-body" }, sentenceEl, this.statusEl);

        this.dialog = openDialog({
            id: "match-crash-dialog",
            title: "Match stopped by an error",
            role: "alertdialog",
            panelClass: "match-crash-dialog",
            closeOnEscape: false,
            body,
            initialFocusSelector: hasSave ? "#crash-go-on-btn" : "#crash-save-report-btn",
            actions: [
                {
                    id: "crash-main-menu-btn",
                    label: "Main menu",
                    kind: "secondary",
                    onClick: async () => {
                        if (this.busy) return;
                        this.busy = true;
                        try {
                            await this.onMainMenu?.();
                        } finally {
                            this.busy = false;
                        }
                    }
                },
                {
                    id: "crash-save-report-btn",
                    label: "Save a report",
                    kind: "secondary",
                    onClick: async () => {
                        if (this.busy) return;
                        this.busy = true;
                        try {
                            const res = await this.onSaveReport?.();
                            const name = res?.fileName || "the report";
                            this.setStatus(`Saved ${name} in your downloads.`, false);
                        } catch (err) {
                            this.setStatus(`Could not save report: ${err?.message || "unexpected error"}`, true);
                        } finally {
                            this.busy = false;
                        }
                    }
                },
                {
                    id: "crash-go-on-btn",
                    label: "Go on from the last save",
                    kind: "primary",
                    disabled: !hasSave,
                    disabledReason: hasSave ? undefined : "No working save is available.",
                    onClick: async () => {
                        if (this.busy || !hasSave) return;
                        this.busy = true;
                        try {
                            const res = await this.onRecover?.();
                            if (res && res.ok === false) {
                                const names = (res.failedSaves || []).map((f) => `"${f.label}"`).join(", ");
                                this.setStatus(
                                    names
                                        ? `Could not load ${names}. No earlier working save is available.`
                                        : "No working save is available.",
                                    true
                                );
                                const btn = this.dialog?.element?.querySelector("#crash-go-on-btn");
                                if (btn) {
                                    btn.disabled = true;
                                    btn.setAttribute("aria-disabled", "true");
                                }
                            }
                        } catch (err) {
                            this.setStatus(`Could not restore save: ${err?.message || "unexpected error"}`, true);
                        } finally {
                            this.busy = false;
                        }
                    }
                }
            ],
            onClose: () => {
                this.dialog = null;
                this.statusEl = null;
            },
            doc: this.doc
        });
        // Ensure crash modal renders above pause/settings/error-overlay panels and stays clickable.
        if (this.dialog?.element) this.dialog.element.style.zIndex = "2147483640";
        const errOverlay = this.doc?.getElementById?.("secure-error-overlay");
        if (errOverlay) errOverlay.style.display = "none";
        return this;
    }

    close() {
        if (!this.dialog) return;
        const dlg = this.dialog;
        this.dialog = null;
        this.statusEl = null;
        dlg.close("close");
    }

    destroy() {
        this.close();
    }
}

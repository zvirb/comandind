/**
 * DS21 in-match pause / menu dialog (UI10).
 *
 * Uses the shared kit modal dialog (`openDialog` / `confirmDialog`).
 * Online matches show "Menu" and hide "Restart" (DS21 section 4).
 */

import { button, el } from "./kit/controls.js";
import { confirmDialog, openDialog } from "./kit/dialog.js";
import { restorePlace, savePlace } from "./kit/keepPlace.js";

export class InGameMenu {
    constructor({
        online = false,
        christmas = false,
        hasSave = false,
        onOpenView = null,
        onResume = () => {},
        onSave = null,
        onLoad = null,
        onOpenSaveDialog = null,
        onOpenLoadDialog = null,
        onSettings = () => {},
        onTechTree = null,
        onRestart = () => {},
        onSurrender = () => {},
        onSaveAndExit = null,
        onExitWithoutSaving = () => {},
        getPanels = null,
        onTogglePanel = null,
        onResetLayout = null,
        doc = document
    } = {}) {
        this.online = Boolean(online);
        this.christmas = Boolean(christmas);
        this.hasSave = Boolean(hasSave);
        this.onOpenView = onOpenView;
        this.onResume = onResume;
        this.onSave = onSave;
        this.onLoad = onLoad;
        this.onOpenSaveDialog = onOpenSaveDialog;
        this.onOpenLoadDialog = onOpenLoadDialog;
        this.onSettings = onSettings;
        this.onTechTree = onTechTree;
        this.onRestart = onRestart;
        this.onSurrender = onSurrender;
        this.onSaveAndExit = onSaveAndExit;
        this.onExitWithoutSaving = onExitWithoutSaving;
        this.getPanels = getPanels;
        this.onTogglePanel = onTogglePanel;
        this.onResetLayout = onResetLayout;
        this.doc = doc;

        this.dialog = null;
        this.statusEl = null;
        this.loadBtn = null;
        this.leftFrom = null;
        this.busy = false;
    }

    isOpen() {
        return Boolean(this.dialog?.isOpen?.());
    }

    setHasSave(hasSave) {
        this.hasSave = Boolean(hasSave);
        if (this.loadBtn) {
            this.loadBtn.disabled = !this.hasSave;
        }
    }

    setStatus(text, isError = false) {
        if (!this.statusEl) return;
        this.statusEl.textContent = text || "";
        this.statusEl.classList.toggle("is-error", Boolean(isError));
    }

    setVisible(visible) {
        const root = this.dialog?.element;
        if (!root) return;
        if (visible) {
            root.hidden = false;
            // Back from the settings or the saved games, on the button that led there
            if (this.leftFrom?.isConnected) this.leftFrom.focus({ preventScroll: true });
            else this.dialog.focusInitial();
            restorePlace("ingame-menu", root);
        } else if (!root.hidden) {
            this.leftFrom = root.contains(this.doc.activeElement) ? this.doc.activeElement : null;
            savePlace("ingame-menu", root);
            root.hidden = true;
        }
    }

    async runSaveAction(fn, successText) {
        if (this.busy || typeof fn !== "function") return false;
        this.busy = true;
        this.setStatus("Saving...", false);
        try {
            await fn();
            this.setHasSave(true);
            this.setStatus(successText, false);
            return true;
        } catch (error) {
            this.setStatus(error?.message || "Could not save match.", true);
            return false;
        } finally {
            this.busy = false;
        }
    }

    promptRestart() {
        confirmDialog({
            id: "restart-confirm-dialog",
            title: "Restart this match?",
            confirmLabel: "Restart",
            cancelLabel: "Keep playing",
            confirmId: "restart-confirm-btn",
            cancelId: "restart-cancel-btn",
            onConfirm: () => {
                this.close(false);
                this.onRestart?.();
            },
            doc: this.doc
        });
    }

    promptSurrender() {
        confirmDialog({
            id: "surrender-confirm-dialog",
            title: "Surrender this match?",
            confirmLabel: "Surrender",
            cancelLabel: "Keep playing",
            confirmId: "surrender-confirm-btn",
            cancelId: "surrender-cancel-btn",
            onConfirm: () => {
                this.close(false);
                this.onSurrender?.();
            },
            doc: this.doc
        });
    }

    promptExit() {
        confirmDialog({
            id: "exit-confirm-dialog",
            title: "Exit without saving?",
            confirmLabel: "Exit without saving",
            cancelLabel: "Keep playing",
            confirmId: "exit-confirm-btn",
            cancelId: "exit-cancel-btn",
            onConfirm: () => {
                this.close(false);
                this.onExitWithoutSaving?.();
            },
            doc: this.doc
        });
    }

    open() {
        if (this.isOpen()) return;
        this.statusEl = el("div", { class: "ui-dialog__status", role: "status", "aria-live": "polite" });

        const makeBtn = ({ id, label, kind = "secondary", disabled = false, onClick }) => {
            const node = button({ label, kind, wide: true, disabled, onClick });
            if (id) node.id = id;
            return node;
        };

        const resumeBtn = makeBtn({
            id: "ingame-menu-resume",
            label: "Resume",
            kind: "primary",
            onClick: () => this.close(true)
        });
        const saveBtn = makeBtn({
            id: "ingame-menu-save",
            label: "Save game",
            onClick: () => {
                if (typeof this.onOpenSaveDialog === "function") {
                    this.onOpenSaveDialog(saveBtn);
                    return;
                }
                this.runSaveAction(this.onSave, "Game saved.");
            }
        });
        this.loadBtn = makeBtn({
            id: "ingame-menu-load",
            label: "Load game",
            disabled: !this.hasSave,
            onClick: async () => {
                if (typeof this.onOpenLoadDialog === "function") {
                    this.onOpenLoadDialog(this.loadBtn);
                    return;
                }
                if (this.busy || typeof this.onLoad !== "function") return;
                this.busy = true;
                try {
                    await this.onLoad();
                } catch (error) {
                    this.setStatus(error?.message || "Could not load saved match.", true);
                } finally {
                    this.busy = false;
                }
            }
        });
        const settingsBtn = makeBtn({
            id: "ingame-menu-settings",
            label: "Settings",
            onClick: () => this.onSettings?.()
        });
        const restartBtn = this.online ? null : makeBtn({
            id: "ingame-menu-restart",
            label: "Restart",
            onClick: () => this.promptRestart()
        });
        const surrenderBtn = this.christmas ? null : makeBtn({
            id: "surrender-btn",
            label: "Surrender",
            kind: "danger",
            onClick: () => this.promptSurrender()
        });
        const saveAndExitBtn = makeBtn({
            id: "ingame-menu-save-exit",
            label: "Save and exit",
            onClick: () => this.runSaveAction(this.onSaveAndExit, "Game saved.")
        });
        const exitBtn = makeBtn({
            id: "ingame-menu-exit",
            label: "Exit without saving",
            kind: "danger",
            onClick: () => this.promptExit()
        });

        const isPhone = this.doc?.documentElement?.dataset?.layout === "phone";
        let panelsSection = null;
        if (!isPhone && typeof this.getPanels === "function" && typeof this.onTogglePanel === "function") {
            const toggleBtns = [];
            const panelList = this.getPanels().filter((p) => p.closable);
            const paintToggle = (btn, panel) => {
                btn.textContent = `${panel.closed ? "Show" : "Hide"} ${panel.title}`;
                btn.setAttribute("aria-pressed", String(!panel.closed));
            };
            for (const panel of panelList) {
                const btn = button({
                    label: `${panel.closed ? "Show" : "Hide"} ${panel.title}`,
                    pressed: !panel.closed,
                    onClick: () => {
                        this.onTogglePanel(panel.id);
                        const updated = this.getPanels().find((p) => p.id === panel.id);
                        if (updated) paintToggle(btn, updated);
                    }
                });
                btn.id = `ingame-menu-panel-${panel.id}`;
                toggleBtns.push({ btn, id: panel.id });
            }
            const resetLayoutBtn = typeof this.onResetLayout === "function" ? button({
                label: "Reset layout",
                wide: true,
                onClick: () => {
                    this.onResetLayout();
                    const fresh = this.getPanels();
                    for (const { btn, id } of toggleBtns) {
                        const updated = fresh.find((p) => p.id === id);
                        if (updated) paintToggle(btn, updated);
                    }
                }
            }) : null;
            if (resetLayoutBtn) resetLayoutBtn.id = "ingame-menu-reset-layout";
            panelsSection = el(
                "div",
                { class: "ingame-menu__panels" },
                el("span", { class: "ingame-menu__panels-label" }, "Panels"),
                toggleBtns.length > 0 ? el("div", { class: "ingame-menu__panels-row" }, ...toggleBtns.map((t) => t.btn)) : null,
                resetLayoutBtn
            );
        }

        const stack = el(
            "div",
            { class: "ui-dialog__stack" },
            resumeBtn,
            !isPhone && this.onOpenView ? makeBtn({
                id: "ingame-menu-view",
                label: "Open battlefield window",
                onClick: () => {
                    this.close(true);
                    this.onOpenView();
                }
            }) : null,
            saveBtn,
            this.loadBtn,
            this.onTechTree ? makeBtn({ id: "ingame-menu-tech-tree", label: "Technology tree", onClick: () => this.onTechTree() }) : null,
            settingsBtn,
            restartBtn,
            surrenderBtn,
            saveAndExitBtn,
            exitBtn,
            panelsSection,
            this.statusEl
        );

        let resuming = false;
        this.dialog = openDialog({
            id: "ingame-menu-dialog",
            title: this.online ? "Menu" : "Paused",
            body: stack,
            initialFocusSelector: "#ingame-menu-resume",
            onClose: (reason) => {
                this.dialog = null;
                this.statusEl = null;
                this.loadBtn = null;
                if (reason === "escape" && !resuming) {
                    this.onResume?.();
                }
            },
            doc: this.doc
        });
        this._markResume = () => { resuming = true; };
    }

    close(invokeResume = false) {
        if (!this.dialog) return;
        this._markResume?.();
        const dlg = this.dialog;
        this.dialog = null;
        this.statusEl = null;
        this.loadBtn = null;
        dlg.close("close");
        if (invokeResume) this.onResume?.();
    }

    destroy() {
        this.close(false);
    }
}

import { openDialog } from "./kit/dialog.js";
import { keepPlace, placeOf, restorePlace, savePlace } from "./kit/keepPlace.js";
/**
 * Settings screen with 6 DS21 tabs: Controls, Hotkeys, Sound, Display,
 * Accessibility, and Advisor (UI09, DS08, DS21, DS22, AU01).
 *
 * Persists every change locally via `settingsStore.js`, supports hotkey
 * rebinding with duplicate detection (Swap / Cancel), per-tab reset, live UI
 * scale and reduced-motion application, and Escape to close.
 */

import { CUTSCENE_MODES } from "../campaign/cutsceneTiming.js";
import settingsLocale from "../../public/locales/en/settings.json";
import { AUDIO_BUSES } from "../audio/audioSettings.js";
import { CONTROL_MODES, setControlModePreference } from "../core/deviceProfile.js";
import { KEY_GROUPS, KEY_SETS, actionOf, canChangeKey, chordLabel, chordOf, workingActions } from "../core/keyMap.js";
import { applyTheme, installTheme } from "../theme/index.js";
import { UI_SCALES } from "../theme/layout.js";
import { button, dropdown, el, panel, slider, tabs, toggle } from "./kit/controls.js";
import { confirmDialog } from "./kit/dialog.js";
import { PICTURE_SETS } from "../rendering/pictureSets.js";
import {
    COLOR_VISION_MODES,
    HEALTH_BAR_MODES,
    PICTURE_SET_CHOICES,
    SETTINGS_TABS,
    chooseKeySet,
    loadSettings,
    rebindHotkey,
    resetSettingsSection,
    saveSettings,
    swapHotkeys
} from "./settingsStore.js";

const STYLE_ID = "settings-screen-styles";
const BUS_LABELS = Object.freeze({
    master: "Master volume",
    music: "Music volume",
    effects: "World effects",
    nature: "Nature & animals",
    voice: "Voices & announcer",
    ui: "Interface sounds"
});

const VISION_LABELS = Object.freeze({
    off: "Full colour",
    deuteranopia: "Deuteranopia",
    protanopia: "Protanopia",
    tritanopia: "Tritanopia",
    grey: "Greyscale"
});

const SETTINGS_CSS = `
.settings-overlay {
    position: fixed;
    inset: 0;
    z-index: 940;
    display: flex;
    align-items: center;
    justify-content: center;
    padding:
        max(var(--space-3), var(--safe-top, 0px))
        max(var(--space-3), var(--safe-right, 0px))
        max(var(--space-3), var(--safe-bottom, 0px))
        max(var(--space-3), var(--safe-left, 0px));
    background: var(--color-scrim);
}
.settings-overlay[hidden] { display: none; }
.settings-panel {
    width: min(52rem, calc(100vw - 1.5rem));
    max-height: calc(100vh - 1.5rem);
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
}
.settings-body {
    flex: 1 1 auto;
    min-height: 16rem;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-right: 0.25rem;
}
.settings-fields {
    display: grid;
    grid-template-columns: 12rem minmax(0, 1fr);
    align-items: center;
    gap: var(--space-2) var(--space-3);
}
.settings-hotkey-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding: 0.25rem 0;
    border-bottom: var(--border-hairline) solid rgba(255, 255, 255, 0.06);
}
.settings-hotkey-row.is-conflict {
    background: rgba(245, 158, 11, 0.14);
}
.settings-hotkey-group {
    margin: var(--space-2) 0 0;
    font: 600 0.8125rem/1.2 var(--font-display);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--hud-ink-secondary);
}
.settings-hotkey-row .ui-button { flex: 0 0 auto; min-width: 5rem; }
.settings-conflict-bar {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2);
    border: var(--border-hairline) solid var(--status-power-warn);
    border-radius: var(--radius-sm);
    background: linear-gradient(rgba(245, 158, 11, 0.12), rgba(245, 158, 11, 0.12)), var(--hud-surface);
    position: sticky; /* the question stays in view beside a key far down the list */
    top: 0;
    z-index: 1;
}
.settings-conflict-bar span { flex: 1 1 auto; }
.settings-input {
    width: 100%;
    min-height: 2rem;
    padding: 0 var(--space-2);
    background: var(--hud-surface-sunken);
    border: var(--border-hairline) solid var(--hud-ink-muted);
    border-radius: var(--radius-sm);
    color: var(--hud-ink-primary);
    font: 500 0.8125rem/1 var(--font-mono);
}
.settings-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding-top: var(--space-2);
    border-top: var(--border-hairline) solid var(--hud-border);
}
html[data-layout="phone"] .settings-overlay {
    padding:
        max(6px, var(--safe-top, 0px))
        max(8px, var(--safe-right, 0px))
        max(6px, var(--safe-bottom, 0px))
        max(8px, var(--safe-left, 0px));
}
html[data-layout="phone"] .settings-panel {
    width: 100%;
    height: 100%;
    max-height: 100%;
    padding: 8px 12px;
    gap: 6px;
    overflow: hidden;
}
html[data-layout="phone"] .settings-panel > h2 {
    font-size: 1.125rem;
    margin-bottom: 0;
    padding-bottom: 4px;
    flex: 0 0 auto;
}
html[data-layout="phone"] .settings-panel > .ui-tabs {
    flex: 0 0 auto;
    overflow-x: auto;
    overflow-y: hidden;
    flex-wrap: nowrap;
    touch-action: pan-x;
    scrollbar-width: none;
}
html[data-layout="phone"] .settings-panel > .ui-tabs .ui-tab {
    flex: 1 0 auto;
    padding: 0 10px;
    white-space: nowrap;
}
html[data-layout="phone"] .settings-body {
    flex: 1 1 auto;
    min-height: 0 !important;
    overflow-y: auto;
    touch-action: pan-y;
}
html[data-layout="phone"] .settings-fields {
    grid-template-columns: 1fr;
    gap: 4px;
}
html[data-layout="phone"] .settings-fields > span {
    font-size: 13px;
    color: var(--hud-ink-secondary);
    margin-top: 4px;
}
html[data-layout="phone"] .settings-fields .ui-dropdown {
    width: 100%;
    min-width: 0;
}
html[data-layout="phone"] .settings-hotkey-row {
    flex-wrap: wrap;
}
html[data-layout="phone"] .settings-footer {
    flex: 0 0 auto;
    gap: 8px;
}
`;

function injectStyles(doc) {
    if (doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement("style");
    style.id = STYLE_ID;
    style.textContent = SETTINGS_CSS;
    doc.head.appendChild(style);
}

export class SettingsScreen {
    constructor({
        storage = (typeof localStorage !== "undefined" ? localStorage : null),
        settings = null,
        initialTab = null, // the tab that was open last
        onChange = () => {},
        onClose = () => {},
        onVolumeSample = null,
        doc = document
    } = {}) {
        this.doc = doc;
        this.storage = storage;
        this.settings = settings || loadSettings(storage);
        const tab = initialTab ?? placeOf("settings")?.tab;
        this.activeTab = SETTINGS_TABS.some((t) => t.id === tab) ? tab : "controls";
        this.onChange = onChange;
        this.onClose = onClose;
        this.onVolumeSample = onVolumeSample;
        this.resetDialog = null;
        this.fullscreenToggle = null;
        this._onFullscreenChange = () => {
            if (this.fullscreenToggle) {
                const isFull = Boolean(this.doc.fullscreenElement);
                this.fullscreenToggle.setAttribute("aria-checked", String(isFull));
            }
        };

        this.listeningAction = null;
        this.pendingConflict = null; // { action, otherAction, keyCode }
        this.keyNote = ""; // why the last key could not be used

        this.root = null;
        this.bodyEl = null;
        this.doneBtn = null;

        this.handleKeyDown = (event) => {
            if (this.listeningAction) {
                event.preventDefault();
                event.stopPropagation();
                if (event.key === "Escape") {
                    this.listeningAction = null;
                    this.renderTab();
                    return;
                }
                const code = chordOf(event);
                if (!code) return; // Shift or Ctrl alone: the key itself still comes
                const result = rebindHotkey(this.settings, this.listeningAction, code);
                if (result.ok) {
                    this.pendingConflict = null;
                    this.listeningAction = null;
                    this.persistAndNotify();
                } else if (result.conflict) {
                    this.pendingConflict = {
                        action: this.listeningAction,
                        otherAction: result.conflict,
                        keyCode: code
                    };
                    this.listeningAction = null;
                } else {
                    this.keyNote = result.reason === "browser"
                        ? `The browser keeps ${chordLabel(code)} for itself. Press another key.`
                        : `${chordLabel(code)} always means "${actionOf(result.owner).label}". Press another key.`;
                }
                this.renderTab();
                return;
            }
        };

        installTheme(this.doc);
        injectStyles(this.doc);
        this.build();
        this.applyVisualSettings();
    }

    build() {
        const heading = el("h2", { class: "font-display-lg" }, "Settings");
        const tabBar = tabs({
            label: "Settings",
            items: SETTINGS_TABS,
            selected: this.activeTab,
            onSelect: (id) => {
                this.savePlace();
                this.activeTab = id;
                this.listeningAction = null;
                this.pendingConflict = null;
                this.renderTab();
                this.restorePlace();
            }
        });

        this.bodyEl = el("div", { class: "settings-body" });

        const resetBtn = button({
            label: "Reset this page",
            onClick: () => {
                const tab = SETTINGS_TABS.find((t) => t.id === this.activeTab);
                const label = tab ? tab.label : this.activeTab;
                if (this.resetDialog) return;
                this.resetDialog = confirmDialog({
                    id: "settings-reset-dialog",
                    title: `Reset ${label}?`,
                    message: `Restore the default ${label.toLowerCase()} settings?`,
                    confirmLabel: "Reset",
                    cancelLabel: "Cancel",
                    confirmId: "settings-reset-confirm",
                    cancelId: "settings-reset-cancel",
                    onConfirm: () => {
                        this.resetDialog = null;
                        this.settings = resetSettingsSection(this.settings, this.activeTab);
                        this.listeningAction = null;
                        this.pendingConflict = null;
                        this.applyVisualSettings();
                        setControlModePreference(this.settings.controls.mode);
                        this.persistAndNotify();
                        this.renderTab();
                    },
                    onCancel: () => {
                        this.resetDialog = null;
                    },
                    doc: this.doc
                });
            }
        });
        this.doneBtn = button({
            label: "Done",
            kind: "primary",
            onClick: () => this.onClose(this.settings)
        });
        const footer = el("footer", { class: "settings-footer" }, resetBtn, this.doneBtn);

        const card = panel(null, heading, tabBar, this.bodyEl, footer);
        card.classList.add("settings-panel");

        this.root = el(
            "div",
            {
                id: "settings-screen",
                class: "ui settings-overlay",
                role: "dialog",
                "aria-modal": "true",
                "aria-label": "Settings",
                hidden: true
            },
            card
        );

        this.renderTab();
        this.doc.body.appendChild(this.root);
    }

    applyVisualSettings() {
        applyTheme({
            scale: this.settings.display.uiScale,
            reducedMotion: this.settings.accessibility.reducedMotion,
            colorVision: this.settings.accessibility.colorVision
        }, this.doc.documentElement);
    }

    persistAndNotify() {
        saveSettings(this.settings, this.storage);
        this.onChange(this.settings);
    }

    /** Each tab stays scrolled to where the player left it, also after the settings were closed. */
    savePlace() {
        if (!this.root || this.root.hidden) return;
        savePlace("settings", this.bodyEl, { tab: this.activeTab });
        savePlace(`settings/${this.activeTab}`, this.bodyEl);
    }

    restorePlace() {
        if (!restorePlace(`settings/${this.activeTab}`, this.bodyEl)?.scrolls.length) this.bodyEl.scrollTop = 0;
    }

    renderTab() {
        keepPlace(this.bodyEl, () => this.drawTab());
    }

    drawTab() {
        this.bodyEl.replaceChildren();
        if (this.activeTab === "controls") {
            const fields = el(
                "div",
                { class: "settings-fields" },
                el("span", {}, settingsLocale.controls.modeLabel),
                dropdown({
                    label: settingsLocale.controls.modeLabel,
                    options: CONTROL_MODES.map((m) => ({ id: m, label: settingsLocale.controls.modes[m] })),
                    selected: this.settings.controls.mode,
                    onSelect: (id) => {
                        this.settings.controls.mode = id;
                        setControlModePreference(id);
                        this.persistAndNotify();
                    }
                }),
                el("span", {}, "Scroll speed"),
                slider({
                    label: "Scroll speed",
                    value: Math.round(this.settings.controls.scrollSpeed * 100),
                    min: 50,
                    max: 200,
                    step: 5,
                    onChange: (pct) => {
                        this.settings.controls.scrollSpeed = Number((pct / 100).toFixed(2));
                        this.persistAndNotify();
                    }
                }),
                el("span", {}, "Edge scroll"),
                toggle({
                    label: "Pan at screen edges",
                    on: this.settings.controls.edgeScroll,
                    onChange: (on) => {
                        this.settings.controls.edgeScroll = on;
                        this.persistAndNotify();
                    }
                }),
                el("span", {}, "Zoom direction"),
                toggle({
                    label: "Invert mouse wheel zoom",
                    on: this.settings.controls.invertZoom,
                    onChange: (on) => {
                        this.settings.controls.invertZoom = on;
                        this.persistAndNotify();
                    }
                }),
                el("span", {}, "Hidden tab"),
                toggle({
                    label: "Pause while another tab is in front",
                    on: this.settings.controls.pauseWhenHidden,
                    onChange: (on) => {
                        this.settings.controls.pauseWhenHidden = on;
                        this.persistAndNotify();
                    }
                })
            );
            this.bodyEl.appendChild(fields);
        } else if (this.activeTab === "hotkeys") {
            this.renderHotkeys();
        } else if (this.activeTab === "sound") {
            this.bodyEl.appendChild(toggle({
                label: "Mute all audio",
                on: this.settings.sound.muted,
                onChange: (on) => {
                    this.settings.sound.muted = on;
                    this.persistAndNotify();
                }
            }));
            this.bodyEl.appendChild(el(
                "div",
                { class: "settings-fields" },
                el("span", {}, "Shortage warnings"),
                dropdown({
                    label: "Shortage warnings",
                    options: [
                        { id: "voice", label: "Voice and text" },
                        { id: "text", label: "Text only" },
                        { id: "off", label: "Off" }
                    ],
                    selected: this.settings.sound.shortageWarnings || "voice",
                    onSelect: (id) => {
                        this.settings.sound.shortageWarnings = id;
                        this.persistAndNotify();
                    }
                })
            ));
            this.bodyEl.appendChild(el(
                "div",
                { class: "settings-fields" },
                el("span", {}, "Talk in towns"),
                dropdown({
                    label: "Talk in towns",
                    options: [
                        { id: "often", label: "Often" },
                        { id: "seldom", label: "Seldom" },
                        { id: "off", label: "Off" }
                    ],
                    selected: this.settings.sound.talk,
                    onSelect: (id) => {
                        this.settings.sound.talk = id;
                        this.persistAndNotify();
                    }
                })
            ));
            for (const bus of AUDIO_BUSES) {
                this.bodyEl.appendChild(slider({
                    label: BUS_LABELS[bus],
                    value: Math.round(this.settings.sound.volumes[bus] * 100),
                    min: 0,
                    max: 100,
                    step: 1,
                    onChange: (pct) => {
                        this.settings.sound.volumes[bus] = Number((pct / 100).toFixed(2));
                        this.persistAndNotify();
                    },
                    onRelease: () => {
                        this.onVolumeSample?.(bus);
                    }
                }));
            }
        } else if (this.activeTab === "display") {
            const rootEl = this.doc.documentElement;
            const canFullscreen = Boolean(rootEl?.requestFullscreen || this.doc.exitFullscreen);
            const isFullscreen = Boolean(this.doc.fullscreenElement);
            this.fullscreenToggle = toggle({
                label: "Full screen",
                on: isFullscreen,
                disabledReason: canFullscreen ? undefined : "Not supported in this browser",
                onChange: (on) => {
                    try {
                        if (on && rootEl?.requestFullscreen) {
                            const res = rootEl.requestFullscreen();
                            res?.catch?.(() => {});
                        } else if (!on && this.doc.fullscreenElement && this.doc.exitFullscreen) {
                            const res = this.doc.exitFullscreen();
                            res?.catch?.(() => {});
                        }
                    } catch {
                        // Browser may refuse fullscreen outside a user gesture
                    }
                }
            });
            this.bodyEl.appendChild(el(
                "div",
                { class: "settings-fields" },
                el("span", {}, "Interface size"),
                dropdown({
                    label: "Interface size",
                    options: UI_SCALES.map((s) => ({ id: String(s), label: `${Math.round(s * 100)}%` })),
                    selected: String(this.settings.display.uiScale),
                    onSelect: (id) => {
                        this.settings.display.uiScale = Number(id);
                        this.applyVisualSettings();
                        this.persistAndNotify();
                    }
                }),
                el("span", {}, "Picture size"),
                dropdown({
                    label: "Picture size",
                    options: PICTURE_SET_CHOICES.map((id) => ({
                        id,
                        label: id === "auto"
                            ? "Automatic"
                            : (PICTURE_SETS.find((s) => s.id === id)?.name || id)
                    })),
                    selected: this.settings.display.pictureSet || "auto",
                    onSelect: (id) => {
                        this.settings.display.pictureSet = id;
                        this.persistAndNotify();
                    }
                }),
                el("span", {}, "Window"),
                this.fullscreenToggle,
                el("span", {}, settingsLocale.cutscenes.label),
                el("div", {},
                    dropdown({
                        label: settingsLocale.cutscenes.label,
                        options: CUTSCENE_MODES.map((m) => ({ id: m, label: settingsLocale.cutscenes.modes[m] })),
                        selected: this.settings.display.cutscenes,
                        onSelect: (id) => {
                            this.settings.display.cutscenes = id;
                            this.persistAndNotify();
                        }
                    }),
                    el("small", {}, settingsLocale.cutscenes.hint)),
                el("span", {}, settingsLocale.cutscenes.textLabel),
                toggle({
                    label: settingsLocale.cutscenes.textToggle,
                    on: this.settings.display.cutsceneText,
                    onChange: (on) => {
                        this.settings.display.cutsceneText = on;
                        this.persistAndNotify();
                    }
                }),
                el("span", {}, "Frame rate counter"),
                toggle({
                    label: "Show FPS",
                    on: this.settings.display.showFps,
                    onChange: (on) => {
                        this.settings.display.showFps = on;
                        this.persistAndNotify();
                    }
                })
            ));
        } else if (this.activeTab === "accessibility") {
            const forceShapes = this.settings.accessibility.colorVision !== "off";
            this.bodyEl.appendChild(el(
                "div",
                { class: "settings-fields" },
                el("span", {}, "Colour vision"),
                dropdown({
                    label: "Colour vision",
                    options: COLOR_VISION_MODES.map((m) => ({ id: m, label: VISION_LABELS[m] })),
                    selected: this.settings.accessibility.colorVision,
                    onSelect: (id) => {
                        this.settings.accessibility.colorVision = id;
                        this.applyVisualSettings();
                        this.persistAndNotify();
                        this.renderTab();
                    }
                }),
                el("span", {}, "Health bars"),
                dropdown({
                    label: "Health bars",
                    options: HEALTH_BAR_MODES.map((m) => ({ id: m, label: m[0].toUpperCase() + m.slice(1) })),
                    selected: this.settings.accessibility.healthBars,
                    onSelect: (id) => {
                        this.settings.accessibility.healthBars = id;
                        this.persistAndNotify();
                    }
                }),
                el("span", {}, "Motion"),
                toggle({
                    label: "Reduce motion",
                    on: this.settings.accessibility.reducedMotion,
                    onChange: (on) => {
                        this.settings.accessibility.reducedMotion = on;
                        this.applyVisualSettings();
                        this.persistAndNotify();
                    }
                }),
                el("span", {}, "Player shapes"),
                toggle({
                    label: "Shapes on every player colour",
                    on: forceShapes ? true : this.settings.accessibility.shapeCues,
                    disabledReason: forceShapes ? "Kept on while a colour-vision mode is active" : undefined,
                    onChange: (on) => {
                        this.settings.accessibility.shapeCues = on;
                        this.persistAndNotify();
                    }
                })
            ));
        } else if (this.activeTab === "advisor") {
            const endpointInput = el("input", {
                type: "text",
                class: "settings-input",
                value: this.settings.advisor.endpoint,
                "aria-label": "Ollama endpoint URL",
                onchange: () => {
                    this.settings.advisor.endpoint = endpointInput.value.trim() || "http://localhost:11434";
                    this.persistAndNotify();
                }
            });
            this.bodyEl.appendChild(el(
                "div",
                { class: "settings-fields" },
                el("span", {}, "Strategic advisor"),
                toggle({
                    label: "Enable AI advisor",
                    on: this.settings.advisor.enabled,
                    onChange: (on) => {
                        this.settings.advisor.enabled = on;
                        this.persistAndNotify();
                    }
                }),
                el("span", {}, "Ollama endpoint"),
                endpointInput
            ));
        }
    }

    renderHotkeys() {
        this.bodyEl.appendChild(el(
            "div",
            { class: "settings-fields" },
            el("span", {}, "Ready-made set"),
            dropdown({
                label: "Ready-made set of keys",
                options: Object.entries(KEY_SETS).map(([id, { label }]) => ({ id, label })),
                selected: this.settings.keySet,
                onSelect: (id) => {
                    chooseKeySet(this.settings, id);
                    this.listeningAction = null;
                    this.pendingConflict = null;
                    this.persistAndNotify();
                    this.renderTab();
                }
            })
        ));
        if (this.pendingConflict) {
            const { action, otherAction, keyCode } = this.pendingConflict;
            this.bodyEl.appendChild(el(
                "div",
                { class: "settings-conflict-bar", role: "alert" },
                el("span", {}, `${chordLabel(keyCode)} is already bound to "${actionOf(otherAction).label}".`),
                button({
                    label: "Swap",
                    kind: "primary",
                    onClick: () => {
                        swapHotkeys(this.settings, action, otherAction);
                        this.pendingConflict = null;
                        this.persistAndNotify();
                        this.renderTab();
                    }
                }),
                button({
                    label: "Cancel",
                    onClick: () => {
                        this.pendingConflict = null;
                        this.renderTab();
                    }
                })
            ));
        }
        if (this.keyNote) {
            this.bodyEl.appendChild(el("div", { class: "settings-conflict-bar", role: "alert" }, el("span", {}, this.keyNote)));
            this.keyNote = "";
        }
        for (const [group, heading] of Object.entries(KEY_GROUPS)) {
            this.bodyEl.appendChild(el("h3", { class: "settings-hotkey-group" }, heading));
            for (const { id, label } of workingActions().filter((action) => action.group === group && canChangeKey(action.id))) {
                const isConflict = this.pendingConflict?.action === id || this.pendingConflict?.otherAction === id;
                const isListening = this.listeningAction === id;
                this.bodyEl.appendChild(el(
                    "div",
                    { class: `settings-hotkey-row${isConflict ? " is-conflict" : ""}`, "data-action": id },
                    el("span", {}, label),
                    button({
                        label: isListening ? "Press key..." : chordLabel(this.settings.hotkeys[id]) || "None",
                        pressed: isListening,
                        onClick: () => {
                            this.listeningAction = id;
                            this.pendingConflict = null;
                            this.renderTab();
                        }
                    })
                ));
            }
        }
    }

    show() {
        if (!this.root) return;
        this.root.hidden = false;
        this.releaseDialog ??= openDialog(this.root, {
            initialFocus: this.doneBtn,
            onKey: this.handleKeyDown,
            onClose: () => this.onClose(this.settings)
        });
        this.restorePlace();
        this.doc.addEventListener?.("fullscreenchange", this._onFullscreenChange);
    }

    hide() {
        if (!this.root) return;
        this.savePlace();
        this.root.hidden = true;
        this.releaseDialog?.();
        this.releaseDialog = null;
        this.doc.removeEventListener?.("fullscreenchange", this._onFullscreenChange);
    }

    destroy() {
        this.savePlace();
        this.resetDialog?.close?.("destroy");
        this.resetDialog = null;
        this.releaseDialog?.();
        this.releaseDialog = null;
        this.doc.removeEventListener?.("fullscreenchange", this._onFullscreenChange);
        if (this.root?.parentNode) this.root.parentNode.removeChild(this.root);
        this.root = null;
        this.bodyEl = null;
        this.doneBtn = null;
        this.fullscreenToggle = null;
    }
}

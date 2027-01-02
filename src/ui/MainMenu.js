/**
 * DS21 / DS22 / DS23 Main Menu screen (UI06).
 *
 * Uses DS08 controls (`button`, `el`, `panel`), DS03 tokens, dusk horizon
 * backdrop with three faction silhouettes and crystal ridge, wordmark,
 * Campaign hidden until CM04, working Skirmish / Settings / Credits dialogs,
 * keyboard-only focus starting on Skirmish, and clean Escape handling.
 */

import { formatContinueMeta } from "../core/saveStore.js";
import { openDialog } from "./kit/dialog.js";
import { version } from "../../package.json";
import { applyTheme, installTheme } from "../theme/index.js";
import { button, el, panel } from "./kit/controls.js";
import { sceneBackdrop } from "./kit/sceneBackdrop.js";
import { loadSettings } from "./settingsStore.js";
import { keepFocus, placeOf, restorePlace, savePlace } from "./kit/keepPlace.js";

const STYLE_ID = "main-menu-styles";

const MAIN_MENU_CSS = `
.mainmenu-overlay {
    position: fixed;
    inset: 0;
    z-index: 480;
    display: flex;
    justify-content: center;
    padding: var(--space-4);
    overflow-y: auto;
    align-items: safe center;
    background: var(--color-void);
}
.mainmenu-overlay[hidden] { display: none; }
.mainmenu-content {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-5);
    width: 100%;
    max-width: 44rem;
}
.mainmenu-wordmark {
    position: relative;
    padding: .65rem 1.2rem .7rem;
    background: linear-gradient(#343d3c, #171d1c 64%, #222923);
    border: 2px solid #b29256;
    border-radius: .3rem;
    box-shadow: inset 0 0 0 3px #121718, inset 0 0 0 4px #786443, 0 5px 18px #07090ac9;
    --rivet: radial-gradient(circle, #e5cf93 1px, #78552b 2px, transparent 3px);

    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
    text-align: center;
    text-shadow: 0 4px 20px rgba(0, 0, 0, 0.78);
}
.mainmenu-wordmark::before {
    content: "";
    position: absolute;
    inset: 5px;
    background: var(--rivet) left top, var(--rivet) right top, var(--rivet) left bottom, var(--rivet) right bottom;
    background-size: 9px 9px;
    background-repeat: no-repeat;
}
.mainmenu-wordmark b::before {
    content: "";
    display: inline-block;
    width: .83em;
    height: .83em;
    margin-right: .15em;
    vertical-align: -.05em;
    background: url("./assets/title-compass.svg") center / contain no-repeat;
}
.mainmenu-wordmark b {
    font: 700 min(3.55rem, 10vw)/0.92 var(--font-display);
    letter-spacing: 0.14em;
    color: var(--hud-ink-primary);
}
.mainmenu-wordmark span {
    font: 600 min(1.0625rem, 3.1vw)/1.2 var(--font-display);
    letter-spacing: 0.28em;
    color: var(--hud-accent);
    text-transform: uppercase;
}
.mainmenu-panel {
    width: min(22rem, calc(100vw - 2rem));
    padding: var(--space-4);
}
.mainmenu-stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
}
#network-note {
    text-align: center;
    font: 500 0.8125rem/1.3 var(--font-ui);
    color: var(--hud-ink-secondary);
}
.mainmenu-continue-btn {
    flex-direction: column;
    gap: 0.125rem;
    padding-top: 0.5rem;
    padding-bottom: 0.5rem;
}
.mainmenu-continue-meta {
    font: 500 0.6875rem/1.2 var(--font-mono);
    opacity: 0.88;
}
.mainmenu-version {
    font: 500 0.75rem/1 var(--font-mono);
    color: var(--hud-ink-secondary);
    opacity: 0.85;
}
.mainmenu-credits-overlay {
    position: fixed;
    inset: 0;
    z-index: 620;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--space-4);
    background: var(--color-scrim);
}
.mainmenu-credits-panel {
    width: min(34rem, calc(100vw - 2rem));
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
}
.story-scenes-overlay {
    position: fixed;
    inset: 0;
    z-index: 920;
    display: grid;
    place-items: center;
    padding: var(--space-3);
    background: var(--color-scrim);
}
.story-scenes-card { width: min(34rem, 100%); max-height: calc(100vh - 2rem); display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-4); }
.story-scenes { overflow-y: auto; display: grid; gap: var(--space-4); }
.story-scenes-list { display: grid; gap: var(--space-2); margin-top: var(--space-2); }
.story-scenes-list .ui-button { justify-content: space-between; }
.story-scenes-list small { color: var(--hud-ink-secondary); text-transform: none; letter-spacing: 0; }
.mainmenu-credits-list {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    color: var(--hud-ink-secondary);
    font-size: 0.875rem;
    line-height: 1.5;
}
.mainmenu-credits-list strong {
    color: var(--hud-ink-primary);
}
.mainmenu-credits-footer {
    display: flex;
    justify-content: flex-end;
    padding-top: var(--space-2);
    border-top: var(--border-hairline) solid var(--hud-border);
}
html[data-layout="phone"] .mainmenu-overlay {
    overflow: hidden !important;
    align-items: stretch;
    padding:
        max(6px, var(--safe-top, 0px))
        max(12px, var(--safe-right, 0px))
        max(6px, var(--safe-bottom, 0px))
        max(12px, var(--safe-left, 0px));
}
html[data-layout="phone"] .mainmenu-content {
    height: 100%;
    max-height: 100%;
    gap: 6px;
    justify-content: center;
}
html[data-layout="phone"] .mainmenu-wordmark {
    padding: 4px 12px;
    flex: 0 0 auto;
}
html[data-layout="phone"] .mainmenu-wordmark b {
    font-size: clamp(1.35rem, 5.2vw, 2rem);
}
html[data-layout="phone"] .mainmenu-wordmark span {
    font-size: max(13px, 0.8125rem);
    letter-spacing: 0.16em;
}
html[data-layout="phone"] .mainmenu-panel {
    flex: 0 1 auto;
    min-height: 0;
    max-height: calc(100% - 76px);
    width: min(26rem, 100%);
    display: flex;
    flex-direction: column;
    padding: 8px;
}
html[data-layout="phone"] .mainmenu-stack {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    touch-action: pan-y;
    gap: 8px;
    padding-right: 2px;
}
html[data-layout="phone"] .mainmenu-stack > .ui-button--primary {
    position: sticky;
    top: 0;
    z-index: 4;
    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.6);
}
html[data-layout="phone"] .mainmenu-continue-meta,
html[data-layout="phone"] .mainmenu-version,
html[data-layout="phone"] #network-note {
    font-size: 13px !important;
}
html[data-layout="phone"] .mainmenu-credits-panel {
    width: min(32rem, 100%);
    max-height: calc(100vh - 16px - var(--safe-top, 0px) - var(--safe-bottom, 0px));
    overflow: hidden;
    padding: 12px;
}
html[data-layout="phone"] .mainmenu-credits-list {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    touch-action: pan-y;
    font-size: 13px;
}
html[data-layout="phone"] .mainmenu-credits-footer {
    flex: 0 0 auto;
    gap: 8px;
}
`;

function injectStyles(doc) {
    if (doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement("style");
    style.id = STYLE_ID;
    style.textContent = MAIN_MENU_CSS;
    doc.head.appendChild(style);
}

/** Shared by the real menu and the screen gallery. */
export function titleBackdrop(doc = document) {
    injectStyles(doc);
    return sceneBackdrop("crater", doc);
}

export function titlePlate() {
    return el("div", { class: "mainmenu-wordmark" },
        el("b", {}, "COMMAND"), el("span", {}, "& Independent Thought"));
}

/**
 * Full-screen DOM Main Menu compatible with `ScreenScene` (`show`, `hide`, `resize`, `destroy`).
 */
export class MainMenu {
    constructor(_app, _uiLayer, onStartGame, {
        campaignEnabled = true,
        continueMeta = null,
        onContinue = null,
        onLoad = null,
        onReplays = null,
        onCampaign = null,
        onMultiplayer = null,
        onMapEditor = null,
        onBuildTown = null,
        onTutorial = null,
        onStory = null,
        onSettings = null,
        onReport = null,
        doc = document
    } = {}) {
        this.doc = doc;
        this.onStartGame = onStartGame;
        this.continueMeta = continueMeta;
        this.onContinue = onContinue;
        this.onLoad = onLoad;
        this.onReplays = onReplays;
        this.hasSaves = Boolean(continueMeta);
        this.campaignEnabled = Boolean(campaignEnabled);
        this.onCampaign = onCampaign;
        this.onMultiplayer = onMultiplayer;
        this.onMapEditor = onMapEditor;
        this.onBuildTown = onBuildTown;
        this.onTutorial = onTutorial;
        this.onStory = onStory;
        this.onSettings = onSettings;
        this.onReport = onReport;

        this.root = null;
        this.stackEl = null;
        this.continueBtn = null;
        this.loadBtn = null;
        this.primaryBtn = null;
        this.creditsOverlay = null;
        installTheme(this.doc);
        injectStyles(this.doc);
        const saved = loadSettings();
        applyTheme({
            faction: this.doc.documentElement.dataset.lastFaction || "factionA",
            scale: saved.display.uiScale,
            reducedMotion: saved.accessibility.reducedMotion,
            colorVision: saved.accessibility.colorVision
        }, this.doc.documentElement);
        this.build();
    }

    build() {
        this.backdrop = titleBackdrop(this.doc);
        this.wordmark = titlePlate();

        this.primaryBtn = button({
            label: "Skirmish",
            kind: "primary",
            wide: true,
            onClick: () => this.onStartGame?.()
        });

        const stackChildren = [this.primaryBtn];
        if (typeof this.onBuildTown === "function") {
            const buildTownBtn = button({
                label: "Build a town",
                wide: true,
                onClick: () => this.onBuildTown?.()
            });
            buildTownBtn.setAttribute("data-menu-action", "build-town");
            stackChildren.push(buildTownBtn);
        }
        if (typeof this.onLoad === "function") {
            this.loadBtn = this.buildLoadButton();
            stackChildren.push(this.loadBtn);
        }
        if (typeof this.onReplays === "function") {
            const replays = button({ label: "Replays", wide: true, onClick: () => this.onReplays(replays) });
            stackChildren.push(replays);
        }
        if (this.campaignEnabled) {
            stackChildren.push(button({
                label: "Campaign",
                wide: true,
                disabled: typeof this.onCampaign !== "function",
                onClick: () => this.onCampaign?.()
            }));
        }
        if (typeof this.onStory === "function") {
            const story = button({ label: "Story scenes", wide: true, onClick: () => this.onStory(story) });
            stackChildren.push(story);
        }
        const multiplayer = button({
            label: "Multiplayer",
            wide: true,
            disabled: typeof this.onMultiplayer !== "function",
            onClick: () => this.onMultiplayer?.()
        });
        stackChildren.push(multiplayer);
        if (multiplayer.disabled) {
            multiplayer.setAttribute("aria-describedby", "network-note");
            stackChildren.push(el("small", { id: "network-note" }, "Online play is still in development."));
        }
        this.creditsTrigger = button({
            label: "Credits and licences",
            wide: true,
            onClick: () => this.openCredits()
        });
        stackChildren.push(
            button({
                label: "Map editor",
                wide: true,
                disabled: typeof this.onMapEditor !== "function",
                onClick: () => this.onMapEditor?.()
            }),
            button({ label: "Tutorial", wide: true, onClick: () => this.onTutorial?.(), disabled: !this.onTutorial }),
            button({
                label: "Settings",
                wide: true,
                disabled: typeof this.onSettings !== "function",
                onClick: () => this.onSettings?.()
            }),
            this.creditsTrigger,
            button({
                label: "Report a problem",
                wide: true,
                disabled: typeof this.onReport !== "function",
                onClick: () => this.onReport?.()
            })
        );

        this.stackEl = el("div", { class: "mainmenu-stack" }, ...stackChildren);
        if (this.continueMeta && typeof this.onContinue === "function") {
            this.setContinueSave(this.continueMeta);
        }
        this.card = panel(null, this.stackEl);
        this.card.classList.add("mainmenu-panel");

        const content = el(
            "div",
            { class: "mainmenu-content" },
            this.wordmark,
            this.card,
            el("span", { class: "mainmenu-version" }, "v" + version)
        );

        this.root = el(
            "div",
            {
                id: "main-menu-screen",
                class: "ui mainmenu-overlay",
                role: "navigation",
                "aria-label": "Main menu",
                hidden: true
            },
            this.backdrop,
            content
        );
        this.root.addEventListener("click", (event) => {
            const used = event.target.closest("button");
            if (used) savePlace("main-menu", this.root, { used: used.firstChild?.textContent });
        }, true); // before the button itself, which may take the menu away
        this.doc.body.appendChild(this.root);
    }

    buildLoadButton() {
        const btn = button({
            label: "Load game",
            wide: true,
            disabled: !this.hasSaves,
            disabledReason: !this.hasSaves ? "No saved games yet." : undefined,
            onClick: () => this.onLoad?.(this.loadBtn)
        });
        btn.id = "mainmenu-load-btn";
        return btn;
    }

    setSaves(metas = []) {
        const list = Array.isArray(metas) ? metas : [];
        this.hasSaves = list.length > 0;
        this.setContinueSave(list[0] || null);
        this.updateLoadButton();
    }

    updateLoadButton() {
        if (!this.loadBtn || !this.stackEl) return;
        const next = this.buildLoadButton();
        keepFocus(this.stackEl, () => this.stackEl.replaceChild(next, this.loadBtn));
        this.loadBtn = next;
    }

    setContinueSave(meta) {
        this.continueMeta = meta || null;
        this.hasSaves = Boolean(this.continueMeta);
        if (this.continueBtn?.parentNode) {
            this.continueBtn.parentNode.removeChild(this.continueBtn);
            this.continueBtn = null;
        }
        this.updateLoadButton();
        if (!this.continueMeta || !this.stackEl || typeof this.onContinue !== "function") return;
        const metaText = formatContinueMeta(this.continueMeta);
        const btn = el(
            "button",
            {
                id: "mainmenu-continue-btn",
                type: "button",
                class: "ui-button ui-button--wide mainmenu-continue-btn",
                onclick: () => this.onContinue?.()
            },
            el("span", {}, "Continue"),
            metaText ? el("span", { class: "mainmenu-continue-meta" }, metaText) : null
        );
        this.continueBtn = btn;
        this.stackEl.insertBefore(btn, this.stackEl.firstChild);
    }

    openCredits() {
        if (this.creditsOverlay) return;
        const doneBtn = button({
            label: "Done",
            kind: "primary",
            onClick: () => this.closeCredits()
        });
        const card = panel(
            "Credits and licences",
            el(
                "div",
                { class: "mainmenu-credits-list" },
                el("p", {}, el("strong", {}, "Command & Independent Thought"), " — Free and open-source desktop RTS released under the MIT Licence."),
                el("p", {}, el("strong", {}, "Typography:"), " Barlow Condensed, IBM Plex Sans, and IBM Plex Mono (SIL Open Font Licence 1.1)."),
                el("p", {}, el("strong", {}, "Voices & Radio:"), " Spoken unit lines, town chatter, and radio broadcasts are AI-generated offline with Google Gemini TTS and Kokoro-82M (no runtime AI calls)."),
                el("p", {}, el("strong", {}, "Menu videos:"), " AI-generated offline with Google Gemini."),
                el("p", {}, el("strong", {}, "Animal & Nature Audio:"), " Mastered from open-source CC0, Public Domain (including US NPS/NOAA), and CC-BY field recordings (full per-clip credits in public/assets/audio/animals/CREDITS.md)."),
                el("p", {}, el("strong", {}, "Libraries:"), " PixiJS, Howler.js, Colyseus, Three.js (build-time sprite pipeline).")
            ),
            el("footer", { class: "mainmenu-credits-footer" }, doneBtn)
        );
        card.classList.add("mainmenu-credits-panel");
        this.creditsOverlay = el(
            "div",
            { id: "credits-dialog", class: "ui mainmenu-credits-overlay", "aria-label": "Credits and licences" },
            card
        );
        this.doc.body.appendChild(this.creditsOverlay);
        this.releaseDialog = openDialog(this.creditsOverlay, {
            initialFocus: doneBtn, trigger: this.creditsTrigger, onClose: () => this.closeCredits()
        });
    }

    closeCredits() {
        if (!this.creditsOverlay) return;
        this.releaseDialog();
        this.creditsOverlay.remove();
        this.creditsOverlay = null;
    }

    /** The name drops in, the panel runs up and each button locks. */
    getArrivalParts() {
        return [
            [this.wordmark, "plate"],
            [this.card, "panel"],
            ...[...this.stackEl.querySelectorAll("button"), this.root.querySelector(".mainmenu-version")].map((part) => [part, "bolt"])
        ];
    }

    show() {
        if (!this.root) return;
        this.root.hidden = false;
        // DS21: focus starts on the primary action (Skirmish). Back from another screen, it is on the button that led there.
        const place = placeOf("main-menu");
        const used = place && [...this.stackEl.querySelectorAll("button:not(:disabled)")].find((node) => node.firstChild?.textContent === place.used);
        (used ?? this.primaryBtn)?.focus({ preventScroll: Boolean(used) });
        restorePlace("main-menu", this.root);
    }

    hide() {
        if (!this.root) return;
        this.root.hidden = true;
        this.closeCredits();
    }

    resize() {
        // The backdrop and title resize with their CSS container.
    }

    destroy() {
        this.closeCredits();
        if (this.root?.parentNode) this.root.parentNode.removeChild(this.root);
        this.root = null;
        this.primaryBtn = null;
    }
}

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
import { loadSettings } from "./settingsStore.js";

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
.mainmenu-backdrop {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    display: grid;
    place-items: center;
    container-type: size;
}
.title-valley {
    position: absolute;
    width: max(100cqw, 177.68cqh);
    aspect-ratio: 1672 / 941;
    background: url("./assets/title-valley.png") center / cover;
}
.mainmenu-backdrop::after {
    content: "";
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse at center, #10171c55, transparent 55%, #060b1299);
}
.title-valley::after {
    content: "";
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse 16% 18% at 10% 76%, #4cb8ff70, transparent);
    animation: blueglass-pulse 6s ease-in-out infinite alternate;
}
.title-beam {
    position: absolute;
    top: 16%;
    right: 10.8%;
    width: 32%;
    height: 16%;
    transform-origin: right center;
    background: linear-gradient(90deg, transparent, #c9edff52);
    clip-path: polygon(0 0, 100% 49%, 100% 51%, 0 100%);
    animation: valley-sweep 19s ease-in-out infinite alternate;
}
@keyframes blueglass-pulse { from { opacity: .12; } to { opacity: .85; } }
@keyframes valley-sweep { from { transform: rotate(-12deg); } to { transform: rotate(17deg); } }
[data-motion="reduced"] .title-valley::after, [data-motion="reduced"] .title-beam { animation: none; }
@media (prefers-reduced-motion: reduce) {
    .title-valley::after, .title-beam { animation: none; }
}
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
    return el("div", { class: "mainmenu-backdrop", "aria-hidden": "true" },
        el("div", { class: "title-valley" }, el("div", { class: "title-beam" })));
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
        onCampaign = null,
        onMultiplayer = null,
        onMapEditor = null,
        onBuildTown = null,
        onTutorial = null,
        onSettings = null,
        onReport = null,
        doc = document
    } = {}) {
        this.doc = doc;
        this.onStartGame = onStartGame;
        this.continueMeta = continueMeta;
        this.onContinue = onContinue;
        this.onLoad = onLoad;
        this.hasSaves = Boolean(continueMeta);
        this.campaignEnabled = Boolean(campaignEnabled);
        this.onCampaign = onCampaign;
        this.onMultiplayer = onMultiplayer;
        this.onMapEditor = onMapEditor;
        this.onBuildTown = onBuildTown;
        this.onTutorial = onTutorial;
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
        const backdrop = titleBackdrop(this.doc);
        const wordmark = titlePlate();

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
        if (this.campaignEnabled) {
            stackChildren.push(button({
                label: "Campaign",
                wide: true,
                disabled: typeof this.onCampaign !== "function",
                onClick: () => this.onCampaign?.()
            }));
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
        const card = panel(null, this.stackEl);
        card.classList.add("mainmenu-panel");

        const content = el(
            "div",
            { class: "mainmenu-content" },
            wordmark,
            card,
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
            backdrop,
            content
        );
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
        this.stackEl.replaceChild(next, this.loadBtn);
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

    show() {
        if (!this.root) return;
        this.root.hidden = false;
        // DS21: focus starts on the primary action (Skirmish).
        this.primaryBtn?.focus();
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

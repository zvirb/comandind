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
    width: 100%;
    height: 100%;
    object-fit: cover;
    pointer-events: none;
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
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
    text-align: center;
    text-shadow: 0 4px 20px rgba(0, 0, 0, 0.78);
}
.mainmenu-wordmark b {
    font: 700 4rem/0.92 var(--font-display);
    letter-spacing: 0.14em;
    color: var(--hud-ink-primary);
}
.mainmenu-wordmark span {
    font: 600 1.0625rem/1.2 var(--font-display);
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

function getSafeContext(canvas) {
    try {
        return canvas.getContext("2d");
    } catch {
        return null;
    }
}

/** Dusk horizon backdrop with three faction silhouettes and a glowing crystal ridge (DS23). */
function drawTitleBackdrop(canvas) {
    const w = 1280;
    const h = 720;
    const win = canvas.ownerDocument.defaultView;
    const scale = Math.min(4, Math.max(1, win.innerWidth / w, win.innerHeight / h) * win.devicePixelRatio);
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    const ctx = getSafeContext(canvas);
    if (!ctx) return;
    ctx.scale(canvas.width / w, canvas.height / h);

    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#151d26");
    sky.addColorStop(0.42, "#2f3d48");
    sky.addColorStop(0.6, "#6a5846");
    sky.addColorStop(0.63, "#30362e");
    sky.addColorStop(1, "#121614");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Subtle dusk horizon glow
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.6, 40, w * 0.5, h * 0.6, 460);
    glow.addColorStop(0, "rgba(232, 157, 36, 0.28)");
    glow.addColorStop(1, "rgba(232, 157, 36, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Faction A heavy bastion silhouette (left)
    ctx.fillStyle = "rgba(11, 13, 16, 0.85)";
    ctx.fillRect(70, 412, 150, 56);
    ctx.fillRect(96, 378, 52, 34);
    ctx.fillRect(156, 392, 42, 20);
    // Warm amber slit windows
    ctx.fillStyle = "rgba(232, 157, 36, 0.65)";
    ctx.fillRect(108, 390, 28, 4);
    ctx.fillRect(88, 426, 20, 4);

    // Faction B angular radar mast silhouette (mid-left)
    ctx.fillStyle = "rgba(11, 13, 16, 0.82)";
    ctx.beginPath();
    ctx.moveTo(280, 456);
    ctx.lineTo(318, 394);
    ctx.lineTo(372, 418);
    ctx.lineTo(396, 456);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(217, 75, 61, 0.7)";
    ctx.fillRect(322, 410, 14, 4);

    // Faction C crystal power tower silhouette (right): slim, tapered, lit by a ring of small windows (story panel 4.6)
    ctx.fillStyle = "rgba(11, 13, 16, 0.85)";
    ctx.fillRect(980, 424, 128, 38);
    ctx.beginPath();
    ctx.moveTo(1016, 424);
    ctx.quadraticCurveTo(1034, 372, 1036, 292);
    ctx.lineTo(1050, 292);
    ctx.quadraticCurveTo(1052, 372, 1070, 424);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(56, 189, 248, 0.78)";
    for (let x = 1025; x <= 1057; x += 8) ctx.fillRect(x, 408, 4, 4);

    // Glowing crystal ridge foreground (DS23)
    const crystals = [
        [80, 635, 22, 66], [116, 650, 18, 48], [156, 660, 24, 58],
        [1080, 656, 24, 56], [1124, 646, 18, 70], [1168, 636, 22, 60]
    ];
    for (const [x, y, cw, ch] of crystals) {
        ctx.fillStyle = "rgba(76, 184, 255, 0.32)";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + cw * 0.45, y - ch);
        ctx.lineTo(x + cw, y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(196, 232, 255, 0.45)";
        ctx.beginPath();
        ctx.moveTo(x + cw * 0.45, y - ch);
        ctx.lineTo(x + cw * 0.68, y);
        ctx.lineTo(x + cw * 0.35, y);
        ctx.closePath();
        ctx.fill();
    }

    // Framing vignette
    const vignette = ctx.createRadialGradient(w / 2, h / 2, 210, w / 2, h / 2, 780);
    vignette.addColorStop(0, "rgba(11, 13, 16, 0.16)");
    vignette.addColorStop(1, "rgba(11, 13, 16, 0.86)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
}

/**
 * Full-screen DOM Main Menu compatible with `ScreenScene` (`show`, `hide`, `resize`, `destroy`).
 */
export class MainMenu {
    constructor(_app, _uiLayer, onStartGame, {
        campaignEnabled = false,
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
        const backdrop = el("canvas", { class: "mainmenu-backdrop", "aria-hidden": "true" });
        this.backdrop = backdrop;
        this.resize();

        const wordmark = el(
            "div",
            { class: "mainmenu-wordmark" },
            el("b", {}, "COMMAND"),
            el("span", {}, "& Independent Thought")
        );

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
        // Campaign remains hidden until CM04 lands.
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
        drawTitleBackdrop(this.backdrop);
    }

    destroy() {
        this.closeCredits();
        if (this.root?.parentNode) this.root.parentNode.removeChild(this.root);
        this.root = null;
        this.primaryBtn = null;
    }
}

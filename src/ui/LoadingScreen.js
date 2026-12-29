/**
 * DS21 / DS23 Loading Screen with real progress, rules summary, lore tip,
 * player faction skin, and Esc cancellation (UI07).
 *
 * Uses DS08 kit controls (`button`, `el`, `panel`) and DS03 theme tokens.
 */

import { BIOME_LABELS, normalizeSeed } from "../mapgen/index.js";
import { applyTheme, installTheme } from "../theme/index.js";
import { button, el, panel } from "./kit/controls.js";
import { loadSettings } from "./settingsStore.js";

const STYLE_ID = "loading-screen-styles";

/** Concise 1950s First War tips (Cherenkovite / Blueglass lore only). */
export const LOADING_TIPS = Object.freeze([
    "Unpack your Mobile Mine on a strip-mine seam before your first steel runs low.",
    "Cherenkovite fields glow blue — rich Blueglass deposits never regrow once cleared.",
    "A working Radar Station lights up the minimap and sounds an alert when enemies enter sight.",
    "Low power slows production and shuts down base defences; protect your substations and pylons.",
    "Every vehicle burns fuel to drive and shoot — send low tanks back to base or call an air drop.",
    "Spotter planes lift fog and extend the reach of siege howitzers far behind the line.",
    "Concrete roads speed up supply lorries and armour moving between bases.",
    "Engineers and mechanics can capture enemy buildings or reclaim steel from wrecked hulls.",
    "Power lines cross rivers up to 14 tiles, so raiders often target exposed pylons.",
    "Keep infantry off raw Blueglass seams; sealed harvesters keep your crews safe."
]);

/** Deterministically pick a loading tip from a seed. */
export function pickLoadingTip(seed = 0) {
    const n = Math.abs(Math.trunc(Number(seed) || 0));
    return LOADING_TIPS[n % LOADING_TIPS.length];
}

const clamp01 = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.min(1, Math.max(0, n));
};

/** Combine art, map generation, and conditional naval/climate art into one 0..1 bar. */
export function combineLoadProgress({ art = 0, map = 0, extraArt = 1 } = {}) {
    return clamp01(art) * 0.45 + clamp01(map) * 0.45 + clamp01(extraArt) * 0.1;
}

const LOADING_CSS = `
.loading-overlay {
    position: fixed;
    inset: 0;
    z-index: 520;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--space-4);
    overflow: hidden;
    background: var(--color-void);
}
.loading-overlay[hidden] { display: none; }
.loading-backdrop {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    pointer-events: none;
}
.loading-panel {
    position: relative;
    z-index: 1;
    width: min(36rem, calc(100vw - 2rem));
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
}
.loading-header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
    padding-bottom: var(--space-2);
    border-bottom: var(--border-hairline) solid var(--hud-border);
}
.loading-map {
    color: var(--hud-accent);
    font: 600 1rem/1.2 var(--font-display);
    letter-spacing: 0.06em;
    text-transform: uppercase;
}
.loading-rules {
    color: var(--hud-ink-secondary);
    font-size: 0.875rem;
}
.loading-progress-meta {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
}
.loading-status {
    color: var(--hud-ink-primary);
    font-size: 0.875rem;
    font-weight: 500;
}
.loading-percent {
    color: var(--hud-accent);
    font: 600 0.875rem/1 var(--font-mono);
    font-variant-numeric: tabular-nums;
}
.loading-bar {
    position: relative;
    width: 100%;
    height: 0.875rem;
    overflow: hidden;
    background: var(--hud-surface-sunken);
    border: var(--border-hairline) solid var(--hud-ink-muted);
    border-radius: var(--radius-sm);
    box-shadow: var(--shadow-well);
}
.loading-bar__fill {
    position: absolute;
    inset: 0 auto 0 0;
    width: 0%;
    background: linear-gradient(90deg, var(--hud-accent), var(--hud-accent-hover));
    transition: width var(--duration-fast) var(--ease-out);
}
.ui .loading-tip {
    margin: 0;
    padding: var(--space-2) var(--space-3);
    background: var(--hud-surface-sunken);
    border-left: 3px solid var(--hud-accent);
    border-radius: var(--radius-sm);
    color: var(--hud-ink-secondary);
    font-size: 0.8125rem;
    line-height: 1.4;
}
.loading-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding-top: var(--space-2);
    border-top: var(--border-hairline) solid var(--hud-border);
}
.loading-hint {
    color: var(--hud-ink-secondary);
    font-size: 0.75rem;
}
.loading-error {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3);
    background: var(--hud-surface-sunken);
    border: var(--border-hairline) solid var(--status-power-low);
    border-left: 3px solid var(--status-power-low);
    border-radius: var(--radius-sm);
}
.loading-error[hidden] { display: none; }
.loading-error__title {
    margin: 0;
    color: var(--status-power-low);
    font: 600 0.9375rem/1.3 var(--font-display);
    letter-spacing: 0.04em;
    text-transform: uppercase;
}
.loading-error__detail {
    margin: 0;
    color: var(--hud-ink-primary);
    font-size: 0.875rem;
    line-height: 1.4;
}
.loading-error__actions {
    display: flex;
    gap: var(--space-2);
    padding-top: var(--space-1);
}
.loading-progress-meta[hidden],
.loading-bar[hidden],
.loading-tip[hidden] {
    display: none;
}
`;

function injectStyles(doc) {
    if (doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement("style");
    style.id = STYLE_ID;
    style.textContent = LOADING_CSS;
    doc.head.appendChild(style);
}

function getSafeContext(canvas) {
    try {
        return canvas.getContext("2d");
    } catch {
        return null;
    }
}

function drawBackdrop(canvas) {
    const w = 1280;
    const h = 720;
    canvas.width = w;
    canvas.height = h;
    const ctx = getSafeContext(canvas);
    if (!ctx) return;

    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#151d26");
    sky.addColorStop(0.45, "#2f3d48");
    sky.addColorStop(0.62, "#6a5846");
    sky.addColorStop(0.65, "#2e352d");
    sky.addColorStop(1, "#121614");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w * 0.5, h * 0.62, 40, w * 0.5, h * 0.62, 480);
    glow.addColorStop(0, "rgba(76, 184, 255, 0.22)");
    glow.addColorStop(1, "rgba(76, 184, 255, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const vignette = ctx.createRadialGradient(w / 2, h / 2, 180, w / 2, h / 2, 760);
    vignette.addColorStop(0, "rgba(11, 13, 16, 0.16)");
    vignette.addColorStop(1, "rgba(11, 13, 16, 0.88)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
}

function buildRulesSummary(params = {}) {
    const parts = [];
    if (Number.isFinite(params.playerCount) && params.playerCount > 0) {
        parts.push(`${params.playerCount} players`);
    }
    if (params.biome) {
        parts.push(BIOME_LABELS[params.biome] || params.biome);
    }
    if (params.seed !== undefined && params.seed !== null) {
        parts.push(`Seed ${normalizeSeed(params.seed)}`);
    }
    return parts.join(" · ") || "Skirmish match";
}

/**
 * Full-screen DOM Loading screen matching the ScreenScene contract
 * (`show`, `hide`, `resize`, `destroy`, `setProgress`, `setSubtitle`).
 */
export class LoadingScreen {
    constructor(params = {}, { onCancel = () => {}, doc = document } = {}) {
        this.params = params;
        this.onCancel = onCancel;
        this.doc = doc;

        this.root = null;
        this.barEl = null;
        this.fillEl = null;
        this.percentEl = null;
        this.statusEl = null;
        this.progressMetaEl = null;
        this.tipEl = null;
        this.errorEl = null;
        this.headerTitleEl = null;
        this.progressValue = 0;

        this.handleKeyDown = (event) => {
            if (event.key === "Escape" && !event.defaultPrevented) {
                event.preventDefault();
                this.onCancel?.();
            }
        };

        installTheme(this.doc);
        injectStyles(this.doc);
        const saved = loadSettings();
        applyTheme({
            faction: params.playerFaction || params.faction || "factionA",
            scale: saved.display.uiScale,
            reducedMotion: saved.accessibility.reducedMotion,
            colorVision: saved.accessibility.colorVision
        }, this.doc.documentElement);
        this.build();
    }

    build() {
        const backdrop = el("canvas", { class: "loading-backdrop", "aria-hidden": "true" });
        drawBackdrop(backdrop);

        const mapName = this.params.mapName || this.params.mapData?.metadata?.name || "Random Battlefield";
        const rules = el("p", { class: "loading-rules" }, buildRulesSummary(this.params));

        this.statusEl = el("span", { class: "loading-status", role: "status", "aria-live": "polite" }, "Preparing battlefield...");
        this.percentEl = el("span", { class: "loading-percent" }, "0%");
        this.progressMetaEl = el("div", { class: "loading-progress-meta" }, this.statusEl, this.percentEl);
        this.fillEl = el("span", { class: "loading-bar__fill" });
        this.barEl = el(
            "div",
            {
                class: "loading-bar",
                role: "progressbar",
                "aria-label": "Loading progress",
                "aria-valuemin": "0",
                "aria-valuemax": "100",
                "aria-valuenow": "0"
            },
            this.fillEl
        );

        this.tipEl = el("p", { class: "loading-tip" }, el("strong", {}, "Tip: "), pickLoadingTip(this.params.seed));
        this.errorEl = el("div", {
            id: "loading-error",
            class: "loading-error",
            role: "alert",
            hidden: true
        });
        this.headerTitleEl = el("h2", { class: "font-display-lg" }, "Loading");

        const headerEl = el(
            "header",
            { class: "loading-header" },
            this.headerTitleEl,
            el("span", { class: "loading-map" }, mapName)
        );

        const backLabel = this.params.fromEditor ? "Back to editor" : "Back";
        const hintText = this.params.fromEditor ? "Press Esc to return to map editor" : "Press Esc to return to setup";
        const footer = el(
            "footer",
            { class: "loading-footer" },
            button({ label: backLabel, onClick: () => this.onCancel?.() }),
            el("span", { class: "loading-hint" }, hintText)
        );

        const card = panel(
            null,
            headerEl,
            rules,
            this.progressMetaEl,
            this.barEl,
            this.tipEl,
            this.errorEl,
            footer
        );
        card.classList.add("loading-panel");

        this.root = el(
            "div",
            {
                id: "match-loading-screen",
                class: "ui loading-overlay",
                role: "dialog",
                "aria-modal": "true",
                "aria-label": "Loading match",
                hidden: true
            },
            backdrop,
            card
        );
        this.doc.body.appendChild(this.root);
    }

    setProgress(fraction, statusText) {
        const clamped = clamp01(fraction);
        this.progressValue = clamped;
        const pct = Math.round(clamped * 100);
        if (this.fillEl) this.fillEl.style.width = `${pct}%`;
        if (this.percentEl) this.percentEl.textContent = `${pct}%`;
        if (this.barEl) this.barEl.setAttribute("aria-valuenow", String(pct));
        if (typeof statusText === "string" && statusText.length > 0) {
            this.setSubtitle(statusText);
        }
    }

    setSubtitle(text) {
        if (this.statusEl) this.statusEl.textContent = text;
    }

    /** DS21 section 4 recovery state when map, data, or art loading fails. */
    showError(title, detail, { onRetry = null, onMainMenu = null } = {}) {
        if (!this.errorEl) return;
        if (this.headerTitleEl) this.headerTitleEl.textContent = "Could not start match";
        if (this.progressMetaEl) this.progressMetaEl.hidden = true;
        if (this.barEl) this.barEl.hidden = true;
        if (this.tipEl) this.tipEl.hidden = true;

        const retryBtn = button({ label: "Try again", kind: "primary", onClick: () => onRetry?.() });
        retryBtn.id = "loading-retry-btn";
        const menuBtn = button({ label: "Main menu", onClick: () => onMainMenu?.() });
        menuBtn.id = "loading-menu-btn";

        this.errorEl.replaceChildren(
            el("h3", { class: "loading-error__title" }, title || "Loading failed"),
            el("p", { class: "loading-error__detail" }, detail || "An unexpected error prevented the match from starting."),
            el("div", { class: "loading-error__actions" }, retryBtn, menuBtn)
        );
        this.errorEl.hidden = false;
        this.setSubtitle(title || "Loading failed");
        retryBtn.focus?.();
    }

    /** Restore normal loading progress view before retrying. */
    clearError() {
        if (this.headerTitleEl) this.headerTitleEl.textContent = "Loading";
        if (this.errorEl) {
            this.errorEl.hidden = true;
            this.errorEl.replaceChildren();
        }
        if (this.progressMetaEl) this.progressMetaEl.hidden = false;
        if (this.barEl) this.barEl.hidden = false;
        if (this.tipEl) this.tipEl.hidden = false;
        this.setProgress(0, "Preparing battlefield...");
    }

    show() {
        if (!this.root) return;
        this.root.hidden = false;
        this.doc.defaultView?.addEventListener("keydown", this.handleKeyDown);
    }

    hide() {
        if (!this.root) return;
        this.root.hidden = true;
        this.doc.defaultView?.removeEventListener("keydown", this.handleKeyDown);
    }

    resize() {
        // Responsive CSS layout scales automatically.
    }

    destroy() {
        this.doc.defaultView?.removeEventListener("keydown", this.handleKeyDown);
        if (this.root?.parentNode) this.root.parentNode.removeChild(this.root);
        this.root = null;
        this.barEl = null;
        this.fillEl = null;
        this.percentEl = null;
        this.statusEl = null;
        this.progressMetaEl = null;
        this.tipEl = null;
        this.errorEl = null;
        this.headerTitleEl = null;
    }
}

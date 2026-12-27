/**
 * Skirmish setup screen (UI08, DS21, DS22, DS23).
 *
 * Uses DS08 controls from `src/ui/kit/controls.js` and DS03 theme tokens from
 * `src/theme/index.js`. No CSS file import so Jest jsdom can import directly;
 * layout styles are injected once into `document.head`.
 */

import { SPEED_PRESETS, formatSpeedLabel } from "../core/gameSpeed.js";
import { createSeededRng } from "../core/seededRandom.js";
import { BIOME_LABELS, SKIRMISH_BIOMES, getMapSizeForPlayers, normalizeSeed, randomSeed } from "../mapgen/index.js";
import { getMapPickerOptions, getMapPoolEntry } from "../map/mapPool.js";
import {
    BIOME_COLORS,
    FACTION_SKINS,
    TEAM_COLORS,
    WORLD_COLORS,
    applyTheme,
    installTheme
} from "../theme/index.js";
import { button, dropdown, el, panel, toggle } from "./kit/controls.js";
import {
    AI_SLOT_TYPES,
    DEFAULT_TIME_OF_DAY,
    RANDOM_FACTION_ID,
    START_CREDIT_OPTIONS,
    TEAM_OPTIONS,
    TIME_OF_DAY_OPTIONS,
    WIN_CONDITIONS,
    createDefaultSkirmishSetup,
    cyclePlayerColor,
    getActiveSlots,
    getFactionOptions,
    validateSkirmishSetup
} from "./skirmishSetupModel.js";

const STYLE_ID = "skirmish-setup-styles";
const PREVIEW_W = 260;
const PREVIEW_H = 104;

const SETUP_CSS = `
.skirmish-overlay {
    position: fixed;
    inset: 0;
    z-index: 500;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--space-3);
    overflow: hidden;
    background: var(--color-void);
}
.skirmish-overlay[hidden] {
    display: none;
}
.skirmish-backdrop {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    pointer-events: none;
}
.skirmish-panel {
    position: relative;
    z-index: 1;
    width: min(66rem, calc(100vw - 1.5rem));
    max-height: calc(100vh - 1.5rem);
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
}
.skirmish-header {
    flex: 0 0 auto;
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
    padding-bottom: var(--space-2);
    border-bottom: var(--border-hairline) solid var(--hud-border);
}
.skirmish-subtitle {
    color: var(--hud-ink-secondary);
}
.skirmish-body {
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 18.5rem;
    gap: var(--space-3);
    overflow: hidden;
}
.skirmish-players-wrap {
    min-height: 0;
    overflow-y: auto;
    padding-right: 0.25rem;
    padding-bottom: 0.5rem;
}
.skirmish-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
}
.skirmish-table th {
    position: sticky;
    top: 0;
    z-index: 2;
    padding: 0 0.25rem 0.375rem;
    text-align: left;
    font: 600 0.75rem/1.2 var(--font-display);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--hud-ink-secondary);
    background: var(--hud-surface);
    border-bottom: var(--border-hairline) solid var(--hud-border);
}
.skirmish-table td {
    position: relative;
    padding: 0.25rem;
    vertical-align: middle;
    border-bottom: var(--border-hairline) solid rgba(255, 255, 255, 0.06);
}
.skirmish-table tr.is-open:not(:has([aria-expanded="true"])) td {
    opacity: 0.72;
}
.skirmish-table tr:has([aria-expanded="true"]),
.skirmish-table td:has([aria-expanded="true"]) {
    position: relative;
    z-index: 30;
    opacity: 1;
}
.skirmish-table .ui-dropdown:has([aria-expanded="true"]),
.skirmish-fields .ui-dropdown:has([aria-expanded="true"]) {
    z-index: 40;
}
.skirmish-col-color { width: 3.75rem; }
.skirmish-col-player { width: 25%; }
.skirmish-col-faction { width: 47%; }
.skirmish-col-team { width: 5.5rem; }
.skirmish-table .ui-dropdown {
    min-width: 0;
    width: 100%;
}
.skirmish-table .ui-dropdown__list {
    z-index: 50;
    max-height: 11rem;
    overflow-y: auto;
}
.skirmish-color-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.25rem;
    min-width: 3rem;
    min-height: 2rem;
    padding: 0 0.375rem;
    border-radius: var(--radius-sm);
    border: var(--border-hairline) solid rgba(0, 0, 0, 0.55);
    color: var(--color-void) !important;
    font: 600 0.75rem/1 var(--font-mono);
    cursor: pointer;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.3);
}
.skirmish-color-btn:hover {
    filter: brightness(1.1);
}
.skirmish-color-shape {
    display: inline-block;
    width: 0.5rem;
    height: 0.5rem;
    background: var(--color-void);
    flex-shrink: 0;
}
.skirmish-color-shape[data-shape="circle"] { border-radius: 999px; }
.skirmish-color-shape[data-shape="diamond"] { transform: rotate(45deg) scale(0.8); }
.skirmish-color-shape[data-shape="triangle"] { clip-path: polygon(50% 0%, 100% 100%, 0% 100%); }
.skirmish-color-shape[data-shape="square"] { border-radius: 1px; }
.skirmish-color-shape[data-shape="hexagon"] { clip-path: polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%); }
.skirmish-color-shape[data-shape="chevron"] { clip-path: polygon(0% 20%, 50% 70%, 100% 20%, 100% 55%, 50% 100%, 0% 55%); }
.skirmish-color-shape[data-shape="cross"] { clip-path: polygon(35% 0%, 65% 0%, 65% 35%, 100% 35%, 100% 65%, 65% 65%, 65% 100%, 35% 100%, 35% 65%, 0% 65%, 0% 35%, 35% 35%); }
.skirmish-color-shape[data-shape="ring"] { background: transparent; border: 2px solid var(--color-void); border-radius: 999px; }
.skirmish-you-label {
    display: inline-flex;
    align-items: center;
    min-height: 2rem;
    padding: 0 var(--space-2);
    font-weight: 600;
    color: var(--hud-ink-primary);
}
.skirmish-rules {
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding-right: 0.25rem;
}
.skirmish-preview {
    width: 100%;
    height: auto;
    aspect-ratio: ${PREVIEW_W} / ${PREVIEW_H};
    display: block;
    border: var(--border-hairline) solid var(--hud-border);
    border-radius: var(--radius-sm);
    background: var(--hud-surface-sunken);
}
.skirmish-fields {
    display: grid;
    grid-template-columns: 5.25rem minmax(0, 1fr);
    align-items: center;
    gap: 0.25rem var(--space-2);
}
.skirmish-fields label,
.skirmish-field-label {
    color: var(--hud-ink-secondary);
    font-size: 0.8125rem;
}
.skirmish-fields .ui-dropdown {
    min-width: 0;
    width: 100%;
}
.skirmish-fields .ui-dropdown__list {
    z-index: 50;
    max-height: 11rem;
    overflow-y: auto;
}
.skirmish-seed-row {
    display: flex;
    gap: 0.25rem;
    min-width: 0;
}
.skirmish-seed-row .ui-button {
    flex: 0 0 auto;
    white-space: nowrap;
}
.skirmish-seed-input {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 2rem;
    padding: 0 var(--space-2);
    background: var(--hud-surface-sunken);
    border: var(--border-hairline) solid var(--hud-ink-muted);
    border-radius: var(--radius-sm);
    color: var(--hud-ink-primary);
    font: 500 0.75rem/1 var(--font-mono);
    font-variant-numeric: tabular-nums;
}
.skirmish-seed-input:disabled {
    opacity: 0.45;
    cursor: default;
}
.skirmish-toggles {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    gap: 0.25rem var(--space-3);
    padding-top: 0.125rem;
}
.skirmish-footer {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding-top: var(--space-2);
    border-top: var(--border-hairline) solid var(--hud-border);
}
.skirmish-error {
    flex: 1 1 auto;
    text-align: center;
    color: var(--status-power-warn);
    font-weight: 500;
    min-height: 1.25rem;
}
.skirmish-footer .ui-button--primary {
    min-width: 9rem;
}
`;

function injectStyles(doc) {
    if (doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement("style");
    style.id = STYLE_ID;
    style.textContent = SETUP_CSS;
    doc.head.appendChild(style);
}

function getSafeContext(canvas) {
    try {
        return canvas.getContext("2d");
    } catch {
        return null;
    }
}

/** Dusk horizon backdrop following DS23 (simplified so no gallery dependency). */
function drawBackdrop(canvas) {
    const w = 1280;
    const h = 720;
    canvas.width = w;
    canvas.height = h;
    const ctx = getSafeContext(canvas);
    if (!ctx) return;

    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#1b242d");
    sky.addColorStop(0.58, "#46525a");
    sky.addColorStop(0.61, "#343a33");
    sky.addColorStop(1, "#141815");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Subtle faction base silhouettes on the horizon
    ctx.fillStyle = "rgba(11, 13, 16, 0.72)";
    ctx.fillRect(90, 390, 120, 48);
    ctx.fillRect(118, 360, 40, 30);
    ctx.fillRect(280, 404, 96, 34);
    ctx.fillRect(980, 386, 110, 52);
    ctx.fillRect(1022, 344, 24, 42);

    // Crystal ridge hints
    ctx.fillStyle = "rgba(76, 184, 255, 0.25)";
    for (let i = 0; i < 8; i++) {
        const x = 110 + i * 38;
        const y = 595 + (i % 3) * 16;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 8, y - 22 - (i % 2) * 10);
        ctx.lineTo(x + 16, y);
        ctx.closePath();
        ctx.fill();
    }

    const vignette = ctx.createRadialGradient(w / 2, h / 2, 180, w / 2, h / 2, 760);
    vignette.addColorStop(0, "rgba(11, 13, 16, 0.22)");
    vignette.addColorStop(1, "rgba(11, 13, 16, 0.86)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
}

/** Draw live map preview for either a hand-made pool map or seeded random map. */
export function drawSkirmishPreview(canvas, setup, mapSizes) {
    canvas.width = PREVIEW_W;
    canvas.height = PREVIEW_H;
    const ctx = getSafeContext(canvas);
    if (!ctx) return;

    const mapEntry = getMapPoolEntry(setup.mapId);
    const isHandmade = mapEntry.kind === "handmade";
    const activeBiome = isHandmade ? mapEntry.biome : setup.biome;
    const biomePalette = BIOME_COLORS[activeBiome] || BIOME_COLORS.temperate;
    ctx.fillStyle = setup.christmas ? "#344c3c" : biomePalette.ground;
    ctx.fillRect(0, 0, PREVIEW_W, PREVIEW_H);

    const active = getActiveSlots(setup);
    if (isHandmade && mapEntry.preview) {
        // Draw real hand-made map terrain features (M11)
        const { water, cliffs, roads, crystals } = mapEntry.preview;
        ctx.fillStyle = biomePalette.water;
        for (const lake of water) {
            ctx.beginPath();
            ctx.ellipse(lake.x * PREVIEW_W, lake.y * PREVIEW_H, lake.rx * PREVIEW_W, lake.ry * PREVIEW_H, 0, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.fillStyle = biomePalette.road;
        ctx.lineWidth = 4;
        ctx.strokeStyle = biomePalette.road;
        for (const road of roads) {
            ctx.beginPath();
            ctx.moveTo(road.x0 * PREVIEW_W, road.y0 * PREVIEW_H);
            ctx.lineTo(road.x1 * PREVIEW_W, road.y1 * PREVIEW_H);
            ctx.stroke();
        }
        ctx.fillStyle = biomePalette.cliff;
        for (const cliff of cliffs) {
            ctx.fillRect(
                cliff.x0 * PREVIEW_W,
                cliff.y0 * PREVIEW_H,
                (cliff.x1 - cliff.x0) * PREVIEW_W,
                (cliff.y1 - cliff.y0) * PREVIEW_H
            );
        }
        for (const crystal of crystals) {
            ctx.fillStyle = crystal.rich ? WORLD_COLORS["resource-rich"] : WORLD_COLORS["resource-standard"];
            ctx.beginPath();
            ctx.arc(crystal.x * PREVIEW_W, crystal.y * PREVIEW_H, Math.max(3, crystal.r * PREVIEW_W * 0.65), 0, Math.PI * 2);
            ctx.fill();
        }
        const starts = mapEntry.startingPositions || [];
        starts.forEach((p, i) => {
            const sx = p.x * PREVIEW_W;
            const sy = p.y * PREVIEW_H;
            const slot = active[i];
            if (slot) {
                const teamColor = TEAM_COLORS[slot.colorIndex % TEAM_COLORS.length];
                ctx.fillStyle = teamColor.base;
                ctx.beginPath();
                ctx.arc(sx, sy, 8.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.lineWidth = 1.5;
                ctx.strokeStyle = "#0B0D10";
                ctx.stroke();
                ctx.fillStyle = "#0B0D10";
                ctx.font = "600 10px monospace";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(String(slot.index + 1), sx, sy + 0.5);
            } else {
                ctx.fillStyle = "rgba(11, 13, 16, 0.55)";
                ctx.beginPath();
                ctx.arc(sx, sy, 5, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = "rgba(242, 239, 230, 0.65)";
                ctx.lineWidth = 1;
                ctx.stroke();
            }
        });
    } else {
        // Subtle elevation/earth patches seeded deterministically
        const rng = createSeededRng(normalizeSeed(setup.seed));
        ctx.fillStyle = biomePalette.earth;
        for (let i = 0; i < 7; i++) {
            const rx = rng.nextFloat(18, PREVIEW_W - 18);
            const ry = rng.nextFloat(18, PREVIEW_H - 18);
            const rw = rng.nextFloat(14, 34);
            const rh = rng.nextFloat(10, 24);
            ctx.globalAlpha = 0.45;
            ctx.beginPath();
            ctx.ellipse(rx, ry, rw, rh, rng.nextFloat(0, Math.PI), 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Road ring matching M06/LM01 symmetric skirmish layout
        const cx = PREVIEW_W / 2;
        const cy = PREVIEW_H / 2;
        const ringRx = PREVIEW_W * 0.34;
        const ringRy = PREVIEW_H * 0.33;
        ctx.strokeStyle = biomePalette.road;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, ringRx, ringRy, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Rich centre crystal cluster
        ctx.fillStyle = WORLD_COLORS["resource-rich"];
        ctx.beginPath();
        ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
        ctx.fill();

        // Standard crystal clusters + start ring markers
        const markerCount = Math.max(2, active.length);
        for (let i = 0; i < markerCount; i++) {
            const angle = (i / markerCount) * Math.PI * 2 - Math.PI * 0.75;
            const sx = cx + Math.cos(angle) * ringRx;
            const sy = cy + Math.sin(angle) * ringRy;
            const fx = cx + Math.cos(angle + 0.28) * (ringRx * 0.65);
            const fy = cy + Math.sin(angle + 0.28) * (ringRy * 0.65);
            ctx.fillStyle = setup.christmas ? "#f87171" : WORLD_COLORS["resource-standard"];
            ctx.beginPath();
            ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
            ctx.fill();

            const slot = active[i];
            if (!slot) continue;
            const teamColor = TEAM_COLORS[slot.colorIndex % TEAM_COLORS.length];
            ctx.fillStyle = teamColor.base;
            ctx.beginPath();
            ctx.arc(sx, sy, 8.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = "#0B0D10";
            ctx.stroke();
            ctx.fillStyle = "#0B0D10";
            ctx.font = "600 10px monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(String(slot.index + 1), sx, sy + 0.5);
        }
    }
}

/**
 * Full-screen DOM Skirmish Setup screen matching the ScreenScene contract
 * (`show`, `hide`, `resize`, `destroy`).
 */
export class SkirmishSetupScreen {
    constructor(setup, {
        factions,
        mapSizes = [],
        onChange = () => {},
        onStart = () => {},
        onBack = () => {},
        doc = document
    } = {}) {
        this.doc = doc;
        this.setup = setup || createDefaultSkirmishSetup();
        this.factions = factions;
        this.mapSizes = mapSizes;
        this.onChange = onChange;
        this.onStart = onStart;
        this.onBack = onBack;

        this.root = null;
        this.previewCanvas = null;
        this.subtitleEl = null;
        this.errorEl = null;
        this.startBtn = null;
        this.playerRowsBody = null;
        this.seedInput = null;
        this.rerollBtn = null;
        this.biomeWrap = null;
        this.lastConcreteFaction = "factionA";

        this.handleKeyDown = (event) => {
            if (event.key === "Escape" && !event.defaultPrevented) {
                event.preventDefault();
                this.onBack();
            }
        };

        installTheme(this.doc);
        injectStyles(this.doc);
        this.build();
        this.applyCurrentSkin();
        this.refreshDynamic();
    }

    build() {
        const backdrop = el("canvas", { class: "skirmish-backdrop", "aria-hidden": "true" });
        drawBackdrop(backdrop);

        this.subtitleEl = el("span", { class: "skirmish-subtitle font-caption" });
        const header = el(
            "header",
            { class: "skirmish-header" },
            el("h2", { class: "font-display-lg" }, "Skirmish setup"),
            this.subtitleEl
        );

        this.playerRowsBody = el("tbody", {});
        const playersTable = el(
            "table",
            { class: "skirmish-table", "aria-label": "Players" },
            el(
                "thead",
                {},
                el(
                    "tr",
                    {},
                    el("th", { class: "skirmish-col-color" }, "Col"),
                    el("th", { class: "skirmish-col-player" }, "Player"),
                    el("th", { class: "skirmish-col-faction" }, "Faction"),
                    el("th", { class: "skirmish-col-team" }, "Team")
                )
            ),
            this.playerRowsBody
        );
        const playersWrap = el("div", { class: "skirmish-players-wrap" }, playersTable);

        this.previewCanvas = el("canvas", {
            class: "skirmish-preview",
            "aria-label": "Map preview"
        });

        this.seedInput = el("input", {
            type: "text",
            class: "skirmish-seed-input",
            value: String(this.setup.seed),
            "aria-label": "Map seed",
            onchange: () => {
                this.setup.seed = normalizeSeed(this.seedInput.value);
                this.seedInput.value = String(this.setup.seed);
                this.notifyChange();
            }
        });

        this.rerollBtn = button({
            label: "Reroll",
            onClick: () => {
                this.setup.seed = randomSeed();
                this.seedInput.value = String(this.setup.seed);
                this.notifyChange();
            }
        });

        this.biomeWrap = el("div", {});
        const renderBiomeDropdown = () => {
            const mapEntry = getMapPoolEntry(this.setup.mapId);
            const isHandmade = mapEntry.kind === "handmade";
            this.biomeWrap.replaceChildren(dropdown({
                label: "Biome",
                options: SKIRMISH_BIOMES.map((id) => ({ id, label: BIOME_LABELS[id] })),
                selected: isHandmade ? mapEntry.biome : this.setup.biome,
                disabled: isHandmade,
                onSelect: (id) => {
                    this.setup.biome = id;
                    this.notifyChange();
                }
            }));
        };
        this.renderBiomeDropdown = renderBiomeDropdown;

        const fields = el(
            "div",
            { class: "skirmish-fields" },
            el("span", { class: "skirmish-field-label" }, "Map"),
            dropdown({
                label: "Map",
                options: getMapPickerOptions(),
                selected: this.setup.mapId,
                onSelect: (id) => {
                    const mapEntry = getMapPoolEntry(id);
                    this.setup.mapId = mapEntry.id;
                    if (mapEntry.kind === "handmade") {
                        this.setup.biome = mapEntry.biome;
                    }
                    this.renderBiomeDropdown();
                    this.notifyChange();
                }
            }),
            el("span", { class: "skirmish-field-label" }, "Biome"),
            this.biomeWrap,
            el("span", { class: "skirmish-field-label" }, "Seed"),
            el("div", { class: "skirmish-seed-row" }, this.seedInput, this.rerollBtn),
            el("span", { class: "skirmish-field-label" }, "Credits"),
            dropdown({
                label: "Start credits",
                options: START_CREDIT_OPTIONS.map((amount) => ({
                    id: String(amount),
                    label: amount.toLocaleString("en-US")
                })),
                selected: String(this.setup.startingCredits),
                onSelect: (id) => {
                    this.setup.startingCredits = Number(id);
                    this.notifyChange();
                }
            }),
            el("span", { class: "skirmish-field-label" }, "Win by"),
            dropdown({
                label: "Win condition",
                options: WIN_CONDITIONS.map((w) => ({ id: w.id, label: w.label })),
                selected: this.setup.winCondition,
                onSelect: (id) => {
                    this.setup.winCondition = id;
                    this.notifyChange();
                }
            }),
            el("span", { class: "skirmish-field-label" }, "Speed"),
            dropdown({
                label: "Speed",
                options: SPEED_PRESETS.map((p) => ({ id: p.id, label: formatSpeedLabel(p) })),
                selected: this.setup.speedId,
                onSelect: (id) => {
                    this.setup.speedId = id;
                    this.notifyChange();
                }
            }),
            el("span", { class: "skirmish-field-label" }, "Time"),
            dropdown({
                label: "Time of day",
                options: TIME_OF_DAY_OPTIONS.map((t) => ({ id: t.id, label: t.label })),
                selected: this.setup.timeOfDay || DEFAULT_TIME_OF_DAY,
                onSelect: (id) => {
                    this.setup.timeOfDay = id;
                    this.notifyChange();
                }
            })
        );

        const toggles = el(
            "div",
            { class: "skirmish-toggles" },
            toggle({
                label: "Superweapons",
                on: Boolean(this.setup.superweapons),
                onChange: (on) => {
                    this.setup.superweapons = on;
                    this.notifyChange();
                }
            }),
            toggle({
                label: "Aussie Xmas",
                on: Boolean(this.setup.christmas),
                onChange: (on) => {
                    this.setup.christmas = on;
                    this.notifyChange();
                }
            })
        );

        const rulesCol = el("aside", { class: "skirmish-rules" }, this.previewCanvas, fields, toggles);
        const body = el("div", { class: "skirmish-body" }, playersWrap, rulesCol);

        const backBtn = button({
            label: "Back",
            onClick: () => this.onBack()
        });
        this.errorEl = el("p", {
            class: "skirmish-error",
            role: "status",
            "aria-live": "polite"
        });
        this.startBtn = button({
            label: "Start match",
            kind: "primary",
            onClick: () => {
                const check = validateSkirmishSetup(this.setup);
                if (!check.canStart) {
                    this.refreshValidation();
                    return;
                }
                this.onStart(this.setup);
            }
        });
        const footer = el("footer", { class: "skirmish-footer" }, backBtn, this.errorEl, this.startBtn);

        const card = panel(null, header, body, footer);
        card.classList.add("skirmish-panel");

        this.root = el(
            "div",
            {
                id: "skirmish-setup-screen",
                class: "ui skirmish-overlay",
                role: "dialog",
                "aria-modal": "true",
                "aria-label": "Skirmish setup",
                hidden: true
            },
            backdrop,
            card
        );

        this.renderBiomeDropdown();
        this.renderPlayerRows();
        this.doc.body.appendChild(this.root);
    }

    renderPlayerRows() {
        this.playerRowsBody.replaceChildren();
        const factionOptions = getFactionOptions(this.factions);

        this.setup.slots.forEach((slot, index) => {
            const isOpen = slot.type === "open";
            const teamColor = TEAM_COLORS[slot.colorIndex % TEAM_COLORS.length];

            const colorBtn = el(
                "button",
                {
                    type: "button",
                    class: "skirmish-color-btn",
                    style: `background:${teamColor.base}`,
                    title: `Player ${index + 1} colour: ${teamColor.name} (click to change)`,
                    "aria-label": `Player ${index + 1} colour: ${teamColor.name}`,
                    onclick: (event) => {
                        cyclePlayerColor(this.setup, index, event.shiftKey ? -1 : 1);
                        this.renderPlayerRows();
                        this.notifyChange();
                    }
                },
                el("span", { class: "skirmish-color-shape", "data-shape": teamColor.shape, "aria-hidden": "true" }),
                String(index + 1)
            );

            const playerCell = index === 0
                ? el("span", { class: "skirmish-you-label" }, "You")
                : dropdown({
                    label: `Slot ${index + 1} player`,
                    options: AI_SLOT_TYPES.map((s) => ({ id: s.id, label: s.label })),
                    selected: slot.type,
                    onSelect: (id) => {
                        slot.type = id;
                        this.renderPlayerRows();
                        this.notifyChange();
                    }
                });

            const factionCell = dropdown({
                label: `Slot ${index + 1} faction`,
                options: factionOptions,
                selected: slot.faction,
                disabled: isOpen,
                onSelect: (id) => {
                    slot.faction = id;
                    if (index === 0) this.applyCurrentSkin();
                    this.notifyChange();
                }
            });

            const teamCell = dropdown({
                label: `Slot ${index + 1} team`,
                options: TEAM_OPTIONS,
                selected: slot.team,
                disabled: isOpen,
                onSelect: (id) => {
                    slot.team = id;
                    this.notifyChange();
                }
            });

            const row = el(
                "tr",
                { class: isOpen ? "is-open" : "", "data-slot": String(index) },
                el("td", {}, colorBtn),
                el("td", {}, playerCell),
                el("td", {}, factionCell),
                el("td", {}, teamCell)
            );
            this.playerRowsBody.appendChild(row);
        });
    }

    applyCurrentSkin() {
        const humanFaction = this.setup.slots[0]?.faction;
        if (humanFaction && humanFaction !== RANDOM_FACTION_ID && FACTION_SKINS[humanFaction]) {
            this.lastConcreteFaction = humanFaction;
        }
        applyTheme({ faction: this.lastConcreteFaction }, this.doc.documentElement);
    }

    refreshValidation() {
        const check = validateSkirmishSetup(this.setup);
        this.startBtn.disabled = !check.canStart;
        this.errorEl.textContent = check.canStart ? "" : check.reason;
    }

    refreshDynamic() {
        const activeCount = getActiveSlots(this.setup).length;
        const mapEntry = getMapPoolEntry(this.setup.mapId);
        const isHandmade = mapEntry.kind === "handmade";
        if (this.seedInput) this.seedInput.disabled = isHandmade;
        if (this.rerollBtn) this.rerollBtn.disabled = isHandmade;

        const sizeText = isHandmade
            ? `${mapEntry.width}x${mapEntry.height}`
            : (Array.isArray(this.mapSizes) && this.mapSizes.length > 0
                ? (() => {
                    const s = getMapSizeForPlayers(Math.max(2, activeCount), this.mapSizes);
                    return `${s.width}x${s.height}`;
                })()
                : "");
        const biomeLabel = isHandmade
            ? (BIOME_LABELS[mapEntry.biome] || mapEntry.biome)
            : (BIOME_LABELS[this.setup.biome] || this.setup.biome);
        this.subtitleEl.textContent = this.setup.christmas
            ? "Aussie Xmas  |  3-minute present rush"
            : `${mapEntry.name}  |  ${activeCount} / ${mapEntry.maxPlayers} players  |  ${biomeLabel}${sizeText ? `  |  ${sizeText}` : ""}`;
        drawSkirmishPreview(this.previewCanvas, this.setup, this.mapSizes);
        this.refreshValidation();
    }

    notifyChange() {
        this.refreshDynamic();
        this.onChange(this.setup);
    }

    show() {
        if (!this.root) return;
        this.root.hidden = false;
        this.doc.defaultView?.addEventListener("keydown", this.handleKeyDown);
        // DS21: focus starts on the main button when enabled.
        if (this.startBtn && !this.startBtn.disabled) {
            this.startBtn.focus();
        }
    }

    hide() {
        if (!this.root) return;
        this.root.hidden = true;
        this.doc.defaultView?.removeEventListener("keydown", this.handleKeyDown);
    }

    resize() {
        if (this.previewCanvas) {
            drawSkirmishPreview(this.previewCanvas, this.setup, this.mapSizes);
        }
    }

    destroy() {
        this.doc.defaultView?.removeEventListener("keydown", this.handleKeyDown);
        if (this.root && this.root.parentNode) {
            this.root.parentNode.removeChild(this.root);
        }
        this.root = null;
        this.previewCanvas = null;
        this.subtitleEl = null;
        this.errorEl = null;
        this.startBtn = null;
        this.playerRowsBody = null;
        this.seedInput = null;
    }
}

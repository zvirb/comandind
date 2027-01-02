/**
 * Skirmish setup screen (UI08, UI32, DS19, DS21, DS22, DS23).
 *
 * Uses DS08 controls from `src/ui/kit/controls.js` and DS03 theme tokens from
 * `src/theme/index.js`. No CSS file import so Jest jsdom can import directly;
 * layout styles are injected once into `document.head`.
 */

import { SPEED_PRESETS, formatSpeedLabel } from "../core/gameSpeed.js";
import {
    BIOME_LABELS,
    DEFAULT_WATER_MODE,
    MAP_LAYOUTS,
    MAP_LAYOUT_LABELS,
    SKIRMISH_BIOMES,
    WATER_MODES,
    WATER_MODE_LABELS,
    getMapSizeForPlayers,
    normalizeMapLayout,
    normalizeSeed,
    normalizeWaterMode,
    randomSeed
} from "../mapgen/index.js";
import { getHandmadePreviewDeposits, getMapPickerOptions, getMapPoolEntry } from "../map/mapPool.js";
import {
    BIOME_COLORS,
    FACTION_SKINS,
    WORLD_COLORS,
    applyTheme,
    getTeamColors,
    installTheme
} from "../theme/index.js";
import { getDeviceLayout } from "../core/deviceProfile.js";
import {
    PHONE_RECOMMENDED_MAX_MAP_TILES,
    PHONE_RECOMMENDED_MAX_SIDES,
    checkPhoneMatchSizeWarning
} from "../rendering/phoneBudget.js";
import { MODEL_SERVICES } from "../ai/commander/modelServices.js";
import { keepHabits, loadHabits } from "../ai/rivals/habits.js";
import { formatTaskCopy } from "./matchTask.js";
import { RIVAL_COPY, knownLine } from "./rivalWords.js";
import { effectiveShapeCues, loadSettings } from "./settingsStore.js";
import { confirmDialog, openDialog } from "./kit/dialog.js";
import { button, dropdown, el, panel, tabs, toggle } from "./kit/controls.js";
import { sceneBackdrop } from "./kit/sceneBackdrop.js";
import {
    ACROSS_WATER_KIND_OPTIONS,
    AI_SLOT_TYPES,
    DEFAULT_TIME_OF_DAY,
    FALLBACK_ACROSS_WATER_MAP_SIZES,
    RANDOM_FACTION_ID,
    SET_END_OPTIONS,
    SKIRMISH_MODES,
    SKIRMISH_PRESETS,
    STARTING_MATERIALS_OPTIONS,
    TEAM_OPTIONS,
    TIME_OF_DAY_OPTIONS,
    WIN_CONDITIONS,
    applySkirmishPreset,
    assignStartPosition,
    clampStartPositions,
    computePreviewSize,
    createDefaultSkirmishSetup,
    cyclePlayerColor,
    detectSkirmishPreset,
    getActiveSlots,
    getEffectiveMapSizes,
    getFactionCard,
    getFactionOptions,
    getPreviewMapDimensions,
    getPreviewStartPoints,
    getSkirmishModeEntry,
    getWinWayOptions,
    normalizeAcrossWaterKind,
    normalizeSkirmishMode,
    validateSkirmishSetup
} from "./skirmishSetupModel.js";
import { keepPlace, placeOf, restorePlace, savePlace } from "./kit/keepPlace.js";

const STYLE_ID = "skirmish-setup-styles";
const PREVIEW_MAX_W = 260;
const PREVIEW_MAX_H = 200;
/** Pixels of the small map for each pixel of the page. */
const PREVIEW_SHARPNESS = 2;
const START_HIT_RADIUS_PX = 14 * PREVIEW_SHARPNESS;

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
.skirmish-left {
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    overflow: hidden;
}
.skirmish-players-wrap {
    flex: 1 1 auto;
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
.skirmish-table tr.is-selected-slot td {
    background: color-mix(in srgb, var(--hud-accent) 12%, transparent);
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
.skirmish-overlay .ui-dropdown__list.skirmish-drop-up {
    top: auto;
    bottom: calc(100% + 2px);
}
.skirmish-low {
    flex: 0 0 auto;
    display: flex;
    align-items: stretch;
    gap: var(--space-3);
}
.skirmish-faction-card {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: var(--space-2) var(--space-3);
    background: var(--hud-surface-sunken);
    border: var(--border-hairline) solid var(--hud-border);
    border-left: 3px solid var(--hud-accent);
    border-radius: var(--radius-sm);
    font-size: 0.75rem;
    line-height: 1.3;
}
.skirmish-faction-card__title {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
    font: 600 0.875rem/1.1 var(--font-display);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--hud-ink-primary);
}
.skirmish-faction-card__idea {
    color: var(--hud-ink-primary);
}
.skirmish-faction-card__points {
    margin: 0;
    list-style-position: inside;
    color: var(--hud-ink-secondary);
}
.skirmish-faction-card__lacks {
    color: var(--status-power-warn);
    font-weight: 500;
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
    gap: 0.25rem;
    padding-right: 0.25rem;
}
.skirmish-preview-wrap {
    flex: 0 0 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
}
.skirmish-preview {
    width: auto;
    max-width: 100%;
    height: auto;
    max-height: 200px;
    display: block;
    cursor: pointer;
    border: var(--border-hairline) solid var(--hud-border);
    border-radius: var(--radius-sm);
    background: var(--hud-surface-sunken);
}
.skirmish-preview.is-old { opacity: 0.35; cursor: progress; }
.skirmish-preview-frame { position: relative; display: flex; max-width: 100%; }
.skirmish-preview-note {
    position: absolute;
    inset: auto 0 0 0;
    padding: 0.125rem 0.25rem;
    font-size: 0.6875rem;
    text-align: center;
    color: var(--hud-ink-primary);
    background: var(--hud-surface-sunken);
}
.skirmish-preview-note[hidden] { display: none; }
@media (max-height: 850px) {
    .skirmish-preview { max-height: 176px; }
}
/* A phone on its side: the players, the map and the faction scroll together */
@media (max-height: 600px) {
    .skirmish-left { display: block; overflow-y: auto; }
    .skirmish-players-wrap { overflow: visible; }
    .skirmish-low { flex-direction: row-reverse; }
    .skirmish-preview { max-height: 128px; }
}
.skirmish-start-hint {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.375rem;
    font-size: 0.6875rem;
    color: var(--hud-ink-secondary);
}
.skirmish-start-hint .ui-button {
    min-height: 1.375rem;
    padding: 0 0.375rem;
    font-size: 0.6875rem;
}
.skirmish-start-hint .ui-button[hidden] {
    display: none;
}
.skirmish-fields {
    display: grid;
    grid-template-columns: 5.25rem minmax(0, 1fr);
    align-items: center;
    gap: 0.1875rem var(--space-2);
}
.skirmish-fields label,
.skirmish-field-label {
    color: var(--hud-ink-secondary);
    font-size: 0.8125rem;
}
.skirmish-mode-summary {
    grid-column: 1 / -1;
    margin: -0.0625rem 0 0.0625rem;
    font-size: 0.7rem;
    line-height: 1.25;
    color: var(--hud-ink-secondary);
}
.skirmish-fields [hidden] {
    display: none !important;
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
    gap: 0.25rem 0.625rem;
    padding-top: 0.125rem;
    font-size: 0.75rem;
    white-space: nowrap;
}
.skirmish-rivals {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);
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
.skirmish-phone-warning {
    margin: 0;
    color: var(--status-power-warn);
    font-size: 0.8125rem;
    line-height: 1.3;
}
.skirmish-more-sides-row td {
    padding-top: var(--space-2);
    text-align: center;
}
.skirmish-footer .ui-button--primary {
    min-width: 9rem;
}
.skirmish-phone-bar {
    display: none;
}
html[data-layout="phone"] .skirmish-overlay {
    padding:
        max(6px, var(--safe-top, 0px))
        max(8px, var(--safe-right, 0px))
        max(6px, var(--safe-bottom, 0px))
        max(8px, var(--safe-left, 0px));
}
html[data-layout="phone"] .skirmish-panel {
    width: 100%;
    height: 100%;
    max-height: 100%;
    padding: 8px 10px;
    gap: 6px;
    overflow: hidden;
}
html[data-layout="phone"] .skirmish-header {
    padding-bottom: 4px;
    flex-wrap: wrap;
    gap: 4px 8px;
}
html[data-layout="phone"] .skirmish-header h2 {
    font-size: 1.125rem;
}
html[data-layout="phone"] .skirmish-subtitle {
    font-size: 13px;
}
html[data-layout="phone"] .skirmish-phone-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    flex: 0 0 auto;
}
html[data-layout="phone"] .skirmish-preset-wrap {
    flex: 1 1 11rem;
    min-width: 0;
}
html[data-layout="phone"] .skirmish-preset-wrap .ui-dropdown {
    width: 100%;
    min-width: 0;
}
html[data-layout="phone"] .skirmish-phone-tabs {
    flex: 2 1 15rem;
    min-width: 0;
}
html[data-layout="phone"] .skirmish-body {
    display: flex !important;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto !important;
    overflow-x: hidden;
    touch-action: pan-y;
    gap: 8px;
}
html[data-layout="phone"] .skirmish-left,
html[data-layout="phone"] .skirmish-players-wrap,
html[data-layout="phone"] .skirmish-rules {
    overflow: visible !important;
    max-height: none !important;
    min-height: 0;
    flex: 0 0 auto;
    padding-right: 0;
}
html[data-layout="phone"] .skirmish-low {
    display: flex;
    flex-direction: column;
    gap: 8px;
}
html[data-layout="phone"] .skirmish-overlay[data-phone-page="players"] .skirmish-rules,
html[data-layout="phone"] .skirmish-overlay[data-phone-page="players"] [data-setup-section="map"],
html[data-layout="phone"] .skirmish-overlay[data-phone-page="map"] [data-setup-section="players"],
html[data-layout="phone"] .skirmish-overlay[data-phone-page="map"] [data-setup-section="rules"],
html[data-layout="phone"] .skirmish-overlay[data-phone-page="rules"] .skirmish-left,
html[data-layout="phone"] .skirmish-overlay[data-phone-page="rules"] [data-setup-section="map"] {
    display: none !important;
}
html[data-layout="phone"] .skirmish-table thead {
    display: none;
}
html[data-layout="phone"] .skirmish-table tbody {
    display: flex;
    flex-direction: column;
    gap: 8px;
}
html[data-layout="phone"] .skirmish-table tr:not(.skirmish-more-sides-row) {
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr) 88px;
    gap: 6px;
    padding: 8px;
    border: 1px solid var(--hud-border);
    border-radius: var(--radius-sm);
    background: var(--hud-surface-sunken);
    align-items: center;
}
html[data-layout="phone"] .skirmish-table td {
    display: block;
    padding: 0;
    border: 0;
    min-width: 0;
}
html[data-layout="phone"] .skirmish-table tr:not(.skirmish-more-sides-row) td:nth-child(1) {
    grid-column: 1;
    grid-row: 1;
}
html[data-layout="phone"] .skirmish-table tr:not(.skirmish-more-sides-row) td:nth-child(2) {
    grid-column: 2;
    grid-row: 1;
}
html[data-layout="phone"] .skirmish-table tr:not(.skirmish-more-sides-row) td:nth-child(4) {
    grid-column: 3;
    grid-row: 1;
}
html[data-layout="phone"] .skirmish-table tr:not(.skirmish-more-sides-row) td:nth-child(3) {
    grid-column: 1 / -1;
    grid-row: 2;
}
html[data-layout="phone"] .skirmish-color-btn {
    width: 48px;
    height: 48px;
    min-width: 48px;
    min-height: 48px;
    font-size: 13px;
}
html[data-layout="phone"] .skirmish-you-label {
    min-height: 48px;
    font-size: 14px;
}
html[data-layout="phone"] .skirmish-table .ui-dropdown,
html[data-layout="phone"] .skirmish-fields .ui-dropdown {
    min-width: 0 !important;
    width: 100%;
}
html[data-layout="phone"] .skirmish-faction-card {
    grid-template-columns: 1fr;
    font-size: 13px;
}
html[data-layout="phone"] .skirmish-preview {
    max-height: 160px;
}
@media (max-height: 440px) {
    html[data-layout="phone"] .skirmish-preview {
        max-height: 84px;
    }
}
html[data-layout="phone"] .skirmish-start-hint {
    flex-wrap: wrap;
    font-size: 13px;
}
html[data-layout="phone"] .skirmish-fields {
    grid-template-columns: 6rem minmax(0, 1fr);
    gap: 6px 8px;
}
@media (max-width: 380px) {
    html[data-layout="phone"] .skirmish-fields {
        grid-template-columns: 1fr;
    }
}
html[data-layout="phone"] .skirmish-fields label,
html[data-layout="phone"] .skirmish-field-label,
html[data-layout="phone"] .skirmish-mode-summary,
html[data-layout="phone"] .skirmish-phone-warning,
html[data-layout="phone"] .skirmish-error {
    font-size: 13px;
}
html[data-layout="phone"] .skirmish-toggles {
    flex-direction: column;
    align-items: flex-start;
    white-space: normal;
    gap: 6px;
    font-size: 13px;
}
html[data-layout="phone"] .skirmish-footer {
    flex: 0 0 auto;
    gap: 8px;
}
html[data-layout="phone"] .skirmish-footer .ui-button--primary {
    min-width: 7.5rem;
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

/** The picture of a generated map as something a canvas can draw; made once for each picture. */
const images = new WeakMap();
function imageOf(picture, canvas) {
    if (!images.has(picture)) {
        const image = canvas.ownerDocument.createElement("canvas");
        Object.assign(image, { width: picture.width, height: picture.height });
        image.getContext("2d").putImageData(new ImageData(picture.rgba, picture.width, picture.height), 0, 0);
        images.set(picture, image);
    }
    return images.get(picture);
}

/** A town: a small house. */
function drawTown(ctx, x, y) {
    ctx.beginPath();
    ctx.moveTo(x - 4, y);
    ctx.lineTo(x, y - 4);
    ctx.lineTo(x + 4, y);
    ctx.lineTo(x + 3, y);
    ctx.lineTo(x + 3, y + 3.5);
    ctx.lineTo(x - 3, y + 3.5);
    ctx.lineTo(x - 3, y);
    ctx.closePath();
    ctx.fillStyle = "#f2efe6";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#0B0D10";
    ctx.stroke();
}

/**
 * Draw the small map: a sketch of a hand-made pool map, or the `picture` of a random map
 * (see `paintMapPicture`), with clickable numbered start positions.
 */
export function drawSkirmishPreview(
    canvas,
    setup,
    mapSizes,
    selectedSlotIndex = 0,
    acrossTheWaterMapSizes = FALLBACK_ACROSS_WATER_MAP_SIZES,
    picture = null
) {
    const dims = setup?.previewMapSize || getPreviewMapDimensions(setup, mapSizes, acrossTheWaterMapSizes);
    const { width: pw, height: ph } = computePreviewSize(dims.width, dims.height, PREVIEW_MAX_W, PREVIEW_MAX_H);
    canvas.width = pw * PREVIEW_SHARPNESS;
    canvas.height = ph * PREVIEW_SHARPNESS;
    canvas.style.aspectRatio = `${pw} / ${ph}`;
    const ctx = getSafeContext(canvas);
    if (!ctx) return { width: pw, height: ph };
    ctx.setTransform?.(PREVIEW_SHARPNESS, 0, 0, PREVIEW_SHARPNESS, 0, 0);

    const isAcrossWater = normalizeSkirmishMode(setup?.skirmishMode) === "across-the-water";
    const mapEntry = getMapPoolEntry(setup.mapId);
    const isHandmade = !isAcrossWater && mapEntry.kind === "handmade";
    const activeBiome = isHandmade ? mapEntry.biome : setup.biome;
    const biomePalette = BIOME_COLORS[activeBiome] || BIOME_COLORS.temperate;
    ctx.fillStyle = setup.christmas ? "#344c3c" : biomePalette.ground;
    ctx.fillRect(0, 0, pw, ph);

    const active = getActiveSlots(setup);
    if (isHandmade && mapEntry.preview) {
        const { water, cliffs, roads, crystals } = mapEntry.preview;
        ctx.fillStyle = biomePalette.water;
        for (const lake of water) {
            ctx.beginPath();
            ctx.ellipse(lake.x * pw, lake.y * ph, lake.rx * pw, lake.ry * ph, 0, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.fillStyle = biomePalette.road;
        ctx.lineWidth = 4;
        ctx.strokeStyle = biomePalette.road;
        for (const road of roads) {
            ctx.beginPath();
            ctx.moveTo(road.x0 * pw, road.y0 * ph);
            ctx.lineTo(road.x1 * pw, road.y1 * ph);
            ctx.stroke();
        }
        ctx.fillStyle = biomePalette.cliff;
        for (const cliff of cliffs) {
            ctx.fillRect(
                cliff.x0 * pw,
                cliff.y0 * ph,
                (cliff.x1 - cliff.x0) * pw,
                (cliff.y1 - cliff.y0) * ph
            );
        }
        for (const crystal of crystals) {
            ctx.fillStyle = crystal.rich ? WORLD_COLORS["resource-rich"] : WORLD_COLORS["resource-standard"];
            ctx.beginPath();
            ctx.arc(crystal.x * pw, crystal.y * ph, Math.max(3, crystal.r * Math.min(pw, ph) * 0.72), 0, Math.PI * 2);
            ctx.fill();
        }
        // Show exact Catan board quarry, seep, and herd markers from the map builder
        const DEPOSIT_COLORS = {
            steel: "#6e9bb8",
            concrete: "#94a3b8",
            copper: "#f97316",
            diesel: "#d97706",
            food: "#eab308"
        };
        for (const dep of getHandmadePreviewDeposits(mapEntry.id)) {
            const px = Math.max(3, Math.min(pw - 3, dep.x * pw));
            const py = Math.max(3, Math.min(ph - 3, dep.y * ph));
            ctx.fillStyle = DEPOSIT_COLORS[dep.resourceType] || "#94a3b8";
            ctx.strokeStyle = "#0B0D10";
            ctx.lineWidth = 1;
            if (dep.resourceType === "diesel" || dep.resourceType === "food") {
                ctx.beginPath();
                ctx.arc(px, py, 2.2, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            } else {
                ctx.beginPath();
                ctx.rect(px - 2.5, py - 2.5, 5, 5);
                ctx.fill();
                ctx.stroke();
            }
        }
    } else if (picture) {
        ctx.drawImage(imageOf(picture, canvas), 0, 0, pw, ph);
        for (const town of picture.towns) drawTown(ctx, (town.x / picture.mapWidth) * pw, (town.y / picture.mapHeight) * ph);
    }

    const startPoints = getPreviewStartPoints(setup, pw, ph, isHandmade ? null : picture);
    const ownerByStart = new Map();
    for (const slot of active) {
        if (Number.isInteger(slot.startIndex)) ownerByStart.set(slot.startIndex, slot);
    }

    for (const pt of startPoints) {
        const owner = ownerByStart.get(pt.startIndex);
        if (owner) {
            const palette = getTeamColors();
            const teamColor = palette[owner.colorIndex % palette.length];
            ctx.fillStyle = teamColor.base;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.lineWidth = owner.index === selectedSlotIndex ? 2.5 : 1.5;
            ctx.strokeStyle = owner.index === selectedSlotIndex ? "#ffffff" : "#0B0D10";
            ctx.stroke();
            ctx.fillStyle = "#0B0D10";
            ctx.font = "700 10px monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(String(owner.index + 1), pt.x, pt.y + 0.5);
        } else {
            ctx.fillStyle = "rgba(11, 13, 16, 0.7)";
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.setLineDash([2, 2]);
            ctx.strokeStyle = "rgba(242, 239, 230, 0.8)";
            ctx.lineWidth = 1.25;
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = "#f2efe6";
            ctx.font = "600 9px monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(String(pt.startIndex + 1), pt.x, pt.y + 0.5);
        }
    }

    return { width: pw, height: ph };
}

/**
 * Full-screen DOM Skirmish Setup screen matching the ScreenScene contract
 * (`show`, `hide`, `resize`, `destroy`).
 */
export class SkirmishSetupScreen {
    constructor(setup, {
        factions,
        mapSizes = [],
        acrossTheWaterMapSizes = FALLBACK_ACROSS_WATER_MAP_SIZES,
        drawMap = null,
        onChange = () => {},
        onStart = () => {},
        onBack = () => {},
        doc = document
    } = {}) {
        this.doc = doc;
        this.setup = setup || createDefaultSkirmishSetup();
        this.factions = factions;
        this.mapSizes = mapSizes;
        this.acrossTheWaterMapSizes = acrossTheWaterMapSizes;
        this.drawMap = drawMap;
        this.picture = null; // of the random map, see renderMap
        this.pictureState = null; // null when it is right, or "drawing" or "failed"
        this.onChange = onChange;
        this.onStart = onStart;
        this.onBack = onBack;

        this.root = null;
        this.previewCanvas = null;
        this.startHintEl = null;
        this.clearStartBtn = null;
        this.factionCardEl = null;
        this.subtitleEl = null;
        this.errorEl = null;
        this.phoneWarningEl = null;
        this.phoneAllSidesUnlocked = (this.setup.slots || []).some(
            (slot, idx) => idx >= PHONE_RECOMMENDED_MAX_SIDES && slot.type !== "open"
        );
        this.phoneSidesDialog = null;
        this.phoneStartDialog = null;
        this.startBtn = null;
        this.playerRowsBody = null;
        this.seedInput = null;
        this.rerollBtn = null;
        this.modeSummaryEl = null;
        this.mapLabelEl = null;
        this.mapWrap = null;
        this.seaMapLabelEl = null;
        this.seaMapWrap = null;
        this.biomeWrap = null;
        this.waterLabelEl = null;
        this.waterWrap = null;
        this.layoutLabelEl = null;
        this.layoutWrap = null;
        const lastSlot = this.setup.slots[placeOf("skirmish")?.slot];
        this.selectedSlotIndex = lastSlot && lastSlot.type !== "open" ? lastSlot.index : 0;
        const savedPage = placeOf("skirmish")?.page;
        this.phonePage = ["players", "map", "rules"].includes(savedPage) ? savedPage : "players";
        this.presetWrap = null;
        this.phoneTabs = null;
        this.lastConcreteFaction = "factionA";

        this.handleKeyDown = (event) => {
            if (event.key === "Escape" && !event.defaultPrevented) {
                event.preventDefault();
                this.onBack();
            }
        };

        this.handleDropdownFlip = () => {
            this.adjustOpenDropdowns();
        };

        installTheme(this.doc);
        injectStyles(this.doc);
        this.build();
        this.applyCurrentSkin();
        this.refreshDynamic();
    }

    build() {
        this.backdrop = sceneBackdrop("valley", this.doc);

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
        const playersWrap = el("div", { class: "skirmish-players-wrap", "data-setup-section": "players" }, playersTable);
        this.factionCardEl = el("aside", { class: "skirmish-faction-card", "data-setup-section": "players", "aria-label": "Faction doctrine" });

        this.previewCanvas = el("canvas", {
            class: "skirmish-preview",
            "aria-label": "Map preview",
            title: "Click a numbered start position for the selected player",
            onclick: (event) => this.handlePreviewClick(event)
        });
        this.previewNote = el("span", { class: "skirmish-preview-note", role: "status" });
        this.startHintEl = el("span", {});
        this.clearStartBtn = button({
            label: "Random",
            onClick: () => {
                assignStartPosition(this.setup, this.selectedSlotIndex, null);
                this.notifyChange();
            }
        });
        const previewWrap = el(
            "div",
            { class: "skirmish-preview-wrap", "data-setup-section": "map" },
            el("div", { class: "skirmish-preview-frame" }, this.previewCanvas, this.previewNote),
            el("div", { class: "skirmish-start-hint" }, this.startHintEl, this.clearStartBtn)
        );
        const leftCol = el("div", { class: "skirmish-left" }, playersWrap, el("div", { class: "skirmish-low" }, this.factionCardEl, previewWrap));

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

        this.modeSummaryEl = el("p", { class: "skirmish-mode-summary" });
        this.mapLabelEl = el("span", { class: "skirmish-field-label" }, "Map");
        this.mapWrap = el(
            "div",
            {},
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
                    const totalStarts = mapEntry.kind === "handmade" && Array.isArray(mapEntry.startingPositions)
                        ? mapEntry.startingPositions.length
                        : Math.max(2, getActiveSlots(this.setup).length);
                    clampStartPositions(this.setup, totalStarts);
                    this.renderBiomeDropdown();
                    this.renderWaterDropdown();
                    this.renderLayoutDropdown();
                    this.notifyChange();
                }
            })
        );
        this.seaMapLabelEl = el("span", { class: "skirmish-field-label" }, "Sea map");
        this.seaMapWrap = el(
            "div",
            {},
            dropdown({
                label: "Sea map",
                options: ACROSS_WATER_KIND_OPTIONS.map((opt) => ({ id: opt.id, label: opt.label })),
                selected: normalizeAcrossWaterKind(this.setup.acrossWaterKind),
                onSelect: (id) => {
                    this.setup.acrossWaterKind = normalizeAcrossWaterKind(id);
                    this.notifyChange();
                }
            })
        );
        this.waterLabelEl = el("span", { class: "skirmish-field-label" }, "Water");

        this.biomeWrap = el("div", {});
        const renderBiomeDropdown = () => {
            const isAcrossWater = normalizeSkirmishMode(this.setup.skirmishMode) === "across-the-water";
            const mapEntry = getMapPoolEntry(this.setup.mapId);
            const isHandmade = !isAcrossWater && mapEntry.kind === "handmade";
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

        this.waterWrap = el("div", {});
        const renderWaterDropdown = () => {
            const isAcrossWater = normalizeSkirmishMode(this.setup.skirmishMode) === "across-the-water";
            const mapEntry = getMapPoolEntry(this.setup.mapId);
            const isHandmade = !isAcrossWater && mapEntry.kind === "handmade";
            this.waterWrap.replaceChildren(dropdown({
                label: "Water",
                options: WATER_MODES.map((id) => ({ id, label: WATER_MODE_LABELS[id] })),
                selected: isHandmade ? DEFAULT_WATER_MODE : normalizeWaterMode(this.setup.waterMode),
                disabled: isHandmade || isAcrossWater,
                onSelect: (id) => {
                    this.setup.waterMode = normalizeWaterMode(id);
                    this.renderLayoutDropdown();
                    this.notifyChange();
                }
            }));
        };
        this.renderWaterDropdown = renderWaterDropdown;

        this.layoutLabelEl = el("span", { class: "skirmish-field-label" }, "Layout");
        this.layoutWrap = el("div", {});
        this.renderLayoutDropdown = () => {
            // Sea maps and hand-made maps lay out their own land
            const isRandomLand = normalizeSkirmishMode(this.setup.skirmishMode) !== "across-the-water"
                && getMapPoolEntry(this.setup.mapId).kind !== "handmade"
                && normalizeWaterMode(this.setup.waterMode) === DEFAULT_WATER_MODE;
            this.layoutWrap.replaceChildren(dropdown({
                label: "Layout",
                options: MAP_LAYOUTS.map((id) => ({ id, label: MAP_LAYOUT_LABELS[id] })),
                selected: normalizeMapLayout(this.setup.mapLayout),
                disabled: !isRandomLand,
                onSelect: (id) => {
                    this.setup.mapLayout = normalizeMapLayout(id);
                    this.notifyChange();
                }
            }));
        };

        this.sizeLabel = el("span", { class: "skirmish-field-label" }, "Map size");
        this.sizeWrap = el("div", {});
        const mapFields = el(
            "div",
            { class: "skirmish-fields", "data-setup-section": "map" },
            el("span", { class: "skirmish-field-label" }, "Mode"),
            dropdown({
                label: "Mode",
                options: SKIRMISH_MODES.map((mode) => ({ id: mode.id, label: mode.label })),
                selected: normalizeSkirmishMode(this.setup.skirmishMode),
                onSelect: (id) => {
                    this.setup.skirmishMode = normalizeSkirmishMode(id);
                    this.setup.mapTiles = null;
                    if (this.setup.skirmishMode === "across-the-water") {
                        this.setup.acrossWaterKind = normalizeAcrossWaterKind(this.setup.acrossWaterKind);
                    }
                    this.renderBiomeDropdown();
                    this.renderWaterDropdown();
                    this.renderLayoutDropdown();
                    this.notifyChange();
                }
            }),
            this.modeSummaryEl,
            this.seaMapLabelEl,
            this.seaMapWrap,
            this.mapLabelEl,
            this.mapWrap,
            this.sizeLabel,
            this.sizeWrap,
            el("span", { class: "skirmish-field-label" }, "Biome"),
            this.biomeWrap,
            this.waterLabelEl,
            this.waterWrap,
            this.layoutLabelEl,
            this.layoutWrap,
            el("span", { class: "skirmish-field-label" }, "Seed"),
            el("div", { class: "skirmish-seed-row" }, this.seedInput, this.rerollBtn)
        );
        const ruleFields = el(
            "div",
            { class: "skirmish-fields", "data-setup-section": "rules" },
            el("span", { class: "skirmish-field-label" }, "Predators"),
            dropdown({
                label: "Predators",
                options: [{ id: "normal", label: "Normal" }, { id: "few", label: "Few" }, { id: "off", label: "Off" }],
                selected: this.setup.predators || "normal",
                onSelect: (id) => {
                    this.setup.predators = id;
                    this.notifyChange();
                }
            }),
            el("span", { class: "skirmish-field-label" }, "Materials"),
            dropdown({
                label: "Starting materials",
                options: STARTING_MATERIALS_OPTIONS.map((m) => ({ id: m.id, label: m.label })),
                selected: this.setup.startingMaterials || "normal",
                onSelect: (id) => {
                    this.setup.startingMaterials = id;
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
            el("span", { class: "skirmish-field-label" }, "Ends"),
            dropdown({
                label: "End of the match",
                options: SET_END_OPTIONS.map(({ id, label }) => ({ id, label })),
                selected: String(this.setup.setEndMinutes ?? 0),
                onSelect: (id) => {
                    this.setup.setEndMinutes = Number(id);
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

        this.winWaysWrap = el("div", { class: "skirmish-toggles", role: "group", "aria-label": "More ways to win", "data-setup-section": "rules" });
        this.winWaysNote = el("p", { class: "skirmish-mode-summary", "data-setup-section": "rules" });
        const toggles = el(
            "div",
            { class: "skirmish-toggles", "data-setup-section": "rules" },
            toggle({
                label: "Superweapons",
                on: Boolean(this.setup.superweapons),
                onChange: (on) => {
                    this.setup.superweapons = on;
                    this.notifyChange();
                }
            }),
            toggle({
                label: "Weather",
                on: this.setup.weather !== false,
                onChange: (on) => {
                    this.setup.weather = on;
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
            }),
            toggle({
                label: RIVAL_COPY.setup.learns,
                on: this.setup.learns !== false,
                onChange: (on) => {
                    this.setup.learns = on;
                    this.showRivals();
                    this.notifyChange();
                }
            }),
            toggle({
                label: RIVAL_COPY.setup.model,
                on: Boolean(this.setup.modelOpponent),
                onChange: (on) => {
                    this.setup.modelOpponent = on;
                    this.showRivals();
                    this.notifyChange();
                }
            })
        );
        this.rivalNotes = el("div", { class: "skirmish-rivals", "data-setup-section": "rules", role: "status" });
        this.showRivals();

        // Room in `.skirmish-fields` / `.skirmish-toggles` for NV08 (sea), GM17 (win modes) and EX01 (era).
        const rulesCol = el("aside", { class: "skirmish-rules" }, mapFields, ruleFields, this.winWaysWrap, this.winWaysNote, toggles, this.rivalNotes);
        const body = el("div", { class: "skirmish-body" }, leftCol, rulesCol);

        this.presetWrap = el("div", { class: "skirmish-preset-wrap" });
        this.phoneTabs = tabs({
            label: "Setup pages",
            items: [
                { id: "players", label: "Players" },
                { id: "map", label: "Map" },
                { id: "rules", label: "Rules" }
            ],
            selected: this.phonePage,
            onSelect: (id) => this.setPhonePage(id)
        });
        this.phoneTabs.classList.add("skirmish-phone-tabs");
        const phoneBar = el("div", { class: "skirmish-phone-bar" }, this.presetWrap, this.phoneTabs);

        const backBtn = button({
            label: "Back",
            onClick: () => this.onBack()
        });
        this.errorEl = el("p", {
            class: "skirmish-error",
            role: "status",
            "aria-live": "polite"
        });
        this.phoneWarningEl = el("p", {
            class: "skirmish-phone-warning",
            role: "status",
            "aria-live": "polite",
            hidden: true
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
                const warning = this.getPhoneSizeWarning();
                if (warning.warn) {
                    if (this.phoneStartDialog) return;
                    this.phoneStartDialog = confirmDialog({
                        id: "skirmish-phone-start-warning",
                        title: "Large match on a phone",
                        message: warning.message,
                        confirmLabel: "Start anyway",
                        cancelLabel: "Go back",
                        doc: this.doc,
                        onConfirm: () => {
                            this.phoneStartDialog = null;
                            this.onStart(this.setup);
                        },
                        onCancel: () => {
                            this.phoneStartDialog = null;
                        }
                    });
                    return;
                }
                this.onStart(this.setup);
            }
        });
        const statusWrap = el("div", { style: "flex:1 1 auto;text-align:center;" }, this.errorEl, this.phoneWarningEl);
        const footer = el("footer", { class: "skirmish-footer" }, backBtn, statusWrap, this.startBtn);

        this.card = panel(null, header, phoneBar, body, footer);
        this.card.classList.add("skirmish-panel");

        this.root = el(
            "div",
            {
                id: "skirmish-setup-screen",
                class: "ui skirmish-overlay",
                role: "dialog",
                "aria-modal": "true",
                "aria-label": "Skirmish setup",
                "data-phone-page": this.phonePage,
                hidden: true,
                onclick: this.handleDropdownFlip,
                onkeyup: this.handleDropdownFlip
            },
            this.backdrop,
            this.card
        );

        this.renderBiomeDropdown();
        this.renderWaterDropdown();
        this.renderLayoutDropdown();
        this.renderPresetDropdown();
        this.renderPlayerRows();
        this.doc.body.appendChild(this.root);
    }

    adjustOpenDropdowns() {
        if (!this.root || this.isPhoneLayout()) return;
        const viewH = this.doc.defaultView?.innerHeight ?? 720;
        const margin = 6;
        const lists = this.root.querySelectorAll(".ui-dropdown__list:not([hidden])");
        for (const list of lists) {
            const trigger = list.previousElementSibling;
            if (!trigger?.getBoundingClientRect) continue;
            const rect = trigger.getBoundingClientRect();
            const scroller = list.closest(".skirmish-rules, .skirmish-players-wrap");
            const scrollerRect = scroller?.getBoundingClientRect ? scroller.getBoundingClientRect() : null;
            const boundTop = scrollerRect ? Math.max(0, scrollerRect.top) : 0;
            const boundBottom = scrollerRect ? Math.min(viewH, scrollerRect.bottom) : viewH;
            const spaceBelow = Math.max(0, boundBottom - rect.bottom - margin);
            const spaceAbove = Math.max(0, rect.top - boundTop - margin);
            const desired = Math.min(176, Math.max(list.scrollHeight || 0, 120));
            const openUp = desired > spaceBelow && spaceAbove > spaceBelow;
            list.classList.toggle("skirmish-drop-up", openUp);
            const avail = openUp ? spaceAbove : spaceBelow;
            if (avail > 0) list.style.maxHeight = `${Math.floor(Math.min(176, avail))}px`;
        }
    }

    /** What the opponents know about the player, a way to forget it, and which model leads one (LC10, LL06). */
    showRivals(said = null) {
        const copy = RIVAL_COPY.setup;
        const habits = loadHabits();
        const nodes = [];
        if (this.setup.learns !== false) {
            nodes.push(el("p", { class: "skirmish-mode-summary" }, said ?? knownLine(habits)));
            if (habits) nodes.push(button({
                label: copy.forget,
                onClick: () => {
                    keepHabits(null);
                    this.showRivals(copy.forgotten);
                }
            }));
        }
        if (this.setup.modelOpponent) {
            const { service, model } = loadSettings().advisor;
            const name = model || MODEL_SERVICES[service]?.defaultModel;
            nodes.push(el("p", { class: "skirmish-mode-summary" }, service === "off" || !name ? copy.modelOff : formatTaskCopy(copy.modelOn, { model: name })));
        }
        this.rivalNotes.replaceChildren(...nodes);
    }

    setPhonePage(page) {
        if (!["players", "map", "rules"].includes(page)) return;
        this.phonePage = page;
        if (this.root) this.root.dataset.phonePage = page;
        const body = this.root?.querySelector(".skirmish-body");
        if (body) body.scrollTop = 0;
        this.savePlace();
    }

    renderPresetDropdown() {
        if (!this.presetWrap) return;
        const current = detectSkirmishPreset(this.setup);
        const options = [
            ...SKIRMISH_PRESETS.map((p) => ({ id: p.id, label: p.label })),
            ...(current === "custom" ? [{ id: "custom", label: "Custom" }] : [])
        ];
        this.presetWrap.replaceChildren(dropdown({
            label: "Preset",
            options,
            selected: current,
            onSelect: (id) => {
                if (id === "custom") return;
                applySkirmishPreset(this.setup, id);
                this.selectedSlotIndex = 0;
                this.renderBiomeDropdown();
                this.renderWaterDropdown();
                this.renderLayoutDropdown();
                this.renderPlayerRows();
                this.notifyChange();
            }
        }));
    }

    handlePreviewClick(event) {
        if (!this.previewCanvas) return;
        const rect = this.previewCanvas.getBoundingClientRect();
        const scaleX = rect.width > 0 ? this.previewCanvas.width / rect.width : 1;
        const scaleY = rect.height > 0 ? this.previewCanvas.height / rect.height : 1;
        const x = (event.clientX - rect.left) * scaleX;
        const y = (event.clientY - rect.top) * scaleY;

        if (this.hasRandomMap() && this.pictureState) return; // the starts of the map before this one
        const points = getPreviewStartPoints(this.setup, this.previewCanvas.width, this.previewCanvas.height, this.hasRandomMap() ? this.picture : null);
        let best = null;
        let bestDist = this.isPhoneLayout() ? 24 * PREVIEW_SHARPNESS : START_HIT_RADIUS_PX;
        for (const pt of points) {
            const d = Math.hypot(pt.x - x, pt.y - y);
            if (d <= bestDist) {
                bestDist = d;
                best = pt;
            }
        }
        if (!best) return;
        const active = getActiveSlots(this.setup);
        if (!active.some((s) => s.index === this.selectedSlotIndex)) {
            this.selectedSlotIndex = active[0]?.index ?? 0;
        }
        assignStartPosition(this.setup, this.selectedSlotIndex, best.startIndex);
        this.notifyChange();
    }

    /** A random map is made beside the page; until it is there, the one before stays, paler. */
    askForMap() {
        if (!this.drawMap || !this.hasRandomMap()) return;
        const dims = getPreviewMapDimensions(this.setup, this.mapSizes, this.acrossTheWaterMapSizes);
        const { width, height } = computePreviewSize(dims.width, dims.height, PREVIEW_MAX_W, PREVIEW_MAX_H);
        const asked = this.drawMap(this.setup, { width: width * PREVIEW_SHARPNESS, height: height * PREVIEW_SHARPNESS }, ({ picture }) => {
            this.picture = picture;
            this.pictureState = picture ? null : "failed";
            this.renderMap();
        });
        if (asked) this.pictureState = "drawing";
    }

    hasRandomMap() {
        return !this.setup.christmas && (normalizeSkirmishMode(this.setup.skirmishMode) === "across-the-water"
            || getMapPoolEntry(this.setup.mapId).kind !== "handmade");
    }

    renderMap() {
        if (!this.previewCanvas) return;
        const isRandom = this.hasRandomMap();
        const state = isRandom ? this.pictureState : null;
        drawSkirmishPreview(this.previewCanvas, this.setup, this.mapSizes, this.selectedSlotIndex, this.acrossTheWaterMapSizes, isRandom ? this.picture : null);
        this.previewCanvas.classList.toggle("is-old", state === "drawing");
        this.previewNote.textContent = { drawing: "Drawing the map…", failed: "No picture of this map. The match makes it while it loads." }[state] ?? "";
        this.previewNote.hidden = !state;
    }

    selectSlot(slotIndex) {
        const slot = this.setup.slots[slotIndex];
        if (!slot || slot.type === "open") return;
        this.selectedSlotIndex = slotIndex;
        for (const row of this.playerRowsBody.querySelectorAll("tr")) {
            row.classList.toggle("is-selected-slot", Number(row.dataset.slot) === slotIndex);
        }
        this.renderFactionCard();
        this.refreshStartHint();
    }

    renderFactionCard() {
        if (!this.factionCardEl) return;
        const slot = this.setup.slots[this.selectedSlotIndex] || this.setup.slots[0];
        const card = getFactionCard(slot?.faction);
        const ownerLabel = slot?.index === 0 ? "You" : `Player ${(slot?.index ?? 0) + 1}`;
        this.factionCardEl.replaceChildren(
            el(
                "div",
                { class: "skirmish-faction-card__title" },
                el("span", {}, card.name),
                el("span", { class: "font-caption", style: "color:var(--hud-ink-secondary);text-transform:none" }, ownerLabel)
            ),
            el("p", { class: "skirmish-faction-card__idea" }, card.idea),
            el("ul", { class: "skirmish-faction-card__points" }, ...card.strengths.map((s) => el("li", {}, s))),
            el("p", { class: "skirmish-faction-card__lacks" }, `Lacks: ${card.lacks}`)
        );
    }

    refreshStartHint() {
        if (!this.startHintEl) return;
        const slot = this.setup.slots[this.selectedSlotIndex] || this.setup.slots[0];
        const label = slot?.index === 0 ? "You" : `P${(slot?.index ?? 0) + 1}`;
        const picked = Number.isInteger(slot?.startIndex) ? `#${slot.startIndex + 1}` : "Random";
        this.startHintEl.textContent = `Start (${label}): ${picked} — click map number`;
        if (this.clearStartBtn) {
            this.clearStartBtn.hidden = !Number.isInteger(slot?.startIndex);
        }
    }

    isPhoneLayout() {
        const win = this.doc?.defaultView || (typeof window !== "undefined" ? window : null);
        return getDeviceLayout(win) === "phone";
    }

    getPhoneSizeWarning() {
        const activeSides = getActiveSlots(this.setup).length;
        const dims = getPreviewMapDimensions(this.setup, this.mapSizes, this.acrossTheWaterMapSizes);
        return checkPhoneMatchSizeWarning({
            layout: this.isPhoneLayout() ? "phone" : "computer",
            activeSides,
            mapWidth: dims.width,
            mapHeight: dims.height
        });
    }

    renderPlayerRows() {
        keepPlace(this.root, () => this.drawPlayerRows());
    }

    drawPlayerRows() {
        this.playerRowsBody.replaceChildren();
        const factionOptions = getFactionOptions(this.factions);

        const palette = getTeamColors();
        const showShapes = effectiveShapeCues(loadSettings());
        const limitPhoneSides = this.isPhoneLayout() && !this.phoneAllSidesUnlocked && this.setup.slots.length > PHONE_RECOMMENDED_MAX_SIDES;
        const visibleSlots = limitPhoneSides
            ? this.setup.slots.slice(0, PHONE_RECOMMENDED_MAX_SIDES)
            : this.setup.slots;
        visibleSlots.forEach((slot, index) => {
            const isOpen = slot.type === "open";
            const teamColor = palette[slot.colorIndex % palette.length];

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
                showShapes ? el("span", { class: "skirmish-color-shape", "data-shape": teamColor.shape, "aria-hidden": "true" }) : null,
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
                        if (id === "open") {
                            slot.startIndex = null;
                            if (this.selectedSlotIndex === index) this.selectedSlotIndex = 0;
                        } else {
                            this.selectedSlotIndex = index;
                        }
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
                    this.selectedSlotIndex = index;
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
                    this.selectedSlotIndex = index;
                    this.notifyChange();
                }
            });

            const rowClasses = [
                isOpen ? "is-open" : "",
                !isOpen && index === this.selectedSlotIndex ? "is-selected-slot" : ""
            ].filter(Boolean).join(" ");

            const row = el(
                "tr",
                {
                    class: rowClasses,
                    "data-slot": String(index),
                    onclick: () => {
                        if (!isOpen) this.selectSlot(index);
                    }
                },
                el("td", {}, colorBtn),
                el("td", {}, playerCell),
                el("td", {}, factionCell),
                el("td", {}, teamCell)
            );
            this.playerRowsBody.appendChild(row);
        });
        if (limitPhoneSides) {
            const moreBtn = button({
                label: "More sides (5–8)…",
                onClick: () => {
                    if (this.phoneSidesDialog) return;
                    this.phoneSidesDialog = confirmDialog({
                        id: "skirmish-phone-sides-warning",
                        title: "More than 4 sides on a phone",
                        message: "More than 4 sides can use too much memory on a phone. Show slots 5 to 8?",
                        confirmLabel: "Show 8 sides",
                        cancelLabel: "Keep 4 sides",
                        doc: this.doc,
                        onConfirm: () => {
                            this.phoneSidesDialog = null;
                            this.phoneAllSidesUnlocked = true;
                            this.renderPlayerRows();
                            this.notifyChange();
                        },
                        onCancel: () => {
                            this.phoneSidesDialog = null;
                        }
                    });
                }
            });
            this.playerRowsBody.appendChild(
                el("tr", { class: "skirmish-more-sides-row" }, el("td", { colspan: "4" }, moreBtn))
            );
        }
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
        if (check.canStart) {
            this.startBtn.removeAttribute("aria-disabled");
            this.startBtn.removeAttribute("data-disabled-reason");
            this.startBtn.removeAttribute("title");
            this.errorEl.textContent = "";
        } else {
            this.startBtn.setAttribute("aria-disabled", "true");
            this.startBtn.setAttribute("data-disabled-reason", check.reason);
            this.startBtn.title = check.reason;
            this.errorEl.textContent = check.reason;
        }
    }

    refreshDynamic() {
        const activeCount = getActiveSlots(this.setup).length;
        const modeEntry = getSkirmishModeEntry(this.setup.skirmishMode);
        const isAcrossWater = modeEntry.id === "across-the-water";
        const kindEntry = ACROSS_WATER_KIND_OPTIONS.find(
            (opt) => opt.id === normalizeAcrossWaterKind(this.setup.acrossWaterKind)
        ) || ACROSS_WATER_KIND_OPTIONS[0];

        if (this.modeSummaryEl) this.modeSummaryEl.textContent = modeEntry.summary;
        if (this.seaMapLabelEl) this.seaMapLabelEl.hidden = !isAcrossWater;
        if (this.seaMapWrap) this.seaMapWrap.hidden = !isAcrossWater;
        if (this.mapLabelEl) this.mapLabelEl.hidden = isAcrossWater;
        if (this.mapWrap) this.mapWrap.hidden = isAcrossWater;
        if (this.waterLabelEl) this.waterLabelEl.hidden = isAcrossWater;
        if (this.waterWrap) this.waterWrap.hidden = isAcrossWater;
        if (this.layoutLabelEl) this.layoutLabelEl.hidden = isAcrossWater;
        if (this.layoutWrap) this.layoutWrap.hidden = isAcrossWater;

        const mapEntry = getMapPoolEntry(this.setup.mapId);
        const isHandmade = !isAcrossWater && mapEntry.kind === "handmade";
        if (this.seedInput) this.seedInput.disabled = isHandmade;
        if (this.rerollBtn) this.rerollBtn.disabled = isHandmade;

        const isPhone = this.isPhoneLayout();
        const effectiveSizes = getEffectiveMapSizes(this.setup, this.mapSizes, this.acrossTheWaterMapSizes);
        this.sizeLabel.hidden = this.sizeWrap.hidden = isHandmade || !effectiveSizes?.length;
        if (!this.sizeWrap.hidden) {
            const auto = getMapSizeForPlayers(Math.max(2, activeCount), effectiveSizes);
            this.sizeWrap.replaceChildren(dropdown({
                label: "Map size",
                options: [
                    { id: "auto", label: `Auto (${auto.width} × ${auto.height})` },
                    ...effectiveSizes.map(({ tiles }) => ({
                        id: String(tiles),
                        label: isPhone && tiles > PHONE_RECOMMENDED_MAX_MAP_TILES
                            ? `${tiles} × ${tiles} (large)`
                            : `${tiles} × ${tiles}`
                    }))
                ],
                selected: String(this.setup.mapTiles ?? "auto"),
                onSelect: (id) => {
                    this.setup.mapTiles = id === "auto" ? null : Number(id);
                    this.notifyChange();
                }
            }));
        }
        const winWays = getWinWayOptions(this.setup);
        this.winWaysNote.textContent = winWays.find(({ reason }) => reason)?.reason ?? "";
        this.winWaysNote.hidden = !this.winWaysNote.textContent;
        this.winWaysWrap.replaceChildren(...winWays.map(({ id, label, hint, on, reason }) => {
            const node = toggle({
                label,
                on,
                disabled: Boolean(reason),
                disabledReason: reason,
                onChange: (isOn) => {
                    const others = (this.setup.extraWinConditions ?? []).filter((way) => way !== id);
                    this.setup.extraWinConditions = isOn ? [...others, id] : others;
                    this.notifyChange();
                }
            });
            if (!reason) node.title = hint;
            return node;
        }));
        const dims = getPreviewMapDimensions(this.setup, this.mapSizes, this.acrossTheWaterMapSizes);
        const sizeText = `${dims.width}x${dims.height}`;
        const biomeLabel = isHandmade
            ? (BIOME_LABELS[mapEntry.biome] || mapEntry.biome)
            : (BIOME_LABELS[this.setup.biome] || this.setup.biome);
        const titleLabel = isAcrossWater ? `Across the water — ${kindEntry.label}` : mapEntry.name;
        this.subtitleEl.textContent = this.setup.christmas
            ? "Aussie Xmas  |  3-minute present rush"
            : `${titleLabel}  |  ${activeCount} / ${mapEntry.maxPlayers} players  |  ${biomeLabel}${sizeText ? `  |  ${sizeText}` : ""}`;
        if (this.phoneWarningEl) {
            const warning = checkPhoneMatchSizeWarning({
                layout: isPhone ? "phone" : "computer",
                activeSides: activeCount,
                mapWidth: dims.width,
                mapHeight: dims.height
            });
            this.phoneWarningEl.hidden = !warning.warn;
            this.phoneWarningEl.textContent = warning.warn ? warning.message : "";
        }
        this.askForMap();
        this.renderMap();
        this.renderPresetDropdown();
        this.renderFactionCard();
        this.refreshStartHint();
        this.refreshValidation();
    }

    notifyChange() {
        keepPlace(this.root, () => this.refreshDynamic());
        this.onChange(this.setup);
    }

    /** The panel runs up on its rails, then its columns and bars lock. */
    getArrivalParts() {
        const [header, phoneBar, body, footer] = this.card.children;
        return [[this.card, "panel"], ...[header, phoneBar, ...body.children, footer].map((part) => [part, "bolt"])];
    }

    show() {
        if (!this.root) return;
        this.root.hidden = false;
        this.releaseDialog ??= openDialog(this.root, {
            initialFocus: this.startBtn && !this.startBtn.disabled ? this.startBtn : this.root,
            onClose: () => this.onBack()
        });
        restorePlace("skirmish", this.root);
    }

    savePlace() {
        if (this.root && !this.root.hidden) {
            savePlace("skirmish", this.root, { slot: this.selectedSlotIndex, page: this.phonePage });
        }
    }

    hide() {
        if (!this.root) return;
        this.savePlace();
        this.root.hidden = true;
        this.releaseDialog?.();
        this.releaseDialog = null;
    }

    resize() {
        this.renderMap();
        this.adjustOpenDropdowns();
    }

    destroy() {
        this.savePlace();
        this.phoneSidesDialog?.close?.();
        this.phoneSidesDialog = null;
        this.phoneStartDialog?.close?.();
        this.phoneStartDialog = null;
        this.releaseDialog?.();
        this.releaseDialog = null;
        if (this.root && this.root.parentNode) {
            this.root.parentNode.removeChild(this.root);
        }
        this.root = null;
        this.previewCanvas = null;
        this.startHintEl = null;
        this.clearStartBtn = null;
        this.factionCardEl = null;
        this.subtitleEl = null;
        this.errorEl = null;
        this.startBtn = null;
        this.playerRowsBody = null;
        this.seedInput = null;
    }
}

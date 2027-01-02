/**
 * DS21 / DS22 / DS23 Campaign selection & growing-map screen (CM04).
 *
 * Displays the three First Cherenkovite War campaigns in canon order
 * (The Red Ring -> Our Ground -> The Clean-Up), each with 4 missions on a
 * doubling map (128 -> 256 -> 512 -> 1024), saved-progress Continue, and
 * replay from any unlocked mission's saved start.
 */

import {
    CAMPAIGNS_1950,
    CAMPAIGN_ORDER,
    computeGrowingMapLayout,
    getCampaignById
} from "../campaign/campaignCatalog.js";
import {
    CAMPAIGN_DIFFICULTY_IDS,
    CAMPAIGN_DIFFICULTY_LABELS,
    DEFAULT_CAMPAIGN_DIFFICULTY,
    describeCampaignDifficulty,
    normalizeCampaignDifficulty
} from "../campaign/campaignDifficulty.js";
import { createInitialCampaignProgress } from "../campaign/campaignStore.js";
import { GROW_DIRECTIONS } from "../map/TileMap.js";
import { applyTheme, installTheme } from "../theme/index.js";
import { formatClock } from "../theme/typography.js";
import { button, dropdown, el, panel, stepIndex } from "./kit/controls.js";
import { sceneBackdrop } from "./kit/sceneBackdrop.js";
import { loadSettings } from "./settingsStore.js";
import { keepPlace, placeOf, restorePlace, savePlace } from "./kit/keepPlace.js";

const STYLE_ID = "campaign-screen-styles";
const SVG_NS = "http://www.w3.org/2000/svg";

const DIR_SHORT = Object.freeze({
    north: "N",
    northeast: "NE",
    east: "E",
    southeast: "SE",
    south: "S",
    southwest: "SW",
    west: "W",
    northwest: "NW"
});

const CAMPAIGN_CSS = `
.campaign-overlay {
    position: fixed;
    inset: 0;
    z-index: 500;
    display: flex;
    align-items: safe center;
    justify-content: center;
    padding: var(--space-3);
    overflow-y: auto;
    background: var(--color-void);
}
.campaign-overlay[hidden] { display: none; }
.campaign-panel {
    position: relative;
    z-index: 1;
    width: min(64rem, calc(100vw - 1.5rem));
    max-height: calc(100vh - 1.5rem);
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    overflow: hidden;
}
.campaign-header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
    padding-bottom: var(--space-2);
    border-bottom: var(--border-hairline) solid var(--hud-border);
    flex-wrap: wrap;
}
.campaign-header__meta {
    color: var(--hud-ink-secondary);
    font: 500 0.75rem/1.2 var(--font-mono);
    letter-spacing: 0.04em;
}
.campaign-tabs {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-2);
}
.campaign-tab {
    appearance: none;
    text-align: left;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.625rem 0.75rem;
    border-radius: var(--radius-sm);
    border: var(--border-hairline) solid var(--hud-border);
    background: var(--hud-surface-sunken);
    color: var(--hud-ink-primary);
    transition: border-color 120ms ease, background 120ms ease;
}
.campaign-tab:hover {
    border-color: var(--hud-accent);
}
.campaign-tab[aria-selected="true"] {
    border-color: var(--hud-accent);
    background: rgba(255, 255, 255, 0.07);
    box-shadow: inset 0 2px 0 var(--hud-accent);
}
.campaign-tab.is-locked {
    opacity: 0.76;
}
.campaign-tab:focus-visible {
    outline: 2px solid var(--hud-accent);
    outline-offset: 2px;
}
.campaign-tab__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
}
.campaign-tab__title {
    font: 700 0.9375rem/1.15 var(--font-display);
    letter-spacing: 0.03em;
    text-transform: uppercase;
}
.campaign-tab__side {
    font: 500 0.75rem/1.2 var(--font-ui);
    color: var(--hud-ink-secondary);
}
.campaign-badge {
    display: inline-flex;
    align-items: center;
    padding: 0.125rem 0.4rem;
    border-radius: 3px;
    border: var(--border-hairline) solid var(--hud-border);
    font: 600 0.6875rem/1.2 var(--font-mono);
    letter-spacing: 0.03em;
    text-transform: uppercase;
    white-space: nowrap;
    color: var(--hud-ink-secondary);
}
.campaign-badge--won {
    border-color: var(--status-hp-high);
    color: var(--status-hp-high);
}
.campaign-badge--active {
    border-color: var(--hud-accent);
    color: var(--hud-accent);
}
.campaign-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
    gap: var(--space-3);
    align-items: start;
}
.campaign-col {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
}
.campaign-overview {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
}
.campaign-overview__title {
    font: 700 1.0625rem/1.2 var(--font-display);
    letter-spacing: 0.04em;
    color: var(--hud-ink-primary);
}
.campaign-overview__theme {
    font: 500 0.8125rem/1.35 var(--font-ui);
    color: var(--hud-ink-secondary);
}
.campaign-lock-note {
    padding: 0.5rem 0.625rem;
    border-radius: var(--radius-sm);
    border: var(--border-hairline) solid var(--status-power-low);
    background: rgba(217, 75, 61, 0.12);
    color: var(--hud-ink-primary);
    font: 500 0.75rem/1.35 var(--font-ui);
}
.campaign-missions {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
}
.campaign-mission {
    appearance: none;
    width: 100%;
    text-align: left;
    cursor: pointer;
    display: grid;
    grid-template-columns: 2.25rem minmax(0, 1fr) auto;
    gap: 0.5rem 0.625rem;
    align-items: center;
    padding: 0.55rem 0.65rem;
    border-radius: var(--radius-sm);
    border: var(--border-hairline) solid var(--hud-border);
    background: var(--hud-surface-sunken);
    color: var(--hud-ink-primary);
}
.campaign-mission:hover {
    border-color: var(--hud-accent);
}
.campaign-mission.is-selected {
    border-color: var(--hud-accent);
    background: rgba(255, 255, 255, 0.08);
    box-shadow: inset 3px 0 0 var(--hud-accent);
}
.campaign-mission.is-locked {
    opacity: 0.65;
}
.campaign-mission:focus-visible {
    outline: 2px solid var(--hud-accent);
    outline-offset: 2px;
}
.campaign-mission__num {
    font: 700 0.875rem/1 var(--font-mono);
    color: var(--hud-accent);
    text-align: center;
}
.campaign-mission__info {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    min-width: 0;
}
.campaign-mission__title {
    font: 700 0.9rem/1.2 var(--font-display);
    letter-spacing: 0.03em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.campaign-mission__sub {
    font: 400 0.72rem/1.25 var(--font-ui);
    color: var(--hud-ink-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.campaign-mission__tags {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.2rem;
}
.campaign-map-card,
.campaign-brief-card {
    padding: 0.75rem;
    border-radius: var(--radius-sm);
    border: var(--border-hairline) solid var(--hud-border);
    background: var(--hud-surface-sunken);
}
.campaign-map-card {
    display: flex;
    gap: 0.75rem;
    align-items: center;
}
.ui .campaign-map-card svg.campaign-grow-map {
    width: 11.25rem;
    height: 11.25rem;
    flex: 0 0 11.25rem;
    display: block;
    background: rgba(11, 13, 16, 0.7);
    border: var(--border-hairline) solid var(--hud-border);
    border-radius: var(--radius-sm);
}
.campaign-map-meta {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    min-width: 0;
}
.campaign-map-meta__title {
    font: 700 0.8rem/1.2 var(--font-display);
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--hud-ink-secondary);
}
.campaign-map-meta__size {
    font: 700 1.125rem/1.15 var(--font-mono);
    color: var(--hud-ink-primary);
}
.campaign-map-meta__note {
    font: 400 0.75rem/1.35 var(--font-ui);
    color: var(--hud-ink-secondary);
}
.campaign-brief-card {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
}
.campaign-brief-card__title {
    font: 700 1rem/1.2 var(--font-display);
    letter-spacing: 0.03em;
    color: var(--hud-ink-primary);
}
.campaign-brief-card__meta {
    font: 500 0.72rem/1.25 var(--font-mono);
    color: var(--hud-accent);
}
.campaign-brief-card__summary {
    font: 400 0.8125rem/1.4 var(--font-ui);
    color: var(--hud-ink-primary);
}
.campaign-brief-card__foot {
    font: 400 0.72rem/1.35 var(--font-ui);
    color: var(--hud-ink-secondary);
    padding-top: 0.25rem;
    border-top: var(--border-hairline) solid rgba(255, 255, 255, 0.08);
}
.campaign-difficulty-card {
    padding: 0.6rem 0.75rem;
    border-radius: var(--radius-sm);
    border: var(--border-hairline) solid var(--hud-border);
    background: var(--hud-surface-sunken);
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
}
.campaign-difficulty-card__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
}
.campaign-difficulty-card__label {
    font: 700 0.75rem/1.2 var(--font-display);
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--hud-ink-secondary);
}
.campaign-difficulty-card__control {
    min-width: 9.5rem;
}
.campaign-difficulty-card__note {
    font: 400 0.72rem/1.3 var(--font-ui);
    color: var(--hud-ink-secondary);
}
.campaign-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding-top: var(--space-2);
    border-top: var(--border-hairline) solid var(--hud-border);
    flex-wrap: wrap;
}
.campaign-footer__right {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    flex-wrap: wrap;
}
@media (max-width: 900px) {
    .campaign-body {
        grid-template-columns: 1fr;
    }
}
html[data-layout="phone"] .campaign-overlay {
    display: block;
    overflow: hidden !important;
    padding:
        max(6px, var(--safe-top, 0px))
        max(8px, var(--safe-right, 0px))
        max(6px, var(--safe-bottom, 0px))
        max(8px, var(--safe-left, 0px));
}
html[data-layout="phone"] .campaign-panel {
    width: 100%;
    max-width: calc(100vw - 16px - var(--safe-left, 0px) - var(--safe-right, 0px));
    min-width: 0;
    height: 100%;
    max-height: 100%;
    padding: 8px 12px;
    gap: 6px;
    overflow: hidden;
    box-sizing: border-box;
}
html[data-layout="phone"] .campaign-header__meta,
html[data-layout="phone"] .campaign-tab__side,
html[data-layout="phone"] .campaign-badge,
html[data-layout="phone"] .campaign-mission__sub,
html[data-layout="phone"] .campaign-map-meta__note,
html[data-layout="phone"] .campaign-brief-card__meta,
html[data-layout="phone"] .campaign-brief-card__foot,
html[data-layout="phone"] .campaign-difficulty-card__note,
html[data-layout="phone"] .campaign-lock-note {
    font-size: 13px;
}
html[data-layout="phone"] .campaign-tabs {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: nowrap;
    width: 100%;
    min-width: 0;
    max-width: 100%;
    overflow-x: auto;
    overflow-y: hidden;
    touch-action: pan-x;
    gap: 6px;
}
html[data-layout="phone"] .campaign-tab {
    flex: 1 0 10rem;
    min-height: 48px;
}
html[data-layout="phone"] .campaign-body {
    flex: 1 1 auto;
    min-height: 0;
    min-width: 0;
    max-width: 100%;
    overflow-y: auto;
    overflow-x: hidden;
    touch-action: pan-y;
    grid-template-columns: 1fr !important;
}
html[data-layout="phone"] .campaign-col,
html[data-layout="phone"] .campaign-missions,
html[data-layout="phone"] .campaign-map-card,
html[data-layout="phone"] .campaign-brief-card,
html[data-layout="phone"] .campaign-difficulty-card {
    min-width: 0;
    max-width: 100%;
}
html[data-layout="phone"] .campaign-mission {
    min-height: 48px;
    min-width: 0;
    max-width: 100%;
    grid-template-columns: 2.25rem minmax(0, 1fr);
}
html[data-layout="phone"] .campaign-mission__tags {
    grid-column: 1 / -1;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
}
html[data-layout="phone"] .campaign-difficulty-card__row {
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
}
html[data-layout="phone"] .campaign-difficulty-card__control,
html[data-layout="phone"] .campaign-difficulty-card__control .ui-dropdown {
    width: 100%;
    min-width: 0;
}
html[data-layout="phone"] .campaign-map-card {
    flex-direction: column;
    align-items: flex-start;
}
html[data-layout="phone"] .campaign-footer {
    flex: 0 0 auto;
    min-width: 0;
    max-width: 100%;
    gap: 8px;
}
html[data-layout="phone"] .campaign-footer__right {
    min-width: 0;
}
`;

function injectStyles(doc) {
    if (doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CAMPAIGN_CSS;
    doc.head.appendChild(style);
}

function svgEl(doc, tag, attrs = {}) {
    const node = doc.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null) continue;
        node.setAttribute(k, String(v));
    }
    return node;
}

function buildGrowMapSvg(doc, campaignId, selectedMission, campaignProgress) {
    const layout = computeGrowingMapLayout(campaignId, 4);
    const pad = 16;
    const size = 208;
    const svg = svgEl(doc, "svg", {
        class: "campaign-grow-map",
        viewBox: "0 0 240 240",
        role: "img",
        "aria-label": `Growing map layout from 128x128 to 1024x1024 for ${getCampaignById(campaignId)?.title || campaignId}`
    });

    const sectorsDesc = [...layout.sectors].sort((a, b) => b.missionNumber - a.missionNumber);
    const labels = [];
    for (const sec of sectorsDesc) {
        const x = pad + sec.rx * size;
        const y = pad + sec.ry * size;
        const w = sec.rw * size;
        const h = sec.rh * size;
        const isSelected = sec.missionNumber === selectedMission;
        const isDone = campaignProgress.completedMissions.includes(sec.missionNumber);
        const isUnlocked = campaignProgress.unlocked && sec.missionNumber <= campaignProgress.unlockedMission;

        let fill = "rgba(255, 255, 255, 0.03)";
        let stroke = "rgba(255, 255, 255, 0.22)";
        let strokeWidth = 1;
        let dash = sec.missionNumber === 1 ? null : "4 3";

        if (isDone) {
            fill = "rgba(116, 198, 122, 0.16)";
            stroke = "rgba(116, 198, 122, 0.65)";
        } else if (isUnlocked) {
            fill = "rgba(232, 157, 36, 0.12)";
            stroke = "rgba(232, 157, 36, 0.55)";
        }
        if (isSelected) {
            fill = "rgba(76, 184, 255, 0.26)";
            stroke = "var(--hud-accent)";
            strokeWidth = 2;
            dash = null;
        }

        const rect = svgEl(doc, "rect", {
            x: x.toFixed(1),
            y: y.toFixed(1),
            width: w.toFixed(1),
            height: h.toFixed(1),
            fill,
            stroke,
            "stroke-width": strokeWidth,
            "stroke-dasharray": dash,
            "data-map-sector": sec.missionNumber,
            class: isSelected ? "is-selected" : null
        });
        svg.appendChild(rect);

        const inner = layout.sectors.find((s) => s.missionNumber === sec.missionNumber - 1);
        let lx = x + 5;
        let ly = y + 12;
        let anchor = "start";
        if (!inner) {
            lx = x + w / 2;
            ly = y + h / 2 + 3;
            anchor = "middle";
        } else {
            const innerCenterX = inner.rx + inner.rw / 2;
            const innerCenterY = inner.ry + inner.rh / 2;
            const secCenterX = sec.rx + sec.rw / 2;
            const secCenterY = sec.ry + sec.rh / 2;
            if (innerCenterY < secCenterY) ly = y + h - 5;
            if (innerCenterX < secCenterX) {
                lx = x + w - 5;
                anchor = "end";
            }
        }
        const label = svgEl(doc, "text", {
            x: lx.toFixed(1),
            y: ly.toFixed(1),
            fill: isSelected ? "#ffffff" : "rgba(230, 237, 243, 0.85)",
            stroke: "#0b0d10",
            "stroke-width": 2.5,
            "paint-order": "stroke",
            "text-anchor": anchor,
            "font-family": "IBM Plex Mono, monospace",
            "font-size": sec.missionNumber === 1 ? "8.5" : "10",
            "font-weight": isSelected ? "700" : "500"
        });
        label.textContent = `${sec.size}`;
        labels.push(label);
    }

    const activeSec = layout.sectors.find((s) => s.missionNumber === selectedMission);
    const prevSec = layout.sectors.find((s) => s.missionNumber === selectedMission - 1);
    if (activeSec && prevSec && activeSec.growDirection) {
        const vec = GROW_DIRECTIONS[activeSec.growDirection] || [1, 0];
        const cx = pad + (prevSec.rx + prevSec.rw / 2) * size;
        const cy = pad + (prevSec.ry + prevSec.rh / 2) * size;
        const len = Math.min(48, Math.max(22, activeSec.rw * size * 0.22));
        const tx = Math.max(pad + 8, Math.min(pad + size - 8, cx + vec[0] * len));
        const ty = Math.max(pad + 8, Math.min(pad + size - 8, cy + vec[1] * len));
        svg.appendChild(svgEl(doc, "line", {
            x1: cx.toFixed(1),
            y1: cy.toFixed(1),
            x2: tx.toFixed(1),
            y2: ty.toFixed(1),
            stroke: "#ffffff",
            "stroke-width": 2,
            "stroke-linecap": "round"
        }));
        svg.appendChild(svgEl(doc, "circle", {
            cx: tx.toFixed(1),
            cy: ty.toFixed(1),
            r: 3.5,
            fill: "var(--hud-accent)",
            stroke: "#0b0d10",
            "stroke-width": 1
        }));
    }
    for (const label of labels) svg.appendChild(label);

    const north = svgEl(doc, "text", {
        x: "224",
        y: "13",
        fill: "rgba(230, 237, 243, 0.72)",
        "font-family": "IBM Plex Mono, monospace",
        "font-size": "10",
        "font-weight": "700",
        "text-anchor": "middle"
    });
    north.textContent = "N";
    svg.appendChild(north);

    return svg;
}

function defaultCampaignSelection(progress) {
    const unlockedIncomplete = CAMPAIGN_ORDER.find((id) => {
        const entry = progress?.campaigns?.[id];
        return entry?.unlocked && !entry?.completed;
    });
    if (unlockedIncomplete) return unlockedIncomplete;
    if (progress?.selectedCampaignId && progress?.campaigns?.[progress.selectedCampaignId]?.unlocked) {
        return progress.selectedCampaignId;
    }
    return CAMPAIGN_ORDER[0];
}

/** How far the player is: after a change the campaign opens on what comes next. */
function campaignStage(progress) {
    return JSON.stringify(CAMPAIGN_ORDER.map((id) => {
        const { unlocked, completed, currentMission, unlockedMission, hasActiveSave, activeMission } = progress?.campaigns?.[id] ?? {};
        return [unlocked, completed, currentMission, unlockedMission, hasActiveSave, activeMission];
    }));
}

function campaignStatusBadge(campaign, entry) {
    if (!entry?.unlocked) return { text: "Locked", mod: "" };
    if (entry.completed) return { text: "Completed · 4/4", mod: "campaign-badge--won" };
    if (entry.hasActiveSave) return { text: `Saved · M${entry.activeMission || entry.currentMission}`, mod: "campaign-badge--active" };
    return { text: `Mission ${entry.currentMission}/${campaign.missions.length}`, mod: "campaign-badge--active" };
}

function lockReasonFor(campaign) {
    if (!campaign?.unlockRequirement) return "";
    const req = getCampaignById(campaign.unlockRequirement);
    if (!req) return "Finish the previous campaign to unlock this one.";
    return `Finish ${req.title} (${req.shortSide}) to unlock ${campaign.title}.`;
}

/**
 * Full-screen DOM Campaign Screen compatible with `ScreenScene` (`show`, `hide`, `resize`, `destroy`).
 */
export class CampaignScreen {
    constructor(progress = null, {
        initialCampaignId = null,
        initialMissionNumber = null,
        onContinue = null,
        onStartMission = null,
        onDifficultyChange = null,
        rules = null,
        onBack = () => {},
        doc = document
    } = {}) {
        this.doc = doc;
        this.progress = progress || createInitialCampaignProgress();
        this.onContinue = onContinue;
        this.onStartMission = onStartMission;
        this.onDifficultyChange = onDifficultyChange;
        this.rules = rules;
        this.onBack = onBack;

        this.initialLastFaction = this.doc.documentElement.dataset.lastFaction || "factionA";
        // What the player looked at last, unless a mission was won or saved since
        const last = placeOf("campaign");
        const isSame = last?.stage === campaignStage(this.progress);
        const defaultId = initialCampaignId && getCampaignById(initialCampaignId)
            ? initialCampaignId
            : isSame ? last.campaignId : defaultCampaignSelection(this.progress);
        this.selectedCampaignId = defaultId;
        const entry = this.progress.campaigns?.[defaultId];
        const fallbackMission = entry?.hasActiveSave ? (entry.activeMission || entry.currentMission || 1) : (entry?.currentMission || 1);
        this.selectedMission = Number.isInteger(initialMissionNumber) && initialMissionNumber >= 1 && initialMissionNumber <= 4
            ? initialMissionNumber
            : isSame && last.campaignId === defaultId ? last.mission : fallbackMission;

        this.root = null;
        this.contentHost = null;
        this.primaryBtn = null;

        this.handleKeyDown = (event) => {
            if (event.key === "Escape") {
                event.preventDefault();
                this.handleBack();
            }
        };

        installTheme(this.doc);
        injectStyles(this.doc);
        this.applyCampaignTheme();
        this.build();
    }

    applyCampaignTheme() {
        const campaign = getCampaignById(this.selectedCampaignId) || CAMPAIGNS_1950[0];
        const saved = loadSettings();
        applyTheme({
            faction: campaign.faction,
            scale: saved.display.uiScale,
            reducedMotion: saved.accessibility.reducedMotion,
            colorVision: saved.accessibility.colorVision
        }, this.doc.documentElement);
    }

    restorePreviousTheme() {
        const saved = loadSettings();
        applyTheme({
            faction: this.initialLastFaction,
            scale: saved.display.uiScale,
            reducedMotion: saved.accessibility.reducedMotion,
            colorVision: saved.accessibility.colorVision
        }, this.doc.documentElement);
    }

    handleBack() {
        this.restorePreviousTheme();
        this.onBack?.();
    }

    selectCampaign(campaignId, { focusTab = false } = {}) {
        if (!getCampaignById(campaignId)) return;
        this.selectedCampaignId = campaignId;
        const entry = this.progress.campaigns?.[campaignId];
        this.selectedMission = entry?.hasActiveSave
            ? (entry.activeMission || entry.currentMission || 1)
            : (entry?.currentMission || 1);
        this.applyCampaignTheme();
        this.render();
        if (focusTab) {
            this.root?.querySelector(`[data-campaign-tab="${campaignId}"]`)?.focus();
        }
    }

    selectMission(missionNumber) {
        const num = Math.trunc(Number(missionNumber));
        if (num < 1 || num > 4) return;
        this.selectedMission = num;
        this.render();
        this.root?.querySelector(`[data-mission="${num}"]`)?.focus({ preventScroll: true });
    }

    setDifficulty(difficulty) {
        const level = normalizeCampaignDifficulty(difficulty);
        const entry = this.progress.campaigns?.[this.selectedCampaignId];
        if (!entry || !entry.unlocked) return;
        entry.difficulty = level;
        this.onDifficultyChange?.({ campaignId: this.selectedCampaignId, difficulty: level });
        this.render();
        this.root?.querySelector("#campaign-difficulty-control button")?.focus();
    }

    build() {
        this.contentHost = el("div", { class: "campaign-host" });
        this.backdrop = sceneBackdrop("crater", this.doc);
        this.root = el(
            "div",
            {
                id: "campaign-screen",
                class: "ui campaign-overlay",
                role: "dialog",
                "aria-modal": "true",
                "aria-label": "Campaign",
                hidden: true
            },
            this.backdrop,
            this.contentHost
        );
        this.doc.body.appendChild(this.root);
        this.render();
    }

    render() {
        if (this.contentHost) keepPlace(this.contentHost, () => this.draw());
    }

    draw() {
        const campaign = getCampaignById(this.selectedCampaignId) || CAMPAIGNS_1950[0];
        const entry = this.progress.campaigns?.[campaign.id] || {
            unlocked: campaign.id === "un",
            unlockedMission: campaign.id === "un" ? 1 : 0,
            currentMission: 1,
            difficulty: DEFAULT_CAMPAIGN_DIFFICULTY,
            completedMissions: [],
            wonDifficultyByMission: {},
            completed: false,
            hasActiveSave: false,
            activeMission: null,
            activeSavedAt: null,
            activePlayTimeMs: 0,
            savedStarts: {}
        };
        const currentDiff = normalizeCampaignDifficulty(entry.difficulty || DEFAULT_CAMPAIGN_DIFFICULTY);
        const diffInfo = describeCampaignDifficulty(currentDiff, this.rules);
        const meta = campaign.missions.find((m) => m.missionNumber === this.selectedMission) || campaign.missions[0];
        const completedCampaigns = CAMPAIGN_ORDER.filter((id) => this.progress.campaigns?.[id]?.completed).length;

        const header = el(
            "header",
            { class: "campaign-header" },
            el("h2", { class: "font-display-lg" }, "Campaign — The First Cherenkovite War"),
            el("span", { class: "campaign-header__meta" }, `1949–1956 · ${completedCampaigns}/3 campaigns won`)
        );

        const tabStrip = el(
            "div",
            { class: "campaign-tabs", role: "tablist", "aria-label": "Campaigns" },
            ...CAMPAIGNS_1950.map((c, idx) => {
                const cState = this.progress.campaigns?.[c.id] || { unlocked: c.id === "un", completedMissions: [], currentMission: 1 };
                const badge = campaignStatusBadge(c, cState);
                const isSelected = c.id === campaign.id;
                return el(
                    "button",
                    {
                        type: "button",
                        role: "tab",
                        class: `campaign-tab${cState.unlocked ? "" : " is-locked"}`,
                        "data-campaign-tab": c.id,
                        "aria-selected": String(isSelected),
                        tabindex: isSelected ? "0" : "-1",
                        onclick: () => this.selectCampaign(c.id),
                        onkeydown: (event) => {
                            const nextIdx = stepIndex(event.key, idx, CAMPAIGNS_1950.length);
                            if (nextIdx === null) return;
                            event.preventDefault();
                            this.selectCampaign(CAMPAIGNS_1950[nextIdx].id, { focusTab: true });
                        }
                    },
                    el(
                        "div",
                        { class: "campaign-tab__top" },
                        el("span", { class: "campaign-tab__title" }, `${c.order}. ${c.title}`),
                        el("span", { class: `campaign-badge ${badge.mod}`.trim() }, badge.text)
                    ),
                    el("span", { class: "campaign-tab__side" }, `${c.shortSide} · ${c.years}`)
                );
            })
        );

        const missionRows = campaign.missions.map((m) => {
            const isSelected = m.missionNumber === meta.missionNumber;
            const isDone = entry.completedMissions.includes(m.missionNumber);
            const isActive = entry.hasActiveSave && (entry.activeMission || entry.currentMission) === m.missionNumber;
            const isUnlocked = entry.unlocked && m.missionNumber <= entry.unlockedMission;
            let statusText = "Locked";
            let statusMod = "";
            if (isDone) {
                const wonDiff = normalizeCampaignDifficulty(entry.wonDifficultyByMission?.[m.missionNumber] || DEFAULT_CAMPAIGN_DIFFICULTY);
                statusText = `Won · ${CAMPAIGN_DIFFICULTY_LABELS[wonDiff]}`;
                statusMod = "campaign-badge--won";
            } else if (isActive) {
                statusText = "In progress";
                statusMod = "campaign-badge--active";
            } else if (isUnlocked) {
                statusText = "Unlocked";
                statusMod = "campaign-badge--active";
            }
            const growLabel = m.growDirection
                ? `${m.mapSize}×${m.mapSize} · Grows ${DIR_SHORT[m.growDirection] || m.growDirection}`
                : `${m.mapSize}×${m.mapSize} · Start`;

            return el(
                "button",
                {
                    type: "button",
                    class: `campaign-mission${isSelected ? " is-selected" : ""}${isUnlocked ? "" : " is-locked"}`,
                    "data-mission": String(m.missionNumber),
                    "aria-pressed": String(isSelected),
                    onclick: () => this.selectMission(m.missionNumber)
                },
                el("span", { class: "campaign-mission__num" }, `M${m.missionNumber}`),
                el(
                    "div",
                    { class: "campaign-mission__info" },
                    el("span", { class: "campaign-mission__title" }, m.title),
                    el("span", { class: "campaign-mission__sub" }, `${m.date} · ${m.location}`)
                ),
                el(
                    "div",
                    { class: "campaign-mission__tags" },
                    el("span", { class: `campaign-badge ${statusMod}`.trim() }, statusText),
                    el("span", { class: "campaign-badge" }, growLabel)
                )
            );
        });

        const lockBanner = !entry.unlocked
            ? el("div", { class: "campaign-lock-note", role: "note" }, `Locked — ${lockReasonFor(campaign)}`)
            : null;

        const leftCol = el(
            "div",
            { class: "campaign-col" },
            el(
                "div",
                { class: "campaign-overview" },
                el("span", { class: "campaign-overview__title" }, `${campaign.title} — ${campaign.sideLabel}`),
                el("span", { class: "campaign-overview__theme" }, campaign.theme)
            ),
            lockBanner,
            el("div", { class: "campaign-missions", role: "group", "aria-label": "Missions" }, ...missionRows)
        );

        const missionUnlocked = entry.unlocked && meta.missionNumber <= entry.unlockedMission;
        const missionStartInfo = entry.savedStarts?.[meta.missionNumber] || null;
        let saveStatusText = "Locked until prior mission is won.";
        if (entry.hasActiveSave && (entry.activeMission || entry.currentMission) === meta.missionNumber) {
            saveStatusText = `Saved in progress — ${formatClock((entry.activePlayTimeMs || 0) / 1000)} elapsed.`;
        } else if (missionStartInfo?.hasSavedMatch) {
            saveStatusText = `Saved start ready (${missionStartInfo.mapSize}×${missionStartInfo.mapSize}).`;
        } else if (missionStartInfo?.hasCarryOver) {
            saveStatusText = `Previous base ready to double into ${meta.mapSize}×${meta.mapSize}.`;
        } else if (missionUnlocked) {
            saveStatusText = meta.missionNumber === 1
                ? "Fresh 128×128 theater start ready."
                : `Ready to launch (${meta.mapSize}×${meta.mapSize}).`;
        }

        const growNote = meta.growDirection
            ? `Doubles from ${meta.mapSize / 2}×${meta.mapSize / 2} toward ${meta.growDirection.toUpperCase()}. Existing base stays on the map.`
            : "Opening 128×128 sector. Each new mission doubles the battlefield around your base.";

        const difficultyCard = el(
            "div",
            { class: "campaign-difficulty-card" },
            el(
                "div",
                { class: "campaign-difficulty-card__row" },
                el("span", { class: "campaign-difficulty-card__label" }, "Difficulty"),
                el(
                    "div",
                    { class: "campaign-difficulty-card__control", id: "campaign-difficulty-control" },
                    dropdown({
                        label: "Difficulty",
                        selected: currentDiff,
                        disabled: !entry.unlocked,
                        disabledReason: !entry.unlocked ? lockReasonFor(campaign) : undefined,
                        options: CAMPAIGN_DIFFICULTY_IDS.map((id) => ({
                            id,
                            label: CAMPAIGN_DIFFICULTY_LABELS[id]
                        })),
                        onSelect: (next) => this.setDifficulty(next)
                    })
                )
            ),
            el("span", { class: "campaign-difficulty-card__note" }, diffInfo.summary)
        );

        const rightCol = el(
            "div",
            { class: "campaign-col" },
            el(
                "div",
                { class: "campaign-map-card" },
                buildGrowMapSvg(this.doc, campaign.id, meta.missionNumber, entry),
                el(
                    "div",
                    { class: "campaign-map-meta" },
                    el("span", { class: "campaign-map-meta__title" }, "Growing theater map"),
                    el("span", { class: "campaign-map-meta__size" }, `${meta.mapSize} × ${meta.mapSize}`),
                    el("span", { class: "campaign-map-meta__note" }, growNote)
                )
            ),
            difficultyCard,
            el(
                "div",
                { class: "campaign-brief-card" },
                el("span", { class: "campaign-brief-card__title" }, `Mission ${meta.missionNumber}: ${meta.title}`),
                el("span", { class: "campaign-brief-card__meta" }, `${meta.speaker} · ${meta.date}`),
                el("p", { class: "campaign-brief-card__summary" }, meta.summary),
                el(
                    "span",
                    { class: "campaign-brief-card__foot" },
                    `${saveStatusText} Carries base, veterans and capped stockpile; losing restarts from this mission's saved start.`
                )
            )
        );

        const body = el("div", { class: "campaign-body" }, leftCol, rightCol);

        const backBtn = button({
            label: "Back",
            onClick: () => this.handleBack()
        });
        backBtn.id = "campaign-back-btn";

        let secondaryBtn = null;
        if (entry.unlocked) {
            const isReplay = entry.completedMissions.includes(meta.missionNumber) || meta.missionNumber < entry.currentMission;
            const showSecondary = entry.hasActiveSave || isReplay || meta.missionNumber !== entry.currentMission;
            if (showSecondary) {
                secondaryBtn = button({
                    label: isReplay ? "Replay from saved start" : "Start from saved start",
                    disabled: !missionUnlocked,
                    disabledReason: !missionUnlocked ? "Win the previous mission to unlock this start." : undefined,
                    onClick: () => this.onStartMission?.({
                        campaignId: campaign.id,
                        missionNumber: meta.missionNumber,
                        difficulty: currentDiff
                    })
                });
                secondaryBtn.id = "campaign-replay-btn";
            }
        }

        if (!entry.unlocked) {
            this.primaryBtn = button({
                label: "Campaign locked",
                kind: "primary",
                disabled: true,
                disabledReason: lockReasonFor(campaign)
            });
        } else if (entry.hasActiveSave) {
            const activeNum = entry.activeMission || entry.currentMission || 1;
            this.primaryBtn = button({
                label: `Continue (Mission ${activeNum})`,
                kind: "primary",
                onClick: () => this.onContinue?.({ campaignId: campaign.id, difficulty: currentDiff })
            });
        } else if (entry.completed) {
            this.primaryBtn = button({
                label: `Replay Mission ${meta.missionNumber}`,
                kind: "primary",
                onClick: () => this.onStartMission?.({
                    campaignId: campaign.id,
                    missionNumber: meta.missionNumber,
                    difficulty: currentDiff
                })
            });
        } else if (meta.missionNumber < entry.currentMission && meta.missionNumber <= entry.unlockedMission) {
            this.primaryBtn = button({
                label: `Continue — Mission ${entry.currentMission}`,
                kind: "primary",
                onClick: () => this.onStartMission?.({
                    campaignId: campaign.id,
                    missionNumber: entry.currentMission,
                    difficulty: currentDiff
                })
            });
        } else {
            this.primaryBtn = button({
                label: entry.currentMission > 1 ? `Start Mission ${entry.currentMission}` : "Start campaign",
                kind: "primary",
                onClick: () => this.onStartMission?.({
                    campaignId: campaign.id,
                    missionNumber: entry.currentMission,
                    difficulty: currentDiff
                })
            });
        }
        this.primaryBtn.id = "campaign-primary-btn";

        const footer = el(
            "footer",
            { class: "campaign-footer" },
            backBtn,
            el("div", { class: "campaign-footer__right" }, secondaryBtn, this.primaryBtn)
        );

        const card = panel(null, header, tabStrip, body, footer);
        card.classList.add("campaign-panel");
        this.contentHost.replaceChildren(card);
    }

    /** The panel runs up on its rails, then its tabs, columns and bars lock. */
    getArrivalParts() {
        const [card] = this.contentHost.children;
        const [header, tabs, body, footer] = card.children;
        return [[card, "panel"], ...[header, ...tabs.children, ...body.children, footer].map((part) => [part, "bolt"])];
    }

    show() {
        if (!this.root) return;
        this.root.hidden = false;
        this.doc.defaultView?.addEventListener("keydown", this.handleKeyDown);
        // DS21: focus starts on the primary action button.
        this.primaryBtn?.focus();
        const last = placeOf("campaign");
        if (last?.campaignId === this.selectedCampaignId && last.mission === this.selectedMission) restorePlace("campaign", this.contentHost);
    }

    savePlace() {
        if (!this.root || this.root.hidden) return;
        savePlace("campaign", this.contentHost, {
            campaignId: this.selectedCampaignId, mission: this.selectedMission, stage: campaignStage(this.progress)
        });
    }

    hide() {
        if (!this.root) return;
        this.savePlace();
        this.root.hidden = true;
        this.doc.defaultView?.removeEventListener("keydown", this.handleKeyDown);
    }

    resize() {}

    destroy() {
        this.savePlace();
        this.doc.defaultView?.removeEventListener("keydown", this.handleKeyDown);
        if (this.root?.parentNode) this.root.parentNode.removeChild(this.root);
        this.root = null;
        this.contentHost = null;
        this.primaryBtn = null;
    }
}

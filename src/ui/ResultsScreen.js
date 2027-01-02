/**
 * DS21 / DS22 / DS23 Victory, Defeat, Draw, and Match Stats screen (UI11).
 *
 * Uses DS08 kit controls (`button`, `el`, `panel`, `tabs`, `icon`), DS03
 * tokens, team colour/shape cues, inline SVG income & army-value graphs, and
 * an `Inspect battlefield` toggle.
 */

import {
    CAMPAIGN_DIFFICULTY_IDS,
    CAMPAIGN_DIFFICULTY_LABELS,
    normalizeCampaignDifficulty
} from "../campaign/campaignDifficulty.js";
import { STATS_RESOURCE_IDS, buildChartSeries } from "../game/matchStats.js";
import { pointsList } from "./PointsBoard.js";
import { ordinalPlace } from "../game/winConditions.js";
import { ICONS } from "../theme/icons.js";
import { applyTheme, getTeamColors, installTheme } from "../theme/index.js";
import { formatClock, formatCount } from "../theme/typography.js";
import { button, dropdown, el, icon, panel, tabs } from "./kit/controls.js";
import { effectiveShapeCues, loadSettings } from "./settingsStore.js";
import { log } from "../utils/logger.js";

const STYLE_ID = "results-screen-styles";
const SVG_NS = "http://www.w3.org/2000/svg";

const OUTCOME_TITLES = Object.freeze({
    won: "Victory",
    lost: "Defeat",
    draw: "Draw",
    left: "You left the match",
    ended: "Match over"
});

const REASON_LABELS = Object.freeze({
    surrender: "Surrendered",
    "destroy-hq": "HQ eliminated",
    "destroy-buildings": "All buildings destroyed",
    "destroy-all": "All forces destroyed",
    "mutual-destruction": "Mutual destruction",
    left: "Left early",
    "mission-goals": "Objectives complete",
    "mission-failed": "Mission failed",
    "base-lost": "Base lost",
    "set-end": "Most points at the end",
    towns: "Won by the towns",
    cure: "Won by the cure"
});

const FACTION_NAMES = Object.freeze({
    factionA: "UNCC",
    factionB: "NALF",
    factionC: "GEC"
});

const RESOURCE_SHORT_LABELS = Object.freeze({
    food: "Food",
    concrete: "Concrete",
    steel: "Steel",
    diesel: "Diesel",
    copper: "Copper",
    crystal: "Blueglass",
    plastics: "Plastics",
    helium: "Helium",
    "dirty-energy": "Dirty E",
    "clean-energy": "Clean E"
});

const RESULTS_CSS = `
.results-overlay {
    position: fixed;
    inset: 0;
    z-index: 540;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--space-3);
    overflow: hidden;
    background: var(--color-void);
}
.results-overlay[hidden] { display: none; }
.results-overlay.is-inspecting {
    background: transparent;
    pointer-events: none;
}
.results-backdrop {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    pointer-events: none;
}
.results-overlay.is-inspecting .results-backdrop--dusk { display: none; }
.results-snapshot {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0.28;
    pointer-events: none;
}
.results-overlay.is-inspecting .results-snapshot { opacity: 1; }
.results-panel {
    position: relative;
    z-index: 1;
    width: min(54rem, calc(100vw - 2rem));
    max-height: calc(100vh - 2rem);
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
}
.results-overlay.is-inspecting .results-panel { display: none; }
.results-return-bar {
    position: fixed;
    top: var(--space-3);
    right: var(--space-3);
    z-index: 550;
    pointer-events: auto;
}
.results-return-bar[hidden] { display: none; }
.results-header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
    padding-bottom: var(--space-2);
    border-bottom: var(--border-hairline) solid var(--hud-border);
}
.results-header__left {
    display: flex;
    align-items: center;
    gap: var(--space-3);
}
.results-outcome--won { color: var(--status-hp-high); }
.results-outcome--lost { color: var(--status-power-low); }
.results-outcome--draw,
.results-outcome--left,
.results-outcome--ended { color: var(--hud-accent); }
.results-meta {
    color: var(--hud-ink-secondary);
    font: 500 0.8125rem/1.2 var(--font-mono);
    font-variant-numeric: tabular-nums;
}
.results-body {
    flex: 1 1 auto;
    min-height: 13rem;
    overflow: auto;
}
.results-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.8125rem;
}
.results-table th {
    padding: 0.375rem 0.5rem;
    text-align: left;
    font: 600 0.75rem/1.2 var(--font-display);
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--hud-ink-secondary);
    border-bottom: var(--border-hairline) solid var(--hud-border);
    white-space: nowrap;
}
.results-table th.is-num,
.results-table td.is-num {
    text-align: right;
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
}
.results-table td {
    padding: 0.4rem 0.5rem;
    border-bottom: var(--border-hairline) solid rgba(255, 255, 255, 0.06);
    vertical-align: middle;
}
.results-player-cell {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    white-space: nowrap;
}
.results-swatch {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.125rem;
    height: 1.125rem;
    border-radius: 3px;
    border: 1px solid rgba(0, 0, 0, 0.6);
    flex-shrink: 0;
}
.results-swatch i {
    display: block;
    width: 0.5rem;
    height: 0.5rem;
    background: var(--color-void);
}
.results-swatch i[data-shape="circle"] { border-radius: 999px; }
.results-swatch i[data-shape="diamond"] { transform: rotate(45deg) scale(0.8); }
.results-swatch i[data-shape="triangle"] { clip-path: polygon(50% 0%, 100% 100%, 0% 100%); }
.results-swatch i[data-shape="square"] { border-radius: 1px; }
.results-swatch i[data-shape="hexagon"] { clip-path: polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%); }
.results-swatch i[data-shape="chevron"] { clip-path: polygon(0% 20%, 50% 70%, 100% 20%, 100% 55%, 50% 100%, 0% 55%); }
.results-swatch i[data-shape="cross"] { clip-path: polygon(35% 0%, 65% 0%, 65% 35%, 100% 35%, 100% 65%, 65% 65%, 65% 100%, 35% 100%, 35% 65%, 0% 65%, 0% 35%, 35% 35%); }
.results-swatch i[data-shape="ring"] { background: transparent; border: 2px solid var(--color-void); border-radius: 999px; }
.results-res-head {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
}
.results-res-head svg {
    width: 0.875rem;
    height: 0.875rem;
}
.results-graphs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
}
.results-chart {
    padding: var(--space-2) var(--space-3);
    background: var(--hud-surface-sunken);
    border: var(--border-hairline) solid var(--hud-border);
    border-radius: var(--radius-sm);
}
.results-chart__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: var(--space-1);
    font: 600 0.8125rem/1.2 var(--font-display);
    letter-spacing: 0.04em;
    text-transform: uppercase;
}
.results-chart__max {
    font: 500 0.6875rem/1 var(--font-mono);
    color: var(--hud-ink-secondary);
}
.results-chart svg {
    width: 100%;
    height: 9rem;
    display: block;
}
.results-legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
    margin-top: var(--space-2);
    font-size: 0.75rem;
    color: var(--hud-ink-secondary);
}
.results-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding-top: var(--space-2);
    border-top: var(--border-hairline) solid var(--hud-border);
}
.results-footer__left {
    display: flex;
    align-items: center;
    gap: var(--space-2);
}
.results-footer__right {
    display: flex;
    align-items: center;
    gap: var(--space-2);
}
.results-difficulty-control .ui-dropdown {
    min-width: 8.5rem;
}
.results-difficulty-label {
    font: 600 0.75rem/1 var(--font-display);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--hud-ink-secondary);
}
.results-defeat-aid {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: 0.625rem 0.75rem;
    border-radius: var(--radius-sm);
    border: var(--border-hairline) solid var(--hud-accent);
    background: rgba(232, 157, 36, 0.12);
    color: var(--hud-ink-primary);
    flex-wrap: wrap;
}
.results-defeat-aid__text {
    font: 500 0.8125rem/1.35 var(--font-ui);
    flex: 1 1 18rem;
}
@media (max-width: 780px) {
    .results-graphs { grid-template-columns: 1fr; }
}
html[data-layout="phone"] .results-overlay {
    padding:
        max(6px, var(--safe-top, 0px))
        max(8px, var(--safe-right, 0px))
        max(6px, var(--safe-bottom, 0px))
        max(8px, var(--safe-left, 0px));
}
html[data-layout="phone"] .results-panel {
    width: 100%;
    height: 100%;
    max-height: 100%;
    padding: 8px 12px;
    gap: 6px;
    overflow: hidden;
}
html[data-layout="phone"] .results-header {
    flex: 0 0 auto;
    flex-wrap: wrap;
    gap: 4px 8px;
}
html[data-layout="phone"] .results-body {
    flex: 1 1 auto;
    min-height: 0 !important;
    overflow: auto;
    touch-action: pan-x pan-y;
}
html[data-layout="phone"] .results-graphs {
    grid-template-columns: 1fr !important;
}
html[data-layout="phone"] .results-table {
    font-size: 13px;
}
html[data-layout="phone"] .results-table th,
html[data-layout="phone"] .results-meta,
html[data-layout="phone"] .results-legend,
html[data-layout="phone"] .results-chart__max,
html[data-layout="phone"] .results-difficulty-label {
    font-size: 13px;
}
html[data-layout="phone"] .results-footer {
    flex: 0 0 auto;
    flex-wrap: wrap;
    gap: 8px;
}
`;

function injectStyles(doc) {
    if (doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement("style");
    style.id = STYLE_ID;
    style.textContent = RESULTS_CSS;
    doc.head.appendChild(style);
}

function drawBackdrop(canvas) {
    const w = 1280;
    const h = 720;
    canvas.width = w;
    canvas.height = h;
    let ctx = null;
    try { ctx = canvas.getContext("2d"); } catch { ctx = null; }
    if (!ctx) return;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#151d26");
    sky.addColorStop(0.5, "#3a454d");
    sky.addColorStop(0.65, "#242b23");
    sky.addColorStop(1, "#101412");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const vignette = ctx.createRadialGradient(w / 2, h / 2, 180, w / 2, h / 2, 760);
    vignette.addColorStop(0, "rgba(11, 13, 16, 0.2)");
    vignette.addColorStop(1, "rgba(11, 13, 16, 0.9)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
}

function playerLabel(player, index) {
    const factionShort = FACTION_NAMES[player.faction] || player.faction || "Side";
    const role = player.isHuman
        ? "You"
        : (player.aiDifficulty ? `${player.aiDifficulty[0].toUpperCase()}${player.aiDifficulty.slice(1)} AI` : `Player ${index + 1}`);
    return `${role} (${factionShort})`;
}

function tierText(ms) {
    if (ms === null || ms === undefined) return "—";
    return formatClock(ms / 1000);
}

function swatch(colorIndex, showShapes = true) {
    const palette = getTeamColors();
    const tc = palette[(colorIndex || 0) % palette.length];
    return el(
        "span",
        { class: "results-swatch", style: `background:${tc.base}`, title: tc.name, "aria-hidden": "true" },
        showShapes ? el("i", { "data-shape": tc.shape }) : null
    );
}

function svgEl(doc, tag, attrs = {}) {
    const node = doc.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
        node.setAttribute(k, String(v));
    }
    return node;
}

function buildChart(doc, title, samples, players, field) {
    const ids = players.map((p) => p.id);
    const data = buildChartSeries(samples, ids, field);
    const W = 360;
    const H = 140;
    const padL = 8;
    const padR = 8;
    const padT = 10;
    const padB = 10;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    const svg = svgEl(doc, "svg", {
        viewBox: `0 0 ${W} ${H}`,
        role: "img",
        "aria-label": title
    });

    for (let g = 0; g <= 4; g++) {
        const y = padT + (g / 4) * innerH;
        svg.append(svgEl(doc, "line", {
            x1: padL, y1: y, x2: W - padR, y2: y,
            stroke: "rgba(255,255,255,0.08)",
            "stroke-width": g === 4 ? "1.5" : "1"
        }));
    }

    const palette = getTeamColors();
    data.series.forEach((line, idx) => {
        if (line.points.length === 0) return;
        const player = players[idx];
        const tc = palette[(player?.colorIndex ?? idx) % palette.length];
        const coords = line.points.map((pt) => {
            const cx = padL + pt.x * innerW;
            const cy = padT + (1 - pt.y) * innerH;
            return `${cx.toFixed(1)},${cy.toFixed(1)}`;
        });
        if (coords.length === 1) {
            const [x, y] = coords[0].split(",");
            coords.unshift(`${padL},${y}`);
            coords.push(`${x},${y}`);
        }
        svg.append(svgEl(doc, "polyline", {
            fill: "none",
            stroke: tc.base,
            "stroke-width": "2.5",
            "stroke-linejoin": "round",
            "stroke-linecap": "round",
            "data-player": line.playerId,
            points: coords.join(" ")
        }));
    });

    return el(
        "div",
        { class: "results-chart" },
        el(
            "div",
            { class: "results-chart__head" },
            el("span", {}, title),
            el("span", { class: "results-chart__max" }, `Peak ${formatCount(data.maxValue)}`)
        ),
        svg
    );
}

/**
 * Full-screen DOM Results screen compatible with `ScreenScene`.
 */
export class ResultsScreen {
    constructor(params = {}, {
        onPlayAgain = () => {},
        onMainMenu = () => {},
        onCampaign = null,
        onDifficultyChange = null,
        onKeepReplay = null,
        primaryLabel = null,
        campaignLabel = "Campaign",
        doc = document
    } = {}) {
        this.params = params;
        this.onPlayAgain = onPlayAgain;
        this.onMainMenu = onMainMenu;
        this.onCampaign = onCampaign;
        this.onDifficultyChange = onDifficultyChange;
        this.onKeepReplay = onKeepReplay;
        this.primaryLabel = primaryLabel;
        this.campaignLabel = campaignLabel;
        this.doc = doc;

        this.root = null;
        this.bodyEl = null;
        this.returnBar = null;
        this.playAgainBtn = null;
        this.inspectBtn = null;
        this.activeTab = "overview";
        this.tabPlaces = new Map(); // how far each tab is scrolled
        this.inspecting = false;

        this.handleKeyDown = (event) => {
            if (event.key === "Escape" && this.inspecting) {
                event.preventDefault();
                this.setInspecting(false);
            }
        };

        installTheme(this.doc);
        injectStyles(this.doc);
        const saved = loadSettings();
        applyTheme({
            faction: params.playerFaction || params.stats?.playerFaction || "factionA",
            scale: saved.display.uiScale,
            reducedMotion: saved.accessibility.reducedMotion,
            colorVision: saved.accessibility.colorVision
        }, this.doc.documentElement);
        this.build();
    }

    normalizedStats() {
        const s = this.params.stats;
        if (s && Array.isArray(s.players) && s.players.length > 0) {
            return s;
        }
        const faction = this.params.playerFaction || "factionA";
        const zeroMaterials = Object.fromEntries(STATS_RESOURCE_IDS.map((id) => [id, 0]));
        return {
            players: [{
                id: this.params.playerId || "player1",
                faction,
                colorIndex: 0,
                isHuman: true,
                unitsBuilt: 0,
                unitsLost: 0,
                unitsDestroyed: 0,
                materialsGathered: zeroMaterials,
                totalMaterialsGathered: 0,
                tierReachedMs: { 1: 0, 2: null, 3: null, 4: null }
            }],
            samples: []
        };
    }

    /** The recording of the match stays until the player deletes it (E15). `params.replay` promises its id, or null. */
    buildReplayButton() {
        const btn = button({
            label: "Save replay",
            onClick: async () => {
                btn.disabled = true;
                try {
                    const id = await this.params.replay;
                    if (!id) throw new Error("There is no recording of this match.");
                    await this.onKeepReplay(id);
                    btn.textContent = "Replay saved";
                } catch (error) {
                    log.warn("Saving the replay failed:", error);
                    btn.textContent = "Replay not saved";
                }
            }
        });
        return btn;
    }

    build() {
        const outcome = this.params.outcome || "ended";
        const title = this.params.title || OUTCOME_TITLES[outcome] || OUTCOME_TITLES.ended;
        const reason = REASON_LABELS[this.params.reason] || null;
        const placeText = Number.isInteger(this.params.place) && (this.params.totalSides ?? 0) >= 2
            ? `${ordinalPlace(this.params.place)} of ${this.params.totalSides}`
            : null;
        const clockText = formatClock((this.params.durationMs || 0) / 1000);
        const metaParts = [clockText];
        if (this.params.mapName) metaParts.push(this.params.mapName);
        if (this.params.seed !== undefined && this.params.seed !== null) metaParts.push(`Seed ${this.params.seed}`);

        const backdrop = el("canvas", { class: "results-backdrop results-backdrop--dusk", "aria-hidden": "true" });
        drawBackdrop(backdrop);
        const snapshot = this.params.battlefieldSnapshot
            ? el("img", { class: "results-snapshot", src: this.params.battlefieldSnapshot, alt: "Final battlefield view" })
            : null;

        const header = el(
            "header",
            { class: "results-header" },
            el(
                "div",
                { class: "results-header__left" },
                el("h2", { class: `font-display-lg results-outcome--${outcome}` }, title),
                placeText ? el("span", { class: "ui-badge", id: "results-place-badge" }, placeText) : null,
                reason ? el("span", { class: "ui-badge" }, reason) : null
            ),
            el("span", { class: "results-meta" }, metaParts.join(" · "))
        );

        const tabBar = tabs({
            label: "Results view",
            items: [
                { id: "overview", label: "Overview" },
                ...(this.params.points ? [{ id: "points", label: "Points" }] : []),
                { id: "materials", label: "Materials" },
                { id: "graphs", label: "Graphs" }
            ],
            selected: this.activeTab,
            onSelect: (id) => {
                this.tabPlaces.set(this.activeTab, [this.bodyEl.scrollTop, this.bodyEl.scrollLeft]);
                this.activeTab = id;
                this.renderTab();
                [this.bodyEl.scrollTop, this.bodyEl.scrollLeft] = this.tabPlaces.get(id) ?? [0, 0];
            }
        });

        this.bodyEl = el("div", { class: "results-body" });

        this.inspectBtn = button({
            label: "Inspect battlefield",
            onClick: () => this.setInspecting(true)
        });
        const replayBtn = this.params.replay && this.onKeepReplay ? this.buildReplayButton() : null;
        const mainMenuBtn = button({
            label: "Main menu",
            onClick: () => this.onMainMenu?.()
        });
        const campaignInfo = this.params.campaign || null;
        let resolvedPrimaryLabel = this.primaryLabel;
        if (!resolvedPrimaryLabel) {
            if (campaignInfo) {
                if (outcome === "lost") {
                    resolvedPrimaryLabel = "Restart mission";
                } else if (outcome === "won") {
                    resolvedPrimaryLabel = campaignInfo.missionNumber < 4
                        ? "Next mission"
                        : (campaignInfo.campaignId !== "geneva" ? "Next campaign" : "Campaigns");
                } else {
                    resolvedPrimaryLabel = "Play again";
                }
            } else {
                resolvedPrimaryLabel = "Play again";
            }
        }
        const campaignBtn = campaignInfo && typeof this.onCampaign === "function"
            ? button({
                label: this.campaignLabel,
                onClick: () => this.onCampaign?.()
            })
            : null;
        this.playAgainBtn = button({
            label: resolvedPrimaryLabel,
            kind: "primary",
            onClick: () => this.onPlayAgain?.()
        });

        let difficultyControl = null;
        if (campaignInfo && outcome === "lost") {
            const currentDiff = normalizeCampaignDifficulty(campaignInfo.difficulty || "normal");
            difficultyControl = el(
                "div",
                { class: "results-difficulty-control", id: "results-difficulty-control" },
                dropdown({
                    label: "Difficulty",
                    selected: currentDiff,
                    options: CAMPAIGN_DIFFICULTY_IDS.map((id) => ({
                        id,
                        label: CAMPAIGN_DIFFICULTY_LABELS[id]
                    })),
                    onSelect: (next) => this.onDifficultyChange?.(normalizeCampaignDifficulty(next))
                })
            );
        }

        const footer = el(
            "footer",
            { class: "results-footer" },
            el("div", { class: "results-footer__left" }, mainMenuBtn, campaignBtn, this.inspectBtn, replayBtn),
            difficultyControl
                ? el("div", { class: "results-footer__right" }, difficultyControl, this.playAgainBtn)
                : this.playAgainBtn
        );

        let defeatAidEl = null;
        const defeatAid = outcome === "lost" && this.params.defeatAid?.showAid ? this.params.defeatAid : null;
        if (defeatAid) {
            const lower = defeatAid.lowerDifficulty || null;
            const lowerBtn = lower
                ? button({
                    label: `Lower to ${CAMPAIGN_DIFFICULTY_LABELS[lower]} from here on`,
                    kind: "primary",
                    onClick: () => {
                        this.onDifficultyChange?.(lower);
                        const triggerSpan = this.root?.querySelector("#results-difficulty-control button span");
                        const triggerBtn = this.root?.querySelector("#results-difficulty-control button");
                        if (triggerSpan) triggerSpan.textContent = CAMPAIGN_DIFFICULTY_LABELS[lower];
                        if (triggerBtn) triggerBtn.setAttribute("aria-label", `Difficulty: ${CAMPAIGN_DIFFICULTY_LABELS[lower]}`);
                        lowerBtn.textContent = `Lowered to ${CAMPAIGN_DIFFICULTY_LABELS[lower]}`;
                        lowerBtn.disabled = true;
                    }
                })
                : null;
            if (lowerBtn) lowerBtn.id = "results-lower-difficulty-btn";
            defeatAidEl = el(
                "div",
                { class: "results-defeat-aid", id: "results-defeat-aid", role: "note" },
                defeatAid.hint
                    ? el("span", { class: "results-defeat-aid__text" }, `Hint: ${defeatAid.hint}`)
                    : null,
                lowerBtn
            );
        }

        const notes = (this.params.opponentNotes ?? []).length > 0
            ? el("div", { class: "results-defeat-aid", id: "results-opponent-notes", role: "note" }, ...this.params.opponentNotes.map((line) => el("p", { class: "results-defeat-aid__text" }, line)))
            : null;
        const card = panel(null, header, defeatAidEl, notes, tabBar, this.bodyEl, footer);
        card.classList.add("results-panel");

        this.returnBar = el(
            "div",
            { class: "results-return-bar", hidden: true },
            button({
                label: "Return to results",
                kind: "primary",
                onClick: () => this.setInspecting(false)
            })
        );

        this.root = el(
            "div",
            {
                id: "results-screen",
                class: "ui results-overlay",
                role: "dialog",
                "aria-modal": "true",
                "aria-label": title,
                hidden: true
            },
            backdrop,
            snapshot,
            card,
            this.returnBar
        );
        this.doc.body.appendChild(this.root);
        this.renderTab();
    }

    renderTab() {
        if (!this.bodyEl) return;
        const stats = this.normalizedStats();
        const players = stats.players || [];

        const showShapes = effectiveShapeCues(loadSettings());
        if (this.activeTab === "overview") {
            const rows = players.map((p, i) => el(
                "tr",
                {},
                el("td", {}, el("span", { class: "results-player-cell" }, swatch(p.colorIndex ?? i, showShapes), playerLabel(p, i))),
                el("td", { class: "is-num" }, formatCount(p.unitsBuilt)),
                el("td", { class: "is-num" }, formatCount(p.unitsLost)),
                el("td", { class: "is-num" }, formatCount(p.unitsDestroyed)),
                el("td", { class: "is-num" }, formatCount(p.totalMaterialsGathered)),
                el("td", { class: "is-num" }, tierText(p.tierReachedMs?.[2])),
                el("td", { class: "is-num" }, tierText(p.tierReachedMs?.[3])),
                el("td", { class: "is-num" }, tierText(p.tierReachedMs?.[4]))
            ));
            this.bodyEl.replaceChildren(el(
                "table",
                { class: "results-table", "aria-label": "Match summary" },
                el(
                    "thead",
                    {},
                    el(
                        "tr",
                        {},
                        el("th", {}, "Player"),
                        el("th", { class: "is-num" }, "Built"),
                        el("th", { class: "is-num" }, "Lost"),
                        el("th", { class: "is-num" }, "Destroyed"),
                        el("th", { class: "is-num" }, "Materials"),
                        el("th", { class: "is-num" }, "T2"),
                        el("th", { class: "is-num" }, "T3"),
                        el("th", { class: "is-num" }, "T4")
                    )
                ),
                el("tbody", {}, ...rows)
            ));
            return;
        }

        if (this.activeTab === "points") {
            this.bodyEl.replaceChildren(pointsList(this.params.points));
            return;
        }

        if (this.activeTab === "materials") {
            const headerCells = [
                el("th", {}, "Player"),
                ...STATS_RESOURCE_IDS.map((id) => {
                    const iconKey = `res-${id}`;
                    return el(
                        "th",
                        { class: "is-num", title: RESOURCE_SHORT_LABELS[id] || id },
                        el(
                            "span",
                            { class: "results-res-head" },
                            ICONS[iconKey] ? icon(iconKey) : null,
                            RESOURCE_SHORT_LABELS[id] || id
                        )
                    );
                })
            ];
            const rows = players.map((p, i) => el(
                "tr",
                {},
                el("td", {}, el("span", { class: "results-player-cell" }, swatch(p.colorIndex ?? i, showShapes), playerLabel(p, i))),
                ...STATS_RESOURCE_IDS.map((id) => el("td", { class: "is-num" }, formatCount(p.materialsGathered?.[id] ?? 0)))
            ));
            this.bodyEl.replaceChildren(el(
                "table",
                { class: "results-table", "aria-label": "Materials gathered" },
                el("thead", {}, el("tr", {}, ...headerCells)),
                el("tbody", {}, ...rows)
            ));
            return;
        }

        const samples = stats.samples || [];
        const legend = el(
            "div",
            { class: "results-legend" },
            ...players.map((p, i) => el("span", { class: "results-player-cell" }, swatch(p.colorIndex ?? i, showShapes), playerLabel(p, i)))
        );
        this.bodyEl.replaceChildren(
            el(
                "div",
                { class: "results-graphs" },
                buildChart(this.doc, "Income per minute", samples, players, "income"),
                buildChart(this.doc, "Army value over time", samples, players, "armyValue")
            ),
            legend
        );
    }

    setInspecting(inspect) {
        this.inspecting = Boolean(inspect);
        if (this.root) this.root.classList.toggle("is-inspecting", this.inspecting);
        if (this.returnBar) this.returnBar.hidden = !this.inspecting;
        if (!this.inspecting) this.inspectBtn?.focus();
    }

    show() {
        if (!this.root) return;
        this.root.hidden = false;
        this.doc.defaultView?.addEventListener("keydown", this.handleKeyDown);
        // DS21: initial focus starts on Play again.
        this.playAgainBtn?.focus();
    }

    hide() {
        if (!this.root) return;
        this.root.hidden = true;
        this.setInspecting(false);
        this.doc.defaultView?.removeEventListener("keydown", this.handleKeyDown);
    }

    resize() {
        // Responsive CSS layout scales automatically.
    }

    destroy() {
        this.doc.defaultView?.removeEventListener("keydown", this.handleKeyDown);
        if (this.root?.parentNode) this.root.parentNode.removeChild(this.root);
        this.root = null;
        this.bodyEl = null;
        this.returnBar = null;
        this.playAgainBtn = null;
        this.inspectBtn = null;
    }
}

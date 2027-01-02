/**
 * UI01 / DS28: Compact single-row top resource & power bar, click-to-open
 * trade drawer, and temporary bottom unit-order bar (until UI03).
 *
 * Uses the DS08 kit (`el`, `icon`, `button`), DS06/DS27 icons, and faction
 * skin tokens (`data-faction`), with zero inline styles written in GameScene.
 */

import { RESOURCE_IDS } from "../data/gameData.js";
import { DEFAULT_TRADE_RATIO } from "../game/resources.js";
import { getResourceColors } from "../theme/colors.js";
import { formatClock } from "../theme/typography.js";
import { KeyMap } from "../core/keyMap.js";
import { formatWeatherTime } from "../map/weather.js";
import { button, el, icon } from "./kit/controls.js";
import { createPanelFrame } from "./kit/panelFrame.js";
import {
    EMPTY_LINGER_MS,
    evaluateResourceVisibility,
    formatResourceAmount,
    selectPhoneTopResources,
    smogStep,
    tradeableResources
} from "./resourceVisibility.js";
import {
    TOP_BAR_COPY,
    buildTopBarExplanation,
    formatCompactPair,
    formatPowerCompact
} from "./topBarCopy.js";

const ENTER_HIGHLIGHT_MS = 1600;
const ROUNDING_EPS = 1e-6;
/** How tight the bar is set, from figures of 18 px to folded on two rows (UI92). */
const FITS = Object.freeze(["roomy", "snug", "tight", "folded"]);

function shortLabel(def, id) {
    return (def?.name || id)
        .replace("Rolled ", "")
        .replace("Crude ", "")
        .replace(" & Tubes", "")
        .replace("Resonance ", "")
        .replace("Polymer ", "")
        .replace("Wellhead ", "");
}

function powerTooltip(scopeLabel, reading) {
    if (!reading || reading.state === "none") return `${scopeLabel}: no power`;
    const suffix = reading.state === "low" ? " — LOW POWER" : reading.state === "warn" ? " — Near capacity" : "";
    return `${scopeLabel} power: ${formatPowerCompact(reading)} (used/made)${suffix}`;
}

/** Small 11x11 icon representing either one base (local) or several bases (global). */
function makeScopeIcon(doc, kind) {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = doc.createElementNS(svgNS, "svg");
    svg.setAttribute("width", "11");
    svg.setAttribute("height", "11");
    svg.setAttribute("viewBox", "0 0 12 12");
    svg.setAttribute("aria-hidden", "true");
    svg.classList.add("resource-bar__scope-icon");
    const path = doc.createElementNS(svgNS, "path");
    if (kind === "local") {
        // Single base silhouette
        path.setAttribute("d", "M2 10V5l4-3 4 3v5H2zm3-2h2v2H5V8z");
    } else {
        // Multiple bases silhouette
        path.setAttribute("d", "M1 10V6l2.5-2L6 6v4H1zm5 0V4l2.5-2L11 4v6H6z");
    }
    path.setAttribute("fill", "currentColor");
    svg.appendChild(path);
    return svg;
}

export class ResourceBar {
    constructor({
        faction = "factionA",
        resources = {},
        hasBases = false,
        hasEconomy = false,
        fromEditor = false,
        onTrade = null,
        onTogglePause = null,
        onOpenMenu = null,
        onReport = null,
        onBackToEditor = null,
        onNeedPower = null,
        onShortage = null,
        onUnpack = null,
        onRefuel = null,
        onHunt = null,
        onAirDrop = null,
        onFocus = () => {},
        hideOrderBar = false,
        keyMap = new KeyMap(),
        panelManager = null,
        doc = document,
        parent = null
    } = {}) {
        this.faction = faction;
        this.hideOrderBar = Boolean(hideOrderBar);
        this.keyMap = keyMap;
        this.panelManager = panelManager;
        this.resources = resources;
        this.hasBases = hasBases;
        this.hasEconomy = hasEconomy;
        this.fromEditor = fromEditor;
        this.onTrade = onTrade;
        this.onTogglePause = onTogglePause;
        this.onOpenMenu = onOpenMenu;
        this.onReport = onReport;
        this.onBackToEditor = onBackToEditor;
        this.onNeedPower = onNeedPower;
        this.onShortage = onShortage;
        this.onUnpack = onUnpack;
        this.onRefuel = onRefuel;
        this.onHunt = onHunt;
        this.onAirDrop = onAirDrop;
        this.onFocus = onFocus;
        this.doc = doc;
        this.parent = parent || doc.body;

        // Visibility state across updates
        this.seenVisible = new Set();
        this.emptySinceMs = {};
        this.previouslyVisible = new Set();
        this.enterUntilMs = {};
        this.hasInitializedVisibility = false;
        this.currentTechTier = 1;
        this.tradeStock = {};
        this.tradeRatio = DEFAULT_TRADE_RATIO;
        this.tradeOptionsKey = "";
        this.drawerOpen = false;
        this.drawerAnchorId = null;
        this.explanations = new Map();
        this.activeTipKey = null;
        this.activeTipAnchor = null;

        this._build();
        this._bindEvents();
    }

    _build() {
        const resGroup = el("div", { class: "resource-bar__resources", role: "group", "aria-label": "Resources" });
        this.chips = {};

        for (const id of RESOURCE_IDS) {
            const def = this.resources[id] || { name: id, color: "#94a3b8" };
            const ico = icon(`res-${id}`);
            if (def.color) ico.style.color = def.color;
            ico.classList.add("resource-bar__res-icon");

            const localEl = el("span", { class: "resource-bar__num resource-bar__local", "data-local-value": id });
            const sepEl = el("span", { class: "resource-bar__subsep", hidden: true }, "/");
            const globalEl = el("span", { class: "resource-bar__num resource-bar__global", "data-resource-value": id }, "0");
            const emptyTag = el("span", { class: "resource-bar__empty-tag", hidden: true }, "0");

            const btn = el(
                "button",
                {
                    type: "button",
                    class: "resource-bar__chip",
                    "data-resource-id": id,
                    "data-state": "hidden",
                    "aria-expanded": "false",
                    "aria-controls": "resource-drawer",
                    hidden: true,
                    onclick: () => {
                        if (this.toggleDrawer(id) && this.chips[id].btn.dataset.shortage) this.onShortage?.(id);
                    }
                },
                ico,
                localEl,
                sepEl,
                globalEl,
                emptyTag
            );
            this._wireExplain(btn, `res:${id}`);
            this.chips[id] = { btn, ico, localEl, sepEl, globalEl, emptyTag, def };
            resGroup.appendChild(btn);
        }

        // Smog 4-step indicator
        const smogIcon = icon("res-smog");
        smogIcon.classList.add("resource-bar__smog-icon");
        this.smogPips = [1, 2, 3, 4].map((n) => el("span", { class: "resource-bar__smog-pip", "data-pip": String(n) }));
        this.smogValueEl = el("span", { class: "resource-bar__num" }, "0");
        this.smogBadge = el(
            "span",
            {
                id: "smog-badge",
                class: "resource-bar__smog",
                "data-smog-step": "1",
                role: "status",
                tabIndex: 0,
                "aria-label": "Smog 0/100, Clean Skies"
            },
            smogIcon,
            el("span", { class: "resource-bar__word", "aria-hidden": "true" }, TOP_BAR_COPY.indicators.smog.name),
            el("span", { class: "resource-bar__smog-pips", "aria-hidden": "true" }, ...this.smogPips),
            this.smogValueEl
        );
        this._wireExplain(this.smogBadge, "smog", { toggleOnClick: true });

        // Stacked This base above All bases power bars (icon replaces "L" / "G")
        const makePowerRow = (id, label) => {
            const fill = el("span", { class: "resource-bar__power-fill" });
            const track = el("span", { class: "resource-bar__power-track" }, fill);
            const val = el("span", { class: "resource-bar__num resource-bar__power-val" }, "–");
            const lowBadge = el("span", { class: "resource-bar__low-badge", hidden: true }, "LOW");
            const scopeIcon = makeScopeIcon(this.doc, id);
            const row = el(
                "div",
                {
                    class: "resource-bar__power-row",
                    "data-power-scope": id,
                    "data-state": "none",
                    role: "meter",
                    tabIndex: 0,
                    "aria-label": `${label}: no power`
                },
                el("span", { class: "resource-bar__power-label", "aria-hidden": "true" }, scopeIcon),
                track,
                val,
                lowBadge
            );
            this._wireExplain(row, `power:${id}`, { toggleOnClick: true });
            return { row, fill, val, lowBadge, label };
        };
        this.powerMeters = {
            local: makePowerRow("local", TOP_BAR_COPY.scopes.thisBase),
            global: makePowerRow("global", TOP_BAR_COPY.scopes.allBases)
        };
        const powerIcon = icon("power");
        powerIcon.classList.add("resource-bar__power-icon");
        this.noPowerBtn = el("button", { type: "button", id: "no-power-btn", class: "resource-bar__no-power", onclick: () => this.onNeedPower?.() },
            TOP_BAR_COPY.indicators.noPower.name);
        this._wireExplain(this.noPowerBtn, "power:none");
        this.powerBar = el(
            "div",
            {
                id: "power-bar", class: "resource-bar__power", role: "group", "aria-label": "Power grids",
                onclick: () => {
                    if (this.powerBar.classList.contains("is-shortage")) this.onShortage?.("power");
                }
            },
            powerIcon,
            this.noPowerBtn,
            el("div", { class: "resource-bar__power-stack" }, this.powerMeters.local.row, this.powerMeters.global.row)
        );

        // Army count (plain number, Q18)
        const armyIcon = icon("guard");
        armyIcon.classList.add("resource-bar__meta-icon");
        this.armyValueEl = el("span", { class: "resource-bar__num" }, "0");
        this.armyBadge = el(
            "span",
            { id: "army-count", class: "resource-bar__meta", role: "status", tabIndex: 0, "aria-label": "Army: 0 units" },
            armyIcon,
            this.armyValueEl
        );
        this._wireExplain(this.armyBadge, "army", { toggleOnClick: true });

        // Compact match clock + day/night phase tooltip
        this.clockBadge = el(
            "span",
            { id: "day-night-clock", class: "resource-bar__meta resource-bar__clock", tabIndex: 0, "aria-label": "Match time" },
            "00:00"
        );
        this._wireExplain(this.clockBadge, "clock", { toggleOnClick: true });

        // Compact wind indicator
        const svgNS = "http://www.w3.org/2000/svg";
        const windSvg = this.doc.createElementNS(svgNS, "svg");
        windSvg.setAttribute("width", "14");
        windSvg.setAttribute("height", "14");
        windSvg.setAttribute("viewBox", "0 0 18 18");
        windSvg.classList.add("resource-bar__wind-svg");
        const nextGroup = this.doc.createElementNS(svgNS, "g");
        nextGroup.setAttribute("data-role", "wind-next");
        nextGroup.style.display = "none";
        const nextPath = this.doc.createElementNS(svgNS, "path");
        nextPath.setAttribute("d", "M3 9 H14 M10 5 L14.5 9 L10 13");
        nextPath.setAttribute("fill", "none");
        nextPath.setAttribute("stroke", "#fbbf24");
        nextPath.setAttribute("stroke-width", "1.8");
        nextPath.setAttribute("stroke-dasharray", "2 1.5");
        nextPath.setAttribute("stroke-linecap", "round");
        nextPath.setAttribute("stroke-linejoin", "round");
        nextGroup.appendChild(nextPath);
        const nowGroup = this.doc.createElementNS(svgNS, "g");
        nowGroup.setAttribute("data-role", "wind-now");
        const nowPath = this.doc.createElementNS(svgNS, "path");
        nowPath.setAttribute("d", "M3 9 H14 M10 5 L14.5 9 L10 13");
        nowPath.setAttribute("fill", "none");
        nowPath.setAttribute("stroke", "currentColor");
        nowPath.setAttribute("stroke-width", "2.2");
        nowPath.setAttribute("stroke-linecap", "round");
        nowPath.setAttribute("stroke-linejoin", "round");
        nowGroup.appendChild(nowPath);
        windSvg.appendChild(nextGroup);
        windSvg.appendChild(nowGroup);
        this.windTextEl = el("span", { "data-role": "wind-text" }, "E");
        this.windNowGroup = nowGroup;
        this.windNextGroup = nextGroup;
        this.windBadge = el(
            "span",
            {
                id: "wind-hud",
                class: "resource-bar__meta resource-bar__wind",
                tabIndex: 0,
                "aria-label": "Wind direction and strength",
                hidden: true
            },
            windSvg,
            this.windTextEl
        );
        this._wireExplain(this.windBadge, "wind", { toggleOnClick: true });

        // The weather and, when a change is near, what comes and when (M15)
        this.weatherTextEl = el("span", { "data-role": "weather-text" }, "");
        this.weatherBadge = el(
            "span",
            { id: "weather-hud", class: "resource-bar__meta resource-bar__weather", tabIndex: 0, "aria-label": "Weather", hidden: true },
            this.weatherTextEl
        );
        this._wireExplain(this.weatherBadge, "weather", { toggleOnClick: true });

        // Right-side controls
        this.pauseBtn = button({
            label: "Pause",
            onClick: () => this.onTogglePause?.()
        });
        this.pauseBtn.id = "pause-toggle-btn";
        this.pauseBtn.classList.add("resource-bar__btn");
        this._wireExplain(this.pauseBtn, "pause");

        this.reportBtn = null;
        if (this.onReport) {
            this.reportBtn = button({
                label: "Report",
                onClick: () => this.onReport?.()
            });
            this.reportBtn.id = "report-problem-btn";
            this.reportBtn.setAttribute("aria-label", "Report a problem");
            this.reportBtn.classList.add("resource-bar__btn");
            this._wireExplain(this.reportBtn, "report");
        }

        this.menuBtn = button({
            label: "Menu",
            onClick: () => this.onOpenMenu?.()
        });
        this.menuBtn.id = "menu-btn";
        this.menuBtn.setAttribute("aria-label", "Open match menu (Esc)");
        this.menuBtn.classList.add("resource-bar__btn");
        this._wireExplain(this.menuBtn, "menu");

        this.editorBtn = null;
        if (this.fromEditor && this.onBackToEditor) {
            this.editorBtn = button({
                label: "Editor",
                kind: "primary",
                onClick: () => this.onBackToEditor?.()
            });
            this.editorBtn.id = "back-to-editor-btn";
            this.editorBtn.setAttribute("aria-label", "Back to Map Editor");
            this.editorBtn.classList.add("resource-bar__btn");
            this._wireExplain(this.editorBtn, "editor");
        }

        this.phoneActionsOpen = false;
        this.phoneActionsBtn = button({
            label: "Menu",
            onClick: () => this.togglePhoneActions()
        });
        this.phoneActionsBtn.id = "phone-actions-btn";
        this.phoneActionsBtn.classList.add("resource-bar__btn", "resource-bar__phone-actions-btn");
        this.phoneActionsBtn.setAttribute("aria-haspopup", "menu");
        this.phoneActionsBtn.setAttribute("aria-expanded", "false");
        this.phoneActionsBtn.setAttribute("aria-label", "Match actions");

        const sep = () => el("span", { class: "resource-bar__sep", "aria-hidden": "true" });
        const controls = el(
            "div",
            { class: "resource-bar__controls" },
            this.pauseBtn,
            this.reportBtn,
            this.menuBtn,
            this.editorBtn,
            this.phoneActionsBtn
        );

        const barChildren = [
            resGroup,
            sep(),
            this.smogBadge,
            sep(),
            this.powerBar,
            sep(),
            this.armyBadge,
            this.clockBadge,
            this.windBadge,
            this.weatherBadge,
            sep(),
            controls
        ];

        if (this.panelManager) {
            this.frame = createPanelFrame({
                id: "resource-bar",
                elementId: "resource-hud",
                className: "resource-bar",
                title: "Resources",
                faction: this.faction,
                closable: false,
                resizable: false,
                compactHeader: true,
                content: barChildren,
                onDragStart: () => this.panelManager.beginDrag("resource-bar"),
                onDragMove: (dx, dy) => this.panelManager.moveDrag("resource-bar", dx, dy),
                onDragEnd: () => this.panelManager.endDrag("resource-bar"),
                onKeyMove: (dx, dy) => this.panelManager.nudgePanel("resource-bar", dx, dy),
                onResetSize: () => this.panelManager.resetPanelSize("resource-bar"),
                onPinToggle: (next) => this.panelManager.setPinned("resource-bar", next),
                doc: this.doc
            });
            this.barEl = this.frame.root;
        } else {
            this.frame = null;
            this.barEl = el(
                "header",
                {
                    id: "resource-hud",
                    class: "ui resource-bar",
                    "data-faction": this.faction,
                    "aria-label": "Match resources and status"
                },
                ...barChildren
            );
        }

        // Trade drawer (no selects in the top bar!)
        this.giveSelect = el("select", { id: "trade-give-select", class: "resource-drawer__select", "aria-label": "Commodity to give" });
        this.receiveSelect = el("select", { id: "trade-receive-select", class: "resource-drawer__select", "aria-label": "Commodity to receive" });
        this.tradeBtn = button({
            label: `Trade ${DEFAULT_TRADE_RATIO}:1`,
            kind: "primary",
            onClick: () => this.onTrade?.(this.giveSelect.value, this.receiveSelect.value)
        });
        this.tradeBtn.id = "trade-btn";
        this.tradeNote = el("p", { id: "trade-note", class: "resource-drawer__note", role: "status" });
        const closeDrawerBtn = button({
            label: "Close",
            onClick: () => this.closeDrawer()
        });
        closeDrawerBtn.classList.add("resource-drawer__close");

        this.phoneStocksEl = el("div", {
            id: "phone-stocks-summary",
            class: "resource-drawer__stocks",
            role: "group",
            "aria-label": "All stocks and power"
        });

        this.drawerEl = el(
            "section",
            {
                id: "resource-drawer",
                class: "ui ui-panel resource-drawer",
                "data-faction": this.faction,
                "aria-label": "Trade",
                hidden: true
            },
            el(
                "div",
                { class: "resource-drawer__header" },
                el("h3", {}, "Stocks & Trade"),
                closeDrawerBtn
            ),
            this.phoneStocksEl,
            el(
                "div",
                { class: "resource-drawer__row" },
                this.giveSelect,
                el("span", { class: "resource-drawer__arrow", "aria-hidden": "true" }, "→"),
                this.receiveSelect,
                this.tradeBtn
            ),
            this.tradeNote,
            el("p", { class: "resource-drawer__note" }, "Energy can't be traded. Tap a power plant to see what it makes.")
        );
        this._syncTradeOptions(1);

        // Phone single-button actions popover (Pause, Report, Menu, Editor)
        this.phonePauseBtn = button({
            label: "Pause",
            wide: true,
            onClick: () => {
                this.closePhoneActions();
                this.onTogglePause?.();
            }
        });
        this.phonePauseBtn.id = "phone-menu-pause-btn";
        this.phonePauseBtn.setAttribute("role", "menuitem");

        this.phoneReportBtn = this.onReport ? button({
            label: "Report a problem",
            wide: true,
            onClick: () => {
                this.closePhoneActions();
                this.onReport?.();
            }
        }) : null;
        if (this.phoneReportBtn) {
            this.phoneReportBtn.id = "phone-menu-report-btn";
            this.phoneReportBtn.setAttribute("role", "menuitem");
        }

        this.phoneMenuBtn = button({
            label: "Menu",
            wide: true,
            onClick: () => {
                this.closePhoneActions();
                this.onOpenMenu?.();
            }
        });
        this.phoneMenuBtn.id = "phone-menu-open-btn";
        this.phoneMenuBtn.setAttribute("role", "menuitem");

        this.phoneEditorBtn = this.fromEditor && this.onBackToEditor ? button({
            label: "Editor",
            kind: "primary",
            wide: true,
            onClick: () => {
                this.closePhoneActions();
                this.onBackToEditor?.();
            }
        }) : null;
        if (this.phoneEditorBtn) {
            this.phoneEditorBtn.id = "phone-menu-editor-btn";
            this.phoneEditorBtn.setAttribute("role", "menuitem");
        }

        this.phoneActionsMenu = el(
            "div",
            {
                id: "phone-actions-menu",
                class: "ui ui-panel phone-actions-menu",
                "data-faction": this.faction,
                role: "menu",
                "aria-label": "Match actions",
                hidden: true
            },
            this.phonePauseBtn,
            this.phoneReportBtn,
            this.phoneMenuBtn,
            this.phoneEditorBtn
        );

        // Temporary bottom bar for unit orders until UI03 lands
        this.unpackBtn = button({ label: "Unpack", onClick: () => this.onUnpack?.() });
        this.unpackBtn.id = "unpack-btn";
        this.unpackBtn.hidden = true;

        this.refuelBtn = button({ label: "Refuel", onClick: () => this.onRefuel?.() });
        this.refuelBtn.id = "refuel-btn";
        this.refuelBtn.hidden = true;

        this.huntBtn = button({ label: "Hunt", onClick: () => this.onHunt?.() });
        this.huntBtn.id = "hunt-btn";
        this.huntBtn.hidden = true;

        this.airDropBtn = button({ label: "Air drop", onClick: () => this.onAirDrop?.() });
        this.airDropBtn.id = "air-drop-btn";
        this.airDropBtn.hidden = true;

        this.orderBarEl = el(
            "div",
            {
                id: "unit-order-bar",
                class: "ui resource-orders",
                "data-faction": this.faction,
                role: "toolbar",
                "aria-label": "Unit orders",
                hidden: true
            },
            this.unpackBtn,
            this.refuelBtn,
            this.huntBtn,
            this.airDropBtn
        );

        this.showKeys(this.keyMap);
        this.tipEl = el("div", { id: "top-bar-tip", class: "top-bar-tip", role: "tooltip", hidden: true });
        this.parent.appendChild(this.barEl);
        this.parent.appendChild(this.tipEl);
        this.parent.appendChild(this.drawerEl);
        this.parent.appendChild(this.phoneActionsMenu);
        if (!this.hideOrderBar) {
            this.parent.appendChild(this.orderBarEl);
        }
        if (this.panelManager) {
            this.panelManager.register({
                id: "resource-bar",
                title: "Resources",
                element: this.barEl,
                frame: this.frame,
                closable: false,
                resizable: false,
                onMeasure: () => ({
                    width: this.barEl.offsetWidth || 620,
                    height: this.barEl.offsetHeight || 32
                })
            });
        }
    }

    _wireExplain(node, key, { toggleOnClick = false } = {}) {
        node.dataset.explainKey = key;
        node.addEventListener("mouseenter", () => this.showExplanation(key, node));
        node.addEventListener("focus", () => this.showExplanation(key, node));
        node.addEventListener("mouseleave", () => this.hideExplanation(key));
        node.addEventListener("blur", () => this.hideExplanation(key));
        if (toggleOnClick) {
            node.addEventListener("click", (event) => {
                event.stopPropagation();
                if (this.activeTipKey === key && this.tipEl && !this.tipEl.hidden) {
                    this.hideExplanation();
                } else {
                    this.showExplanation(key, node);
                }
            });
        }
        node.addEventListener("keydown", (event) => {
            if (event.key === "Escape") this.hideExplanation();
        });
    }

    showExplanation(key, anchor) {
        if (!this.tipEl) return;
        const info = this.explanations.get(key) || buildTopBarExplanation(key);
        if (!info) return;
        this.activeTipKey = key;
        this.activeTipAnchor = anchor;
        const nodes = [el("strong", { class: "top-bar-tip__title" }, info.title)];
        for (const line of info.lines || []) {
            nodes.push(el("div", { class: `top-bar-tip__line${info.shortage ? " is-shortage" : ""}` }, line));
        }
        if (info.detail) nodes.push(el("p", { class: "top-bar-tip__detail" }, info.detail));
        if (info.hint) nodes.push(el("div", { class: "top-bar-tip__hint" }, info.hint));
        this.tipEl.replaceChildren(...nodes);
        this.tipEl.hidden = false;
        this._positionTip(anchor);
    }

    _positionTip(anchor) {
        if (!this.tipEl || !anchor || typeof anchor.getBoundingClientRect !== "function") return;
        const barRect = this.barEl?.getBoundingClientRect?.() || { bottom: 38 };
        const aRect = anchor.getBoundingClientRect();
        const tipW = this.tipEl.getBoundingClientRect?.().width || 240;
        const vw = this.doc?.defaultView?.innerWidth || 1280;
        const center = aRect.left + (aRect.width || 0) / 2;
        const left = Math.max(8, Math.min(vw - tipW - 8, center - tipW / 2));
        this.tipEl.style.left = `${Math.round(left)}px`;
        this.tipEl.style.top = `${Math.round((barRect.bottom || 38) + 6)}px`;
    }

    hideExplanation(key = null) {
        if (key && this.activeTipKey !== key) return;
        this.activeTipKey = null;
        this.activeTipAnchor = null;
        if (this.tipEl) this.tipEl.hidden = true;
    }

    _bindEvents() {
        const keepCanvasFocus = (event) => {
            if (event.target.tagName === "BUTTON") event.preventDefault();
        };
        this.barEl.addEventListener("mousedown", keepCanvasFocus);
        this.orderBarEl.addEventListener("mousedown", keepCanvasFocus);
        for (const select of [this.giveSelect, this.receiveSelect]) {
            select.addEventListener("change", () => {
                this._updateTradeNote();
                this.onFocus();
            });
        }
        this._onDocMouseDown = (event) => {
            if (!this.barEl.contains(event.target)) {
                this.hideExplanation();
            }
            if (this.phoneActionsOpen && !this.phoneActionsMenu.contains(event.target) && !this.phoneActionsBtn.contains(event.target)) {
                this.closePhoneActions();
            }
            if (!this.drawerOpen) return;
            if (this.drawerEl.contains(event.target) || this.barEl.contains(event.target)) return;
            this.closeDrawer();
        };
        this._onDocKeyDown = (event) => {
            if (event.key === "Escape") {
                this.closePhoneActions();
            }
        };
        this.doc.addEventListener("mousedown", this._onDocMouseDown);
        this.doc.addEventListener("keydown", this._onDocKeyDown);
    }

    togglePhoneActions() {
        if (this.phoneActionsOpen) {
            this.closePhoneActions();
            return false;
        }
        this.closeDrawer();
        this.phoneActionsOpen = true;
        this.phoneActionsMenu.hidden = false;
        this.phoneActionsBtn.setAttribute("aria-expanded", "true");
        if (typeof this.barEl.getBoundingClientRect === "function") {
            const rect = this.barEl.getBoundingClientRect();
            if (rect.bottom > 0) this.phoneActionsMenu.style.top = `${Math.ceil(rect.bottom + 6)}px`;
        }
        return true;
    }

    closePhoneActions() {
        if (!this.phoneActionsOpen && this.phoneActionsMenu?.hidden) return;
        this.phoneActionsOpen = false;
        if (this.phoneActionsMenu) this.phoneActionsMenu.hidden = true;
        this.phoneActionsBtn?.setAttribute("aria-expanded", "false");
        this.onFocus();
    }

    _syncTradeOptions(techTier) {
        const ids = tradeableResources(this.resources, techTier);
        const key = ids.join(",");
        if (key === this.tradeOptionsKey) return;
        this.tradeOptionsKey = key;
        const prevGive = this.giveSelect.value;
        const prevReceive = this.receiveSelect.value;
        this.giveSelect.replaceChildren();
        this.receiveSelect.replaceChildren();
        for (const id of ids) {
            const label = shortLabel(this.resources[id], id);
            this.giveSelect.appendChild(el("option", { value: id }, label));
            this.receiveSelect.appendChild(el("option", { value: id }, label));
        }
        if (ids.includes(prevGive)) this.giveSelect.value = prevGive;
        else if (ids[0]) this.giveSelect.value = ids[0];
        if (ids.includes(prevReceive) && prevReceive !== this.giveSelect.value) {
            this.receiveSelect.value = prevReceive;
        } else if (ids[1]) {
            this.receiveSelect.value = ids[1];
        } else if (ids[0]) {
            this.receiveSelect.value = ids[0];
        }
    }

    /** What the base in view has of the chosen material, and what one trade gives. */
    _updateTradeNote() {
        const give = this.giveSelect.value;
        const receive = this.receiveSelect.value;
        const have = Math.floor((Number(this.tradeStock[give]) || 0) + ROUNDING_EPS);
        const name = (id) => shortLabel(this.resources[id], id).toLowerCase();
        const text = give === receive
            ? "Pick two different materials."
            : `${this.tradeRatio} ${name(give)} give 1 ${name(receive)}. This base has ${have} ${name(give)}.`;
        if (this.tradeNote.textContent !== text) this.tradeNote.textContent = text;
        this.tradeBtn.disabled = give === receive || have < this.tradeRatio;
    }

    isDrawerOpen() {
        return this.drawerOpen;
    }

    /** Does a mark here show that this is short? A phone's bar has no room for the power. */
    marksShortage(resource) {
        if (resource === "power") return this.doc.documentElement.dataset.layout !== "phone";
        return Object.hasOwn(this.chips, resource);
    }

    toggleDrawer(resourceId = null) {
        if (this.drawerOpen && (!resourceId || this.drawerAnchorId === resourceId)) {
            this.closeDrawer();
            return false;
        }
        this.openDrawer(resourceId);
        return true;
    }

    openDrawer(resourceId = null) {
        this._syncTradeOptions(this.currentTechTier);
        if (resourceId) {
            const ids = tradeableResources(this.resources, this.currentTechTier);
            if (ids.includes(resourceId)) {
                // One that is short is wanted, one that there is plenty of is given
                const isShort = (Number(this.tradeStock[resourceId]) || 0) < this.tradeRatio;
                const [chosen, other] = isShort ? [this.receiveSelect, this.giveSelect] : [this.giveSelect, this.receiveSelect];
                chosen.value = resourceId;
                if (isShort || other.value === resourceId) {
                    const [alt] = ids.filter((id) => id !== resourceId)
                        .sort((a, b) => (isShort ? (this.tradeStock[b] || 0) - (this.tradeStock[a] || 0) : 0));
                    if (alt) other.value = alt;
                }
            }
        }
        this.drawerOpen = true;
        this.drawerAnchorId = resourceId;
        this.drawerEl.hidden = false;
        this._updateTradeNote();
        this._positionDrawer();
        for (const [id, chip] of Object.entries(this.chips)) {
            chip.btn.setAttribute("aria-expanded", String(id === resourceId));
        }
    }

    _positionDrawer() {
        if (!this.drawerEl || typeof this.barEl.getBoundingClientRect !== "function") return;
        const rect = this.barEl.getBoundingClientRect();
        if (rect.bottom > 0) {
            this.drawerEl.style.top = `${Math.ceil(rect.bottom + 6)}px`;
        }
    }

    closeDrawer() {
        if (!this.drawerOpen && this.drawerEl.hidden) return;
        this.drawerOpen = false;
        this.drawerAnchorId = null;
        this.drawerEl.hidden = true;
        for (const chip of Object.values(this.chips)) {
            chip.btn.setAttribute("aria-expanded", "false");
        }
        this.onFocus();
    }

    setPaused(paused) {
        const isPaused = Boolean(paused);
        const text = isPaused ? "Resume" : "Pause";
        if (this.pauseBtn.textContent !== text) this.pauseBtn.textContent = text;
        this.pauseBtn.setAttribute("aria-pressed", String(isPaused));
        if (this.phonePauseBtn) {
            if (this.phonePauseBtn.textContent !== text) this.phonePauseBtn.textContent = text;
            this.phonePauseBtn.setAttribute("aria-pressed", String(isPaused));
        }
    }

    _renderPhoneStocks({ items, pool, localBase, showLocal, incomePerMin, power, smog, armyCount, clockShort, shortageSet }) {
        if (!this.phoneStocksEl) return;
        const rows = [];
        for (const item of items) {
            if (!item.visible && !shortageSet.has(item.id)) continue;
            const def = this.resources[item.id] || { name: item.id };
            const ico = icon(`res-${item.id}`);
            if (def.color) ico.style.color = def.color;
            const globalAmt = formatResourceAmount(Math.floor(Math.max(0, Number(pool[item.id]) || 0) + ROUNDING_EPS));
            const isStored = def.kind !== "energy";
            const localAmt = showLocal && isStored && localBase
                ? formatResourceAmount(Math.floor(Math.max(0, Number(localBase.goods?.[item.id]) || 0) + ROUNDING_EPS))
                : null;
            const rate = Math.round(item.incomePerMin || 0);
            const valText = localAmt !== null ? `${localAmt}/${globalAmt}` : globalAmt;
            rows.push(el(
                "div",
                { class: `resource-drawer__stock-row${shortageSet.has(item.id) ? " is-shortage" : ""}`, "data-stock-id": item.id },
                ico,
                el("span", { class: "resource-drawer__stock-name" }, shortLabel(def, item.id)),
                el("span", { class: "resource-drawer__stock-val" }, rate > 0 ? `${valText} (+${formatResourceAmount(rate)}/m)` : valText)
            ));
        }
        const localPow = formatPowerCompact(power?.local);
        const globalPow = formatPowerCompact(power?.global);
        const lowPow = power?.local?.state === "low" || power?.global?.state === "low";
        const meta = el(
            "div",
            { class: "resource-drawer__meta-grid" },
            el("div", { class: `resource-drawer__meta-item${lowPow ? " is-shortage" : ""}` }, `Power: ${localPow}${showLocal ? ` / ${globalPow}` : ""}${lowPow ? " LOW" : ""}`),
            el("div", { class: "resource-drawer__meta-item" }, `Smog: ${smog.value}/100`),
            el("div", { class: "resource-drawer__meta-item" }, `Army: ${armyCount}`),
            el("div", { class: "resource-drawer__meta-item" }, `Time: ${clockShort}`)
        );
        this.phoneStocksEl.replaceChildren(
            el("div", { class: "resource-drawer__stock-grid" }, ...rows),
            meta
        );
    }

    update({
        pool = {},
        localBase = null,
        tradeStock = pool,
        baseCount = 0,
        techTier = 1,
        incomePerMin = {},
        activeSources = {},
        nowMs = 0,
        pollution = 0,
        power = null,
        armyCount = 0,
        simTimeSeconds = 0,
        clock = null,
        wind = null,
        weather = null,
        tradeRatio = DEFAULT_TRADE_RATIO,
        orders = null,
        shortageResources = null
    } = {}) {
        const shortageSet = shortageResources instanceof Set
            ? shortageResources
            : new Set(Array.isArray(shortageResources) ? shortageResources : []);
        this.currentTechTier = techTier;
        this.tradeStock = tradeStock;
        this.tradeRatio = tradeRatio;
        this._syncTradeOptions(techTier);

        const { items } = evaluateResourceVisibility({
            resourceIds: RESOURCE_IDS,
            resources: this.resources,
            techTier,
            stocks: pool,
            incomePerMin,
            activeSources,
            seenVisible: this.seenVisible,
            emptySinceMs: this.emptySinceMs,
            nowMs,
            lingerMs: EMPTY_LINGER_MS
        });

        const showLocal = this.hasBases && baseCount > 1;
        const enteringIds = new Set();
        for (const item of items) {
            const chip = this.chips[item.id];
            if (!chip) continue;
            const isShortage = shortageSet.has(item.id);
            const isVisible = item.visible || isShortage;
            chip.btn.hidden = !isVisible;
            chip.btn.dataset.state = item.state;

            if (isVisible && this.hasInitializedVisibility && !this.previouslyVisible.has(item.id)) {
                this.enterUntilMs[item.id] = nowMs + ENTER_HIGHLIGHT_MS;
            }
            if (isVisible) this.previouslyVisible.add(item.id);
            else this.previouslyVisible.delete(item.id);
            const entering = isVisible && (this.enterUntilMs[item.id] ?? 0) > nowMs;
            if (entering) enteringIds.add(item.id);
            chip.btn.classList.toggle("is-entering", entering);

            const globalAmt = Math.floor(Math.max(0, Number(pool[item.id]) || 0) + ROUNDING_EPS);
            const globalText = formatResourceAmount(globalAmt);
            const isStored = chip.def.kind !== "energy";
            const localAmt = localBase && isStored
                ? Math.floor(Math.max(0, Number(localBase.goods?.[item.id]) || 0) + ROUNDING_EPS)
                : null;

            if (item.state === "empty") {
                chip.localEl.hidden = true;
                chip.sepEl.hidden = true;
                chip.globalEl.hidden = true;
                chip.emptyTag.hidden = false;
            } else if (showLocal && isStored) {
                chip.localEl.hidden = false;
                chip.sepEl.hidden = false;
                chip.globalEl.hidden = false;
                chip.emptyTag.hidden = true;
                const localText = localBase ? formatResourceAmount(localAmt) : "—";
                if (chip.localEl.textContent !== localText) chip.localEl.textContent = localText;
                if (chip.globalEl.textContent !== globalText) chip.globalEl.textContent = globalText;
            } else {
                chip.localEl.hidden = true;
                chip.sepEl.hidden = true;
                chip.globalEl.hidden = false;
                chip.emptyTag.hidden = true;
                const localText = localBase && isStored ? formatResourceAmount(localAmt) : "";
                if (chip.localEl.textContent !== localText) chip.localEl.textContent = localText;
                if (chip.globalEl.textContent !== globalText) chip.globalEl.textContent = globalText;
            }

            const name = chip.def.name || item.id;
            const rate = Math.round(item.incomePerMin || 0);
            const rateText = formatResourceAmount(rate);
            chip.btn.classList.toggle("is-shortage", isShortage);
            if (isShortage) chip.btn.dataset.shortage = "true";
            else delete chip.btn.dataset.shortage;

            const isEnergy = chip.def.kind === "energy";
            const localDisplay = localBase ? formatResourceAmount(localAmt) : "—";
            const explain = buildTopBarExplanation(`res:${item.id}`, {
                name,
                showLocal,
                isStored,
                isEnergy,
                localText: localDisplay,
                globalText,
                rate,
                rateText,
                shortage: isShortage,
                isEmpty: item.state === "empty"
            });
            this.explanations.set(`res:${item.id}`, explain);
            const ariaTip = showLocal && isStored
                ? `${name}: ${formatCompactPair(localDisplay, globalText)} (${TOP_BAR_COPY.scopes.thisBase}/${TOP_BAR_COPY.scopes.allBases})${isShortage ? " — shortage" : ""}`
                : `${name}: ${globalText}${isShortage ? " — shortage" : ""}`;
            chip.btn.setAttribute("aria-label", ariaTip);
            chip.btn.removeAttribute("title");
        }
        const phoneTopIds = new Set(selectPhoneTopResources({
            items,
            pool,
            shortageSet,
            activeSources,
            incomePerMin,
            enteringIds,
            maxCount: 4
        }));
        for (const [id, chip] of Object.entries(this.chips)) {
            if (phoneTopIds.has(id)) chip.btn.dataset.phoneTop = "true";
            else delete chip.btn.dataset.phoneTop;
        }
        this.hasInitializedVisibility = true;

        // Smog 4-step meter
        const smog = smogStep(pollution);
        this.smogBadge.dataset.smogStep = String(smog.step);
        this.smogBadge.dataset.smog = String(smog.value);
        const smogText = String(smog.value);
        if (this.smogValueEl.textContent !== smogText) this.smogValueEl.textContent = smogText;
        for (let i = 0; i < this.smogPips.length; i++) {
            this.smogPips[i].classList.toggle("is-on", i < smog.step);
        }
        const smogTip = `Smog: ${formatCompactPair(smog.value, 100)} (${smog.label})`;
        this.smogBadge.removeAttribute("title");
        this.smogBadge.setAttribute("aria-label", smogTip);
        this.explanations.set("smog", buildTopBarExplanation("smog", { value: smog.value, label: smog.label }));

        // Stacked This base / All bases power bars
        const hasPower = ["local", "global"].some((key) => power?.[key] && power[key].state !== "none");
        this.powerBar.classList.toggle("is-none", !hasPower);
        this.powerBar?.classList.toggle("is-shortage", shortageSet.has("power") || power?.local?.state === "low" || power?.global?.state === "low");
        for (const key of ["local", "global"]) {
            const meter = this.powerMeters[key];
            const reading = power?.[key] || { text: "", fill: 0, state: "none" };
            meter.row.dataset.state = reading.state;
            meter.fill.style.width = `${Math.round((reading.fill || 0) * 100)}%`;
            const valText = formatPowerCompact(reading);
            if (meter.val.textContent !== valText) meter.val.textContent = valText;
            meter.lowBadge.hidden = reading.state !== "low" && reading.state !== "warn";
            const badgeText = reading.state === "warn" ? "!" : "LOW";
            if (meter.lowBadge.textContent !== badgeText) meter.lowBadge.textContent = badgeText;
            const tip = powerTooltip(meter.label, reading);
            meter.row.removeAttribute("title");
            meter.row.setAttribute("aria-label", tip);
            meter.row.setAttribute("aria-valuenow", String(Math.round((reading.fill || 0) * 100)));
            this.explanations.set(`power:${key}`, buildTopBarExplanation(`power:${key}`, { reading }));
        }

        // Army count
        const armyText = formatResourceAmount(armyCount);
        if (this.armyValueEl.textContent !== armyText) this.armyValueEl.textContent = armyText;
        const armyTip = `Army: ${armyCount} unit${armyCount === 1 ? "" : "s"}`;
        this.armyBadge.removeAttribute("title");
        this.armyBadge.setAttribute("aria-label", armyTip);
        this.explanations.set("army", buildTopBarExplanation("army", { count: armyCount }));

        // Clock
        const clockShort = formatClock(simTimeSeconds);
        if (this.clockBadge.textContent !== clockShort) this.clockBadge.textContent = clockShort;
        const clockTip = clock?.hudText ? `Match time ${clockShort} · ${clock.hudText}` : `Match time ${clockShort}`;
        this.clockBadge.removeAttribute("title");
        this.clockBadge.setAttribute("aria-label", clockTip);
        this.clockBadge.dataset.phase = clock?.phase || "day";
        this.explanations.set("clock", buildTopBarExplanation("clock", { timeText: clockShort, hudText: clock?.hudText || "" }));

        // Wind
        if (wind) {
            this.windBadge.hidden = false;
            this.windNowGroup.setAttribute("transform", `rotate(${wind.angleDeg}, 9, 9)`);
            this.windNowGroup.setAttribute("opacity", wind.strengthIndex === 0 ? "0.45" : "1");
            this.windNextGroup.style.display = wind.noticeActive ? "inline" : "none";
            if (wind.noticeActive) {
                this.windNextGroup.setAttribute("transform", `rotate(${wind.next.angleDeg}, 9, 9)`);
            }
            const windLabel = wind.direction || "E";
            if (this.windTextEl.textContent !== windLabel) this.windTextEl.textContent = windLabel;
            const windText = wind.noticeActive
                ? `${wind.direction} ${wind.strengthLabel} → ${wind.next.direction} ${wind.next.strengthLabel}`
                : `${wind.hudText}`;
            this.windBadge.removeAttribute("title");
            this.windBadge.setAttribute("aria-label", `Wind: ${windText}`);
            this.explanations.set("wind", buildTopBarExplanation("wind", { text: windText }));
        } else {
            this.windBadge.hidden = true;
        }

        this.weatherBadge.hidden = !weather;
        if (weather) {
            const { kind, label, next, hudText } = weather;
            const text = next ? `${label} › ${next.label} ${formatWeatherTime(next.secondsLeft)}` : label;
            if (this.weatherTextEl.textContent !== text) this.weatherTextEl.textContent = text;
            this.weatherBadge.dataset.forecast = next?.kind ?? "";
            this.weatherBadge.setAttribute("aria-label", `Weather: ${hudText}`);
            this.explanations.set("weather", buildTopBarExplanation("weather", { text: hudText, kind, nextKind: next?.kind }));
        }
        this._fit();
        if (this.activeTipKey && this.activeTipAnchor && this.tipEl && !this.tipEl.hidden) {
            this.showExplanation(this.activeTipKey, this.activeTipAnchor);
        }

        // Trade ratio
        const tradeLabel = `Trade ${tradeRatio}:1`;
        if (this.tradeBtn.textContent !== tradeLabel) this.tradeBtn.textContent = tradeLabel;

        // Temporary bottom unit-order bar (until UI03 moves orders onto the unit card)
        if (!this.hideOrderBar && this.hasEconomy && orders) {
            this.unpackBtn.hidden = !orders.canUnpack;
            this.refuelBtn.hidden = !orders.canRefuel;
            this.huntBtn.hidden = !orders.canHunt;
            this.airDropBtn.hidden = !orders.canAirDrop;
            const wait = Math.max(0, Math.ceil((orders.airDropWaitMs || 0) / 1000));
            const text = wait > 0
                ? `Air drop ${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, "0")}`
                : this.keyMap.hint("Air drop", "airDrop");
            if (this.airDropBtn.textContent !== text) this.airDropBtn.textContent = text;
            this.airDropBtn.style.opacity = orders.airDropReady && wait === 0 ? "1" : "0.55";
            const anyVisible = orders.canUnpack || orders.canRefuel || orders.canHunt || orders.canAirDrop;
            this.orderBarEl.hidden = !anyVisible;
        } else {
            this.orderBarEl.hidden = true;
        }

        this._renderPhoneStocks({ items, pool, localBase, showLocal, incomePerMin, power, smog, armyCount, clockShort, shortageSet });

        if (this.drawerOpen) {
            this._positionDrawer();
            this._updateTradeNote();
        }
    }

    /** Set the bar as large as fits on one line, and fold it where even the tightest doesn't. Measured only when its length changes. */
    _fit() {
        const length = this.barEl.textContent.length;
        const shown = Object.values(this.chips).filter(({ btn }) => !btn.hidden).length;
        const key = `${length}:${shown}:${this.barEl.dataset.pinned}:${this.doc.defaultView?.innerWidth}:${this.doc.documentElement.style.fontSize}`;
        if (key === this.fitKey) return;
        this.fitKey = key;
        for (const fit of FITS) {
            this.barEl.dataset.fit = fit;
            if (this.barEl.scrollWidth <= this.barEl.clientWidth) break;
        }
        this.panelManager?.measurePanel?.("resource-bar");
    }

    /** Recolour resource chip icons for the active colour-vision palette (UI29). */
    applyColorVision() {
        const colors = getResourceColors();
        for (const [id, chip] of Object.entries(this.chips)) {
            if (!chip?.ico) continue;
            chip.ico.style.color = colors[id] || chip.def?.color || "#94a3b8";
        }
    }

    /** Name the keys of the orders on their buttons. */
    showKeys(keyMap) {
        this.keyMap = keyMap;
        for (const [node, label, title, action] of [
            [this.unpackBtn, "Unpack", "Unpack builder or mobile mine, or pack HQ", "unpack"],
            [this.refuelBtn, "Refuel", "Send selected vehicles to the nearest fuel", "refuel"],
            [this.huntBtn, "Hunt", "Send selected armed units to the nearest wild herd", "hunt"],
            [this.airDropBtn, "Air drop", "A plane drops fuel where you click", "airDrop"]
        ]) {
            node.textContent = keyMap.hint(label, action);
            node.title = keyMap.hint(title, action);
        }
    }

    destroy() {
        this.doc.removeEventListener("mousedown", this._onDocMouseDown);
        this.doc.removeEventListener("keydown", this._onDocKeyDown);
        if (this.panelManager) this.panelManager.unregister("resource-bar");
        this.frame?.destroy();
        this.barEl?.remove();
        this.tipEl?.remove();
        this.drawerEl?.remove();
        this.phoneActionsMenu?.remove();
        this.orderBarEl?.remove();
    }
}

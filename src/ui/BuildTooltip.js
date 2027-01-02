/**
 * UI04: Rich hover tooltip for build/unit/upgrade tiles.
 *
 * Shows name, full recipe with base stock and missing amounts marked, build time,
 * role, and strong/weak matchups derived from real weapons/warheads data.
 * Opens within 60 ms (<= 80 ms) beside the build panel — never over the tiles —
 * and stays open with 0 ms swap delay while the pointer moves from tile to tile.
 */
import { buildTimeMs } from "../ecs/building/BaseBuildingSystem.js";
import { doesDefenceRequireBasePower } from "../ecs/building/baseDefences.js";
import { ICONS } from "../theme/icons.js";
import { formatCount } from "../theme/typography.js";
import { el, icon } from "./kit/controls.js";
import { isRecipeCost, resourceDisplayName } from "./kit/cameo.js";

export const TOOLTIP_SHOW_DELAY_MS = 60;
export const TOOLTIP_HIDE_DELAY_MS = 90;
const EDGE_MARGIN_PX = 8;
const PANEL_GAP_PX = 8;

const ARMOUR_LABELS = Object.freeze({
    none: "Infantry",
    wood: "Buildings",
    light: "Light vehicles",
    heavy: "Heavy armour",
    concrete: "Fortifications",
    aircraft: "Aircraft"
});

export function formatBuildTime(seconds) {
    const s = Math.max(0, Math.round(Number(seconds) || 0));
    if (s < 60) return `${s} s`;
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return rem === 0 ? `${mins}m` : `${mins}m ${String(rem).padStart(2, "0")}s`;
}

function lookupDef(collection, id) {
    if (!collection || !id) return null;
    if (typeof collection.get === "function") return collection.get(id) || null;
    return collection[id] || null;
}

/**
 * Derive strong/weak armour matchups from authored fields or weapon/warhead multipliers.
 */
export function describeMatchups(def, gameData = null) {
    if (!def) return { strongAgainst: [], weakAgainst: [] };
    if (Array.isArray(def.strongAgainst) || Array.isArray(def.weakAgainst)) {
        return {
            strongAgainst: Array.isArray(def.strongAgainst) ? [...def.strongAgainst] : [],
            weakAgainst: Array.isArray(def.weakAgainst) ? [...def.weakAgainst] : []
        };
    }
    const weaponId = typeof def.weapon === "string" ? def.weapon : def.weapon?.id;
    const weapon = lookupDef(gameData?.weapons, weaponId) || (def.weapon && typeof def.weapon === "object" ? def.weapon : null);
    if (!weapon) return { strongAgainst: [], weakAgainst: [] };

    const targets = Array.isArray(weapon.targets) ? weapon.targets : null;
    if (targets && targets.includes("air") && !targets.includes("ground")) {
        return { strongAgainst: ["Aircraft"], weakAgainst: ["Ground targets"] };
    }

    const warhead = lookupDef(gameData?.warheads, weapon.warhead);
    const versus = { ...(warhead?.versus || {}), ...(weapon.versus || {}) };
    const entries = Object.entries(versus)
        .filter(([k, v]) => ARMOUR_LABELS[k] && Number.isFinite(Number(v)))
        .map(([k, v]) => ({ key: k, label: ARMOUR_LABELS[k], mult: Number(v) }));

    const strongAgainst = entries
        .filter((e) => e.mult >= 1.15 && (e.key !== "aircraft" || !targets || targets.includes("air")))
        .sort((a, b) => b.mult - a.mult)
        .slice(0, 3)
        .map((e) => e.label);

    const weakAgainst = entries
        .filter((e) => e.mult <= 0.55)
        .sort((a, b) => a.mult - b.mult)
        .slice(0, 3)
        .map((e) => e.label);

    return { strongAgainst, weakAgainst };
}

/** Player-facing power requirement label for a defensive building (`B07`). */
export function describeDefencePowerNote(def) {
    if (!def?.weapon) return "";
    if (!doesDefenceRequireBasePower(def, def.id)) {
        return "Self-powered: keeps firing without base power";
    }
    const mw = Math.max(0, Number(def.powerRequired) || 0);
    return `Radar-predicted: requires ${mw} MW base power`;
}

/** How far it sees and shoots, in tiles. What shoots farther than it sees needs somebody to look for it (C25). */
export function describeReach(def, gameData = null) {
    const sight = Number(def?.sight) || 0;
    const weapon = typeof def?.weapon === "string" ? lookupDef(gameData?.weapons, def.weapon) : def?.weapon;
    const range = Number(weapon?.range) || 0;
    const parts = [];
    if (sight > 0) parts.push(`Sees ${sight} tiles`);
    if (range > 0) parts.push(`${sight > 0 ? "shoots" : "Shoots"} ${range} tiles`);
    return parts.join(", ") + (sight > 0 && range > sight ? ": scouts let it use its full range" : "");
}

/** Concise role label for a buildable unit, building, or upgrade. */
export function describeRole(def, category = "building") {
    if (!def) return category === "upgrade" ? "Upgrade" : category === "unit" ? "Unit" : "Structure";
    if (typeof def.roleLabel === "string" && def.roleLabel) return def.roleLabel;
    if (category === "upgrade") {
        return def.tier ? `Tier ${def.tier} upgrade` : "Upgrade";
    }
    if (category === "unit") {
        const cls = def.class ? def.class[0].toUpperCase() + def.class.slice(1) : "Unit";
        if (def.economy === "harvester" || def.id === "harvester") return `${cls} · Harvester`;
        if (def.economy === "food-harvester" || def.id === "food-harvester") return `${cls} · Food collector`;
        if (def.id === "builder" || def.capabilities?.includes?.("deploy-hq")) return `${cls} · Builder`;
        if (def.weapon) return `${cls} · Combat`;
        return `${cls} · Support`;
    }
    if (Number(def.power) > 0) {
        const kind = def.energyType === "clean" ? "Clean power" : "Power plant";
        return `${kind} (+${def.power} MW)`;
    }
    if (def.weapon) return "Defensive turret";
    if (Number(def.powerRequired) > 0) return `Structure (${def.powerRequired} MW)`;
    return "Structure";
}

/**
 * Pure model for a build tile tooltip.
 */
export function buildTooltipModel({
    name,
    cost = {},
    stock = null,
    otherStock = null,
    def = null,
    category = "building",
    gameData = null,
    description = "",
    needs = "",
    statusNote = ""
} = {}) {
    const recipe = [];
    if (isRecipeCost(cost)) {
        for (const [id, rawNeed] of Object.entries(cost)) {
            const need = Number(rawNeed);
            if (!Number.isFinite(need) || need <= 0) continue;
            const have = Math.max(0, Math.floor(Number(stock?.[id] ?? 0)));
            const other = Math.max(0, Math.floor(Number(otherStock?.[id] ?? 0)));
            recipe.push({
                id,
                label: resourceDisplayName(id),
                iconKey: `res-${id}`,
                need,
                have,
                other,
                missing: stock !== null && have < need
            });
        }
    }
    const ms = def ? buildTimeMs(def) : 0;
    const buildTimeSeconds = ms > 0 ? Math.max(1, Math.round(ms / 1000)) : 0;
    const { strongAgainst, weakAgainst } = describeMatchups(def, gameData);
    return {
        name: name || def?.name || "",
        recipe,
        buildTimeSeconds,
        buildTimeText: buildTimeSeconds > 0 ? formatBuildTime(buildTimeSeconds) : "",
        role: describeRole(def, category),
        reach: category === "unit" || def?.weapon ? describeReach(def, gameData) : "",
        strongAgainst,
        weakAgainst,
        description: description || def?.text || def?.description || "",
        needs: needs || "",
        statusNote: statusNote || ""
    };
}

/**
 * Position the tooltip strictly beside `panelRect` (never over the tiles),
 * aligned vertically with `anchorRect` and clamped to the viewport.
 */
export function computeTooltipPosition(anchorRect, panelRect, tooltipSize, viewport, gap = PANEL_GAP_PX, margin = EDGE_MARGIN_PX) {
    const vw = Math.max(0, Number(viewport?.width) || 1280);
    const vh = Math.max(0, Number(viewport?.height) || 720);
    const tw = Math.max(0, Number(tooltipSize?.width) || 240);
    const th = Math.max(0, Number(tooltipSize?.height) || 160);
    const pLeft = Number(panelRect?.left) || 0;
    const pRight = Number(panelRect?.right) || pLeft;
    const aTop = Number(anchorRect?.top) || pLeft;

    const spaceLeft = pLeft - gap - margin;
    const spaceRight = vw - pRight - gap - margin;
    let left;
    if (spaceLeft >= tw) {
        left = pLeft - gap - tw;
    } else if (spaceRight >= tw) {
        left = pRight + gap;
    } else if (spaceLeft >= spaceRight) {
        left = Math.max(margin, pLeft - gap - tw);
    } else {
        left = Math.min(Math.max(margin, vw - tw - margin), pRight + gap);
    }
    const top = Math.max(margin, Math.min(aTop, Math.max(margin, vh - th - margin)));
    return { left: Math.round(left), top: Math.round(top) };
}

/**
 * Single floating tooltip element shared by all tiles inside the build panel.
 */
export class BuildTooltip {
    constructor({
        root = typeof document !== "undefined" ? document.body : null,
        showDelayMs = TOOLTIP_SHOW_DELAY_MS,
        hideDelayMs = TOOLTIP_HIDE_DELAY_MS
    } = {}) {
        this.root = root;
        this.showDelayMs = showDelayMs;
        this.hideDelayMs = hideDelayMs;
        this.showTimer = null;
        this.hideTimer = null;
        this.visible = false;
        this.anchor = null;
        this.panel = null;
        this.el = null;
        if (this.root && typeof document !== "undefined") {
            this.el = el("div", {
                id: "build-tooltip",
                class: "build-tooltip",
                role: "tooltip",
                hidden: true
            });
            this.root.appendChild(this.el);
        }
    }

    schedule(anchor, model, panel = null) {
        if (!this.el || !model) return;
        this._clearHide();
        this.anchor = anchor;
        this.panel = panel;
        if (this.visible) {
            this._clearShow();
            this._renderAndPlace(model);
            return;
        }
        this._clearShow();
        this.showTimer = setTimeout(() => {
            this.showTimer = null;
            this._renderAndPlace(model);
        }, this.showDelayMs);
    }

    hideSoon() {
        this._clearShow();
        if (!this.visible) return;
        this._clearHide();
        this.hideTimer = setTimeout(() => {
            this.hideTimer = null;
            this.hideNow();
        }, this.hideDelayMs);
    }

    hideNow() {
        this._clearShow();
        this._clearHide();
        this.visible = false;
        this.anchor = null;
        if (this.el) this.el.hidden = true;
    }

    _clearShow() {
        if (this.showTimer !== null) {
            clearTimeout(this.showTimer);
            this.showTimer = null;
        }
    }

    _clearHide() {
        if (this.hideTimer !== null) {
            clearTimeout(this.hideTimer);
            this.hideTimer = null;
        }
    }

    _renderAndPlace(model) {
        if (!this.el) return;
        const nodes = [
            el("div", { class: "build-tooltip__head" },
                el("strong", { class: "build-tooltip__title" }, model.name),
                model.buildTimeText
                    ? el("span", { class: "build-tooltip__time", "data-tooltip-time": "" }, model.buildTimeText)
                    : null
            )
        ];
        if (model.role) {
            nodes.push(el("div", { class: "build-tooltip__role" }, model.role));
        }
        if (model.reach) {
            nodes.push(el("div", { class: "build-tooltip__role", "data-tooltip-reach": "" }, model.reach));
        }
        if (model.recipe.length > 0) {
            const rows = model.recipe.map((entry) => el(
                "div",
                {
                    class: `build-tooltip__res${entry.missing ? " is-missing" : ""}`,
                    "data-tooltip-resource": entry.id,
                    "data-missing": entry.missing ? "true" : undefined
                },
                ICONS[entry.iconKey] ? icon(entry.iconKey) : null,
                el("span", { class: "build-tooltip__res-name" }, entry.label),
                el("span", { class: "build-tooltip__res-val" }, `${formatCount(entry.have)} / ${formatCount(entry.need)}`),
                entry.other > 0
                    ? el("span", { class: "build-tooltip__res-other" }, `(+${formatCount(entry.other)} elsewhere)`)
                    : null
            ));
            nodes.push(el("div", { class: "build-tooltip__recipe" }, ...rows));
        }
        if (model.strongAgainst.length > 0) {
            nodes.push(el("div", { class: "build-tooltip__matchup is-strong" },
                el("span", { class: "build-tooltip__label" }, "Strong vs "),
                model.strongAgainst.join(", ")
            ));
        }
        if (model.weakAgainst.length > 0) {
            nodes.push(el("div", { class: "build-tooltip__matchup is-weak" },
                el("span", { class: "build-tooltip__label" }, "Weak vs "),
                model.weakAgainst.join(", ")
            ));
        }
        if (model.description) {
            nodes.push(el("p", { class: "build-tooltip__desc" }, model.description));
        }
        if (model.needs) {
            nodes.push(el("div", { class: "build-tooltip__note is-locked" }, `Requires ${model.needs}`));
        }
        if (model.statusNote) {
            nodes.push(el("div", { class: "build-tooltip__note" }, model.statusNote));
        }
        this.el.replaceChildren(...nodes);
        this.el.hidden = false;
        this.visible = true;
        this._place();
    }

    _place() {
        if (!this.el || !this.anchor) return;
        const anchorRect = typeof this.anchor.getBoundingClientRect === "function"
            ? this.anchor.getBoundingClientRect()
            : { top: 0, left: 0, right: 0, bottom: 0 };
        const panelEl = this.panel || this.anchor;
        const panelRect = typeof panelEl.getBoundingClientRect === "function"
            ? panelEl.getBoundingClientRect()
            : anchorRect;
        const rect = typeof this.el.getBoundingClientRect === "function"
            ? this.el.getBoundingClientRect()
            : { width: 248, height: 180 };
        const viewport = {
            width: typeof window !== "undefined" ? window.innerWidth : 1280,
            height: typeof window !== "undefined" ? window.innerHeight : 720
        };
        const pos = computeTooltipPosition(anchorRect, panelRect, {
            width: rect.width || 248,
            height: rect.height || 180
        }, viewport);
        this.el.style.left = `${pos.left}px`;
        this.el.style.top = `${pos.top}px`;
    }

    destroy() {
        this.hideNow();
        this.el?.remove?.();
        this.el = null;
    }
}

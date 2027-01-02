/** DS10 production tile: one buildable thing in the sidebar grid, in one of eight looks. */
import { ICONS } from "../../theme/icons.js";
import { formatCount, formatQueue } from "../../theme/typography.js";
import { el, icon } from "./controls.js";
import { SHORTAGE_STRINGS, formatHaveNeed, formatShortageTooltip, summarizeMissingIcons } from "./shortageHighlight.js";

/** True when `cost` is a multi-resource recipe map (e.g. `{ steel: 15, concrete: 10 }`). */
export function isRecipeCost(cost) {
    return cost !== null && typeof cost === "object" && !Array.isArray(cost);
}

/**
 * Return missing resources for a recipe cost against a base stock object.
 * Each entry is `{ id, need, have, missing }`.
 */
export function getMissingResources(cost, stock = {}) {
    if (!isRecipeCost(cost)) return [];
    const missing = [];
    for (const [id, rawNeed] of Object.entries(cost)) {
        const need = Number(rawNeed);
        if (!Number.isFinite(need) || need <= 0) continue;
        const have = Number(stock?.[id] ?? 0);
        if (have < need) missing.push({ id, need, have, missing: need - have });
    }
    return missing;
}

/**
 * The look for a tile, in order of importance.
 * item: { unlocked, ready, progress (0-1 or null), held, credits, cost, stock, lowPower }
 */
export function cameoState({ unlocked = true, ready = false, progress = null, held = false, credits = Infinity, cost = 0, stock = null, lowPower = false, stoppedByShortage = false, stoppedByPower = false, missingMaterials = null } = {}) {
    if (!unlocked) return "locked";
    if (ready) return "ready";
    if (progress !== null) {
        if (held) return "held";
        if (stoppedByShortage) return "stopped-shortage";
        if (stoppedByPower) return "stopped-power";
        if (Array.isArray(missingMaterials) && missingMaterials.length > 0) return "stopped-shortage";
        return "building";
    }
    if (lowPower) return "low-power";
    if (isRecipeCost(cost)) {
        return stock !== null && getMissingResources(cost, stock).length > 0 ? "poor" : "available";
    }
    return credits < cost ? "poor" : "available";
}

const percent = (progress) => `${Math.floor(Math.min(1, Math.max(0, progress ?? 0)) * 100)}%`;

const BAND = {
    ready: () => "Ready",
    held: () => "On hold",
    building: ({ progress, lowPower }) => (lowPower ? `Slow ${percent(progress)}` : percent(progress)),
    "stopped-shortage": () => "",
    "stopped-power": () => "",
    locked: ({ needs }) => (needs ? `Needs ${needs}` : "Locked"),
    "low-power": () => "Low power"
};

const SPOKEN = {
    available: "available", poor: "not enough credits", ready: "ready", held: "on hold",
    building: "in production", "stopped-shortage": "stopped by material shortage", "stopped-power": "stopped by lack of power", locked: "locked", "low-power": "slowed by low power"
};

const RESOURCE_LABEL = (id) => id.replace(/-/g, " ");

const RESOURCE_NAMES = Object.freeze({
    food: "Food",
    concrete: "Concrete",
    steel: "Steel",
    diesel: "Diesel",
    copper: "Copper",
    crystal: "Cherenkovite",
    plastics: "Plastics",
    helium: "Helium",
    "dirty-energy": "Dirty energy",
    "clean-energy": "Clean energy"
});

/** Display name for a resource id (Title Case, matching rules.json / resources.js). */
export function resourceDisplayName(id) {
    if (RESOURCE_NAMES[id]) return RESOURCE_NAMES[id];
    const plain = String(id || "").replace(/-/g, " ");
    return plain ? plain[0].toUpperCase() + plain.slice(1) : "";
}

function formatMaterialLine(id, need, stock = null, otherStock = null) {
    const have = Math.max(0, Math.floor(Number(stock?.[id] ?? 0)));
    const other = Math.max(0, Math.floor(Number(otherStock?.[id] ?? 0)));
    const base = `${resourceDisplayName(id)} ${formatCount(have)} of ${formatCount(need)}`;
    return other > 0 ? `${base}, ${formatCount(other)} in other bases` : base;
}

/**
 * Multi-line tooltip listing have and need per material in a recipe cost,
 * including stock held in other bases when greater than zero.
 */
export function formatCostTooltip(cost, stock = null, otherStock = null) {
    if (!isRecipeCost(cost)) return "";
    const lines = [];
    for (const [id, rawNeed] of Object.entries(cost)) {
        const need = Number(rawNeed);
        if (!Number.isFinite(need) || need <= 0) continue;
        lines.push(formatMaterialLine(id, need, stock, otherStock));
    }
    return lines.join("\n");
}

function formatRecipeLabel(cost) {
    return Object.entries(cost)
        .filter(([, value]) => Number(value) > 0)
        .map(([id, value]) => `${formatCount(Number(value))} ${RESOURCE_LABEL(id)}`)
        .join(", ");
}

function buildAriaLabel({ name, cost, state, missing, primary, queue }) {
    const parts = [name];
    if (isRecipeCost(cost)) {
        const recipeText = formatRecipeLabel(cost);
        if (recipeText) parts.push(recipeText);
        if (state === "poor" && missing.length > 0) {
            const shortage = missing
                .map(({ id, need, have }) => `${RESOURCE_LABEL(id)} (need ${formatCount(need)}, have ${formatCount(have)})`)
                .join(", ");
            parts.push(`not enough ${shortage}`);
        } else {
            parts.push(SPOKEN[state]);
        }
    } else {
        parts.push(`${formatCount(cost)} credits`, SPOKEN[state]);
    }
    if (primary) parts.push("primary");
    if (queue > 1) parts.push(`${queue} queued`);
    return parts.join(", ");
}

function buildRecipeCostTag(cost, missing, showCost, stock = null, otherStock = null) {
    if (!showCost) return el("span", { class: "ui-cameo__cost ui-cameo__cost--recipe" });
    const missingIds = new Set(missing.map((entry) => entry.id));
    const chips = Object.entries(cost)
        .filter(([, value]) => Number(value) > 0)
        .map(([id, value]) => {
            const need = Number(value);
            const iconKey = `res-${id}`;
            const lacks = missingIds.has(id);
            const tip = stock !== null ? formatMaterialLine(id, need, stock, otherStock) : undefined;
            return el(
                "span",
                {
                    class: `ui-cameo__res${lacks ? " is-missing" : ""}`,
                    "data-resource": id,
                    "data-missing": lacks ? "true" : undefined,
                    title: tip
                },
                ICONS[iconKey] ? icon(iconKey) : null,
                el("span", { class: "ui-cameo__num" }, formatCount(need, { compact: true }))
            );
        });
    return el("span", { class: "ui-cameo__cost ui-cameo__cost--recipe" }, ...chips);
}

/** drawArt(ctx, width, height) paints the picture, authored at 144 x 108. */
export function cameo({ name, cost, stock = null, otherStock = null, showName = false, tooltip = "", hotkey = "", queue = 0, primary = false, onCancel = null, drawArt = () => {}, hover = false, onClick, inbound = null, recovered = false, reducedMotion = false, ...item }) {
    const state = cameoState({ cost, stock, ...item });
    const missing = Array.isArray(item.missingMaterials) && item.missingMaterials.length > 0
        ? item.missingMaterials
        : (isRecipeCost(cost) && stock !== null ? getMissingResources(cost, stock) : []);
    const showCost = state === "available" || state === "poor" || state === "low-power";
    const showCancel = typeof onCancel === "function" && ((item.progress !== null && item.progress !== undefined) || queue > 0 || Boolean(item.ready));
    const classes = ["ui-cameo", `is-${state}`];
    if (state === "building" && item.lowPower) classes.push("is-low-power");
    if (hover) classes.push("is-hover");
    if (showCancel) classes.push("has-cancel");
    if (recovered) classes.push("is-recovered");
    if (reducedMotion) classes.push("is-reduced-motion");
    let shortageOverlay = null;
    let shortageTip = "";
    if (state === "stopped-shortage") {
        const summary = summarizeMissingIcons(missing);
        const iconNodes = summary.icons.map((m) => {
            const key = `res-${m.id}`;
            return el("span", { class: "ui-cameo__shortage-icon", "data-resource": m.id }, ICONS[key] ? icon(key) : el("strong", {}, String(m.id || "?")[0].toUpperCase()));
        });
        if (summary.overflow > 0) {
            iconNodes.push(el("span", { class: "ui-cameo__shortage-more" }, summary.moreText));
        }
        const first = summary.icons[0];
        const ratioText = first ? formatHaveNeed(first.have, first.need) : "";
        shortageOverlay = el("span", { class: "ui-cameo__shortage-overlay" },
            el("span", { class: "ui-cameo__shortage-icons" }, ...iconNodes),
            ratioText ? el("span", { class: "ui-cameo__shortage-ratio" }, ratioText) : null);
        shortageTip = formatShortageTooltip(missing, inbound || {});
    } else if (state === "stopped-power") {
        shortageOverlay = el("span", { class: "ui-cameo__shortage-overlay" },
            el("span", { class: "ui-cameo__shortage-icon ui-cameo__shortage-bolt" }, ICONS.power ? icon("power") : "⚡"),
            el("span", { class: "ui-cameo__shortage-ratio" }, SHORTAGE_STRINGS.stoppedPower));
        shortageTip = SHORTAGE_STRINGS.stoppedPower;
    }

    const art = (className) => {
        const canvas = el("canvas", { class: className, width: 144, height: 108 });
        const ctx = canvas.getContext && canvas.getContext("2d");
        if (ctx) drawArt(ctx, 144, 108);
        return canvas;
    };

    const triggerCancel = (event) => {
        event.preventDefault();
        event.stopPropagation();
        onCancel(event);
    };
    const cancelSlot = showCancel
        ? el("span", {
            role: "button",
            tabindex: "0",
            class: "ui-cameo__cancel",
            title: `Cancel ${name}`,
            "aria-label": `Cancel ${name}`,
            onclick: triggerCancel,
            onkeydown: (event) => {
                if (event.key === "Enter" || event.key === " " || event.key === "Spacebar") {
                    triggerCancel(event);
                }
            }
        }, icon("close"))
        : null;

    const costTag = isRecipeCost(cost)
        ? buildRecipeCostTag(cost, missing, showCost, stock, otherStock)
        : el("span", { class: "ui-cameo__cost" }, showCost ? formatCount(cost) : "");

    const costTip = shortageTip || (isRecipeCost(cost) && stock !== null ? formatCostTooltip(cost, stock, otherStock) : "");
    const title = costTip || tooltip ? [name, tooltip, costTip].filter(Boolean).join("\n") : undefined;

    return el("button", {
        type: "button",
        class: classes.join(" "),
        style: `--progress: ${percent(item.progress)}`,
        title,
        "aria-label": buildAriaLabel({ name, cost, state, missing, primary, queue }),
        "aria-disabled": state === "locked" ? "true" : undefined,
        onclick: state === "locked" ? undefined : onClick
    },
    el("span", { class: "ui-cameo__frame" },
        art("ui-cameo__art"),
        state === "building" || state === "held" ? art("ui-cameo__lit") : null,
        el("span", { class: "ui-cameo__level" }),
        el("span", { class: "ui-cameo__tag ui-cameo__key" }, state === "locked" ? "" : hotkey),
        primary ? el("span", { class: "ui-cameo__tag ui-cameo__primary" }, "PRIMARY") : null,
        el("span", { class: "ui-cameo__tag ui-cameo__queue" }, formatQueue(queue)),
        cancelSlot,
        shortageOverlay,
        el("span", { class: "ui-cameo__band" }, BAND[state] ? BAND[state](item) : "")),
    showName ? el("span", { class: "ui-cameo__name" }, name) : null,
    costTag);
}

/** DS10 production tile: one buildable thing in the sidebar grid, in one of eight looks. */
import { ICONS } from "../../theme/icons.js";
import { formatCount, formatQueue } from "../../theme/typography.js";
import { el, icon } from "./controls.js";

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
export function cameoState({ unlocked = true, ready = false, progress = null, held = false, credits = Infinity, cost = 0, stock = null, lowPower = false } = {}) {
    if (!unlocked) return "locked";
    if (ready) return "ready";
    if (progress !== null) return held ? "held" : "building";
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
    locked: ({ needs }) => (needs ? `Needs ${needs}` : "Locked"),
    "low-power": () => "Low power"
};

const SPOKEN = {
    available: "available", poor: "not enough credits", ready: "ready", held: "on hold",
    building: "in production", locked: "locked", "low-power": "slowed by low power"
};

const RESOURCE_LABEL = (id) => id.replace(/-/g, " ");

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

function buildRecipeCostTag(cost, missing, showCost) {
    if (!showCost) return el("span", { class: "ui-cameo__tag ui-cameo__cost ui-cameo__cost--recipe" });
    const missingIds = new Set(missing.map((entry) => entry.id));
    const chips = Object.entries(cost)
        .filter(([, value]) => Number(value) > 0)
        .map(([id, value]) => {
            const need = Number(value);
            const iconKey = `res-${id}`;
            const lacks = missingIds.has(id);
            return el(
                "span",
                {
                    class: `ui-cameo__res${lacks ? " is-missing" : ""}`,
                    "data-resource": id,
                    "data-missing": lacks ? "true" : undefined
                },
                ICONS[iconKey] ? icon(iconKey) : null,
                formatCount(need, { compact: true })
            );
        });
    return el("span", { class: "ui-cameo__tag ui-cameo__cost ui-cameo__cost--recipe" }, ...chips);
}

/** drawArt(ctx, width, height) paints the picture, authored at 144 x 108. */
export function cameo({ name, cost, stock = null, hotkey = "", queue = 0, primary = false, onCancel = null, drawArt = () => {}, hover = false, onClick, ...item }) {
    const state = cameoState({ cost, stock, ...item });
    const missing = isRecipeCost(cost) && stock !== null ? getMissingResources(cost, stock) : [];
    const showCost = state === "available" || state === "poor" || state === "low-power";
    const showCancel = typeof onCancel === "function" && ((item.progress !== null && item.progress !== undefined) || queue > 0 || Boolean(item.ready));
    const classes = ["ui-cameo", `is-${state}`];
    if (state === "building" && item.lowPower) classes.push("is-low-power");
    if (hover) classes.push("is-hover");
    if (showCancel) classes.push("has-cancel");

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
        }, "×")
        : null;

    const costTag = isRecipeCost(cost)
        ? buildRecipeCostTag(cost, missing, showCost)
        : el("span", { class: "ui-cameo__tag ui-cameo__cost" }, showCost ? formatCount(cost) : "");

    return el("button", {
        type: "button",
        class: classes.join(" "),
        style: `--progress: ${percent(item.progress)}`,
        "aria-label": buildAriaLabel({ name, cost, state, missing, primary, queue }),
        "aria-disabled": state === "locked" ? "true" : undefined,
        onclick: state === "locked" ? undefined : onClick
    },
    art("ui-cameo__art"),
    state === "building" || state === "held" ? art("ui-cameo__lit") : null,
    el("span", { class: "ui-cameo__level" }),
    el("span", { class: "ui-cameo__tag ui-cameo__key" }, state === "locked" ? "" : hotkey),
    primary ? el("span", { class: "ui-cameo__tag ui-cameo__primary" }, "PRIMARY") : null,
    el("span", { class: "ui-cameo__tag ui-cameo__queue" }, formatQueue(queue)),
    cancelSlot,
    costTag,
    el("span", { class: "ui-cameo__band" }, BAND[state] ? BAND[state](item) : ""));
}

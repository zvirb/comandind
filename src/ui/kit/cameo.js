/** DS10 production tile: one buildable thing in the sidebar grid, in one of eight looks. */
import { formatCount, formatQueue } from "../../theme/typography.js";
import { el } from "./controls.js";

/**
 * The look for a tile, in order of importance.
 * item: { unlocked, ready, progress (0-1 or null), held, credits, cost, lowPower }
 */
export function cameoState({ unlocked = true, ready = false, progress = null, held = false, credits = Infinity, cost = 0, lowPower = false } = {}) {
    if (!unlocked) return "locked";
    if (ready) return "ready";
    if (progress !== null) return held ? "held" : "building";
    if (lowPower) return "low-power";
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

/** drawArt(ctx, width, height) paints the picture, authored at 144 x 108. */
export function cameo({ name, cost, hotkey = "", queue = 0, drawArt = () => {}, hover = false, onClick, ...item }) {
    const state = cameoState({ cost, ...item });
    const classes = ["ui-cameo", `is-${state}`];
    if (state === "building" && item.lowPower) classes.push("is-low-power");
    if (hover) classes.push("is-hover");
    const art = (className) => {
        const canvas = el("canvas", { class: className, width: 144, height: 108 });
        const ctx = canvas.getContext && canvas.getContext("2d");
        if (ctx) drawArt(ctx, 144, 108);
        return canvas;
    };
    return el("button", {
        type: "button",
        class: classes.join(" "),
        style: `--progress: ${percent(item.progress)}`,
        "aria-label": `${name}, ${formatCount(cost)} credits, ${SPOKEN[state]}${queue > 1 ? `, ${queue} queued` : ""}`,
        "aria-disabled": state === "locked" ? "true" : undefined,
        onclick: state === "locked" ? undefined : onClick
    },
    art("ui-cameo__art"),
    state === "building" || state === "held" ? art("ui-cameo__lit") : null,
    el("span", { class: "ui-cameo__level" }),
    el("span", { class: "ui-cameo__tag ui-cameo__key" }, state === "locked" ? "" : hotkey),
    el("span", { class: "ui-cameo__tag ui-cameo__queue" }, formatQueue(queue)),
    el("span", { class: "ui-cameo__tag ui-cameo__cost" }, state === "available" || state === "poor" || state === "low-power" ? formatCount(cost) : ""),
    el("span", { class: "ui-cameo__band" }, BAND[state] ? BAND[state](item) : ""));
}

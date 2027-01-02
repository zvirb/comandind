/**
 * How health bars stay readable and slim (DS11, UI90): their size at each zoom, which soldiers of
 * a close group show one, and how two that would overlap make room. Plain logic, no PIXI.
 */

import { RING_HALO_ALPHA } from "../theme/art.js";

/** What a bar has at least on the screen, in px. At 100% zoom and above it has the size of the design page. */
export const MIN_BAR = Object.freeze({ width: 16, height: 3 });
/** How strongly the dark edge of 1 px round bars, rings and side marks shows. */
export const EDGE_ALPHA = RING_HALO_ALPHA;
/** Soldiers of one side this close to each other, in px of the map, share one bar: that of the weakest. */
export const GROUP_PX = 40;
/** How much white the filling gets, so that it stands out from smoke and snow. */
const BRIGHTER = 0.22;
/** A bar makes way for at most so many others, or it would leave its own unit. */
const MAX_STEPS = 3;

/** Zoom in steps of 5%, so that a smooth zoom does not draw all bars again in every picture. Never above 1. */
export function barZoom(scale) {
    return Number.isFinite(scale) && scale > 0 ? Math.min(1, Math.max(0.05, Math.floor(scale * 20 + 1e-6) / 20)) : 1;
}

/** Size of a bar in px of the map at this zoom. Its lower edge stays where it is, so what hangs below it does too. */
export function barBox(hp, zoom = 1) {
    if (zoom >= 1) return { width: hp.width, height: hp.height, y: hp.offsetY, edge: 1 };
    const width = Math.max(hp.width, MIN_BAR.width / zoom);
    const height = Math.max(hp.height, MIN_BAR.height / zoom);
    return { width, height, y: hp.offsetY + hp.height - height, edge: 1 / zoom };
}

/** The status colour with some white in it. */
export function brighter(color) {
    const mix = (shift) => {
        const part = (color >> shift) & 255;
        return Math.round(part + (255 - part) * BRIGHTER) << shift;
    };
    return mix(16) | mix(8) | mix(0);
}

/**
 * Which soldiers leave their bar to a weaker one beside them. `soldiers` are `{ id, side, x, y, pct }`;
 * the answer is a Set of ids. The same group always gives the same answer.
 */
export function hiddenInGroup(soldiers, reach = GROUP_PX) {
    const hidden = new Set();
    const shown = new Map(); // those that show one, by square of the map
    const square = (v) => Math.floor(v / reach);
    for (const one of [...soldiers].sort((a, b) => a.pct - b.pct || a.id - b.id)) {
        const [cx, cy] = [square(one.x), square(one.y)];
        let weaker = false;
        for (let y = cy - 1; y <= cy + 1 && !weaker; y++) {
            for (let x = cx - 1; x <= cx + 1 && !weaker; x++) {
                weaker = (shown.get(`${x},${y}`) ?? [])
                    .some((other) => other.side === one.side && Math.hypot(other.x - one.x, other.y - one.y) <= reach);
            }
        }
        if (weaker) {
            hidden.add(one.id);
            continue;
        }
        const key = `${cx},${cy}`;
        if (!shown.has(key)) shown.set(key, []);
        shown.get(key).push(one);
    }
    return hidden;
}

/**
 * How far each bar goes up so that it does not lie on another's. `bars` are `{ id, x, y, width, height }`
 * with x in the middle and y at the top; the answer is a Map of id to px.
 */
export function roomForBars(bars, gap = 2) {
    const up = new Map();
    const placed = [];
    // The lowest on the screen stands in front and keeps its place
    for (const bar of [...bars].sort((a, b) => b.y - a.y || a.id - b.id)) {
        let { y } = bar;
        for (let step = 0; step < MAX_STEPS; step++) {
            const other = placed.find((o) => Math.abs(o.x - bar.x) < (o.width + bar.width) / 2 + gap
                && y < o.y + o.height + gap && o.y < y + bar.height + gap);
            if (!other) break;
            y = other.y - bar.height - gap;
        }
        placed.push({ ...bar, y });
        if (y !== bar.y) up.set(bar.id, bar.y - y);
    }
    return up;
}

import { EDGE_SCROLL_MARGIN_PX } from "../core/cameraMath.js";
/**
 * Pure input mapping for the game scene (no DOM, unit tested).
 */

export const KEY_SCROLL_SPEED = 10;
export const EDGE_SCROLL_SPEED = 5;
export const EDGE_THRESHOLD = EDGE_SCROLL_MARGIN_PX;

const plainKey = (letter) => ({ key, ctrlKey, metaKey, altKey }) =>
    key?.toLowerCase() === letter && !ctrlKey && !metaKey && !altKey;

/** Unpack the selected builder or mobile mine. */
export const isUnpackKey = plainKey("u");
/** Send the selected vehicles to the nearest fuel. */
export const isRefuelKey = plainKey("f");
/** Choose where a plane drops fuel. */
export const isAirDropKey = plainKey("g");
/** Send the selected units with guns to hunt. */
export const isHuntKey = plainKey("h");

const KEY_AXES = {
    ArrowLeft: ["x", -1], a: ["x", -1], A: ["x", -1],
    ArrowRight: ["x", 1], d: ["x", 1], D: ["x", 1],
    ArrowUp: ["y", -1], w: ["y", -1], W: ["y", -1],
    ArrowDown: ["y", 1], s: ["y", 1], S: ["y", 1]
};

/**
 * Determine what `Escape` should do first in a match (UI10 / DS21).
 * Cancels active modes/tools/selections one step at a time before opening the menu.
 */
export function resolveEscapeAction({
    settingsOpen = false,
    confirmOpen = false,
    menuOpen = false,
    placing = false,
    activeTool = false,
    bigMapOpen = false,
    hasSelection = false
} = {}) {
    if (settingsOpen) return "close-settings";
    if (confirmOpen) return "close-confirm";
    if (menuOpen) return "close-menu";
    if (placing) return "cancel-placing";
    if (activeTool) return "cancel-tool";
    if (bigMapOpen) return "close-big-map";
    if (hasSelection) return "clear-selection";
    return "open-menu";
}

/** Camera scroll for a key: { axis, value } or null when the key does not scroll. */
export function keyScroll(key, speed = KEY_SCROLL_SPEED) {
    const entry = KEY_AXES[key];
    if (!entry) return null;
    return { axis: entry[0], value: entry[1] * speed };
}

/** Edge-scroll velocity for a pointer position inside a viewport. */
export function edgeScrollVelocity(x, y, width, height, speed = EDGE_SCROLL_SPEED, threshold = EDGE_THRESHOLD) {
    let vx = 0;
    let vy = 0;
    if (x < threshold) vx = -speed;
    else if (x >= width - threshold) vx = speed;
    if (y < threshold) vy = -speed;
    else if (y >= height - threshold) vy = speed;
    return { x: vx, y: vy };
}

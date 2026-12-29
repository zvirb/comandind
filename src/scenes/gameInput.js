import { EDGE_SCROLL_MARGIN_PX } from "../core/cameraMath.js";
import { resolveWorkClickAction } from "../ecs/economy/workVehicleRules.js";
/**
 * Pure input mapping for the game scene (no DOM, unit tested).
 */

export { resolveWorkClickAction };

export const EDGE_SCROLL_SPEED = 5;
export const EDGE_THRESHOLD = EDGE_SCROLL_MARGIN_PX;

/** Which way the camera goes for each scrolling action of core/keyMap.js. */
export const SCROLL_AXES = Object.freeze({
    scrollLeft: { axis: "x", sign: -1 },
    scrollRight: { axis: "x", sign: 1 },
    scrollUp: { axis: "y", sign: -1 },
    scrollDown: { axis: "y", sign: 1 }
});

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

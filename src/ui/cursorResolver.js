/**
 * DS07 match cursor resolver and lightweight canvas cursor controller (UI13).
 *
 * Pure priority order from docs/design-system/cursors.md section 3:
 * 1. Pointer over the interface: `default`.
 * 2. Dragging the map: `pan`. Pointer in the edge-scroll strip: `scroll-*`.
 * 3. Active mode (sell, repair, rally, target, attack-move, guard): mode cursor or `blocked`.
 * 4. Units selected: the order a right click would give (shared with SelectionSystem).
 * 5. Otherwise `select` over something selectable, or `default`.
 *
 * Unexplored ground never leaks terrain, enemies, or selectables.
 */
import { cursorCss } from "../theme/cursors.js";

const EDGE_SCROLL_MAP = Object.freeze({
    "0,-1": "scroll-n",
    "1,-1": "scroll-ne",
    "1,0": "scroll-e",
    "1,1": "scroll-se",
    "0,1": "scroll-s",
    "-1,1": "scroll-sw",
    "-1,0": "scroll-w",
    "-1,-1": "scroll-nw"
});

const MODE_CURSORS = new Set(["sell", "repair", "rally", "target", "attack-move", "guard", "convoy", "scout", "deploy"]);
const ORDER_CURSORS = new Set(["capture", "attack", "harvest", "enter", "deploy", "waypoint", "blocked", "move", "rally"]);
// Modes that must not leak unexplored terrain or enemies via `blocked`.
const FOG_SAFE_MODES = new Set(["target", "attack-move", "guard", "rally", "convoy", "scout", "deploy"]);

/**
 * Map an edge-scroll velocity vector `{ x, y }` to a DS07 `scroll-*` cursor id,
 * or `null` when the pointer is not inside an edge-scroll strip.
 */
export function edgeScrollCursor(vx, vy) {
    const sx = vx > 0 ? 1 : vx < 0 ? -1 : 0;
    const sy = vy > 0 ? 1 : vy < 0 ? -1 : 0;
    if (sx === 0 && sy === 0) return null;
    return EDGE_SCROLL_MAP[`${sx},${sy}`] || null;
}

/**
 * Decide which DS07 cursor id to show for the current match state.
 *
 * @param {object} state
 * @param {boolean} [state.overUi]
 * @param {boolean} [state.isPanning]
 * @param {string|null} [state.edgeScroll] - `scroll-n`..`scroll-nw` or null
 * @param {string|null} [state.mode] - active tool/order mode
 * @param {boolean} [state.modeBlocked]
 * @param {boolean} [state.hasSelectedUnits]
 * @param {string|null} [state.rightClickOrder] - order kind from SelectionSystem.resolveRightClickOrder
 * @param {boolean} [state.hoveredSelectable]
 * @param {boolean} [state.explored] - false when pointer is over unexplored shroud
 * @param {boolean} [state.shiftKey]
 * @param {boolean} [state.outOfFuelRange] - every selected unit is an aircraft without the fuel for it (FU04)
 * @returns {string}
 */
export function resolveMatchCursor({
    overUi = false,
    isPanning = false,
    edgeScroll = null,
    mode = null,
    modeBlocked = false,
    hasSelectedUnits = false,
    rightClickOrder = null,
    hoveredSelectable = false,
    explored = true,
    shiftKey = false,
    outOfFuelRange = false
} = {}) {
    if (overUi) return "default";
    if (isPanning) return "pan";
    if (edgeScroll) return edgeScroll;

    if (mode && MODE_CURSORS.has(mode)) {
        if (outOfFuelRange) return "blocked";
        if (modeBlocked && (explored !== false || !FOG_SAFE_MODES.has(mode))) {
            return "blocked";
        }
        return mode;
    }

    if (hasSelectedUnits) {
        if (rightClickOrder === "rally") return "rally";
        if (rightClickOrder === "burn") return "attack";
        // Also over ground nobody has explored: distance gives nothing away
        if (outOfFuelRange) return "blocked";
        if (explored === false) return shiftKey ? "waypoint" : "move";
        if (rightClickOrder === "supply_town") return "enter";
        if (rightClickOrder && ORDER_CURSORS.has(rightClickOrder)) {
            return rightClickOrder;
        }
        return shiftKey ? "waypoint" : "move";
    }

    if (explored !== false && hoveredSelectable) return "select";
    return "default";
}

/**
 * Applies DS07 cursors to the game canvas, writing `canvas.style.cursor` only
 * when the resolved cursor id changes.
 */
export class CursorController {
    constructor({ canvas, resolve, onChange = null } = {}) {
        this.canvas = canvas || null;
        this.resolve = resolve || (() => "default");
        this.onChange = onChange;
        this.currentCursorId = null;
        this.state = {
            clientX: 0,
            clientY: 0,
            shiftKey: false,
            overUi: false,
            isPanning: false,
            hasPointer: false
        };
    }

    setPointer({ clientX, clientY, shiftKey, overUi, isPanning } = {}) {
        if (Number.isFinite(clientX)) this.state.clientX = clientX;
        if (Number.isFinite(clientY)) this.state.clientY = clientY;
        if (typeof shiftKey === "boolean") this.state.shiftKey = shiftKey;
        if (typeof overUi === "boolean") this.state.overUi = overUi;
        if (typeof isPanning === "boolean") this.state.isPanning = isPanning;
        this.state.hasPointer = true;
    }

    setShift(shiftKey) {
        this.state.shiftKey = Boolean(shiftKey);
    }

    setOverUi(overUi) {
        this.state.overUi = Boolean(overUi);
    }

    /** Nothing is held, and nobody knows where the pointer is until it moves. */
    forget() {
        Object.assign(this.state, { shiftKey: false, isPanning: false, hasPointer: false });
        this.update();
    }

    setPanning(isPanning) {
        this.state.isPanning = Boolean(isPanning);
    }

    update() {
        if (!this.canvas?.style) return this.currentCursorId;
        const nextId = this.resolve(this.state) || "default";
        if (nextId !== this.currentCursorId) {
            this.currentCursorId = nextId;
            this.canvas.style.cursor = cursorCss(nextId);
            this.onChange?.(nextId);
        }
        return nextId;
    }

    destroy() {
        if (this.canvas?.style) {
            this.canvas.style.cursor = "";
        }
        this.currentCursorId = null;
    }
}

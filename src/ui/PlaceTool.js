/**
 * Places for an order, laid one after the other, and dragged afterwards (U84, docs/design-system/start-finish-cancel.md).
 *
 * Shift + click adds a place, a click without Shift is the last one, and so are Done and Enter. Undo, a right click and
 * Esc take the last one back. Nothing is ordered before it is finished. By touch every tap adds a place.
 * GroupOrderOverlay draws `laying` and the ways of picked units with flags, and hands over the flags for dragging.
 */

import { COMMAND_TYPES } from "../core/CommandSystem.js";
import { MOST_PLACES, isRound } from "../ecs/orders/places.js";
import { TASKS_COPY, formatTaskCopy } from "./matchTask.js";

/** How near the pointer has to be to a flag, in pixels on the screen. Flags stand above their place. */
const GRAB_PX = 15;
const FLAG_UP_PX = 14;
/** Less than this is a click on whatever stands there, not a drag. */
const DRAG_PX = 4;

export class PlaceTool {
    /**
     * @param {() => boolean} isTouch - whether the player used a finger last
     * @param {(type: string, payload: object) => void} send
     */
    constructor({ selection, world, tileSize, send, isTouch = () => false, scaleOf = () => 1 }) {
        Object.assign(this, { selection, world, tileSize, send, isTouch, scaleOf });
        this.laying = null; // { kind, entityIds, places, canClose }
        this.flags = []; // what the overlay drew last: { x, y, fromEnd, ids }
        this.held = null; // { flag, start, x, y, isMoved }
    }

    get task() {
        return this.selection.matchTask;
    }

    /**
     * Ask for the places of an order.
     * @param {object} order
     * @param {string} order.id - of the task, and of its words in tasks.json
     * @param {(places: object[], entityIds: number[]) => void} order.use - gives the order
     * @param {(place: {x, y}) => object|null} [order.target] - a unit there that ends the way, as `{ targetId }`
     * @param {boolean} [order.canClose] - whether a place on the first one closes a round
     */
    lay({ id, mode, kind = "move", entityIds, use, target = () => null, canClose = false }) {
        this.laying = { kind, entityIds, places: [], canClose };
        const copy = TASKS_COPY.tasks[id];
        const finish = () => {
            const { places } = this.laying;
            const alive = entityIds.filter((one) => this.world.getEntityById(one)?.active);
            this.laying = null;
            this.selection.finishPick();
            if (alive.length > 0 && places.length > 0) use(places, alive);
        };
        const show = () => {
            const { length: count } = this.laying.places;
            const words = count === 0 ? copy : TASKS_COPY.places;
            this.task.update({
                placesCount: count, showDone: count > 0, showUndo: count > 0,
                stepMouse: formatTaskCopy(words.mouse, { count }), stepTouch: formatTaskCopy(words.touch, { count })
            });
        };
        this.selection.pickPoint(({ x, y }, { shiftKey = false } = {}) => {
            const { places } = this.laying;
            const more = target({ x, y });
            places.push({ x, y, ...more });
            this.selection.showCommandMarker(x, y, kind === "move" ? "move" : "attack");
            const isClosed = canClose && isRound(places, this.tileSize);
            if (more || isClosed || places.length >= MOST_PLACES || !(shiftKey || this.isTouch())) finish();
            else show();
        }, mode, {
            isLasting: true,
            task: {
                id, ...copy,
                onDone: finish,
                onUndo: () => {
                    this.laying.places.pop();
                    show();
                },
                onCancel: () => { this.laying = null; }
            }
        });
    }

    // ---- places that are ordered already --------------------------------------

    /** The mouse goes down. Returns whether it took hold of a flag. */
    grab({ x, y }) {
        const scale = this.scaleOf();
        const flag = [...this.flags].reverse().find((one) => one.ids && Math.hypot(one.x - x, one.y - FLAG_UP_PX / scale - y) * scale <= GRAB_PX);
        if (!flag) return false;
        this.held = { flag, start: { x, y }, x: flag.x, y: flag.y, isMoved: false };
        return true;
    }

    drag({ x, y }) {
        const { held } = this;
        if (!held) return;
        const [dx, dy] = [x - held.start.x, y - held.start.y];
        held.isMoved ||= Math.hypot(dx, dy) * this.scaleOf() > DRAG_PX;
        if (held.isMoved) Object.assign(held, { x: held.flag.x + dx, y: held.flag.y + dy });
    }

    /** The mouse was let go. Returns whether a place was moved. */
    drop() {
        const { held } = this;
        this.held = null;
        if (!held?.isMoved) return false;
        const { ids, fromEnd, x, y } = held.flag;
        this.send(COMMAND_TYPES.MOVE_PLACE, { entityIds: ids, fromEnd, dx: held.x - x, dy: held.y - y });
        return true;
    }

    letGo() {
        const isHeld = Boolean(this.held);
        this.held = null;
        return isHeld;
    }

    /** The map grew. */
    shiftPosition(shift) {
        if (this.laying) this.laying.places = this.laying.places.map((place) => shift.point(place));
        this.held = null;
        this.flags = [];
    }
}

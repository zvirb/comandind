/**
 * Single running-task record for a match (UI79 / docs/design-system/start-finish-cancel.md).
 *
 * Every task waiting for the player on the battlefield (pickPoint orders,
 * building placement, line laying, rally point, shelling, superweapon aim,
 * helicopter unload, air drop, map mark) shares one active record so:
 * - only one task runs at a time,
 * - pressing its button or key again cancels it,
 * - starting another task or giving another order ends the previous one and runs `onCancel`,
 * - the persistent bottom-centre TaskBar shows its name, mouse/touch words, and Done/Undo/Cancel.
 */
import tasksLocale from "../../public/locales/en/tasks.json";

export const TASKS_COPY = tasksLocale;

export function formatTaskCopy(template, vars = {}) {
    return String(template ?? "").replace(/\{(\w+)\}/g, (_, key) => (
        vars[key] !== undefined && vars[key] !== null ? String(vars[key]) : ""
    ));
}

/** What to say about an order with Shift behind one that never ends by itself (U84). */
export function endlessWords({ endless, endedEndless }) {
    const { startsNow, nothing, ...orders } = TASKS_COPY.endless;
    return formatTaskCopy(endless ? nothing : startsNow, { order: orders[endless ?? endedEndless] });
}

const MODE_TO_COPY_KEY = Object.freeze({
    "attack-move": "attackMove",
    guard: "guard",
    patrol: "patrol",
    convoy: "convoy",
    scout: "scout",
    deploy: "unload",
    rally: "rally",
    bombard: "bombard",
    target: "superweapon"
});

export function defaultTaskCopyForMode(mode) {
    const key = MODE_TO_COPY_KEY[mode];
    if (key === "superweapon") {
        return {
            id: "target",
            name: "Target",
            mouse: TASKS_COPY.tasks.superweapon.mouse,
            touch: TASKS_COPY.tasks.superweapon.touch
        };
    }
    const entry = key ? TASKS_COPY.tasks[key] : null;
    if (entry) {
        return { id: key, name: entry.name, mouse: entry.mouse, touch: entry.touch };
    }
    return {
        id: mode || "pick",
        name: "Choose spot",
        mouse: "Left click the place. Right click: cancel.",
        touch: "Tap the place."
    };
}

export class MatchTaskController {
    constructor({ doc = typeof document !== "undefined" ? document : null } = {}) {
        this.doc = doc;
        this.active = null;
        this._seq = 0;
        this._listeners = new Set();
    }

    _syncRootAttr() {
        const root = this.doc?.documentElement;
        if (!root) return;
        if (this.active) root.setAttribute("data-task-active", "true");
        else root.removeAttribute("data-task-active");
    }

    _emit() {
        this._syncRootAttr();
        for (const fn of [...this._listeners]) {
            fn(this.active);
        }
    }

    subscribe(fn) {
        if (typeof fn !== "function") return () => {};
        this._listeners.add(fn);
        return () => this._listeners.delete(fn);
    }

    is(id) {
        return Boolean(this.active && this.active.id === id);
    }

    hasKind(kind) {
        return Boolean(this.active && this.active.kind === kind);
    }

    start(spec = {}) {
        if (this.active) {
            this.cancel({ reason: "replaced" });
        }
        const token = ++this._seq;
        this.active = {
            token,
            id: spec.id ?? `task-${token}`,
            kind: spec.kind ?? "pick",
            name: spec.name ?? "",
            stepMouse: spec.stepMouse ?? spec.mouse ?? "",
            stepTouch: spec.stepTouch ?? spec.touch ?? "",
            placesCount: Math.max(0, Number(spec.placesCount) || 0),
            cursorMode: spec.cursorMode ?? null,
            showDone: Boolean(spec.showDone),
            doneDisabled: Boolean(spec.doneDisabled),
            onDone: typeof spec.onDone === "function" ? spec.onDone : null,
            showUndo: Boolean(spec.showUndo),
            onUndo: typeof spec.onUndo === "function" ? spec.onUndo : null,
            onCancel: typeof spec.onCancel === "function" ? spec.onCancel : null,
            meta: spec.meta ?? null
        };
        this._emit();
        return token;
    }

    toggle(id, startFn) {
        if (this.is(id)) {
            this.cancel({ reason: "toggle" });
            return false;
        }
        startFn?.();
        return true;
    }

    update(patch = {}, token = this.active?.token) {
        if (!this.active || (token !== undefined && this.active.token !== token)) return false;
        const next = { ...this.active };
        for (const key of ["name", "stepMouse", "stepTouch", "placesCount", "cursorMode", "showDone", "doneDisabled", "onDone", "showUndo", "onUndo", "onCancel", "meta"]) {
            if (patch[key] !== undefined) next[key] = patch[key];
        }
        next.placesCount = Math.max(0, Number(next.placesCount) || 0);
        next.showDone = Boolean(next.showDone);
        next.doneDisabled = Boolean(next.doneDisabled);
        next.showUndo = Boolean(next.showUndo);
        this.active = next;
        this._emit();
        return true;
    }

    done() {
        const task = this.active;
        if (!task || !task.showDone || task.doneDisabled || typeof task.onDone !== "function") return false;
        task.onDone();
        return true;
    }

    undo() {
        return this.stepBack();
    }

    stepBack() {
        const task = this.active;
        if (!task) return false;
        if (task.showUndo && typeof task.onUndo === "function") {
            task.onUndo();
            return true;
        }
        return this.cancel({ token: task.token, reason: "back" });
    }

    complete(token = this.active?.token) {
        if (!this.active || (token !== undefined && this.active.token !== token)) return false;
        this.active = null;
        this._emit();
        return true;
    }

    cancel({ token, reason = "cancel" } = {}) {
        if (!this.active || (token !== undefined && this.active.token !== token)) return false;
        const prev = this.active;
        // Clear before calling onCancel so re-entrant endTool/cancel calls terminate immediately,
        // and emit after onCancel so listeners observe cleared selection/tool flags.
        this.active = null;
        this._syncRootAttr();
        prev.onCancel?.(reason);
        this._emit();
        return true;
    }

    stepText(controls = "mouse") {
        if (!this.active) return "";
        return controls === "touch" ? this.active.stepTouch : this.active.stepMouse;
    }

    doneLabel(layout = "computer") {
        if (layout === "phone" && (this.active?.kind === "building" || this.active?.kind === "line")) {
            return TASKS_COPY.buttons.buildHere;
        }
        return TASKS_COPY.buttons.done;
    }

    clearListeners() {
        this._listeners.clear();
    }
}

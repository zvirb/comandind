/**
 * Persistent bottom-centre task bar (UI79 / docs/design-system/start-finish-cancel.md).
 *
 * Shows the active task name, next step wording matched to the last input used
 * (mouse vs touch — zero "click" wording under touch), and 44 px+ real buttons
 * for Done (reads "Build here" on phone layout for buildings/lines), Undo, and Cancel.
 */
import { getActiveControls, getDeviceLayout, subscribeDeviceProfile } from "../core/deviceProfile.js";
import { button, el } from "./kit/controls.js";
import { TASKS_COPY } from "./matchTask.js";

function stopEvent(event) {
    event.stopPropagation?.();
}

export class TaskBar {
    constructor({ matchTask, doc = typeof document !== "undefined" ? document : null, win = doc?.defaultView ?? (typeof window !== "undefined" ? window : null), parent = doc?.body ?? null } = {}) {
        this.matchTask = matchTask;
        this.doc = doc;
        this.win = win;
        this.parent = parent;
        this.el = null;
        this.nameEl = null;
        this.stepEl = null;
        this.actionsEl = null;
        this._unsubTask = null;
        this._unsubDevice = null;

        if (this.doc && this.parent) {
            this.mount();
        }
    }

    mount() {
        this.nameEl = el("strong", { class: "match-task-bar__name", id: "match-task-name" }, "");
        this.stepEl = el("span", { class: "match-task-bar__step", id: "match-task-step" }, "");
        this.actionsEl = el("div", { class: "match-task-bar__actions" });
        this.el = el(
            "aside",
            {
                id: "match-task-bar",
                class: "ui match-task-bar",
                role: "region",
                "aria-label": "Current task",
                hidden: true
            },
            el("div", { class: "match-task-bar__copy", role: "status", "aria-live": "polite" }, this.nameEl, this.stepEl),
            this.actionsEl
        );
        for (const evt of ["mousedown", "mouseup", "pointerdown", "pointerup", "touchstart", "touchend", "click", "contextmenu"]) {
            this.el.addEventListener(evt, stopEvent);
        }
        this.parent.appendChild(this.el);

        this._unsubTask = this.matchTask?.subscribe?.(() => this.render()) ?? null;
        this._unsubDevice = subscribeDeviceProfile(() => this.render(), this.win);
        this.render();
    }

    render() {
        if (!this.el) return;
        const task = this.matchTask?.active ?? null;
        if (!task) {
            this.el.hidden = true;
            this.nameEl.textContent = "";
            this.stepEl.textContent = "";
            this.actionsEl.replaceChildren();
            return;
        }
        const controls = getActiveControls(this.win);
        const layout = getDeviceLayout(this.win);
        this.nameEl.textContent = task.name;
        this.stepEl.textContent = this.matchTask.stepText(controls);

        const buttons = [];
        if (task.showDone) {
            const doneBtn = button({
                label: this.matchTask.doneLabel(layout),
                kind: "primary",
                disabled: task.doneDisabled,
                onClick: () => this.matchTask.done()
            });
            doneBtn.id = "match-task-done";
            doneBtn.classList.add("match-task-bar__btn");
            buttons.push(doneBtn);
        }
        if (task.showUndo) {
            const undoBtn = button({
                label: TASKS_COPY.buttons.undo,
                kind: "secondary",
                onClick: () => this.matchTask.stepBack()
            });
            undoBtn.id = "match-task-undo";
            undoBtn.classList.add("match-task-bar__btn");
            buttons.push(undoBtn);
        }
        const cancelBtn = button({
            label: TASKS_COPY.buttons.cancel,
            kind: "secondary",
            onClick: () => this.matchTask.cancel({ reason: "button" })
        });
        cancelBtn.id = "match-task-cancel";
        cancelBtn.classList.add("match-task-bar__btn");
        buttons.push(cancelBtn);

        this.actionsEl.replaceChildren(...buttons);
        this.el.hidden = false;
    }

    destroy() {
        this._unsubTask?.();
        this._unsubTask = null;
        this._unsubDevice?.();
        this._unsubDevice = null;
        this.el?.remove();
        this.el = null;
        this.nameEl = null;
        this.stepEl = null;
        this.actionsEl = null;
    }
}

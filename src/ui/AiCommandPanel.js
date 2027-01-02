/**
 * The window for commands to a group (LC06): type what it should do, or pick one of the 24. It never pauses the
 * match. Text in the field stays while the rest is drawn again.
 */
import { HUNT_KINDS, TASK_IDS } from "../ecs/orders/groupTasks/taskList.js";
import { button, dropdown, el } from "./kit/controls.js";
import { GROUP_COPY } from "./groupTaskWords.js";

const SETS = Object.keys(GROUP_COPY.sets);
const stop = (event) => event.stopPropagation();

export class AiCommandPanel {
    /**
     * @param {object} options
     * @param {(words: string, options: object) => void} options.onWords
     * @param {(order: object) => void} options.onCommand - a `group_task` order without units
     * @param {() => void} options.onPoint - arm or forget the place
     * @param {() => void} options.onGiveBack
     * @param {() => void} options.onSettings
     */
    constructor({ faction, parent = document.body, mostWords = 300, onWords, onCommand, onPoint, onGiveBack, onSettings }) {
        Object.assign(this, { onWords, onCommand, onPoint, onGiveBack, onSettings });
        this.visible = false;
        this.bold = "normal";
        this.until = "told";
        this.shown = "";
        this.root = el("aside", { id: "ai-command-panel", class: "ui ai-command", role: "region", "aria-label": GROUP_COPY.title, "data-faction": faction, hidden: true, onmousedown: stop, onpointerdown: stop, onclick: stop });
        this.build(mostWords);
        parent.appendChild(this.root);
    }

    build(mostWords) {
        this.status = el("div", { class: "ai-command__status", role: "status", "aria-live": "polite" });
        this.words = el("textarea", { class: "ai-command__words", rows: 2, maxlength: mostWords, "aria-label": GROUP_COPY.wordsLabel, placeholder: GROUP_COPY.wordsExample });
        this.words.addEventListener("keydown", (event) => {
            if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                this.sendWords();
            }
            if (event.key === "Escape") this.words.blur();
            event.stopPropagation(); // letters are text here, not orders
        });
        this.sendButton = button({ label: GROUP_COPY.send, kind: "primary", onClick: () => this.sendWords() });
        this.sendButton.id = "ai-command-send";
        this.pointRow = el("div", { class: "ai-command__row" });
        this.model = el("div", { class: "ai-command__model" });
        this.boldButtons = Object.entries(GROUP_COPY.bold).map(([id, label]) => {
            const node = button({ label, pressed: id === this.bold, onClick: () => {
                this.bold = id;
                for (const other of this.boldButtons) other.setAttribute("aria-pressed", String(other.dataset.bold === id));
            } });
            node.dataset.bold = id;
            node.title = GROUP_COPY.boldHint[id];
            return node;
        });
        const ends = dropdown({ label: GROUP_COPY.endsLabel, options: Object.entries(GROUP_COPY.ends).sort(([a], [b]) => rank(a) - rank(b)).map(([id, label]) => ({ id, label })), selected: this.until, onSelect: (id) => { this.until = id; } });
        this.kinds = el("div", { class: "ai-command__kinds", role: "group", "aria-label": GROUP_COPY.pickKind, hidden: true },
            el("span", {}, GROUP_COPY.pickKind),
            ...HUNT_KINDS.map((kind) => button({ label: GROUP_COPY.kinds[kind], onClick: () => {
                this.kinds.hidden = true;
                this.pick("hunt", { kind });
            } })));
        this.taskButtons = new Map(TASK_IDS.map((id) => {
            const node = button({ label: GROUP_COPY.tasks[id].name, pressed: false, onClick: () => (id === "hunt" ? (this.kinds.hidden = !this.kinds.hidden) : this.pick(id)) });
            node.title = GROUP_COPY.tasks[id].hint;
            node.dataset.task = id;
            return [id, node];
        }));
        this.root.append(
            el("header", { class: "ai-command__header", "data-drag-handle": "true" },
                el("span", { class: "ai-command__title" }, GROUP_COPY.title),
                el("button", { type: "button", class: "ui-button ui-button--icon", title: GROUP_COPY.close, "aria-label": GROUP_COPY.close, onclick: () => this.close() }, "×")),
            this.status,
            el("div", { class: "ai-command__say" }, this.words, this.sendButton),
            this.pointRow,
            this.model,
            el("div", { class: "ai-command__row ai-command__how" },
                el("span", {}, GROUP_COPY.boldLabel), el("span", { class: "ai-command__bold", role: "group", "aria-label": GROUP_COPY.boldLabel }, ...this.boldButtons),
                el("span", {}, GROUP_COPY.endsLabel), ends),
            this.kinds,
            ...SETS.map((set) => el("section", { "aria-label": GROUP_COPY.sets[set] },
                el("h3", { class: "ai-command__set" }, GROUP_COPY.sets[set]),
                el("div", { class: "ai-command__tasks" }, ...TASK_IDS.filter((id) => GROUP_COPY.tasks[id].set === set).map((id) => this.taskButtons.get(id))))));
    }

    pick(task, more = {}) {
        this.onCommand({ task, ...more, bold: this.bold, until: this.until in { told: 1, once: 1 } ? this.until : Number(this.until) });
    }

    sendWords() {
        const words = this.words.value.trim();
        if (!words || this.sendButton.disabled) return;
        this.onWords(words);
        this.words.value = "";
    }

    /** @param {object} state - lines: texts of the status, canOrder, canGiveBack, pointed (a text or null), model (a text), active (a task id or null) */
    update({ lines, canOrder, canGiveBack, pointed, model, active }) {
        if (!this.visible) return;
        const key = JSON.stringify([lines, canOrder, canGiveBack, pointed, model, active]);
        if (key === this.shown) return;
        this.shown = key;
        this.status.replaceChildren(...lines.map((line) => el("p", {}, line)));
        if (canGiveBack) this.status.append(Object.assign(button({ label: GROUP_COPY.giveBack, onClick: () => this.onGiveBack() }), { id: "ai-command-stop" }));
        this.sendButton.disabled = !canOrder;
        this.pointRow.replaceChildren(pointed
            ? button({ label: `${pointed} ×`, pressed: true, onClick: () => this.onPoint() })
            : button({ label: GROUP_COPY.point, disabled: !canOrder, onClick: () => this.onPoint() }));
        if (pointed) this.pointRow.firstChild.title = GROUP_COPY.forgetPlace;
        this.model.replaceChildren(el("span", {}, model), button({ label: GROUP_COPY.modelSettings, onClick: () => this.onSettings() }));
        for (const [id, node] of this.taskButtons) {
            node.disabled = !canOrder;
            node.setAttribute("aria-pressed", String(id === active));
        }
        for (const node of this.kinds.querySelectorAll("button")) node.disabled = !canOrder;
    }

    open({ focus = true } = {}) {
        this.visible = true;
        this.shown = "";
        this.root.hidden = false;
        if (focus) this.words.focus({ preventScroll: true });
    }

    close() {
        this.visible = false;
        this.root.hidden = true;
    }

    destroy() {
        this.root.remove();
    }
}

/** An object puts keys that are numbers first: these go after the two words. */
const rank = (id) => (id === "told" ? 0 : id === "once" ? 1 : Number(id));

/** The window of the base adviser (LL03): a question, the answer, and up to three steps with a button each (LL04). */
import copy from "../../public/locales/en/adviser.json";
import { button, el } from "./kit/controls.js";
import { formatTaskCopy } from "./matchTask.js";

export const ADVISER_COPY = copy;
const stop = (event) => event.stopPropagation();

/** What a step says, and what its button says; a tip has none. */
export function stepTexts({ do: what, count = 1, say, why, with: values }) {
    const text = say ? formatTaskCopy(copy.says[say] ?? say, values) : why;
    const label = what === "make" ? formatTaskCopy(count > 1 ? copy.makeMore : copy.make, { ...values, count })
        : what === "research" ? formatTaskCopy(copy.research, values)
            : what === "dig" ? formatTaskCopy(copy.dig, values)
                : what === "place" ? copy.place : what === "look" ? copy.look : null;
    return { text, label };
}

export class AdviserPanel {
    /** @param {{faction: string, parent?: Element, onAsk: (words: string) => void, onStep: (step: object) => void, onSettings: () => void}} options */
    constructor({ faction, parent = document.body, onAsk, onStep, onSettings }) {
        Object.assign(this, { onAsk, onStep, onSettings });
        this.visible = false;
        this.root = el("aside", { id: "adviser-panel", class: "ui ai-command", role: "region", "aria-label": copy.title, "data-faction": faction, hidden: true, onmousedown: stop, onpointerdown: stop, onclick: stop });
        this.words = el("textarea", { class: "ai-command__words", rows: 2, maxlength: 300, "aria-label": copy.wordsLabel, placeholder: copy.wordsExample });
        this.words.addEventListener("keydown", (event) => {
            if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                this.send();
            }
            if (event.key === "Escape") this.words.blur();
            event.stopPropagation(); // letters are text here, not orders
        });
        const send = button({ label: copy.send, kind: "primary", onClick: () => this.send() });
        send.id = "adviser-send";
        this.answer = el("div", { class: "ai-command__status", role: "status", "aria-live": "polite" });
        this.model = el("div", { class: "ai-command__model" });
        this.root.append(
            el("header", { class: "ai-command__header" },
                el("span", { class: "ai-command__title" }, copy.title),
                el("button", { type: "button", class: "ui-button ui-button--icon", title: copy.close, "aria-label": copy.close, onclick: () => this.close() }, "×")),
            el("div", { class: "ai-command__say" }, this.words, send),
            el("div", { class: "ai-command__row" }, button({ label: copy.whatNext, onClick: () => this.onAsk("") })),
            this.answer, this.model);
        parent.appendChild(this.root);
    }

    send() {
        const words = this.words.value.trim();
        if (!words) return;
        this.onAsk(words);
        this.words.value = "";
    }

    /** @param {{note: string, say?: string, steps?: object[], model: string}} state */
    show({ note, say = "", steps = [], model }) {
        this.answer.replaceChildren(...[note, say].filter(Boolean).map((line) => el("p", {}, line)),
            ...steps.map((step) => {
                const { text, label } = stepTexts(step);
                const row = el("div", { class: "adviser__step" }, el("p", {}, text));
                if (label) {
                    const act = button({ label, onClick: () => {
                        if (step.do !== "look") act.disabled = true; // once is one order
                        this.onStep(step);
                    } });
                    act.dataset.step = step.do;
                    row.append(act);
                }
                return row;
            }));
        this.model.replaceChildren(el("span", {}, model), button({ label: copy.settings, onClick: () => this.onSettings() }));
    }

    open({ focus = true } = {}) {
        this.visible = true;
        this.root.hidden = false;
        if (focus) this.words.focus({ preventScroll: true });
    }

    close() {
        this.visible = false;
        this.root.hidden = true;
        this.root.ownerDocument.activeElement?.blur?.();
    }

    destroy() {
        this.root.remove();
    }
}

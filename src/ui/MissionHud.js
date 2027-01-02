/**
 * What a campaign mission tells its player during the match (CM24): the goals on
 * the left, and who speaks on the radio.
 *
 * A goal opens to what, where, why and a hint, and moves the view to its place.
 * Messages wait for each other, so that nobody's words are cut off, and the last
 * ones can be read again. Time comes from the scene, so a paused match holds them.
 */

import { button, el } from "./kit/controls.js";

const LOG_LENGTH = 30;
const WORDS_PER_SECOND = 2.8;
const SHORTEST_SECONDS = 4;
const LONGEST_SECONDS = 14;
/** With others waiting, a message goes as soon as most people have read it. */
const HURRY = 0.75;

const CHANNELS = { command: "Command net", radio: "Intercepted", public: "Public radio", teletype: "Teletype", printer: "Printer" };

export function readingSeconds(text) {
    const words = String(text).trim().split(/\s+/).length;
    return Math.min(LONGEST_SECONDS, Math.max(SHORTEST_SECONDS, 1.5 + words / WORDS_PER_SECOND));
}

/** The one message that is shown, those that wait, and those that were. */
export class RadioQueue {
    constructor() {
        this.current = null;
        this.waiting = [];
        this.log = [];
        this.shownSeconds = 0;
    }

    add(message) {
        this.waiting.push(message);
        if (!this.current) this.next();
    }

    next() {
        this.current = this.waiting.shift() ?? null;
        this.shownSeconds = 0;
        if (this.current) this.log = [...this.log, this.current].slice(-LOG_LENGTH);
    }

    /** @returns {boolean} whether another message is shown now */
    step(seconds) {
        if (!this.current) return false;
        this.shownSeconds += seconds;
        const needed = readingSeconds(this.current.text) * (this.waiting.length > 0 ? HURRY : 1);
        if (this.shownSeconds < needed) return false;
        this.next();
        return true;
    }
}

const stopProp = (event) => event.stopPropagation();
const stateOf = ({ done, failed }) => (failed ? "failed" : done ? "done" : "open");
const SIGNS = { failed: "✕", done: "✓", open: "" };
const STATE_WORDS = { failed: "Failed", done: "Done", open: "Open" };

export class MissionHud {
    /**
     * @param {object} options
     * @param {string} options.title
     * @param {string} [options.faction]
     * @param {(goalId: string) => void} [options.onShowGoal] move the view to where the goal is
     */
    constructor({ title, faction = "factionA", onShowGoal = null, parent = document.body }) {
        this.onShowGoal = onShowGoal;
        this.radio = new RadioQueue();
        this.openGoal = null;
        this.known = null;
        this.fresh = new Set();
        this.goals = [];
        this.marked = new Set();

        this.list = el("ul", { class: "mission-goals__list" });
        this.count = el("span", { class: "mission-goals__count" });
        this.logBox = el("div", { class: "mission-goals__log", hidden: true });
        this.logButton = button({ label: "Radio log", pressed: false, onClick: () => this.toggleLog() });
        this.showsDone = false;
        this.doneButton = button({
            label: "Show finished",
            onClick: () => {
                this.showsDone = !this.showsDone;
                this.renderGoals();
            }
        });
        this.missionTitle = title;
        this.title = el("span", { class: "mission-goals__title" }, title);
        this.head = el("button", {
            type: "button", class: "mission-goals__head", "aria-expanded": "true", title: "Show or hide the goals",
            onclick: () => this.setFolded(!this.folded)
        }, this.title, this.count);
        this.body = el("div", { class: "mission-goals__body" }, this.list, el("div", { class: "mission-goals__tools" }, this.doneButton, this.logButton), this.logBox);
        this.panel = el("section", { id: "mission-goals", class: "ui mission-goals", "data-faction": faction, "aria-label": "Mission goals" }, this.head, this.body);

        this.strip = el("div", { id: "mission-radio", class: "ui mission-radio", "data-faction": faction, role: "status", "aria-live": "polite", hidden: true });
        for (const node of [this.panel, this.strip]) {
            for (const kind of ["mousedown", "pointerdown", "wheel", "contextmenu", "touchstart"]) node.addEventListener(kind, stopProp, { passive: true });
        }
        parent.append(this.panel, this.strip);
        this.setFolded(typeof window !== "undefined" && (window.innerWidth < 700 || window.innerHeight < 500)); // phones
    }

    setFolded(folded) {
        this.folded = folded;
        this.body.hidden = folded;
        this.head.setAttribute("aria-expanded", String(!folded));
        this.nameHead();
        this.moveAlerts();
    }

    /** Folded, the head says what to do next. */
    nameHead() {
        const next = this.goals.find(({ done, failed, optional }) => !done && !failed && !optional);
        this.title.textContent = this.folded && next ? next.title : this.missionTitle;
    }

    /** The alerts hang under the goals. */
    moveAlerts() {
        const bottom = this.panel.getBoundingClientRect?.().bottom || 0;
        document.documentElement.style.setProperty("--alert-feed-top", `${Math.round(bottom) + 6}px`);
    }

    say(message) {
        this.radio.add(message);
        this.renderRadio();
    }

    /** @param {object[]} goals as `MissionRuntime.getGoals()` gives them
     *  @param {Set<string>} [marked] those that have a place on the map */
    setGoals(goals, marked = new Set()) {
        this.goals = goals.filter(({ hidden }) => !hidden);
        this.marked = marked;
        const names = new Set(this.goals.map(({ id }) => id));
        if (this.known) for (const id of names) if (!this.known.has(id)) this.fresh.add(id);
        this.known = names;
        const key = JSON.stringify([this.goals.map(({ id, done, failed, progress }) => [id, done, failed, progress]), [...marked], this.openGoal, [...this.fresh]]);
        if (key === this.goalsKey) return;
        this.goalsKey = key;
        this.nameHead();
        this.renderGoals();
    }

    renderGoals() {
        const needed = this.goals.filter(({ optional }) => !optional);
        this.count.textContent = `${needed.filter(({ done }) => done).length}/${needed.length}`;
        const focused = this.list.contains(document.activeElement) ? document.activeElement.dataset.goal : null;
        const isOver = ({ done, failed }) => done || failed;
        const byNeed = (a, b) => Number(a.optional) - Number(b.optional);
        const over = this.goals.filter(isOver).sort(byNeed);
        const shown = [...this.goals.filter((goal) => !isOver(goal)).sort(byNeed), ...over.filter((goal) => goal.failed || this.showsDone)];
        const finished = over.filter(({ failed }) => !failed).length;
        this.doneButton.hidden = finished === 0;
        this.doneButton.textContent = this.showsDone ? "Hide finished goals" : `Show ${finished} finished`;
        this.list.replaceChildren(...shown.map((goal) => this.goalRow(goal)));
        if (focused) this.list.querySelector(`[data-goal="${focused}"]`)?.focus();
        this.moveAlerts();
    }

    goalRow(goal) {
        const state = stateOf(goal);
        const isOpen = this.openGoal === goal.id;
        const line = (label, text) => (text ? el("p", {}, el("b", {}, `${label} `), text) : null);
        return el("li", { class: ["mission-goal", `is-${state}`, goal.optional && "is-optional", this.fresh.has(goal.id) && state === "open" && "is-new"].filter(Boolean).join(" ") },
            el("button", {
                type: "button", class: "mission-goal__head", "data-goal": goal.id, "aria-expanded": String(isOpen),
                onclick: () => this.pick(goal.id)
            },
            el("span", { class: "mission-goal__sign", role: "img", "aria-label": STATE_WORDS[state] }, SIGNS[state]),
            el("span", { class: "mission-goal__title" }, goal.title, goal.optional ? el("i", {}, " optional") : null),
            goal.progress ? el("span", { class: "mission-goal__progress" }, goal.progress) : null),
            isOpen ? el("div", { class: "mission-goal__more" },
                line("What:", goal.what), line("Where:", goal.where), line("Why:", goal.why), line("Hint:", goal.hint),
                this.marked.has(goal.id) ? button({ label: "Show me where", onClick: () => this.onShowGoal?.(goal.id) }) : null) : null);
    }

    pick(goalId) {
        this.openGoal = this.openGoal === goalId ? null : goalId;
        this.fresh.delete(goalId);
        this.goalsKey = null;
        this.renderGoals();
    }

    toggleLog() {
        this.logBox.hidden = !this.logBox.hidden;
        this.logButton.setAttribute("aria-pressed", String(!this.logBox.hidden));
        this.renderLog();
        this.moveAlerts();
    }

    renderLog() {
        if (this.logBox.hidden) return;
        const { log } = this.radio;
        this.logBox.replaceChildren(...(log.length === 0
            ? [el("p", {}, "Nobody has spoken yet.")]
            : [...log].reverse().map(({ speaker, text }) => el("p", {}, speaker ? el("b", {}, `${speaker}: `) : null, text))));
    }

    renderRadio() {
        const { current, waiting } = this.radio;
        this.strip.hidden = !current;
        this.renderLog();
        if (!current || this.shown === current) {
            if (this.nextButton) this.nextButton.textContent = waiting.length > 0 ? `Next (${waiting.length})` : "Close";
            return;
        }
        this.shown = current;
        this.nextButton = button({
            label: waiting.length > 0 ? `Next (${waiting.length})` : "Close",
            onClick: () => {
                this.radio.next();
                this.renderRadio();
            }
        });
        this.strip.dataset.channel = current.warning ? "warning" : current.channel ?? "command";
        this.strip.replaceChildren(
            el("div", { class: "mission-radio__who" },
                el("b", {}, current.speaker || "Radio"),
                el("span", {}, current.warning ? "Warning" : CHANNELS[current.channel] ?? CHANNELS.command)),
            el("p", { class: "mission-radio__text" }, current.text),
            this.nextButton
        );
    }

    update(seconds) {
        if (this.radio.step(seconds)) this.renderRadio();
    }

    destroy() {
        this.panel.remove();
        this.strip.remove();
        document.documentElement.style.removeProperty("--alert-feed-top");
    }
}

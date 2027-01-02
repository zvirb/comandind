/**
 * The clock and the points of all sides in a match with a set end (GM35), always in sight below the top bar. A click
 * opens the list that the points come from.
 */
import { POINT_PARTS, finalOrderOf, standingsOf } from "../game/setEnd.js";
import { formatClock, getTeamColors } from "../theme/index.js";
import { el } from "./kit/controls.js";

const WORDS = Object.freeze({
    start: ({ minutes }) => `This match ends after ${minutes} minutes. Most points win.`,
    half: ({ minutes }) => `Half time: ${minutes / 2} minutes to go.`,
    counting: () => "The last 10 minutes. From now on the points are counted every minute, and the average wins.",
    "five-minutes": () => "5 minutes to go.",
    "last-minute": () => "The last minute.",
    overtime: () => "It is a tie. The match goes on until somebody leads for one minute."
});

/** What to say to the players about news of `stepSetEnd`, or null. */
export function setEndMessage(setEnd, news) {
    return WORDS[news]?.(setEnd) ?? null;
}

/**
 * Everything the board shows, as plain data.
 * @param {(side: string) => {name: string, colorIndex: number}} describe
 */
export function pointsBoardModel(setEnd, { nowMs = 0, playerId = null, describe }) {
    if (!setEnd) return null;
    const leftMs = Math.max(0, setEnd.endsAtMs - nowMs);
    const rows = (setEnd.winners ? finalOrderOf(setEnd) : standingsOf(setEnd)).map((row) => ({
        isOwn: row.sides.includes(playerId),
        members: row.sides.map((side) => ({ ...describe(side), side })),
        score: row.score,
        total: row.total,
        points: row.points,
        amounts: row.amounts
    }));
    let note = "Most points win when the clock stops.";
    if (setEnd.overtime) note = setEnd.lead ? "One side leads. It wins if it still does after a minute." : "A tie: the match goes on until somebody leads for one minute.";
    else if (setEnd.counts.length > 0) note = `Average of ${setEnd.counts.length} of 10 counts, one each minute.`;
    return { clock: setEnd.overtime ? "Overtime" : formatClock(Math.ceil(leftMs / 1000)), isLate: leftMs <= 60_000, isCounted: setEnd.counts.length > 0 && !setEnd.overtime, note, rows };
}

export const nameOf = (row) => row.members.map(({ name }) => name).join(" + ");

export const swatches = (row) => row.members.map(({ colorIndex }) => {
    const palette = getTeamColors();
    return el("span", { class: "points-board__swatch", style: `background:${palette[(colorIndex || 0) % palette.length].base}`, "aria-hidden": "true" });
});

/** The list of points: a row for each side or alliance, a column for each part. */
export function pointsList({ rows, isCounted }) {
    return el(
        "table",
        { class: "points-list", "aria-label": "Points" },
        el("thead", {}, el(
            "tr",
            {},
            el("th", {}, "Side"),
            ...POINT_PARTS.map(({ label, hint }) => el("th", { class: "is-num", title: hint }, label)),
            el("th", { class: "is-num" }, "Now"),
            isCounted ? el("th", { class: "is-num", title: "Average of the counts of the last 10 minutes" }, "Average") : null
        )),
        el("tbody", {}, ...rows.map((row) => el(
            "tr",
            { class: row.isOwn ? "is-own" : "" },
            el("td", {}, ...swatches(row), nameOf(row)),
            ...POINT_PARTS.map(({ id }) => el(
                "td",
                { class: "is-num" },
                String(row.points[id]),
                el("small", {}, ` (${row.amounts[id]})`)
            )),
            el("td", { class: "is-num" }, String(row.total)),
            isCounted ? el("td", { class: "is-num" }, row.score.toFixed(1)) : null
        )))
    );
}

export class PointsBoard {
    constructor({ doc = document } = {}) {
        this.isOpen = false;
        this.lastKey = "";
        this.model = null;
        const stop = (event) => event.stopPropagation(); // a click here is no order on the battlefield
        this.bar = el("button", {
            type: "button",
            class: "points-board__bar",
            "aria-expanded": "false",
            onclick: () => {
                this.isOpen = !this.isOpen;
                this.draw();
            }
        });
        this.list = el("div", { class: "points-board__list", hidden: true });
        this.root = el("section", { id: "points-board", class: "ui points-board", "aria-label": "Points", onmousedown: stop, onpointerdown: stop }, this.bar, this.list);
        doc.body.appendChild(this.root);
    }

    render(model) {
        const key = JSON.stringify(model);
        if (key === this.lastKey) return;
        this.lastKey = key;
        this.model = model;
        this.draw();
    }

    draw() {
        const { model } = this;
        if (!model) return;
        this.bar.setAttribute("aria-expanded", String(this.isOpen));
        this.bar.title = this.isOpen ? "Hide the list" : "Show where the points come from";
        this.bar.replaceChildren(
            el("span", { class: `points-board__clock${model.isLate ? " is-late" : ""}` }, model.clock),
            ...model.rows.map((row) => el(
                "span",
                { class: `points-board__side${row.isOwn ? " is-own" : ""}` },
                ...swatches(row),
                el("span", { class: "points-board__name" }, nameOf(row)),
                el("b", {}, model.isCounted ? row.score.toFixed(1) : String(row.score))
            ))
        );
        this.list.hidden = !this.isOpen;
        if (this.isOpen) this.list.replaceChildren(pointsList(model), el("p", {}, model.note));
    }

    destroy() {
        this.root.remove();
    }
}

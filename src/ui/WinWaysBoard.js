/**
 * How far every side is with winning by the towns or by the cure (GM47), always in sight below the top bar. A click
 * opens what you can do next, who runs a clock, and how to stop it.
 */
import { CURE_WAY, DEFAULT_CURE_RULES, cureProgress } from "../game/winByTheCure.js";
import { EXTRA_WIN_CONDITIONS } from "../game/winClocks.js";
import { TOWNS_WAY, townClocks } from "../game/winTheTowns.js";
import { DEFAULT_WIN_WAYS_RULES, townsNeeded } from "../game/winWays.js";
import { formatClock } from "../theme/index.js";
import { nameOf, swatches } from "./PointsBoard.js";
import { el } from "./kit/controls.js";

const hintOf = (id) => EXTRA_WIN_CONDITIONS.find((way) => way.id === id).stopHint;
const count = (number, one, many = `${one}s`) => `${number} ${number === 1 ? one : many}`;

const LAB_WAITS = Object.freeze({
    building: "Build a research building: a Crystal Laboratory, a Cave Arsenal or an Ordnance Office.",
    power: "The laboratory has no power.",
    goods: "The laboratory waits for crystal and copper."
});

/** What a side does next for the cure, in one or two sentences. */
export function nextForCure(progress, { labWaits = null, rules = DEFAULT_CURE_RULES } = {}) {
    if (progress.step === 0) {
        const left = rules.fields - progress.samples.length;
        return [
            left > 0 ? `Put an engineer beside ${count(left, "more crystal field")} for ${rules.sampleSeconds} seconds each, at least ${rules.fieldTiles} tiles apart.` : null,
            progress.isSickSeen ? null : "Put an engineer or a doctor beside a soldier with crystal sickness."
        ].filter(Boolean).join(" ");
    }
    if (progress.step === 1) return LAB_WAITS[labWaits] ?? `The laboratory is working: ${Math.floor(progress.labShare * 100)}%.`;
    if (progress.step === 2) {
        return `Trials done: ${progress.trialsDone} of ${rules.trialTowns}. Put a doctor or an engineer and a guard into a town that trusts you ${rules.agreeTrust} or more, for ${rules.trialMinutes} minutes.`;
    }
    return `Send goods trucks to towns: ${progress.delivered.length} of ${progress.needed} have the medicine.`;
}

/**
 * Everything the board shows, as plain data, or null for a match without these ways to win.
 * @param {(side: string) => {name: string, colorIndex: number}} describe
 */
export function winWaysBoardModel(match, { playerId = null, describe, rules = null }) {
    const ways = match?.winWays;
    const towns = match?.neutralTowns ?? [];
    if (!ways || towns.length === 0) return null;
    const all = { ...DEFAULT_WIN_WAYS_RULES, ...rules };
    const needed = townsNeeded(match);
    const nameOfTown = (id) => towns.find((town) => town.id === id)?.name ?? "a town";
    const clocks = ways.towns ? townClocks(match, all.towns) : [];
    const rows = ways.groups.map((group) => {
        const row = { isOwn: group.includes(playerId), members: group.map((side) => ({ ...describe(side), side })) };
        if (ways.towns) {
            const clock = clocks.find(({ holderKey }) => group.includes(holderKey));
            const held = ways.towns.counts[group[0]] ?? 0;
            row.towns = { held, clock: clock ? formatClock(Math.ceil(clock.remainingMs / 1000)) : null, isLate: clock?.remainingMs <= 300_000 };
        }
        if (ways.cure) {
            const progress = cureProgress(ways.cure, group, towns.length, all.cure);
            const labWaits = ways.cure.work[playerId]?.labWaits ?? null;
            row.cure = { step: progress.step, ...(row.isOwn ? { next: nextForCure(progress, { labWaits, rules: all.cure }) } : {}) };
        }
        return row;
    }).sort((a, b) => b.isOwn - a.isOwn);
    return {
        rows,
        towns: ways.towns ? {
            needed,
            note: `${needed} of ${towns.length} towns with food and light, and ${all.towns.lead} more than anybody else, for ${all.towns.holdMinutes} minutes. A town joins who it trusts ${all.towns.joinTrust} or more. Send goods trucks there with food, and bring a power line near.`,
            stop: hintOf(TOWNS_WAY),
            own: towns.filter(({ id }) => ways.towns.belongs[id] === playerId).map(({ name }) => name)
        } : null,
        cure: ways.cure ? { stop: hintOf(CURE_WAY), trials: ways.cure.running.map(({ townId, side }) => ({ town: nameOfTown(townId), by: describe(side).name })) } : null
    };
}

/**
 * What to tell this player about news of WinWaysSystem, or null for what isn't their business.
 * @returns {{text: string, isAlarm: boolean, townId?: string} | null}
 */
export function winWaysMessage(match, news, { playerId, nameOfSide, rules = null }) {
    const { kind, side, townId } = news;
    const all = { ...DEFAULT_WIN_WAYS_RULES, ...rules };
    const town = match.neutralTowns?.find(({ id }) => id === townId)?.name ?? "A town";
    const isOwn = (match.winWays.groups.find((group) => group.includes(side)) ?? [side]).includes(playerId);
    const who = side === playerId ? "You" : side ? nameOfSide(side) : "";
    const has = side === playerId ? "have" : "has";
    const tell = (text, isAlarm = false) => ({ text, isAlarm, ...(townId ? { townId } : {}) });
    const minutes = news.remainingMs ? Math.ceil(news.remainingMs / 60_000) : 0;
    switch (kind) {
    case "start": return tell([
        match.winWays.towns ? `Keep ${news.needed} towns fed and lit for ${all.towns.holdMinutes} minutes, and you win.` : null,
        match.winWays.cure ? "Or be the first to find the cure for crystal sickness." : null
    ].filter(Boolean).join(" ").replace(/^Or be/, "Be"));
    case "town-joined": return isOwn ? tell(`${town} joins you.`) : null;
    case "town-left": return isOwn ? tell(`${town} no longer stands with you.`, true) : null;
    case "clock-start": return tell(`${who} ${has} enough towns. The clock runs: ${minutes} minutes.`, !isOwn);
    case "clock-half": return tell(`Half of the time is over: ${who} ${has} the towns for ${minutes} more minutes to win.`, !isOwn);
    case "clock-five-minutes": return tell(`${who} ${side === playerId ? "win" : "wins"} by the towns in 5 minutes.`, !isOwn);
    case "clock-last-minute": return tell(`${who} ${side === playerId ? "win" : "wins"} by the towns in one minute!`, !isOwn);
    case "sample": return isOwn ? tell(news.what === "sick" ? "Sample from a sick soldier taken." : `Sample ${news.count} of ${all.cure.fields} from a crystal field taken.`) : null;
    case "cure-step": return tell([
        null,
        `${who} ${has} all samples for the cure. Next is the laboratory.`,
        `${who} finished the work in the laboratory. Next are the trials in the towns.`,
        `${who} found the cure! Now the medicine goes to the towns.`,
        `${who} brought the cure to the towns.`
    ][news.step], !isOwn);
    case "trial-start": return tell(`A trial of the cure begins in ${town}.`, !isOwn);
    case "trial-done": return isOwn ? tell(`The trial in ${town} is done.`) : null;
    case "trial-attacked": return isOwn || news.by === playerId ? tell(`The trial in ${town} was attacked and starts again. Every town trusts ${news.by === playerId ? "you" : nameOfSide(news.by)} less.`, isOwn) : null;
    case "notes-stolen": return isOwn || news.from === playerId ? tell(isOwn ? "Your saboteur copied the notes on the cure." : `${who} stole your notes on the cure.`, !isOwn) : null;
    default: return null;
    }
}

export class WinWaysBoard {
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
        this.list = el("div", { class: "points-board__list win-ways__list", hidden: true });
        this.root = el("section", { id: "win-ways-board", class: "ui points-board win-ways", "aria-label": "Ways to win", onmousedown: stop, onpointerdown: stop }, this.bar, this.list);
        doc.body.appendChild(this.root);
    }

    render(model) {
        const key = JSON.stringify(model);
        if (!model || key === this.lastKey) return;
        this.lastKey = key;
        this.model = model;
        this.draw();
    }

    draw() {
        const { model } = this;
        if (!model) return;
        this.bar.setAttribute("aria-expanded", String(this.isOpen));
        this.bar.title = this.isOpen ? "Hide the list" : "Show how to win, and how to stop the others";
        const sideOf = (row, value, clock = null) => el(
            "span",
            { class: `points-board__side${row.isOwn ? " is-own" : ""}` },
            ...swatches(row),
            el("span", { class: "points-board__name" }, nameOf(row)),
            el("b", {}, value),
            clock ? el("span", { class: `points-board__clock${row.towns.isLate ? " is-late" : ""}` }, clock) : null
        );
        this.bar.replaceChildren(...[
            model.towns ? el("span", { class: "win-ways__way" }, "Towns", ...model.rows.map((row) => sideOf(row, `${row.towns.held}/${model.towns.needed}`, row.towns.clock))) : null,
            model.cure ? el("span", { class: "win-ways__way" }, "Cure", ...model.rows.map((row) => sideOf(row, `${row.cure.step}/4`))) : null
        ].filter(Boolean));
        this.list.hidden = !this.isOpen;
        if (!this.isOpen) return;
        const own = model.rows.find(({ isOwn }) => isOwn);
        this.list.replaceChildren(...[
            model.towns ? el("h3", {}, "Win the towns") : null,
            model.towns ? el("p", {}, model.towns.note) : null,
            model.towns ? el("p", {}, model.towns.own.length > 0 ? `With you: ${model.towns.own.join(", ")}.` : "No town stands with you yet.") : null,
            model.towns ? el("p", {}, `To stop somebody: ${model.towns.stop}`) : null,
            model.cure ? el("h3", {}, "Find the cure") : null,
            model.cure && own ? el("p", {}, `Next: ${own.cure.next}`) : null,
            model.cure?.trials.length > 0 ? el("p", {}, `Trials now: ${model.cure.trials.map(({ town, by }) => `${town} (${by})`).join(", ")}.`) : null,
            model.cure ? el("p", {}, `To stop somebody: ${model.cure.stop}`) : null
        ].filter(Boolean));
    }

    destroy() {
        this.root.remove();
    }
}

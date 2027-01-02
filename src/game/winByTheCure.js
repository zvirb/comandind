/**
 * Win by the cure: a remedy for crystal sickness (GM34, GM47). docs/gameplay/ways-to-win.md has the rules.
 *
 * Four steps: samples from three crystal fields and from a sick soldier; work in the laboratory; trials in three towns
 * that agree, each with a doctor and a guard; medicine by goods truck to two thirds of the towns. Every side keeps what
 * it did itself, and a group of partners counts all of it together, so a new ally brings its part along and a lost one
 * takes it away. `match.winWays.cure` is plain data and is saved with the match. Pure logic, no PIXI or DOM:
 * WinWaysSystem.js looks at the world and calls these functions.
 */
import { spendAcrossBases } from "./baseStocks.js";
import { cureTownsNeededOf } from "./winScaling.js";

export const CURE_WAY = "cure";

/** The steps in the order they are done. */
export const CURE_STEPS = Object.freeze(["samples", "laboratory", "trials", "medicine"]);

export const DEFAULT_CURE_RULES = Object.freeze({
    fields: 3, fieldTiles: 16, sampleSeconds: 10, reachTiles: 2.5,
    labMinutes: 15, labParts: 10, labCosts: Object.freeze({ crystal: 120, copper: 80 }),
    trialTowns: 3, trialMinutes: 5, agreeTrust: 50, attackTrust: 25, healTimes: 2
});

const newWork = () => ({
    samples: [], // { x, y } in tiles, one for each crystal field
    isSickSeen: false,
    labMs: 0,
    labPaid: 0, // parts of the laboratory's bill
    trials: {}, // town id -> milliseconds
    delivered: [], // town ids
    notes: 0, // steps taken over from stolen notes
    hasStolen: false
});

export function createCureWin(sides) {
    return {
        work: Object.fromEntries(sides.map((side) => [side, newWork()])),
        taking: {}, // entity id -> { what, ms }: who takes a sample or copies notes just now
        running: [], // { townId, side }: the trials that run in this moment, seen by everybody
        attacked: {}, // "townId|side" -> when it last cost that side trust
        steps: {} // side -> steps its group has finished, as last told
    };
}

const sum = (works, of) => works.reduce((total, work) => total + of(work), 0);
const isFar = (a, b, tiles) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 >= tiles ** 2;

/** What partners have done together. `step` is how many of the four steps are finished. */
export function cureProgress(cure, group, townsOnMap, rules = DEFAULT_CURE_RULES) {
    const works = group.map((side) => cure.work[side]).filter(Boolean);
    const samples = [];
    for (const place of works.flatMap((work) => work.samples)) {
        if (samples.every((other) => isFar(place, other, rules.fieldTiles))) samples.push(place);
    }
    const isSickSeen = works.some((work) => work.isSickSeen);
    const labShare = Math.min(1, sum(works, (work) => work.labMs) / (rules.labMinutes * 60_000));
    const trials = {};
    for (const work of works) {
        for (const [townId, ms] of Object.entries(work.trials)) trials[townId] = Math.max(trials[townId] ?? 0, ms);
    }
    const trialMs = rules.trialMinutes * 60_000;
    const trialsDone = Object.values(trials).filter((ms) => ms >= trialMs).length;
    const delivered = [...new Set(works.flatMap((work) => work.delivered))].sort();
    const needed = cureTownsNeededOf(townsOnMap);
    const notes = Math.max(0, ...works.map((work) => work.notes));
    const isDone = [
        samples.length >= rules.fields && isSickSeen,
        labShare >= 1,
        trialsDone >= rules.trialTowns,
        delivered.length >= needed
    ];
    let step = 0;
    while (step < 4 && (isDone[step] || (notes > step && step < 3))) step++;
    return { step, samples, isSickSeen, labShare, trials, trialsDone, delivered, needed };
}

/** Whether a sample taken at this place, in tiles, is from a field the group has none of yet. */
export function isNewField(progress, place, rules = DEFAULT_CURE_RULES) {
    return progress.samples.length < rules.fields && progress.samples.every((other) => isFar(place, other, rules.fieldTiles));
}

/**
 * Work in one side's laboratory. The bill is paid in parts, so a side without crystal or copper stops where it is.
 * @returns {boolean} whether it worked
 */
export function workInLab(match, side, dtMs, rules = DEFAULT_CURE_RULES) {
    const work = match.winWays.cure.work[side];
    const partMs = rules.labMinutes * 60_000 / rules.labParts;
    if (work.labPaid < rules.labParts && work.labMs >= work.labPaid * partMs) {
        const costs = Object.fromEntries(Object.entries(rules.labCosts).map(([id, amount]) => [id, amount / rules.labParts]));
        if (!spendAcrossBases(match, side, costs).ok) return false;
        work.labPaid++;
    }
    work.labMs += dtMs;
    return true;
}

/** Go on with a trial. Returns whether it is done now and wasn't before. */
export function runTrial(cure, side, townId, dtMs, rules = DEFAULT_CURE_RULES) {
    const { trials } = cure.work[side];
    const before = trials[townId] ?? 0;
    const trialMs = rules.trialMinutes * 60_000;
    trials[townId] = Math.min(trialMs, before + dtMs);
    return before < trialMs && trials[townId] >= trialMs;
}

/** Somebody attacked a trial: it starts again, and every town trusts the attacker less, at most once a minute. */
export function attackTrial(match, group, townId, attacker, nowMs, rules = DEFAULT_CURE_RULES) {
    const { cure } = match.winWays;
    const trialMs = rules.trialMinutes * 60_000;
    for (const side of group) {
        if (cure.work[side]?.trials[townId] < trialMs) cure.work[side].trials[townId] = 0;
    }
    const key = `${townId}|${attacker}`;
    if (cure.attacked[key] !== undefined && nowMs - cure.attacked[key] < 60_000) return false;
    cure.attacked[key] = nowMs;
    for (const town of match.neutralTowns) {
        town.trust ??= {};
        town.trust[attacker] = Math.max(-100, (Number(town.trust[attacker]) || 0) - rules.attackTrust);
    }
    return true;
}

/** Stolen notes save the thief's side one step, once in a match, and only when the other side is further. */
export function stealNotes(cure, thief, thiefStep, victimStep) {
    const work = cure.work[thief];
    if (!work || work.hasStolen || victimStep <= thiefStep || thiefStep > 2) return false;
    work.hasStolen = true;
    work.notes = thiefStep + 1;
    return true;
}

/** How many times faster the sick soldiers of a side recover: twice, from the third step on. */
export function cureHealTimes(match, side, rules = DEFAULT_CURE_RULES) {
    return (match?.winWays?.cure?.steps[side] ?? 0) >= 3 ? rules.healTimes : 1;
}

/** Whether this side has medicine and the town has none of it yet. */
export function needsMedicine(match, side, townId) {
    const cure = match?.winWays?.cure;
    return Boolean(cure) && cure.steps[side] >= 3 && !cure.work[side]?.delivered.includes(townId);
}

export function deliverMedicine(match, side, townId) {
    if (!needsMedicine(match, side, townId)) return false;
    match.winWays.cure.work[side].delivered.push(townId);
    return true;
}

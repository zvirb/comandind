/**
 * A match with a set end (GM35): most points when the clock stops. The rules are told in docs/gameplay/set-end.md.
 *
 * Five things everybody can see give points. In each the best side gets all the points of that part, and the others
 * their share of it, so no part is worth more than it says in rules.json. In the last ten minutes the points are
 * counted once a minute, and the average of those counts decides, so nothing can be won in the last second.
 * `match.setEnd` is plain data and is saved with the match.
 */
import { getAlliedSides } from "./alliances.js";
import { resolveSideId } from "./players.js";

const MINUTE = 60_000;

/** Minutes a match can be set to last. 0 is no end. */
export const SET_END_MINUTES = Object.freeze([0, 30, 60, 90, 120]);

export const SET_END_REASON = "set-end";

/** The parts of the list, in the order they are shown. */
export const POINT_PARTS = Object.freeze([
    Object.freeze({ id: "land", label: "Land", hint: "Bases and land: ground with your buildings on it, and more for each headquarters" }),
    Object.freeze({ id: "goods", label: "Goods", hint: "All that trucks, pipes and farms brought to your bases" }),
    Object.freeze({ id: "losses", label: "Enemy losses", hint: "What the units and buildings you destroyed had cost" }),
    Object.freeze({ id: "towns", label: "Towns", hint: "Towns that trust you, and no rival as much" }),
    Object.freeze({ id: "promises", label: "Promises", hint: "Requests of towns that you accepted and met" })
]);

export const DEFAULT_SET_END_RULES = Object.freeze({
    normalMinutes: 120,
    countMinutes: 10,
    leadSeconds: 60,
    allyMinutes: 10,
    townTrust: 50,
    landBlockTiles: 8,
    headquartersLand: 4,
    points: Object.freeze({ land: 33, goods: 15, losses: 20, towns: 20, promises: 12 }),
    fullPointsFrom: Object.freeze({ land: 10, goods: 1000, losses: 2000, towns: 1, promises: 1 })
});

export function normalizeSetEndMinutes(minutes) {
    const value = Number(minutes);
    return SET_END_MINUTES.includes(value) ? value : 0;
}

/** What `match.setEnd` holds at the start, or null for a match without an end. */
export function createSetEnd(minutes, rules = DEFAULT_SET_END_RULES) {
    const length = normalizeSetEndMinutes(minutes);
    if (length === 0) return null;
    return {
        minutes: length,
        endsAtMs: length * MINUTE,
        tierTime: Math.min(1, length / rules.normalMinutes),
        goods: {},
        losses: {},
        counted: [], // ids of the dead that are in `losses` already and still lie in the world
        alliedSince: {}, // "a|b" -> since when two sides are allies
        table: [], // the points as they stand, the best first
        counts: [], // the points of each side at every full minute of the last ten
        told: [], // what was announced
        overtime: false, // the clock stopped on a tie
        lead: null, // after the end: who is ahead by itself, and since when
        winners: null
    };
}

/** How much of its usual time the research of a tier takes in this match. */
export function tierTimeOf(match) {
    return match?.setEnd?.tierTime ?? 1;
}

function add(counter, match, side, amount) {
    if (!side || !(amount > 0)) return;
    const id = resolveSideId(match, side);
    counter[id] = (counter[id] ?? 0) + amount;
}

/** Goods came in from a mine, a rig, a farm or a herd. What only moves from one base to another doesn't count. */
export function recordGoodsIn(match, side, amount) {
    if (match?.setEnd) add(match.setEnd.goods, match, side, amount);
}

/** Something worth `value` was destroyed by `side`. */
export function recordEnemyLoss(match, side, value) {
    if (match?.setEnd) add(match.setEnd.losses, match, side, value);
}

/** Keep in mind since when sides are allies. Teams from the setup have been allies from the start. */
export function noteAlliances(match, sides, nowMs, holder = match.setEnd) {
    const since = holder.alliedSince;
    const before = { ...since };
    const from = holder.told.length === 0 ? 0 : nowMs;
    for (const key of Object.keys(since)) delete since[key];
    for (const side of sides) {
        for (const ally of getAlliedSides(match, side)) {
            if (side < ally && sides.includes(ally)) since[`${side}|${ally}`] = before[`${side}|${ally}`] ?? from;
        }
    }
}

/** The sides that win and lose together: teams of the setup, and alliances that are old enough. */
export function groupsOf(match, sides, nowMs, rules = DEFAULT_SET_END_RULES, holder = match.setEnd) {
    const groupOf = new Map(sides.map((side) => [side, [side]]));
    for (const [pair, since] of Object.entries(holder.alliedSince)) {
        const [a, b] = pair.split("|");
        const first = groupOf.get(a);
        const second = groupOf.get(b);
        if (!first || !second || first === second) continue;
        if (since > 0 && nowMs - since < rules.allyMinutes * MINUTE) continue;
        const both = [...first, ...second].sort();
        for (const side of both) groupOf.set(side, both);
    }
    return [...new Set(groupOf.values())];
}

/** Towns that trust each group, and the promises it kept. A town counts for the group it trusts most, if for one. */
function townCounts(match, groups, rules) {
    const towns = groups.map(() => 0);
    const promises = groups.map(() => 0);
    for (const town of match.neutralTowns ?? []) {
        const trust = groups.map((sides) => Math.max(0, ...sides.map((side) => Number(town.trust?.[side]) || 0)));
        const best = Math.max(0, ...trust);
        if (!town.lost && best >= rules.townTrust && trust.filter((value) => value === best).length === 1) towns[trust.indexOf(best)]++;
        for (const request of town.requestState?.requests ?? []) {
            const group = request.status === "kept" ? groups.findIndex((sides) => sides.includes(request.side)) : -1;
            if (group >= 0) promises[group]++;
        }
    }
    return { towns, promises };
}

/**
 * The list of points, the best first. `land` is the ground each side holds.
 * @returns {{sides: string[], amounts: object, points: object, total: number}[]} `total` is the sum of `points`
 */
export function pointsTable(match, sides, land, nowMs, rules = DEFAULT_SET_END_RULES) {
    const groups = groupsOf(match, sides, nowMs, rules);
    const { goods, losses } = match.setEnd;
    const sum = (counter) => groups.map((group) => group.reduce((total, side) => total + (counter[side] ?? 0), 0));
    const amounts = { land: sum(land), goods: sum(goods), losses: sum(losses), ...townCounts(match, groups, rules) };
    const rows = groups.map((group, index) => {
        const row = { sides: group, amounts: {}, points: {}, total: 0 };
        for (const { id } of POINT_PARTS) {
            const most = Math.max(rules.fullPointsFrom[id], ...amounts[id]);
            row.amounts[id] = Math.round(amounts[id][index]);
            row.points[id] = Math.round(rules.points[id] * amounts[id][index] / most);
            row.total += row.points[id];
        }
        return row;
    });
    return rows.sort((a, b) => b.total - a.total || (a.sides[0] < b.sides[0] ? -1 : 1));
}

/** The average of the counts of the last minutes, for each side of `table`; before the first count the points now. */
export function standingsOf(setEnd) {
    return setEnd.table.map((row) => {
        const counts = setEnd.counts.map((count) => Math.max(...row.sides.map((side) => count[side] ?? 0)));
        const average = counts.reduce((sum, points) => sum + points, 0) / counts.length;
        return { ...row, score: counts.length > 0 && !setEnd.overtime ? Math.round(average * 10) / 10 : row.total };
    }).sort((a, b) => b.score - a.score || (a.sides[0] < b.sides[0] ? -1 : 1));
}

/** All groups at the end, the winners first. */
export function finalOrderOf(setEnd) {
    const isWinner = ({ sides }) => Boolean(setEnd.winners?.includes(sides[0]));
    return standingsOf(setEnd).sort((a, b) => isWinner(b) - isWinner(a));
}

/** What is to be told to all sides at a time, so that the end surprises nobody. */
const NEWS = Object.freeze([
    { id: "half", at: ({ endsAtMs }) => endsAtMs / 2 },
    { id: "counting", at: ({ endsAtMs }, rules) => endsAtMs - rules.countMinutes * MINUTE },
    { id: "five-minutes", at: ({ endsAtMs }) => endsAtMs - 5 * MINUTE },
    { id: "last-minute", at: ({ endsAtMs }) => endsAtMs - MINUTE }
]);

/**
 * Look at the clock. Call it with a fresh table about once a second.
 * @returns {string[]} what happened and is to be told: `start`, `half`, `counting`, `five-minutes`, `last-minute`,
 *   `overtime` or `over`
 */
export function stepSetEnd(match, table, nowMs, rules = DEFAULT_SET_END_RULES) {
    const end = match.setEnd;
    if (end.winners) return [];
    end.table = table;
    const news = [];
    if (!end.told.includes("start")) news.push("start");
    for (const { id, at } of NEWS) {
        if (nowMs >= at(end, rules) && !end.told.includes(id)) news.push(id);
    }
    const due = Math.min(rules.countMinutes, Math.floor((nowMs - end.endsAtMs) / MINUTE) + rules.countMinutes);
    while (end.counts.length < due) {
        end.counts.push(Object.fromEntries(table.flatMap(({ sides, total }) => sides.map((side) => [side, total]))));
    }
    if (nowMs >= end.endsAtMs && table.length > 0) {
        const [first, second] = standingsOf(end);
        const leader = !second || first.score > second.score ? first.sides : null;
        if (!end.overtime && !leader) {
            end.overtime = true;
            news.push("overtime");
        } else if (!end.overtime) {
            end.winners = leader;
        } else if (!leader) {
            end.lead = null;
        } else if (end.lead?.sides.join() !== leader.join()) {
            end.lead = { sides: leader, sinceMs: nowMs };
        } else if (nowMs - end.lead.sinceMs >= rules.leadSeconds * 1000) {
            end.winners = leader;
        }
        if (end.winners) news.push("over");
    }
    end.told.push(...news);
    return news;
}

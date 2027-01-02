/**
 * Win the towns (GM06, GM47): keep enough towns fed and lit for 20 minutes. docs/gameplay/ways-to-win.md has the rules.
 *
 * A town joins the side it trusts most, once that trust passes a mark, and leaves it again when the trust has sunk.
 * It counts only while it has food and light. Losing the majority runs the clock back as fast as it ran forward.
 * `match.winWays.towns` is plain data and is saved with the match. Pure logic, no PIXI or DOM.
 */
import { WinClockManager, EXTRA_WIN_CONDITIONS } from "./winClocks.js";

export const TOWNS_WAY = "towns";

export const DEFAULT_TOWN_RULES = Object.freeze({ holdMinutes: 20, lead: 2, joinTrust: 60, leaveTrust: 40 });

const clockOf = (rules) => ({ ...EXTRA_WIN_CONDITIONS.find(({ id }) => id === TOWNS_WAY), durationMs: rules.holdMinutes * 60_000 });

export function createTownWin() {
    return { belongs: {}, clocks: [], counts: {} };
}

export const isSupplied = (town) => !town.lost && town.food > 0 && town.lit !== false;

/** Which side each town belongs to now. Returns who joined and who left. */
export function updateBelonging(match, rules = DEFAULT_TOWN_RULES) {
    const { belongs } = match.winWays.towns;
    const news = [];
    for (const town of match.neutralTowns) {
        const trust = (side) => Number(town.trust?.[side]) || 0;
        const before = belongs[town.id] ?? null;
        let holder = before && !town.lost && trust(before) >= rules.leaveTrust ? before : null;
        if (isSupplied(town)) {
            for (const side of match.winWays.sides) {
                if (trust(side) >= rules.joinTrust && (holder === null || trust(side) > trust(holder))) holder = side;
            }
        }
        if (holder === before) continue;
        if (holder) belongs[town.id] = holder;
        else delete belongs[town.id];
        if (before) news.push({ kind: "town-left", townId: town.id, side: before });
        if (holder) news.push({ kind: "town-joined", townId: town.id, side: holder });
    }
    return news;
}

/**
 * One look at the towns and the clocks.
 * @param {string[][]} groups - the sides that win together
 * @returns {object[]} what happened and is to be told. `match.winWays.towns.wonBy` is set once a clock is full.
 */
export function stepTownWin(match, groups, needed, nowMs, dtMs, rules = DEFAULT_TOWN_RULES) {
    const state = match.winWays.towns;
    const news = updateBelonging(match, rules);
    const counts = groups.map((group) => match.neutralTowns
        .filter((town) => isSupplied(town) && group.includes(state.belongs[town.id])).length);
    state.counts = Object.fromEntries(groups.flatMap((group, i) => group.map((side) => [side, counts[i]])));
    const holds = {};
    groups.forEach((group, i) => {
        const next = Math.max(0, ...counts.filter((_, other) => other !== i));
        // A group goes on with the clock that one of its members had before they were allies
        const clock = state.clocks.filter(({ holderKey }) => group.includes(holderKey)).sort((a, b) => b.elapsedMs - a.elapsedMs)[0];
        holds[clock?.holderKey ?? group[0]] = counts[i] >= needed && counts[i] - next >= rules.lead;
    });
    const manager = WinClockManager.fromJSON(state, [clockOf(rules)]);
    const { won, warnings } = manager.step(nowMs, dtMs, { [TOWNS_WAY]: holds });
    state.clocks = manager.toJSON().clocks;
    for (const { kind, holderKey, remainingMs } of warnings) news.push({ kind: `clock-${kind}`, side: holderKey, remainingMs });
    if (won) state.wonBy = groups.find((group) => group.includes(won.holderKey));
    return news;
}

/** The running clocks, the fullest first, for the board. */
export function townClocks(match, rules = DEFAULT_TOWN_RULES) {
    return WinClockManager.fromJSON(match.winWays.towns, [clockOf(rules)]).getVisibleClocks();
}

/**
 * The ways to win besides destruction that were ticked for a match (GM47): the towns and the cure. `match.winWays` is
 * plain data and is saved with the match; without one it is null. ecs/WinWaysSystem.js steps them.
 */
import { CURE_WAY, DEFAULT_CURE_RULES, createCureWin, cureProgress } from "./winByTheCure.js";
import { PLAYABLE_WIN_WAYS } from "./winClocks.js";
import { countEffectiveSides, getWinTargetsForMatch, townsNeededOf } from "./winScaling.js";
import { DEFAULT_TOWN_RULES, TOWNS_WAY, createTownWin } from "./winTheTowns.js";

export const DEFAULT_WIN_WAYS_RULES = Object.freeze({ towns: DEFAULT_TOWN_RULES, cure: DEFAULT_CURE_RULES });

/** @param {{ways: string[], players: object[], rules?: object}} options - `rules` is the whole of rules.json */
export function createWinWays({ ways, players, rules = null }) {
    const ticked = PLAYABLE_WIN_WAYS.filter((id) => ways?.includes(id));
    if (ticked.length === 0 || !players) return null;
    const sides = players.map(({ id }) => id);
    return {
        sides,
        startSides: Math.max(2, countEffectiveSides(players)), // the numbers don't drop when somebody is beaten
        targets: getWinTargetsForMatch({ sideCount: Math.max(2, countEffectiveSides(players)), rules }),
        alliedSince: {}, // as in setEnd.js
        told: [],
        groups: sides.map((side) => [side]),
        towns: ticked.includes(TOWNS_WAY) ? createTownWin() : null,
        cure: ticked.includes(CURE_WAY) ? createCureWin(sides) : null,
        reason: null, // after the end: by which way
        winners: null
    };
}

/** How many towns win this match: fewer than in the table when the land had no room for all of them. */
export function townsNeeded(match) {
    return townsNeededOf(match.winWays.targets, match.neutralTowns.length);
}

/** All groups at the end, the winners first and then by how far they came. */
export function winWaysOrder(match, rules = DEFAULT_WIN_WAYS_RULES) {
    const { groups, winners, reason, towns, cure } = match.winWays;
    const score = (group) => {
        if (group.some((side) => winners?.includes(side))) return Infinity;
        return reason === CURE_WAY ? cureProgress(cure, group, match.neutralTowns.length, rules.cure).step : towns?.counts[group[0]] ?? 0;
    };
    return [...groups].sort((a, b) => (score(a) === score(b) ? 0 : score(b) - score(a)));
}

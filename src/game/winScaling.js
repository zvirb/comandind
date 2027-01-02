/**
 * Win scaling table for 2 to 8 sides (GM27):
 * One shared lookup supplies town/prize/far-shore targets for every win mode,
 * counting alliances as a single side, checking handmade map eligibility, and
 * tracking faction-specific "own wins" independently per player side (so two
 * sides playing the same faction never collide).
 *
 * Pure logic: no DOM or PixiJS imports.
 */

export const DEFAULT_WIN_SCALING = Object.freeze([
    Object.freeze({ maxSides: 2, farShoresNeeded: 1, townsOnMap: 5, townsNeeded: 3, prizesOnMap: 5, prizesNeeded: 3 }),
    Object.freeze({ maxSides: 4, farShoresNeeded: 2, townsOnMap: 7, townsNeeded: 4, prizesOnMap: 5, prizesNeeded: 2 }),
    Object.freeze({ maxSides: 6, farShoresNeeded: 3, townsOnMap: 9, townsNeeded: 4, prizesOnMap: 7, prizesNeeded: 2 }),
    Object.freeze({ maxSides: 8, farShoresNeeded: 3, townsOnMap: 11, townsNeeded: 5, prizesOnMap: 9, prizesNeeded: 2 })
]);

/** Fewer towns than this on a map, and no match can be won by towns or by the cure. */
export const MIN_TOWNS_TO_WIN = 3;

/** The towns a side needs when the land had room for `townsOnMap` of them: the same share as in the table. */
export function townsNeededOf(targets, townsOnMap = targets.townsOnMap) {
    if (townsOnMap >= targets.townsOnMap) return targets.townsNeeded;
    return Math.max(2, Math.ceil(targets.townsNeeded * townsOnMap / targets.townsOnMap));
}

/** The towns that have to get the medicine: two thirds of those on the map. */
export function cureTownsNeededOf(townsOnMap) {
    return Math.ceil(townsOnMap * 2 / 3);
}

function allianceKeyForPlayer(player, fallbackKey) {
    if (player?.team && player.team !== "none") return `team:${String(player.team)}`;
    return `ffa:${player?.id ?? fallbackKey}`;
}

/** Count distinct effective sides (each alliance counts as one side; each FFA slot counts as one). */
export function countEffectiveSides(players) {
    if (!Array.isArray(players) || players.length === 0) return 2;
    const keys = new Set();
    players.forEach((p, i) => {
        if (!p || p.type === "open") return;
        keys.add(allianceKeyForPlayer(p, i));
    });
    return Math.max(1, keys.size);
}

/** Return scaled win-condition counts for the match from `rules.winScaling`. */
export function getWinTargetsForMatch({ players = null, sideCount = null, rules = null } = {}) {
    const table = Array.isArray(rules?.winScaling) && rules.winScaling.length > 0
        ? rules.winScaling
        : DEFAULT_WIN_SCALING;
    const effectiveSides = Number.isInteger(sideCount) && sideCount > 0
        ? sideCount
        : countEffectiveSides(players);
    const row = table.find((entry) => effectiveSides <= entry.maxSides) ?? table[table.length - 1];
    return {
        effectiveSides,
        farShoresNeeded: row.farShoresNeeded,
        townsOnMap: row.townsOnMap,
        townsNeeded: row.townsNeeded,
        prizesOnMap: row.prizesOnMap,
        prizesNeeded: row.prizesNeeded
    };
}

/** Sum numeric holdings across members of each alliance/team (`team:<n>` or `ffa:<side>`). */
export function sumAllianceHoldings(players, holdingsBySide = {}) {
    const totals = {};
    if (!Array.isArray(players)) return totals;
    players.forEach((p, i) => {
        if (!p || p.type === "open") return;
        const key = allianceKeyForPlayer(p, i);
        const value = Math.max(0, Number(holdingsBySide?.[p.id]) || 0);
        totals[key] = (totals[key] || 0) + value;
    });
    return totals;
}

/**
 * Verify whether a ticked win condition can be enabled on a handmade map.
 * Random/generated maps place the scaled counts automatically and are always eligible.
 */
export function canTickWinOnMap({ conditionId, mapMeta = null, targets = null } = {}) {
    if (!mapMeta || mapMeta.kind !== "handmade") {
        return { allowed: true, reason: "" };
    }
    const t = targets || getWinTargetsForMatch();
    if (conditionId === "towns" || conditionId === "cure") {
        const have = Number(mapMeta.townCount) || 0;
        if (have < MIN_TOWNS_TO_WIN) {
            return { allowed: false, reason: have === 0 ? "This map has no towns." : `This map has only ${have} ${have === 1 ? "town" : "towns"}. It takes ${MIN_TOWNS_TO_WIN}.` };
        }
    }
    if (conditionId === "control-points") {
        const have = Number(mapMeta.townCount) || 0;
        if (have < t.townsNeeded) {
            return {
                allowed: false,
                reason: `Map only has ${have} towns; needs at least ${t.townsNeeded} for ${t.effectiveSides} sides.`
            };
        }
    }
    if (conditionId === "prizes" || conditionId === "monument") {
        const have = Number(mapMeta.prizeCount) || 0;
        if (have < t.prizesNeeded) {
            return {
                allowed: false,
                reason: `Map only has ${have} prizes; needs at least ${t.prizesNeeded} for ${t.effectiveSides} sides.`
            };
        }
    }
    return { allowed: true, reason: "" };
}

/**
 * Independent tracker for faction-specific "own wins" (GM08–GM10) keyed by
 * `sideId` rather than faction id so two players using the same faction each
 * keep their own progress and the first to finish wins.
 */
export function createOwnWinTracker() {
    const progressBySide = new Map();
    return {
        setProgress(sideId, conditionId, value, goal = 1) {
            if (!progressBySide.has(sideId)) progressBySide.set(sideId, new Map());
            progressBySide.get(sideId).set(conditionId, { value: Number(value) || 0, goal: Math.max(1, Number(goal) || 1) });
        },
        getProgress(sideId, conditionId) {
            return progressBySide.get(sideId)?.get(conditionId) ?? { value: 0, goal: 1 };
        },
        findWinner(conditionId) {
            const winners = [];
            for (const [sideId, map] of progressBySide.entries()) {
                const entry = map.get(conditionId);
                if (entry && entry.value >= entry.goal) winners.push(sideId);
            }
            winners.sort();
            return winners[0] ?? null;
        }
    };
}

/**
 * The four levels of a mine (EC46): what each needs, costs and gives. The numbers are in `rules.mining.levels`.
 *
 * A patch remembers how deep it was dug (`level` of its pocket), whoever holds it. A mine has its own level: on a patch
 * that was dug before, it gets the works there going again for half the price and time, one level after the other.
 */

import { getPocketYieldPerMinute } from "../../map/stripMines.js";

/** @returns {object[]} the levels, the first one at index 0 */
export const mineLevels = (rules) => (rules?.levels?.length ? rules.levels : [{ output: 1 }]);

export const patchOf = (site, mine) => site?.seamPockets?.find(({ id }) => id === mine.pocketId) ?? null;

/** How deep a patch was dug, 1 to 4. */
export const depthOfPatch = (patch) => patch?.level ?? 1;

/**
 * The next level of a mine, or null if it is at the last one.
 * @returns {{level: number, tier: number, name: string, costs: object, seconds: number, again: boolean}|null}
 */
export function nextMineLevel(mine, site, rules) {
    const level = mine.level + 1;
    const def = mineLevels(rules)[level - 1];
    if (!def || mine.unitType !== "mobile-mine" || !mine.unpacked || site?.finite) return null;
    const again = depthOfPatch(patchOf(site, mine)) >= level;
    const share = again ? rules.reopenShare ?? 0.5 : 1;
    return {
        level,
        tier: def.tier ?? level,
        name: mine.resourceType === "concrete" && def.stoneName ? def.stoneName : def.name,
        costs: Object.fromEntries(Object.entries(def.costs ?? {}).map(([type, amount]) => [type, Math.ceil(amount * share)])),
        seconds: (def.seconds ?? 0) * share,
        again
    };
}

/** How many times the first level's output a mine gives. Without room for a ring, a level adds only a part of its gain. */
export function mineOutput(mine, site, rules) {
    const levels = mineLevels(rules);
    const cramped = patchOf(site, mine)?.cramped ?? [];
    let output = levels[0].output ?? 1;
    for (let level = 2; level <= Math.min(mine.level, levels.length); level++) {
        const gain = levels[level - 1].output - levels[level - 2].output;
        output += cramped.includes(level) ? gain * (rules.crampedGain ?? 0.75) : gain;
    }
    return mine.deeperMs > 0 ? output * (rules.widenSpeed ?? 0.5) : output;
}

/** What a mine gives a minute: its patch's richness times what its works manage. */
export const mineYield = (mine, site, rules) => Math.round(getPocketYieldPerMinute(site, mine.pocketId, rules) * mineOutput(mine, site, rules));

/** Where trucks load: from the third level at the rim, since a belt brings the ore up. */
export function loadingTileOf(mine, patch, rules) {
    return mine.level >= (rules?.beltLevel ?? 3) ? patch?.rim ?? null : null;
}

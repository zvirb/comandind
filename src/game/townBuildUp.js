/**
 * Towns that stand whole on a finished map (TW51).
 *
 * `townGround.js` tries places out and lays towns on their ground. Nothing is
 * left out in silence: what a layout lists is what gets built.
 *
 * Pure deterministic ESM: no PIXI, DOM, JSON imports or Math.random.
 */

import { TOWN_PLANS, layoutTown } from "../mapgen/townLayout.js";
import { placeNeutralTowns } from "./neutralTowns.js";
import { fellTownTrees, layOutOnGround, townGroundTest } from "./townGround.js";

/**
 * Choose the places of a match's towns and lay each of them out on its ground.
 *
 * With `towns` (a mission's own) the places are given and stay: such a town
 * keeps its plan and only looks for other plots.
 *
 * Returns `{ towns, layouts, changed }`; `changed` lists tiles whose ground was
 * cleared or levelled, for the renderer.
 */
export function settleTowns({
    tileMap,
    towns: given = null,
    coastalTownIds = [],
    startPositions = [],
    climate = "temperate",
    seed = 1,
    width = tileMap?.width,
    height = tileMap?.height,
    check = undefined
}) {
    const common = { climate, seed, startPositions, width, height, check };
    const towns = given ?? placeNeutralTowns({ width, height, startPositions, seed, climate, tileMap, carries: tileMap && townGroundTest(tileMap, common) });
    // Without a map, as in some tests, there is no ground to ask: every town gets its plan
    if (!tileMap) return { towns, layouts: towns.map((town) => layoutTown({ town, climate, seed, coastal: coastalTownIds.includes(town.id), width, height })), changed: [] };
    const changed = [];
    const layouts = towns.map((town) => {
        const { layout, levelled } = layOutOnGround(tileMap, town, {
            ...common,
            coastal: coastalTownIds.includes(town.id),
            ...(given ? { sizes: TOWN_PLANS.slice(0, 1), whole: false } : {})
        });
        changed.push(...levelled.map(({ x, y }) => ({ x, y })), ...fellTownTrees(tileMap, layout));
        return layout;
    });
    return { towns, layouts, changed };
}

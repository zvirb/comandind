/**
 * Towns that stand whole on a finished map (TW51).
 *
 * A place for a town is tried out before it is taken: small bumps in the
 * ground are levelled, each building looks for a plot, and `checkTown` reads
 * the result. A place that does not carry a whole town is turned down and the
 * next best one is tried. After three such tries for each town the map has to
 * do with less: a village, and where even that has no room a hamlet.
 *
 * Nothing is left out in silence: what the layout lists is what gets built.
 *
 * Pure deterministic ESM: no PIXI, DOM, JSON imports or Math.random.
 */

import { TERRAIN, TILE_FLAGS } from "../map/TileMap.js";
import { layoutForCheck, layoutTown, TOWN_PLANS } from "../mapgen/townLayout.js";
import { placeNeutralTowns, townCountForPlayers } from "./neutralTowns.js";
import { evaluateTownPlot, keepsBuildingsConnectedToSquare } from "./townPlotRules.js";

export const TOWN_TRIES = 3;
/** Town buildings keep this far from a player's start (tiles). */
export const TOWN_START_CLEAR = 8;
/** A bump or hollow up to this many tiles is levelled; anything larger is a hill and stays. */
export const LEVEL_MAX_TILES = 24;
/** The ground a town clears for itself, counted from its middle. */
const TOWN_REACH = 13;
/** A place this near to one that was turned down is the same place. */
const SAME_PLACE = 5;
/** Stands in for buildings that are only being tried out. No entity has a negative id. */
const TRIAL_ID = -51000;

const RAMPS = TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_NS | TILE_FLAGS.RAMP_EW;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Level single steps round a town: bumps and hollows one level high that lie
 * wholly inside its ground. Hills, ramps, pits, crystal and water stay. Since a
 * levelled patch only loses its edges, no way is ever cut.
 * Returns the changed tiles as `{ x, y, from, to }`.
 */
export function levelTownGround(tileMap, cx, cy) {
    const seen = new Set();
    const changed = [];
    const inReach = (x, y) => Math.abs(x - cx) <= TOWN_REACH && Math.abs(y - cy) <= TOWN_REACH && tileMap.inBounds(x, y);
    const fixed = (x, y) => tileMap.hasFlag(x, y, RAMPS | TILE_FLAGS.IMPASSABLE | TILE_FLAGS.RESOURCE_RICH)
        || [TERRAIN.WATER, TERRAIN.SHORE, TERRAIN.CLIFF, TERRAIN.CRYSTAL, TERRAIN.BRIDGE].includes(tileMap.getTerrain(x, y));
    for (let y = cy - TOWN_REACH; y <= cy + TOWN_REACH; y++) {
        for (let x = cx - TOWN_REACH; x <= cx + TOWN_REACH; x++) {
            if (!inReach(x, y) || seen.has(tileMap.index(x, y))) continue;
            const level = tileMap.getHeight(x, y);
            const patch = [[x, y]];
            seen.add(tileMap.index(x, y));
            const around = new Set();
            let stays = level < 0;
            for (let k = 0; k < patch.length; k++) {
                const [px, py] = patch[k];
                if (fixed(px, py)) stays = true;
                for (const [dx, dy] of SIDES) {
                    const nx = px + dx;
                    const ny = py + dy;
                    if (!inReach(nx, ny)) {
                        stays = true;
                        continue;
                    }
                    if (tileMap.getHeight(nx, ny) !== level) {
                        around.add(tileMap.getHeight(nx, ny));
                        // A ramp up to the patch would lead nowhere
                        if (tileMap.hasFlag(nx, ny, RAMPS)) stays = true;
                    } else if (!seen.has(tileMap.index(nx, ny))) {
                        seen.add(tileMap.index(nx, ny));
                        patch.push([nx, ny]);
                    }
                }
            }
            if (stays || patch.length > LEVEL_MAX_TILES || around.size !== 1) continue;
            const [to] = around;
            if (to < 0 || Math.abs(to - level) !== 1) continue;
            for (const [px, py] of patch) {
                tileMap.setHeight(px, py, to);
                changed.push({ x: px, y: py, from: level, to });
            }
        }
    }
    return changed;
}

/** Trees and bushes go from the plots, the square and the streets. Returns the changed tiles. */
function fellTownTrees(tileMap, layout) {
    const changed = [];
    for (const { x, y, w, h } of [...layout.buildings, layout.square, ...layout.streets]) {
        for (let ty = y; ty < y + h; ty++) {
            for (let tx = x; tx < x + w; tx++) {
                if (tileMap.getTerrain(tx, ty) !== TERRAIN.TREES) continue;
                tileMap.setTerrain(tx, ty, TERRAIN.GROUND);
                changed.push({ x: tx, y: ty });
            }
        }
    }
    return changed;
}

/** Lay out one town on the ground as it is. The map is as before when this returns. */
function tryTown(tileMap, { town, size, climate, seed, coastal, startPositions, width, height, allOrNothing }) {
    const squarePos = { x: town.x, y: town.y };
    const trial = [];
    // A whole town stands on one level. A mission's town and a smaller one may use the ground above or below
    const level = allOrNothing && size === TOWN_PLANS[0] ? tileMap.getHeight(town.x, town.y) : null;
    const fits = (entry, buildings) => {
        if (level !== null && tileMap.getHeight(entry.x, entry.y) !== level) return false;
        // Buildings placed a moment ago stand in the way like real ones
        while (trial.length < buildings.length) {
            const b = buildings[trial.length];
            trial.push(TRIAL_ID - trial.length);
            tileMap.setBuildingOccupancy(trial[trial.length - 1], b.x, b.y, b.w, b.h, { clearGround: false });
        }
        while (trial.length > buildings.length) tileMap.clearBuildingOccupancy(trial.pop());
        return evaluateTownPlot(tileMap, entry.x, entry.y, entry.w, entry.h, {
            role: entry.role, squarePos, startPositions, minStartDist: TOWN_START_CLEAR
        }).valid && keepsBuildingsConnectedToSquare(tileMap, entry.x, entry.y, entry.w, entry.h, squarePos, buildings);
    };
    const layout = layoutTown({ town, climate, seed, coastal, width, height, size, fits, allOrNothing });
    for (const id of trial) tileMap.clearBuildingOccupancy(id);
    return layout;
}

/** Whole means that `checkTown` finds nothing missing, too much or out of place for a town of this size. */
const isWhole = (check, layout) => {
    const { missing, tooMuch, placementViolations } = check(layoutForCheck(layout));
    return missing.length + tooMuch.length + placementViolations.length === 0;
};

/** The town plan itself, for a caller that has no rules at hand. */
const standsAsPlanned = (input) => ({
    missing: input.buildings.length < { "small-town": 16, village: 11, hamlet: 6 }[input.size] ? [{ code: "too-few-buildings" }] : [],
    tooMuch: [],
    placementViolations: []
});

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
    check = standsAsPlanned
}) {
    const common = { climate, seed, startPositions, width, height };
    const layOut = (town, sizes, whole) => {
        const levelled = levelTownGround(tileMap, town.x, town.y);
        let best = null;
        for (const size of sizes) {
            const layout = tryTown(tileMap, { ...common, town, size, coastal: coastalTownIds.includes(town.id), allOrNothing: whole && size !== "hamlet" });
            if (!whole || isWhole(check, layout)) {
                best = layout;
                break;
            }
        }
        return { layout: best, levelled };
    };
    const undo = (levelled) => levelled.forEach(({ x, y, from }) => tileMap.setHeight(x, y, from));

    // Whole towns first. Only when the tries are used up does a place for a village or a hamlet count
    const asked = new Map();
    const refused = [];
    let triesLeft = TOWN_TRIES * townCountForPlayers(startPositions.length);
    const carries = (x, y, lesser) => {
        const key = `${x},${y}`;
        const known = asked.get(key);
        if (known || (known === false && !lesser)) return known;
        if (!lesser && (triesLeft <= 0 || refused.some((r) => Math.max(Math.abs(r.x - x), Math.abs(r.y - y)) < SAME_PLACE))) return false;
        const { layout, levelled } = layOut({ id: "trial", x, y }, lesser ? TOWN_PLANS : TOWN_PLANS.slice(0, 1), true);
        undo(levelled);
        asked.set(key, Boolean(layout));
        if (!layout && !lesser) {
            refused.push({ x, y });
            triesLeft--;
        }
        return Boolean(layout);
    };

    const towns = given ?? placeNeutralTowns({ width, height, startPositions, seed, climate, tileMap, carries });
    const changed = [];
    const layouts = towns.map((town) => {
        const { layout, levelled } = layOut(town, given ? TOWN_PLANS.slice(0, 1) : TOWN_PLANS, !given);
        changed.push(...levelled.map(({ x, y }) => ({ x, y })), ...fellTownTrees(tileMap, layout));
        return layout;
    });
    return { towns, layouts, changed };
}

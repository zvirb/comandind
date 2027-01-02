/**
 * Deterministic town layout generator (CV09, TW51).
 *
 * Pure module: no PIXI or DOM access. Lays out neutral towns as real places
 * with 8..16 civilian buildings along intersecting 3-tile-wide streets and a
 * central square holding the town hall and street tap. Homes always make up
 * at least half the buildings; every town in a match gets the exact same
 * CV04 helpers so no player start is better off.
 *
 * With `fits` (TW51) each building asks the ground first: where its own plot is
 * taken, wet or steep it gets the nearest free plot of the same streets, and
 * only when none is left something smaller of its kind.
 */

import { CIVILIAN_BUILDING_CATALOG } from "./civilianBuildingCatalog.js";

export const STREET_WIDTH_TILES = 3;
export const SQUARE_SIZE_TILES = 5;

const CATALOG = CIVILIAN_BUILDING_CATALOG;

const CLIMATE_SETS = Object.freeze({
    desert: Object.freeze({
        hall: "n-1950-town-hall",
        homes: Object.freeze(["n-1950-desert-house-1", "n-1950-desert-house-2", "n-1950-desert-house-3"]),
        helpers: Object.freeze(["n-1950-doctors-house", "n-1950-bakery", "n-1950-repair-yard"]),
        faith: "n-1950-mosque",
        school: "n-1950-school",
        shop: "n-1950-guest-house",
        work: "n-1950-windmill"
    }),
    temperate: Object.freeze({
        hall: "n-1950-village-hall",
        homes: Object.freeze(["n-1950-chalet", "n-1950-alpine-terrace-1", "n-1950-alpine-terrace-2"]),
        helpers: Object.freeze(["n-1950-doctors-house-green", "n-1950-bakery-green", "n-1950-repair-yard-green"]),
        faith: "n-1950-village-church",
        school: "n-1950-one-room-school",
        shop: "n-1950-village-shop",
        work: "n-1950-windmill"
    }),
    winter: Object.freeze({
        hall: "n-1950-village-hall-snow",
        homes: Object.freeze(["n-1950-chalet-snow", "n-1950-alpine-terrace-1-snow", "n-1950-alpine-terrace-2-snow"]),
        helpers: Object.freeze(["n-1950-doctors-house-green", "n-1950-bakery-green", "n-1950-repair-yard-green"]),
        faith: "n-1950-village-church-snow",
        school: "n-1950-one-room-school",
        shop: "n-1950-village-shop-snow",
        work: "n-1950-windmill"
    }),
    wetland: Object.freeze({
        kit: "coastal-stone",
        hall: "n-1950-village-hall",
        homes: Object.freeze(["n-1950-alpine-terrace-1", "n-1950-alpine-terrace-2", "n-1950-chalet"]),
        helpers: Object.freeze(["n-1950-doctors-house-green", "n-1950-bakery-green", "n-1950-repair-yard-green"]),
        faith: "n-1950-village-church",
        school: "n-1950-one-room-school",
        shop: "n-1950-village-shop",
        work: "n-1950-windmill"
    })
});

const HARBOUR_IDS = Object.freeze(["n-1950-quay", "n-1950-boat-shed"]);

/** Every kind of town a match starts with, largest first. A hamlet has no hall: a few homes, a tap, a shop and a mill. */
export const TOWN_PLANS = Object.freeze(["small-town", "village", "hamlet"]);

/** How far a building's middle may lie from the middle of the square (`mustBeNear` in town-rules.json). */
const SQUARE_REACH = Object.freeze({ "town-hall": 3, faith: 4, "water-supply": 4 });

/** A plot reaches at most this far from the middle, and this far back from the edge of its street. */
const PLOT_REACH = 13;
const PLOT_DEPTH = 4;

function normalizeClimate(climate) {
    if (climate === "desert" || climate === "winter" || climate === "temperate" || climate === "wetland") return climate;
    if (climate === "jungle") return "wetland";
    return "temperate";
}

function makeRng(seed) {
    let s = (Math.trunc(Number(seed)) >>> 0) || 1;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** Empty tiles between two rectangles, the longer way of the two axes; 0 when they touch. */
function rectGap(a, b) {
    return Math.max(a.x - b.x - b.w, b.x - a.x - a.w, a.y - b.y - b.h, b.y - a.y - a.h, 0);
}

function buildEntry(id, buildingType, x, y, extra = {}) {
    const def = CATALOG[buildingType];
    if (!def) throw new Error(`Unknown civilian building: ${buildingType}`);
    const [w, h] = def.sizeTiles;
    return {
        id,
        buildingType,
        role: def.role,
        category: def.category,
        x: Math.round(x),
        y: Math.round(y),
        w,
        h,
        health: def.health,
        maxHealth: def.health,
        garrisonCapacity: def.garrisonCapacity,
        roofCapable: Boolean(def.roofCapable),
        lit: true,
        damageState: "intact",
        ...extra
    };
}

/** What stands in a town of this size, in the order in which plots are handed out. `x` and `y` are the wished-for plot, counted from the middle. */
function planTown(size, set, { coastal, helpers, rng }) {
    const home = () => set.homes[Math.floor(rng() * set.homes.length)];
    const hall = { type: set.hall, x: -3, y: -3 };
    const faith = { type: set.faith, role: "faith", x: 2, y: -4 };
    // East of the cross street, so that a large mosque keeps the corner west of it
    const tap = { type: "n-1950-street-tap", x: 5, y: 1 };
    const homes = [[-7, -6], [4, -6], [-7, 4], [4, 4], [-10, -6], [7, -6], [-10, 4], [7, 4]]
        .map(([x, y]) => ({ type: home(), x, y }));
    if (size === "hamlet") {
        return [tap, { type: helpers[1] ?? set.shop, x: -3, y: -4 }, ...homes.slice(0, 4), { type: set.work, x: -5, y: 7 }];
    }
    if (size === "village") {
        return [hall, tap, faith, { type: helpers[1] ?? set.shop, x: 4, y: 7, extra: { isHelper: true } },
            { type: helpers[2] ?? set.work, x: 4, y: -9, smaller: set.work, extra: { isHelper: true } }, ...homes.slice(0, 6)];
    }
    const help = [[-5, 7], [4, 7], [4, -9]].slice(0, helpers.length).map(([x, y], i) => ({
        type: helpers[i], x, y, smaller: i === 2 ? set.work : null, extra: { isHelper: true }
    }));
    // A harbour town has its quay and boat shed where the others have a school and a second shop
    const rest = coastal
        ? HARBOUR_IDS.map((type, i) => ({ type, x: [9, 10][i], y: [7, -6][i], extra: { isHarbour: true } }))
        : [{ type: set.school, role: "school", x: -10, y: -9, smaller: "n-1950-one-room-school" }, { type: set.shop, x: -4, y: -9 }];
    return [hall, tap, faith, ...help, ...rest, ...homes];
}

/**
 * Lay out one neutral town: a small town of 16 buildings, or with `size` a
 * village of 11 or a hamlet of 7. At least half are homes, they stand along two
 * crossing 3-tile-wide streets, with hall, faith and water by the square.
 *
 * `fits(entry, buildings)` says whether the ground carries a building and the
 * ones before it stay within reach. Without it only the plan itself counts.
 * `allOrNothing` gives up at the first building without a plot, to save time.
 * `planned` is how many the plan holds; what found no plot is missing from `buildings`.
 */
export function layoutTown({
    town,
    climate = "temperate",
    seed = 1,
    coastal = false,
    helperIds = null,
    width = 128,
    height = 128,
    size = "small-town",
    fits = null,
    allOrNothing = false
} = {}) {
    const c = normalizeClimate(climate || town?.climate);
    const set = CLIMATE_SETS[c];
    const cx = Math.max(12, Math.min(width - 13, Math.round(town?.x ?? width / 2)));
    const cy = Math.max(12, Math.min(height - 13, Math.round(town?.y ?? height / 2)));
    const sqHalf = Math.floor(SQUARE_SIZE_TILES / 2);
    const streetHalf = Math.floor(STREET_WIDTH_TILES / 2);
    const span = 12;
    const helpers = Array.isArray(helperIds) && helperIds.length > 0 ? [...helperIds] : [...set.helpers];

    // The cross street passes the middle, or one tile beside it where hall and faith need the room
    const layOn = (shift) => {
        const rng = makeRng((Math.trunc(Number(seed)) >>> 0) ^ (town?.x || 0) * 73856093 ^ (town?.y || 0) * 19349663);
        const plan = planTown(size, set, { coastal, helpers, rng });
        const streets = [
            // East-West avenue (3 tiles tall)
            { x: Math.max(1, cx - span), y: cy - streetHalf, w: Math.min(width - 2, span * 2 + 1), h: STREET_WIDTH_TILES, axis: "ew" },
            // North-South street (3 tiles wide)
            { x: cx - streetHalf + shift, y: Math.max(1, cy - span), w: STREET_WIDTH_TILES, h: Math.min(height - 2, span * 2 + 1), axis: "ns" }
        ];
        const buildings = [];
        let seq = 1;

        /** Nearest free plot to the wished-for one; plots that lean on a neighbour come after those with a gap. */
        const place = (item, type) => {
            const entry = buildEntry("", type, 0, 0, { ...(item.role ? { role: item.role } : {}), ...(item.extra || {}) });
            const reach = SQUARE_REACH[entry.role] ?? Infinity;
            const plots = [];
            for (let y = cy - PLOT_REACH; y + entry.h <= cy + PLOT_REACH + 1; y++) {
                for (let x = cx - PLOT_REACH; x + entry.w <= cx + PLOT_REACH + 1; x++) {
                    if (x < 1 || y < 1 || x + entry.w >= width || y + entry.h >= height) continue;
                    if (Math.hypot(x + entry.w / 2 - cx, y + entry.h / 2 - cy) > reach) continue;
                    const rect = { x, y, w: entry.w, h: entry.h };
                    if (streets.some((st) => rectsOverlap(rect, st))) continue;
                    if (Math.min(...streets.map((st) => rectGap(rect, st))) > PLOT_DEPTH) continue;
                    if (buildings.some((b) => rectsOverlap(rect, b))) continue;
                    const tight = buildings.some((b) => rectGap(rect, b) === 0) ? 2 : 0;
                    plots.push({ x, y, cost: Math.abs(x - cx - item.x) + Math.abs(y - cy - item.y) + tight });
                }
            }
            plots.sort((p, q) => p.cost - q.cost || p.y - q.y || p.x - q.x);
            for (const { x, y } of plots) {
                entry.x = x;
                entry.y = y;
                if (fits && !fits(entry, buildings)) continue;
                entry.id = `${town?.id || "town"}-b-${seq++}`;
                buildings.push(entry);
                return true;
            }
            return false;
        };

        for (const item of plan) {
            const stands = place(item, item.type) || Boolean(item.smaller && item.smaller !== item.type && place(item, item.smaller));
            if (!stands && allOrNothing) break;
        }
        return { streets, buildings, planned: plan.length };
    };

    let best = null;
    for (const shift of [0, 1, -1]) {
        const made = layOn(shift);
        if (!best || made.buildings.length > best.buildings.length) best = made;
        if (best.buildings.length === best.planned) break;
    }

    return {
        townId: town?.id || "town-1",
        name: town?.name || "Town",
        climate: c,
        coastal: Boolean(coastal),
        size,
        center: { x: cx, y: cy },
        square: { x: cx - sqHalf, y: cy - sqHalf, w: SQUARE_SIZE_TILES, h: SQUARE_SIZE_TILES },
        streets: best.streets,
        helpers,
        planned: best.planned,
        buildings: best.buildings
    };
}

/** The shape `checkTown` (townRules.js) reads. */
export function layoutForCheck(layout) {
    return {
        id: layout.townId,
        size: layout.size,
        climate: layout.climate,
        squarePos: layout.center,
        buildings: layout.buildings.map(({ id, role, category, x, y, w, h }) => ({ id, role, category, x, y, width: w, height: h })),
        streets: { mainRoadWidthTiles: STREET_WIDTH_TILES, sideStreetWidthTiles: STREET_WIDTH_TILES, count: layout.streets.length }
    };
}

/**
 * Lay out every neutral town in a match using identical CV04 helper buildings.
 */
export function layoutMatchTowns({
    towns = [],
    climate = "temperate",
    seed = 1,
    width = 128,
    height = 128,
    coastalTownIds = []
} = {}) {
    const c = normalizeClimate(climate);
    const coastalSet = new Set(coastalTownIds);
    const sharedHelpers = [...CLIMATE_SETS[c].helpers];
    return towns.map((town) => layoutTown({
        town,
        climate: town?.climate || c,
        seed,
        coastal: coastalSet.has(town?.id),
        helperIds: sharedHelpers,
        width,
        height
    }));
}

/**
 * Mission helper: place a whole named civilian town anywhere on a mission map.
 */
export function placeMissionTown({
    name,
    x,
    y,
    climate = "temperate",
    seed = 1,
    coastal = false,
    width = 128,
    height = 128
} = {}) {
    const id = `mission-${String(name || "town").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    return layoutTown({
        town: { id, name: name || "Town", x, y, climate },
        climate,
        seed,
        coastal,
        width,
        height
    });
}

/**
 * Mission helper: place a single named civilian building by sprite ID.
 */
export function placeMissionBuilding({ buildingType, x, y, townId = null, id = null } = {}) {
    return buildEntry(id || `mission-${buildingType}-${x}-${y}`, buildingType, x, y, townId ? { townId } : {});
}

/**
 * Sync town-wide `lit` / `dark` state from GM05 supply without touching per-house damage.
 */
export function applyTownSupplyToLayout(layout, town) {
    if (!layout || !Array.isArray(layout.buildings)) return layout;
    const isLit = Boolean(town?.lit);
    for (const b of layout.buildings) {
        b.lit = b.health > 0 ? isLit : false;
    }
    return layout;
}

/**
 * Apply damage to a single house/building independently of its neighbours.
 */
export function damageTownBuilding(layout, buildingId, amount) {
    if (!layout || !Array.isArray(layout.buildings)) return null;
    const b = layout.buildings.find((entry) => entry.id === buildingId);
    if (!b) return null;
    const dmg = Math.max(0, Number(amount) || 0);
    b.health = Math.max(0, Math.round(b.health - dmg));
    const ratio = b.maxHealth > 0 ? b.health / b.maxHealth : 0;
    b.damageState = ratio <= 0 ? "destroyed" : ratio <= 0.25 ? "critical" : ratio <= 0.6 ? "damaged" : "intact";
    if (b.health <= 0) b.lit = false;
    return b;
}

/**
 * Verify that an unobstructed corridor at least `builderWidthTiles` wide runs
 * straight across the town through the central square.
 */
export function canBuilderCrossTown(layout, builderWidthTiles = 3) {
    if (!layout || !Array.isArray(layout.streets) || layout.streets.length === 0) return false;
    const ew = layout.streets.find((s) => s.axis === "ew");
    if (!ew || ew.h < builderWidthTiles) return false;
    for (const b of layout.buildings || []) {
        if (rectsOverlap(ew, b)) return false;
    }
    return true;
}

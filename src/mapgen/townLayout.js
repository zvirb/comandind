/**
 * Deterministic town layout generator (CV09).
 *
 * Pure module: no PIXI or DOM access. Lays out neutral towns as real places
 * with 8..16 civilian buildings along intersecting 3-tile-wide streets and a
 * central square holding the town hall and street tap. Homes always make up
 * at least half the buildings; every town in a match gets the exact same
 * CV04 helpers so no player start is better off.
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
        edge: Object.freeze(["n-1950-cemetery-wall", "n-1950-windmill"])
    }),
    temperate: Object.freeze({
        hall: "n-1950-village-hall",
        homes: Object.freeze(["n-1950-chalet", "n-1950-alpine-terrace-1", "n-1950-alpine-terrace-2"]),
        helpers: Object.freeze(["n-1950-doctors-house-green", "n-1950-bakery-green", "n-1950-repair-yard-green"]),
        edge: Object.freeze(["n-1950-cemetery-wall", "n-1950-windmill", "n-1950-village-barn"])
    }),
    winter: Object.freeze({
        hall: "n-1950-village-hall-snow",
        homes: Object.freeze(["n-1950-chalet-snow", "n-1950-alpine-terrace-1-snow", "n-1950-alpine-terrace-2-snow"]),
        helpers: Object.freeze(["n-1950-doctors-house-green", "n-1950-bakery-green", "n-1950-repair-yard-green"]),
        edge: Object.freeze(["n-1950-cemetery-wall", "n-1950-windmill"])
    }),
    wetland: Object.freeze({
        kit: "coastal-stone",
        hall: "n-1950-village-hall",
        homes: Object.freeze(["n-1950-alpine-terrace-1", "n-1950-alpine-terrace-2", "n-1950-chalet"]),
        helpers: Object.freeze(["n-1950-doctors-house-green", "n-1950-bakery-green", "n-1950-repair-yard-green"]),
        edge: Object.freeze(["n-1950-quay", "n-1950-boat-shed", "n-1950-lighthouse"])
    })
});

const HARBOUR_IDS = Object.freeze(["n-1950-quay", "n-1950-boat-shed", "n-1950-lighthouse"]);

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

/**
 * Lay out one neutral town with 8..16 buildings, >= 50% homes, central square
 * (town hall + street tap), intersecting 3-tile-wide streets, identical CV04
 * helpers, optional CV05 harbour, and CV21 edge props.
 */
export function layoutTown({
    town,
    climate = "temperate",
    seed = 1,
    coastal = false,
    helperIds = null,
    width = 128,
    height = 128
} = {}) {
    const c = normalizeClimate(climate || town?.climate);
    const set = CLIMATE_SETS[c];
    const rng = makeRng((Math.trunc(Number(seed)) >>> 0) ^ (town?.x || 0) * 73856093 ^ (town?.y || 0) * 19349663);
    const cx = Math.max(12, Math.min(width - 13, Math.round(town?.x ?? width / 2)));
    const cy = Math.max(12, Math.min(height - 13, Math.round(town?.y ?? height / 2)));

    // Central 5x5 square with two intersecting 3-tile-wide streets
    const sqHalf = Math.floor(SQUARE_SIZE_TILES / 2);
    const square = { x: cx - sqHalf, y: cy - sqHalf, w: SQUARE_SIZE_TILES, h: SQUARE_SIZE_TILES };
    const streetHalf = Math.floor(STREET_WIDTH_TILES / 2);
    const span = 12;
    const streets = [
        // East-West avenue (3 tiles tall)
        { x: Math.max(1, cx - span), y: cy - streetHalf, w: Math.min(width - 2, span * 2 + 1), h: STREET_WIDTH_TILES, axis: "ew" },
        // North-South street (3 tiles wide)
        { x: cx - streetHalf, y: Math.max(1, cy - span), w: STREET_WIDTH_TILES, h: Math.min(height - 2, span * 2 + 1), axis: "ns" }
    ];

    const buildings = [];
    const helpers = Array.isArray(helperIds) && helperIds.length > 0 ? [...helperIds] : [...set.helpers];
    let seq = 1;
    const nextId = () => `${town?.id || "town"}-b-${seq++}`;

    // Town hall & street tap sit cleanly inside/bordering the square without blocking the 3-tile street centerlines
    buildings.push(buildEntry(nextId(), set.hall, cx - sqHalf - 2, cy - sqHalf - 2));
    buildings.push(buildEntry(nextId(), "n-1950-street-tap", cx + sqHalf, cy - sqHalf - 1));

    // Reserve non-overlapping lot slots flanking the 3-tile-wide streets in the 4 quadrants
    const slots = [
        // Homes (NW, NE, SW, SE frontages — 8 slots, guaranteeing >= 50% homes)
        { x: cx - 7, y: cy - 6, kind: "home" },
        { x: cx + 4, y: cy - 6, kind: "home" },
        { x: cx - 7, y: cy + 4, kind: "home" },
        { x: cx + 4, y: cy + 4, kind: "home" },
        { x: cx - 10, y: cy - 6, kind: "home" },
        { x: cx + 7, y: cy - 6, kind: "home" },
        { x: cx - 10, y: cy + 4, kind: "home" },
        { x: cx + 7, y: cy + 4, kind: "home" }
    ];

    const helperSlots = [
        { x: cx - 5, y: cy + 7 },
        { x: cx + 4, y: cy + 7 },
        { x: cx + 4, y: cy - 9 }
    ];

    const edgeSlots = [
        { x: cx - 10, y: cy - 9 },
        { x: cx + 8, y: cy - 9 },
        { x: cx - 10, y: cy + 8 }
    ];

    const harbourSlots = [
        { x: cx + 9, y: cy + 7 },
        { x: cx + 10, y: cy - 6 },
        { x: cx + 11, y: cy + 4 }
    ];

    const canPlace = (entry) => {
        if (entry.x < 1 || entry.y < 1 || entry.x + entry.w >= width || entry.y + entry.h >= height) return false;
        for (const st of streets) {
            if (rectsOverlap(entry, st)) return false;
        }
        for (const existing of buildings) {
            if (rectsOverlap(entry, existing)) return false;
        }
        return true;
    };

    // Always place all identical CV04 helpers first so every town offers equal support
    for (let i = 0; i < helpers.length && i < helperSlots.length; i++) {
        const entry = buildEntry(nextId(), helpers[i], helperSlots[i].x, helperSlots[i].y, { isHelper: true });
        if (canPlace(entry)) buildings.push(entry);
    }

    // Place 8 homes (deterministic climate selection) so homes are always >= 50% of 8..16 total
    const desiredHomes = 6 + (rng() > 0.4 ? 2 : 1);
    for (let i = 0; i < desiredHomes && i < slots.length; i++) {
        const homeId = set.homes[Math.floor(rng() * set.homes.length)];
        const entry = buildEntry(nextId(), homeId, slots[i].x, slots[i].y);
        if (canPlace(entry)) buildings.push(entry);
    }

    // Optional coastal harbour (CV05) — keeps total <= 16 while preserving >= 50% homes
    if (coastal) {
        for (let i = 0; i < HARBOUR_IDS.length && buildings.length < 15; i++) {
            const entry = buildEntry(nextId(), HARBOUR_IDS[i], harbourSlots[i].x, harbourSlots[i].y, { isHarbour: true });
            if (canPlace(entry)) buildings.push(entry);
        }
    }

    // Add 1 CV21 village edge prop if room keeps total <= 16 and homes >= 50%
    if (buildings.length < 16) {
        const homeCount = buildings.filter((b) => b.category === "homes").length;
        if (homeCount * 2 >= buildings.length + 1) {
            const edgeId = set.edge[Math.floor(rng() * set.edge.length)];
            const entry = buildEntry(nextId(), edgeId, edgeSlots[0].x, edgeSlots[0].y, { isEdge: true });
            if (canPlace(entry)) buildings.push(entry);
        }
    }

    // Ensure strictly >= 50% homes by filling any remaining home slots if coastal/helpers pushed ratio below 0.5
    for (let i = 0; i < slots.length && buildings.length < 16; i++) {
        const homeCount = buildings.filter((b) => b.category === "homes").length;
        if (homeCount * 2 >= buildings.length && buildings.length >= 8) break;
        const homeId = set.homes[i % set.homes.length];
        const entry = buildEntry(nextId(), homeId, slots[i].x, slots[i].y);
        if (canPlace(entry)) buildings.push(entry);
    }

    return {
        townId: town?.id || "town-1",
        name: town?.name || "Town",
        climate: c,
        coastal: Boolean(coastal),
        center: { x: cx, y: cy },
        square,
        streets,
        helpers,
        buildings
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

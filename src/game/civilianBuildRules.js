/**
 * Placement rules for a civilian (town mayor) player. They mirror the military
 * rules: a civilian player needs a spawn point on the map, and may only build
 * within build radius of their OWN buildings (or the spawn point for the
 * first one). Neutral towns and rival buildings never grant build radius.
 *
 * Pure deterministic ESM: no DOM, PIXI, bare `.json` imports or Math.random.
 */

import {
    DEFAULT_BUILD_RADIUS_TILES,
    PLACEMENT_REASONS,
    evaluateBuildingPlacement,
    footprintDistanceTiles,
    isNearFriendlyBuilding
} from "../ecs/building/placementRules.js";
import { CIVILIAN_BUILDING_CATALOG } from "../mapgen/civilianBuildingCatalog.js";
import { TOWN_TECH_TREE } from "./townTechData.js";
import { evaluateTownPlot } from "./townPlotRules.js";

export const CIVILIAN_PLAYER_FACTION = "civilian";
export const CIVILIAN_BUILD_RADIUS_TILES = DEFAULT_BUILD_RADIUS_TILES;
export const CIVILIAN_MINE_BUILD_RADIUS_TILES = 12;
export const CIVILIAN_OTHER_PLAYER_MIN_DIST_TILES = 10;

export const CIVILIAN_REASONS = Object.freeze({
    NO_SPAWN_POINT: "no-spawn-point",
    TOO_CLOSE_TO_OTHER_PLAYER: "too-close-to-other-player"
});

const FAR_ROLES = new Set(["town-mine", "rail-station"]);

/**
 * Fallback sprites for the 9 TOWN_TECH_TREE buildings whose `art` and
 * `climateArt` arrays are empty in townTechData.js (which has strict 1:1
 * art-ownership tests). Every target ID exists in CIVILIAN_BUILDING_CATALOG.
 */
export const TECH_BUILDING_FALLBACK_ART = Object.freeze({
    "amusement-park": Object.freeze({ temperate: "n-1950-big-wheel", desert: "n-1950-big-wheel", winter: "n-1950-big-wheel" }),
    "water-tower": Object.freeze({ temperate: "n-1950-estate-water-tower", desert: "n-1950-estate-water-tower", winter: "n-1950-estate-water-tower" }),
    "workshop-row": Object.freeze({ temperate: "n-1950-estate-workshop-row", desert: "n-1950-estate-workshop-row", winter: "n-1950-estate-workshop-row" }),
    "lifting-bridge": Object.freeze({ temperate: "n-1950-concrete-road-bridge", desert: "n-1950-concrete-road-bridge", winter: "n-1950-concrete-road-bridge" }),
    "steel-truss-bridge": Object.freeze({ temperate: "n-1950-concrete-road-bridge", desert: "n-1950-concrete-road-bridge", winter: "n-1950-concrete-road-bridge" }),
    "asphalt-road": Object.freeze({ temperate: "n-1950-road-yard", desert: "n-1950-road-yard-desert", winter: "n-1950-road-yard-snow" }),
    "gravel-road": Object.freeze({ temperate: "n-1950-road-yard", desert: "n-1950-road-yard-desert", winter: "n-1950-road-yard-snow" }),
    "cart-track": Object.freeze({ temperate: "n-1950-road-yard", desert: "n-1950-bazaar-lane-cart", winter: "n-1950-road-yard-snow" }),
    "street-lamp": Object.freeze({ temperate: "n-1950-fair-fence-lamps", desert: "n-1950-bazaar-stall-lamp", winter: "n-1950-fair-fence-lamps" })
});

const TECH_BUILDINGS_BY_ID = new Map((TOWN_TECH_TREE.buildings || []).map((b) => [b.id, b]));
const TECH_PROPS_BY_ID = new Map((TOWN_TECH_TREE.props || []).map((p) => [p.id, p]));

const ROLE_ALIAS_TO_TECH = Object.freeze({
    tent: "family-tent",
    well: "covered-well",
    farm: "town-farm",
    clinic: "small-clinic",
    hospital: "town-hospital",
    park: "pocket-park",
    factory: "brickworks",
    bakery: "bakery",
    shop: "corner-shop",
    school: "primary-school",
    "fire-station": "fire-station",
    "police-station": "police-station",
    "town-power-plant": "town-power-plant",
    "town-mine": "town-mine"
});

function normalizeClimate(climate) {
    if (climate === "desert") return "desert";
    if (climate === "winter" || climate === "arctic") return "winter";
    return "temperate";
}

function catalogEntryFromRawArt(rawId) {
    if (!rawId) return null;
    return CIVILIAN_BUILDING_CATALOG[rawId]
        || CIVILIAN_BUILDING_CATALOG[`n-1950-${rawId}`]
        || CIVILIAN_BUILDING_CATALOG[`n-2050-${rawId}`]
        || null;
}

function resolveTechEntry(entry, key, normClimate) {
    if (!entry) return null;
    const candidates = [
        entry.climateArt?.[normClimate]?.[0],
        entry.art?.[0],
        TECH_BUILDING_FALLBACK_ART[key]?.[normClimate],
        TECH_BUILDING_FALLBACK_ART[key]?.temperate,
        ...Object.values(entry.climateArt || {}).flat()
    ].filter(Boolean);
    for (const raw of candidates) {
        const def = catalogEntryFromRawArt(raw);
        if (def) return def;
    }
    return null;
}

export function isCivilianPlayerFaction(faction) {
    return faction === CIVILIAN_PLAYER_FACTION;
}

/**
 * Resolve any catalog sprite id (`n-1950-*` / `n-2050-*`), any of the 269
 * `TOWN_TECH_TREE` building ids (picking `climateArt[climate]` before shared
 * `art`), or a gameplay role name to its full catalog spec.
 */
export function resolveCivilianBuildingSpec(targetOrId, { climate = "temperate" } = {}) {
    const key = String(targetOrId || "home").trim();
    const normClimate = normalizeClimate(climate);

    // 1. Exact catalog sprite ID (covers all 623 n-1950-* and n-2050-* entries).
    let def = CIVILIAN_BUILDING_CATALOG[key] || null;

    // 2. Tech-tree building or prop ID.
    if (!def) {
        const tech = TECH_BUILDINGS_BY_ID.get(key) || TECH_PROPS_BY_ID.get(key) || null;
        if (tech) {
            def = resolveTechEntry(tech, key, normClimate);
            if (!def && TECH_PROPS_BY_ID.has(key)) {
                def = catalogEntryFromRawArt(tech.id);
            }
        }
    }

    // 3. Climate-suffixed or bare n-1950-/n-2050- sprite ID.
    if (!def) {
        if (normClimate === "desert") {
            def = CIVILIAN_BUILDING_CATALOG[`n-1950-${key}-desert`] || null;
        } else if (normClimate === "winter") {
            def = CIVILIAN_BUILDING_CATALOG[`n-1950-${key}-snow`]
                || CIVILIAN_BUILDING_CATALOG[`n-1950-${key}-alpine`]
                || null;
        }
        if (!def) {
            def = catalogEntryFromRawArt(key);
        }
    }

    // 4. Role / townBuilder alias lookup.
    if (!def) {
        if (key === "town-hall") {
            const hallId = normClimate === "desert"
                ? "n-1950-town-hall"
                : (normClimate === "winter" ? "n-1950-village-hall-snow" : "n-1950-village-hall");
            def = CIVILIAN_BUILDING_CATALOG[hallId] || null;
        } else if (key === "water-supply") {
            def = CIVILIAN_BUILDING_CATALOG["n-1950-street-tap"] || null;
        } else if (ROLE_ALIAS_TO_TECH[key]) {
            const techId = ROLE_ALIAS_TO_TECH[key];
            def = resolveTechEntry(TECH_BUILDINGS_BY_ID.get(techId), techId, normClimate);
        }
    }

    if (!def) {
        const wanted = key === "house" ? "home" : key;
        const all = Object.values(CIVILIAN_BUILDING_CATALOG);
        def = all.find((d) => d.role === wanted && d.climate === normClimate)
            || all.find((d) => d.role === wanted && d.climate === "shared")
            || all.find((d) => d.role === wanted)
            || null;
    }

    if (!def) {
        return {
            spriteId: null,
            role: key,
            category: null,
            climate: null,
            width: 2,
            height: 2,
            health: 250,
            garrisonCapacity: 0,
            roofCapable: false,
            flammability: "low"
        };
    }
    return {
        spriteId: def.id,
        role: TECH_BUILDINGS_BY_ID.has(key) ? (def.role || key) : def.role,
        category: def.category,
        climate: def.climate,
        width: def.sizeTiles?.[0] || 2,
        height: def.sizeTiles?.[1] || 2,
        health: def.health || 250,
        garrisonCapacity: def.garrisonCapacity ?? 0,
        roofCapable: Boolean(def.roofCapable),
        flammability: def.flammability || "low"
    };
}

function overlaps(a, b) {
    return footprintDistanceTiles(a, b) === 0
        && a.tx < b.tx + (b.width || 1) && b.tx < a.tx + (a.width || 1)
        && a.ty < b.ty + (b.height || 1) && b.ty < a.ty + (a.height || 1);
}

function refuse(reason, message) {
    return { valid: false, ok: false, reason, message };
}

/**
 * Evaluate placing a civilian building. `friendlyBuildings` are the player's own
 * footprints `{ tx, ty, width, height }`; `spawnPoint` is `{ x, y }` in tiles.
 */
export function evaluateCivilianBuildingPlacement({
    tileMap = null,
    tx,
    ty,
    width = 2,
    height = 2,
    role = "home",
    buildingId = null,
    spawnPoint = null,
    friendlyBuildings = [],
    otherBuildings = [],
    armyGrounds = [],
    buildRadiusTiles = CIVILIAN_BUILD_RADIUS_TILES,
    site = null
} = {}) {
    const own = Array.isArray(friendlyBuildings) ? friendlyBuildings : [];
    const hasSpawn = spawnPoint && Number.isFinite(spawnPoint.x) && Number.isFinite(spawnPoint.y);
    if (own.length === 0 && !hasSpawn) {
        return refuse(CIVILIAN_REASONS.NO_SPAWN_POINT, "Civilian player requires a spawn point on the map before building.");
    }
    const anchors = own.length > 0
        ? own
        : [{ tx: Math.floor(spawnPoint.x), ty: Math.floor(spawnPoint.y), width: 1, height: 1 }];
    const far = FAR_ROLES.has(role) || FAR_ROLES.has(buildingId);
    const radius = far ? Math.max(buildRadiusTiles, CIVILIAN_MINE_BUILD_RADIUS_TILES) : buildRadiusTiles;
    const footprint = { tx: Math.trunc(tx), ty: Math.trunc(ty), width, height };

    if (tileMap) {
        const res = evaluateBuildingPlacement({
            tileMap, tx, ty, width, height, friendlyBuildings: anchors, buildRadiusTiles: radius, site
        });
        if (!res.valid) return { ...res, ok: false, message: `Cannot build here (${res.reason}).` };
        const sq = anchors[0]
            ? {
                x: anchors[0].tx + Math.floor((anchors[0].width || 1) / 2),
                y: anchors[0].ty + Math.floor((anchors[0].height || 1) / 2)
            }
            : (hasSpawn ? spawnPoint : null);
        const plot = evaluateTownPlot(tileMap, footprint.tx, footprint.ty, width, height, {
            role,
            squarePos: sq,
            requireBuildableTerrain: true
        });
        if (!plot.valid) {
            return refuse(plot.reason, `Cannot build here (${plot.reason}).`);
        }
    } else {
        if (!isNearFriendlyBuilding({ ...footprint, friendlyBuildings: anchors, buildRadiusTiles: radius })) {
            return refuse(PLACEMENT_REASONS.TOO_FAR_FROM_BASE, "Too far from your own buildings.");
        }
    }
    if (own.some((b) => overlaps(footprint, { ...b, tx: b.tx, ty: b.ty }))) {
        return refuse(PLACEMENT_REASONS.OCCUPIED_BUILDING, "Another building is in the way.");
    }
    const cx = footprint.tx + width / 2;
    const cy = footprint.ty + height / 2;
    for (const g of armyGrounds || []) {
        if (Math.hypot(cx - g.x, cy - g.y) < (g.radius || CIVILIAN_OTHER_PLAYER_MIN_DIST_TILES)) {
            return refuse(CIVILIAN_REASONS.TOO_CLOSE_TO_OTHER_PLAYER, "Cannot build on another player's ground.");
        }
    }
    for (const ob of otherBuildings || []) {
        const neutral = !ob.owner || ob.owner === "neutral";
        if (neutral) {
            if (overlaps(footprint, ob)) return refuse(PLACEMENT_REASONS.OCCUPIED_BUILDING, "Another building is in the way.");
            continue;
        }
        const keepOut = ob.minKeepOutTiles ?? CIVILIAN_OTHER_PLAYER_MIN_DIST_TILES;
        if (footprintDistanceTiles(footprint, ob) < keepOut) {
            return refuse(CIVILIAN_REASONS.TOO_CLOSE_TO_OTHER_PLAYER, "Too close to another player's base.");
        }
    }
    return { valid: true, ok: true, reason: PLACEMENT_REASONS.OK, footprint };
}

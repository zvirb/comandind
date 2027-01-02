/**
 * Towns build new buildings (TW19).
 *
 * Pure deterministic module: no PIXI, DOM, or JSON imports (Node v20 worker safe).
 * Intentionally does NOT import `src/mapgen/townRules.js` because that module
 * imports a JSON schema that crashes Node v20 headless ESM workers; the ratio
 * and placement constants mirror `public/assets/data/town-rules.json` directly
 * and are cross-checked by `checkTown` in Jest.
 */

import { evaluateTownPlot, isTownPlotBuildable, keepsBuildingsConnectedToSquare } from "./townPlotRules.js";
export { evaluateTownPlot, isTownPlotBuildable };

export const MAX_SITES_PER_TOWN = 1;
export const MAX_SITES_ON_MAP = 3;
export const MAX_FOUNDED_VILLAGES = 2;
export const MIN_BASE_DISTANCE = 12;
export const MIN_REFUGEE_TOWN_DISTANCE = 18;
export const PLAYER_SITE_YIELD_RADIUS = 4;
export const BUILDER_PASSAGE_WIDTH = 3;
export const DIRTY_HOME_MIN_DIST = 8;
export const DIRTY_CARE_MIN_DIST = 10;

export const SIZE_LIMITS = Object.freeze({
    village: { min: 8, max: 11 },
    "small-town": { min: 12, max: 16 },
    "big-town": { min: 20, max: 35 },
    "major-city": { min: 60, max: 90 }
});

export const BUILD_TIME_SEC = Object.freeze({
    tent: 25,
    home: 90,
    farm: 110,
    bakery: 100,
    well: 60,
    shop: 100,
    clinic: 160,
    hospital: 300,
    school: 140,
    "fire-station": 140,
    "police-station": 140,
    park: 80,
    "town-power-plant": 180,
    "town-mine": 220,
    factory: 200
});

export const BUILD_COST = Object.freeze({
    tent: { concrete: 4, coin: 4 },
    home: { concrete: 12, coin: 12 },
    farm: { concrete: 10, coin: 10 },
    bakery: { concrete: 12, coin: 14 },
    well: { concrete: 8, coin: 8 },
    shop: { concrete: 14, coin: 16 },
    clinic: { concrete: 18, coin: 20 },
    hospital: { concrete: 30, coin: 36 },
    school: { concrete: 18, coin: 18 },
    "fire-station": { concrete: 20, coin: 22 },
    "police-station": { concrete: 18, coin: 18 },
    park: { concrete: 6, coin: 10 },
    "town-power-plant": { concrete: 24, coin: 28 },
    "town-mine": { concrete: 26, coin: 26 },
    factory: { concrete: 26, coin: 28 }
});

const UNIQUE_LANDMARKS = new Set([
    "town-hall", "cathedral", "grand-mosque", "hospital", "university",
    "stadium", "opera", "parliament", "zoo", "amusement-park", "airport", "main-station"
]);

const DIRTY_ROLES = new Set([
    "factory", "coal-plant", "gasworks", "waste-plant", "steelworks",
    "chemical-works", "scrapyard", "fuel-depot", "rail-yard", "dirty-work"
]);

const ROLE_TO_CATEGORY = Object.freeze({
    tent: "homes",
    home: "homes",
    farm: "workFarmsAndStores",
    bakery: "shopsAndInns",
    shop: "shopsAndInns",
    well: "publicAndFaith",
    "water-supply": "publicAndFaith",
    clinic: "publicAndFaith",
    hospital: "publicAndFaith",
    school: "publicAndFaith",
    "fire-station": "publicAndFaith",
    "police-station": "publicAndFaith",
    "town-power-plant": "workFarmsAndStores",
    "town-mine": "workFarmsAndStores",
    factory: "workFarmsAndStores",
    park: "daysOut"
});

const BUILDING_SIZE = 2;

export function sizeTierForCount(count) {
    if (count >= 60) return "major-city";
    if (count >= 17) return "big-town";
    if (count >= 12) return "small-town";
    return "village";
}

function getStock(town, context) {
    if (context?.stock) return context.stock;
    if (town?.economy?.stock) return town.economy.stock;
    return { concrete: 500, coin: 500 };
}

function canAfford(stock, cost) {
    return (Number(stock?.concrete ?? 0) >= (cost.concrete || 0))
        && (Number(stock?.coin ?? 0) >= (cost.coin || 0));
}

function spendStock(stock, cost) {
    if (!stock) return;
    if (typeof stock.concrete === "number") stock.concrete = Math.max(0, stock.concrete - (cost.concrete || 0));
    if (typeof stock.coin === "number") stock.coin = Math.max(0, stock.coin - (cost.coin || 0));
}

function countRoles(buildings) {
    const counts = {};
    let homes = 0;
    let shops = 0;
    let work = 0;
    let daysOut = 0;
    for (const b of buildings) {
        if (!b || (typeof b.health === "number" && b.health <= 0)) continue;
        const r = b.role || b.buildingType || b.type || "home";
        counts[r] = (counts[r] || 0) + 1;
        if (b.category === "homes" || r === "home" || r === "tent") homes += 1;
        else if (b.category === "shopsAndInns" || r === "shop" || r === "bakery" || r === "cafe" || r === "inn" || r === "market") shops += 1;
        else if (b.category === "workFarmsAndStores" || r === "farm" || r === "factory" || r === "warehouse" || r === "town-mine" || r === "town-power-plant") work += 1;
        else if (b.category === "daysOut" || r === "park" || r === "cinema" || r === "garden") daysOut += 1;
    }
    return { counts, homes, shops, work, daysOut, total: buildings.filter((b) => b && !(typeof b.health === "number" && b.health <= 0)).length };
}

export function initTownBuilder(town, { sizeTier = null } = {}) {
    const buildings = Array.isArray(town?.layout?.buildings) ? town.layout.buildings : [];
    const tier = sizeTier || town?.size || sizeTierForCount(buildings.length);
    let nextSeq = 1;
    const prefix = `${town?.id || "town"}-b-`;
    for (const b of buildings) {
        if (typeof b?.id === "string" && b.id.startsWith(prefix)) {
            const n = Number.parseInt(b.id.slice(prefix.length), 10);
            if (Number.isInteger(n) && n >= nextSeq) nextSeq = n + 1;
        }
    }
    const state = {
        activeSite: null,
        ruins: [],
        builtCount: 0,
        sizeTier: tier,
        cooldownSec: 0,
        pausedReason: null,
        noRoomLeft: false,
        currentBuild: "None",
        nextBuild: "None",
        nextReason: "",
        simClockSec: 0,
        _nextBuildingSeq: nextSeq
    };
    if (town) {
        town.builderState = state;
        if (!town.size) town.size = tier;
    }
    return state;
}

/**
 * Choose what the town lacks most, respecting TW19 priority order, town ratios,
 * and unique landmark limits.
 */
export function chooseNextBuildingNeed(town, options = {}) {
    if (!town) return null;
    if (!town.builderState) initTownBuilder(town);
    const bs = town.builderState;
    const buildings = Array.isArray(town?.layout?.buildings) ? town.layout.buildings : [];
    const stats = countRoles(buildings);

    // 1. Ruins are cleared and rebuilt before new ground is used
    if (bs.ruins.length > 0) {
        const ruin = bs.ruins[0];
        return {
            role: ruin.role || "home",
            buildingType: ruin.buildingType || null,
            reason: "rebuild-ruin",
            ruinId: ruin.id ?? null,
            replaceId: ruin.id ?? null,
            replaceEntityId: ruin.replacedEntityId ?? null,
            w: ruin.w || BUILDING_SIZE,
            h: ruin.h || BUILDING_SIZE,
            x: ruin.x,
            y: ruin.y
        };
    }

    const stock = getStock(town, options);
    const homeless = Number(options.homeless ?? town.homeless ?? 0);
    const sick = Number(options.sick ?? town.sick ?? 0);
    const fireRisk = Boolean(options.fireRisk);
    const crimeRisk = Boolean(options.crimeRisk);
    const food = Number(town.food ?? 60);
    const hasWater = (stats.counts.well || 0) + (stats.counts["water-supply"] || 0) + (stats.counts["street-tap"] || 0) > 0;
    const hasSchool = (stats.counts.school || 0) > 0;
    const hasFire = (stats.counts["fire-station"] || 0) > 0;
    const hasClinic = (stats.counts.clinic || 0) > 0;
    const hasHospital = (stats.counts.hospital || 0) > 0;
    const hasTent = buildings.find((b) => b && (b.role === "tent" || b.buildingType === "family-tent"));

    // 2. Homeless / refugees -> tent if low funds, otherwise home
    if (homeless > 0) {
        const role = canAfford(stock, BUILD_COST.home) ? "home" : "tent";
        return { role, reason: "homeless" };
    }

    // Upgrade tents into solid homes when affordable
    if (hasTent && canAfford(stock, BUILD_COST.home)) {
        return { role: "home", reason: "upgrade-tent", replaceId: hasTent.id ?? null, x: hasTent.x, y: hasTent.y };
    }

    // 3. Hunger -> farm / bakery
    if (food < 30) {
        return { role: (stats.counts.farm || 0) <= (stats.counts.bakery || 0) ? "farm" : "bakery", reason: "hunger" };
    }

    // 4. Thirst / dark streets
    if (!hasWater || options.needsWater) {
        return { role: "well", reason: "water" };
    }
    if (town.lit === false || options.needsPower) {
        return { role: "town-power-plant", reason: "power" };
    }

    // 5. Sickness -> clinic, then hospital (unique landmark)
    if (sick > 0) {
        if (!hasClinic) return { role: "clinic", reason: "sick" };
        if (!hasHospital && !UNIQUE_LANDMARKS.has("already-checked")) {
            return { role: "hospital", reason: "sick" };
        }
    }

    // 6. Fires / thieves
    if (fireRisk && !hasFire) return { role: "fire-station", reason: "fire" };
    if (crimeRisk && !(stats.counts["police-station"] || 0)) return { role: "police-station", reason: "crime" };

    // 7. Ratio-balanced growth up to town-rules size caps
    if (stats.total >= SIZE_LIMITS["major-city"].max) return null;

    // Keep homes >= 55% so checkTown always passes even as the town grows
    const targetHomes = Math.ceil((stats.total + 1) * 0.56);
    if (stats.homes < targetHomes) {
        return { role: "home", reason: "growth-homes" };
    }
    if (!hasSchool && stats.total >= 11) {
        return { role: "school", reason: "growth-school" };
    }
    if (!hasFire && stats.total >= 16) {
        return { role: "fire-station", reason: "growth-fire" };
    }
    if (stats.shops < Math.max(1, Math.floor((stats.total + 1) * 0.14))) {
        return { role: "shop", reason: "growth-shop" };
    }
    if (stats.work < Math.max(1, Math.floor((stats.total + 1) * 0.13))) {
        return { role: "farm", reason: "growth-work" };
    }
    if (stats.daysOut < 1 && stats.total >= 19) {
        return { role: "park", reason: "growth-park" };
    }
    return { role: "home", reason: "growth-homes" };
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh, pad = 0) {
    return ax < bx + bw + pad
        && ax + aw + pad > bx
        && ay < by + bh + pad
        && ay + ah + pad > by;
}

function pointNearList(x, y, list, minDist) {
    if (!Array.isArray(list)) return false;
    for (const p of list) {
        if (!p) continue;
        const px = Array.isArray(p) ? p[0] : (p.x ?? 0);
        const py = Array.isArray(p) ? p[1] : (p.y ?? 0);
        if (Math.hypot(px - x, py - y) < minDist) return true;
    }
    return false;
}

function overlapsTileList(x, y, size, list) {
    if (!Array.isArray(list)) return false;
    for (const t of list) {
        if (!t) continue;
        const tx = Array.isArray(t) ? t[0] : (t.x ?? 0);
        const ty = Array.isArray(t) ? t[1] : (t.y ?? 0);
        const tw = t.w ?? 1;
        const th = t.h ?? 1;
        if (rectsOverlap(x, y, size, size, tx, ty, tw, th, 0)) return true;
    }
    return false;
}

/**
 * Checks whether placing a building at (x, y) would narrow a 3-tile corridor
 * inside `corridors` (`[{ x, y, w, h }]`) below BUILDER_PASSAGE_WIDTH.
 */
export function wouldCloseThreeTileWay(x, y, size, context = {}) {
    const corridors = context?.corridors;
    if (!Array.isArray(corridors)) return false;
    for (const c of corridors) {
        if (!c) continue;
        const cw = c.w ?? BUILDER_PASSAGE_WIDTH;
        const ch = c.h ?? BUILDER_PASSAGE_WIDTH;
        if (rectsOverlap(x, y, size, size, c.x, c.y, cw, ch, 0)) {
            return true;
        }
    }
    return false;
}

const DENSITY_UPGRADE_LADDER = Object.freeze({
    tent: Object.freeze({ nextHousingTier: "home", nextStoreys: 1, health: 100 }),
    home: Object.freeze({ nextHousingTier: "flats", nextStoreys: 2, health: 160 }),
    flats: Object.freeze({ nextHousingTier: "high-block", nextStoreys: 4, health: 240 })
});

function isPlacementAllowed(
    town,
    role,
    x,
    y,
    context = {},
    ignoreBuildingId = null,
    ignoreEntityIds = null,
    w = BUILDING_SIZE,
    h = BUILDING_SIZE
) {
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;

    // 1. Never within 12 tiles of a player's base
    if (pointNearList(cx, cy, context.playerBases, MIN_BASE_DISTANCE)) return false;

    // 2. Player's active site takes priority
    if (pointNearList(cx, cy, context.playerSites, PLAYER_SITE_YIELD_RADIUS)) return false;

    // 3. Never on seams (except town's own mine TW44), seeps, crystals, or main roads
    if (role !== "town-mine" && overlapsTileList(x, y, Math.max(w, h), context.seams)) return false;
    if (overlapsTileList(x, y, Math.max(w, h), context.seeps)) return false;
    if (overlapsTileList(x, y, Math.max(w, h), context.crystals)) return false;
    if (overlapsTileList(x, y, Math.max(w, h), context.mainRoads)) return false;

    // 4. Never close a 3-tile builder passage
    if (wouldCloseThreeTileWay(x, y, Math.max(w, h), context)) return false;

    // 5. Dry, level ground clear of water, shore, cliff, step, road, bridge, crystal, pit, seam, with foot way to square
    if (context.tileMap) {
        const sq = town?.squarePos || town?.layout?.center || (town && Number.isFinite(town.x) ? { x: town.x, y: town.y } : null);
        if (!isTownPlotBuildable(context.tileMap, Math.round(x), Math.round(y), w, h, {
            role,
            squarePos: sq,
            seams: context.seams,
            seeps: context.seeps,
            crystals: context.crystals,
            stripMines: context.stripMines,
            ignoreEntityIds
        })) {
            return false;
        }
    }

    // 6. Never overlap existing buildings; respect dirty-work downwind separation
    const buildings = Array.isArray(town?.layout?.buildings) ? town.layout.buildings : [];
    const isDirty = DIRTY_ROLES.has(role);
    for (const b of buildings) {
        if (!b || (typeof b.health === "number" && b.health <= 0)) continue;
        if (ignoreBuildingId !== null && b.id === ignoreBuildingId) continue;
        const bx = Number(b.x) || 0;
        const by = Number(b.y) || 0;
        const bw = Number(b.w) || BUILDING_SIZE;
        const bh = Number(b.h) || BUILDING_SIZE;
        if (rectsOverlap(x, y, w, h, bx, by, bw, bh, 0.5)) return false;

        if (isDirty) {
            const d = Math.hypot((bx + bw * 0.5) - cx, (by + bh * 0.5) - cy);
            const r = b.role || b.buildingType || "";
            if ((r === "school" || r === "hospital" || r === "clinic") && d < DIRTY_CARE_MIN_DIST) return false;
            if ((b.category === "homes" || r === "home") && d < DIRTY_HOME_MIN_DIST) return false;
        }
    }

    if (context.tileMap && ignoreBuildingId === null) {
        const px = Math.round(x);
        const py = Math.round(y);
        const townsToGuard = Array.isArray(context.match?.neutralTowns)
            ? context.match.neutralTowns
            : [town];
        for (const other of townsToGuard) {
            if (!other) continue;
            const ob = Array.isArray(other.layout?.buildings) ? other.layout.buildings : [];
            if (ob.length === 0) continue;
            const sq = other.squarePos || other.layout?.center || (Number.isFinite(other.x) ? { x: other.x, y: other.y } : null);
            if (!sq) continue;
            if (other !== town && Math.max(Math.abs(px - sq.x), Math.abs(py - sq.y)) > 40) continue;
            if (!keepsBuildingsConnectedToSquare(context.tileMap, px, py, w, h, sq, ob)) {
                return false;
            }
        }
    }

    return true;
}

/**
 * Find a valid grid-aligned, street-adjacent site around the town square.
 * When `context.tileMap` is provided and the 3-tile grid finds no dry land plot,
 * falls back to a 1-tile perimeter spiral search so coastal/island towns can
 * use irregular dry pockets without ever touching water, cliffs, or roads.
 */
export function findValidBuildSite(town, role, context = {}, preferred = null) {
    if (!town) return null;
    const ignoreId = preferred?.replaceId ?? null;
    const ignoreEntityIds = preferred?.replaceEntityId != null ? [preferred.replaceEntityId] : null;

    if (preferred && Number.isFinite(preferred.x) && Number.isFinite(preferred.y)) {
        const pw = Number(preferred.w) || BUILDING_SIZE;
        const ph = Number(preferred.h) || BUILDING_SIZE;
        if (isPlacementAllowed(town, role, preferred.x, preferred.y, context, ignoreId, ignoreEntityIds, pw, ph)) {
            return { x: preferred.x, y: preferred.y, w: pw, h: ph };
        }
    }

    const originX = Math.round(Number(town.squarePos?.x ?? town.x ?? 64));
    const originY = Math.round(Number(town.squarePos?.y ?? town.y ?? 64));
    const isDirty = DIRTY_ROLES.has(role);

    // Primary 3-tile grid spiral keeping 3-tile main road bands & 2-tile side streets clear
    const minRadius = isDirty ? DIRTY_CARE_MIN_DIST : 3;
    const maxRadius = 28;
    for (let r = minRadius; r <= maxRadius; r += 3) {
        for (let dx = -r; dx <= r; dx += 3) {
            for (let dy = -r; dy <= r; dy += 3) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                // Keep central 3-tile main road clear horizontally & vertically through square
                if (Math.abs(dx) < 2 || Math.abs(dy) < 2) continue;
                const candX = originX + dx;
                const candY = originY + dy;
                if (isDirty && dx < 0) continue; // downwind default = east (+x)
                if (isPlacementAllowed(town, role, candX, candY, context, ignoreId, ignoreEntityIds)) {
                    return { x: candX, y: candY, w: BUILDING_SIZE, h: BUILDING_SIZE };
                }
            }
        }
    }

    // Secondary 1-tile perimeter search when a real tileMap constrains dry pockets
    if (context.tileMap) {
        const fineMax = 26;
        for (let r = minRadius; r <= fineMax; r += 1) {
            for (let dx = -r; dx <= r; dx += 1) {
                for (let dy = -r; dy <= r; dy += 1) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                    if (Math.abs(dx) < 2 || Math.abs(dy) < 2) continue;
                    const candX = originX + dx;
                    const candY = originY + dy;
                    if (isDirty && dx < 0) continue;
                    if (isPlacementAllowed(town, role, candX, candY, context, ignoreId, ignoreEntityIds)) {
                        return { x: candX, y: candY, w: BUILDING_SIZE, h: BUILDING_SIZE };
                    }
                }
            }
        }
    }

    return null;
}

/**
 * When no open dry plot remains, find an intact residential building on valid
 * dry land that can be rebuilt taller/denser in place (`tent -> home -> flats -> high-block`).
 */
export function findDensificationSite(town, context = {}) {
    const buildings = Array.isArray(town?.layout?.buildings) ? town.layout.buildings : [];
    for (const b of buildings) {
        if (!b || (typeof b.health === "number" && b.health <= 0)) continue;
        const isTent = b.role === "tent" || b.buildingType === "family-tent";
        const isHome = isTent || b.role === "home" || b.category === "homes";
        if (!isHome) continue;
        const currentTier = isTent ? "tent" : (b.housingTier || "home");
        const upgrade = DENSITY_UPGRADE_LADDER[currentTier];
        if (!upgrade) continue;
        const bx = Math.round(Number(b.x) || 0);
        const by = Math.round(Number(b.y) || 0);
        const bw = Number(b.w) || BUILDING_SIZE;
        const bh = Number(b.h) || BUILDING_SIZE;
        const ignoreEntityIds = b.entityId != null ? [b.entityId] : null;
        if (!isPlacementAllowed(town, "home", bx, by, context, b.id, ignoreEntityIds, bw, bh)) {
            continue;
        }
        return {
            x: bx,
            y: by,
            w: bw,
            h: bh,
            replaceId: b.id,
            replaceEntityId: b.entityId ?? null,
            nextHousingTier: upgrade.nextHousingTier,
            nextStoreys: upgrade.nextStoreys,
            nextHealth: upgrade.health
        };
    }
    return null;
}

function countActiveSitesOnMap(match) {
    if (!match || !Array.isArray(match.neutralTowns)) return 0;
    let total = 0;
    for (const t of match.neutralTowns) {
        if (t?.builderState?.activeSite) total += 1;
    }
    return total;
}

function completeActiveSite(town, bs, context = {}) {
    const site = bs.activeSite;
    if (!site) return null;
    if (!town.layout) town.layout = { buildings: [] };
    if (!Array.isArray(town.layout.buildings)) town.layout.buildings = [];

    const w = Number(site.w) || BUILDING_SIZE;
    const h = Number(site.h) || BUILDING_SIZE;
    const existing = site.replaceId
        ? town.layout.buildings.find((b) => b && b.id === site.replaceId)
        : null;
    const ignoreEntityIds = [];
    if (site.replaceEntityId != null) ignoreEntityIds.push(site.replaceEntityId);
    if (existing?.entityId != null && !ignoreEntityIds.includes(existing.entityId)) {
        ignoreEntityIds.push(existing.entityId);
    }

    // Re-check plot validity at completion for every town build (TW58)
    if (!isPlacementAllowed(
        town,
        site.role,
        site.x,
        site.y,
        context,
        site.replaceId ?? null,
        ignoreEntityIds.length > 0 ? ignoreEntityIds : null,
        w,
        h
    )) {
        bs.activeSite = null;
        bs.currentBuild = "None";
        bs.pausedReason = null;
        return { cancelled: true, reason: "invalid-plot" };
    }

    const id = site.replaceId || `${town.id || "town"}-b-${bs._nextBuildingSeq++}`;
    const isDensify = Boolean(site.replaceId && site.nextHousingTier);
    const role = isDensify ? "home" : site.role;
    const health = isDensify
        ? (DENSITY_UPGRADE_LADDER[existing?.role === "tent" ? "tent" : (existing?.housingTier || "home")]?.health || 160)
        : 100;
    const building = {
        ...(isDensify && existing ? existing : null),
        id,
        buildingType: isDensify
            ? (existing?.buildingType || "terrace-house")
            : (site.buildingType || (role === "home" ? "terrace-house" : role)),
        role,
        category: ROLE_TO_CATEGORY[role] || "publicAndFaith",
        x: site.x,
        y: site.y,
        w,
        h,
        health,
        maxHealth: health,
        damageState: "intact",
        ...(isDensify ? {
            housingTier: site.nextHousingTier,
            storeys: site.nextStoreys || 2,
            replacedEntityId: site.replaceEntityId ?? existing?.entityId ?? null
        } : null)
    };

    if (site.ruinId !== null && site.ruinId !== undefined) {
        bs.ruins = bs.ruins.filter((r) => r.id !== site.ruinId);
    }
    if (site.replaceId) {
        const idx = town.layout.buildings.findIndex((b) => b && b.id === site.replaceId);
        if (idx >= 0) town.layout.buildings[idx] = building;
        else town.layout.buildings.push(building);
    } else {
        town.layout.buildings.push(building);
        if (!Array.isArray(town.buildingIds)) town.buildingIds = [];
        town.buildingIds.push(id);
    }

    bs.builtCount += 1;
    bs.activeSite = null;
    bs.pausedReason = null;
    bs.noRoomLeft = false;
    bs._noRoomStamp = null;
    bs.currentBuild = "None";
    bs.nextBuild = "None";
    bs.nextReason = "";
    bs.sizeTier = sizeTierForCount(town.layout.buildings.filter((b) => b && !(typeof b.health === "number" && b.health <= 0)).length);
    town.size = bs.sizeTier;

    if (town.serviceState) town.serviceState.dirty = true;
    if (typeof context.onBuildingComplete === "function") {
        context.onBuildingComplete(town, building);
    }
    return building;
}

/**
 * Step a single town's construction site (cart -> scaffolding -> hammering -> complete).
 */
export function stepTownBuilder(town, dtSec, context = {}) {
    if (!town) return null;
    if (!town.builderState) initTownBuilder(town);
    const bs = town.builderState;
    const dt = Math.max(0, Number(dtSec) || 0);
    bs.simClockSec = Math.round((bs.simClockSec + dt) * 100) / 100;

    if (bs.cooldownSec > 0 && !bs.activeSite) {
        bs.cooldownSec = Math.max(0, bs.cooldownSec - dt);
    }

    const inDanger = Boolean(context.danger || town.reactionState?.mode === "danger");
    const stock = getStock(town, context);

    // If a site is already in progress, advance or pause it
    if (bs.activeSite) {
        const site = bs.activeSite;
        if (inDanger) {
            bs.pausedReason = "danger";
            return { status: "paused", reason: "danger", site };
        }
        if (!site.materialsDelivered) {
            const cost = BUILD_COST[site.role] || BUILD_COST.home;
            if (!canAfford(stock, cost)) {
                bs.pausedReason = "no-materials";
                return { status: "paused", reason: "no-materials", site };
            }
            spendStock(stock, cost);
            site.materialsDelivered = true;
        }
        bs.pausedReason = null;
        if (dt > 0) {
            site.progressSec = Math.min(site.durationSec, site.progressSec + dt);
            const pct = site.progressSec / Math.max(1, site.durationSec);
            site.phase = pct < 0.2 ? "cart-delivering" : (pct < 0.5 ? "scaffolding" : "hammering");
            if (site.progressSec >= site.durationSec) {
                const completed = completeActiveSite(town, bs, context);
                bs.cooldownSec = context.cooldownSec ?? 0;
                if (completed?.cancelled) {
                    return { status: "cancelled", reason: completed.reason };
                }
                return { status: "completed", building: completed };
            }
        }
        return { status: "building", site };
    }

    // Start a new site if allowed
    if (inDanger || bs.cooldownSec > 0) return { status: "idle" };
    if (context.match && countActiveSitesOnMap(context.match) >= MAX_SITES_ON_MAP) {
        return { status: "map-cap" };
    }

    const tm = context.tileMap;
    const bCount = Array.isArray(town.layout?.buildings) ? town.layout.buildings.length : 0;
    const rCount = Array.isArray(bs.ruins) ? bs.ruins.length : 0;
    const roomStamp = tm
        ? `${tm._terrainVersion || 0}:${tm._flagVersion || 0}:${tm._occupancyVersion || 0}:${bCount}:${rCount}`
        : null;
    if (bs.noRoomLeft && roomStamp !== null && bs._noRoomStamp === roomStamp) {
        return { status: "no-site", reason: "no-room" };
    }

    let need = null;
    let pos = null;
    let cost = null;
    const maxAttempts = (Array.isArray(bs.ruins) ? bs.ruins.length : 0) + 1;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        need = chooseNextBuildingNeed(town, context);
        if (!need) return { status: "idle" };
        if (UNIQUE_LANDMARKS.has(need.role)) {
            const exists = (town.layout?.buildings || []).some((b) => b && (b.role === need.role || b.buildingType === need.role));
            if (exists) return { status: "idle" };
        }

        cost = BUILD_COST[need.role] || BUILD_COST.home;
        if (!canAfford(stock, cost)) {
            bs.pausedReason = "no-materials";
            return { status: "waiting-materials", need };
        }

        pos = findValidBuildSite(town, need.role, context, need);
        if (!pos && need.ruinId !== null && need.ruinId !== undefined) {
            bs.ruins = bs.ruins.filter((r) => r.id !== need.ruinId);
            need = null;
            continue;
        }
        break;
    }

    if (!need) return { status: "idle" };
    if (!pos && (need.role === "home" || need.role === "tent")) {
        pos = findDensificationSite(town, context);
    }
    if (!pos) {
        bs.noRoomLeft = true;
        bs._noRoomStamp = roomStamp;
        bs.pausedReason = "no-room";
        bs.currentBuild = "Stopped";
        bs.nextBuild = "None";
        bs.nextReason = "No dry buildable land left";
        return { status: "no-site", reason: "no-room", need };
    }

    spendStock(stock, cost);
    bs.activeSite = {
        role: pos.nextHousingTier ? "home" : need.role,
        buildingType: pos.nextHousingTier ? null : (need.buildingType || null),
        reason: pos.nextHousingTier ? "densify-home" : need.reason,
        ruinId: need.ruinId ?? null,
        replaceId: pos.replaceId ?? need.replaceId ?? null,
        replaceEntityId: pos.replaceEntityId ?? need.replaceEntityId ?? null,
        nextHousingTier: pos.nextHousingTier ?? null,
        nextStoreys: pos.nextStoreys ?? null,
        x: pos.x,
        y: pos.y,
        w: pos.w || BUILDING_SIZE,
        h: pos.h || BUILDING_SIZE,
        phase: "cart-delivering",
        progressSec: 0,
        durationSec: BUILD_TIME_SEC[need.role] || 90,
        materialsDelivered: true
    };
    bs.noRoomLeft = false;
    bs._noRoomStamp = null;
    bs.pausedReason = null;
    bs.currentBuild = pos.nextHousingTier || need.role;
    bs.nextReason = pos.nextHousingTier ? "No open plots left; building taller on town land" : (need.reason || "");
    return { status: "started", site: bs.activeSite };
}

export function stepAllTownBuilders(match, dtSec, context = {}) {
    if (!match || !Array.isArray(match.neutralTowns)) return;
    for (const town of match.neutralTowns) {
        if (!town) continue;
        stepTownBuilder(town, dtSec, { ...context, match });
    }
}

/**
 * Refugees may found a new village at a fair place — at most 2 in a match.
 */
export function tryFoundRefugeeVillage(match, { x, y, name = "New Village" } = {}, context = {}) {
    if (!match) return { founded: false, reason: "no-match" };
    if (!Array.isArray(match.neutralTowns)) match.neutralTowns = [];
    const current = Number(match.foundedVillagesCount) || 0;
    if (current >= MAX_FOUNDED_VILLAGES) {
        return { founded: false, reason: "cap-reached" };
    }
    if (pointNearList(x, y, context.playerBases, MIN_BASE_DISTANCE)) {
        return { founded: false, reason: "too-close-to-base" };
    }
    if (pointNearList(x, y, match.neutralTowns, MIN_REFUGEE_TOWN_DISTANCE)) {
        return { founded: false, reason: "too-close-to-town" };
    }

    let vx = Math.round(x);
    let vy = Math.round(y);
    if (context.tileMap) {
        const villageFits = (cx, cy) => {
            const sq = { x: cx, y: cy };
            return isTownPlotBuildable(context.tileMap, cx - 3, cy - 2, 2, 2, { role: "tent", squarePos: sq, seams: context.seams, seeps: context.seeps, crystals: context.crystals, stripMines: context.stripMines })
                && isTownPlotBuildable(context.tileMap, cx + 2, cy - 2, 2, 2, { role: "tent", squarePos: sq, seams: context.seams, seeps: context.seeps, crystals: context.crystals, stripMines: context.stripMines })
                && isTownPlotBuildable(context.tileMap, cx, cy + 1, 2, 2, { role: "well", squarePos: sq, seams: context.seams, seeps: context.seeps, crystals: context.crystals, stripMines: context.stripMines });
        };
        let ok = villageFits(vx, vy);
        for (let r = 1; r <= 8 && !ok; r++) {
            for (let dy = -r; dy <= r && !ok; dy++) {
                for (let dx = -r; dx <= r && !ok; dx++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                    const cx = vx + dx;
                    const cy = vy + dy;
                    if (pointNearList(cx, cy, context.playerBases, MIN_BASE_DISTANCE)) continue;
                    if (pointNearList(cx, cy, match.neutralTowns, MIN_REFUGEE_TOWN_DISTANCE)) continue;
                    if (villageFits(cx, cy)) {
                        vx = cx;
                        vy = cy;
                        ok = true;
                    }
                }
            }
        }
        if (!ok) return { founded: false, reason: "no-dry-land" };
    } else if (!isPlacementAllowed({ layout: { buildings: [] } }, "tent", vx, vy, context)) {
        return { founded: false, reason: "blocked-site" };
    }

    const id = `refugee-village-${current + 1}`;
    const town = {
        id,
        name,
        x: vx,
        y: vy,
        squarePos: { x: vx, y: vy },
        radius: 8,
        size: "village",
        food: 50,
        lit: false,
        trust: {},
        stationPad: { x: vx - 2, y: vy },
        substationPad: { x: vx + 2, y: vy },
        buildingIds: [`${id}-tent-1`, `${id}-tent-2`, `${id}-well-1`],
        layout: {
            buildings: [
                { id: `${id}-tent-1`, buildingType: "family-tent", role: "tent", category: "homes", x: vx - 3, y: vy - 2, w: 2, h: 2, health: 100 },
                { id: `${id}-tent-2`, buildingType: "family-tent", role: "tent", category: "homes", x: vx + 2, y: vy - 2, w: 2, h: 2, health: 100 },
                { id: `${id}-well-1`, buildingType: "covered-well", role: "well", category: "publicAndFaith", x: vx, y: vy + 1, w: 2, h: 2, health: 100 }
            ]
        }
    };
    initTownBuilder(town, { sizeTier: "village" });
    match.neutralTowns.push(town);
    match.foundedVillagesCount = current + 1;
    return { founded: true, town };
}

export function serializeTownBuilder(town) {
    if (!town?.builderState) return null;
    const { _noRoomStamp, ...plain } = town.builderState;
    void _noRoomStamp;
    return JSON.parse(JSON.stringify(plain));
}

export function restoreTownBuilder(town, saved) {
    if (!town) return null;
    town.builderState = saved ? JSON.parse(JSON.stringify(saved)) : null;
    return town.builderState;
}

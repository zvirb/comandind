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

export function isCivilianPlayerFaction(faction) {
    return faction === CIVILIAN_PLAYER_FACTION;
}

/** Resolve a catalog id (`n-1950-*`) or role name to `{ spriteId, role, width, height, health }`. */
export function resolveCivilianBuildingSpec(targetOrId) {
    const key = String(targetOrId || "home");
    let def = CIVILIAN_BUILDING_CATALOG[key] || CIVILIAN_BUILDING_CATALOG[`n-1950-${key}`];
    if (!def) {
        const wanted = key === "house" ? "home" : key;
        def = Object.values(CIVILIAN_BUILDING_CATALOG).find((d) => d.role === wanted && d.climate !== "desert")
            || Object.values(CIVILIAN_BUILDING_CATALOG).find((d) => d.role === wanted)
            || null;
    }
    if (!def) {
        return { spriteId: null, role: key, width: 2, height: 2, health: 250 };
    }
    return {
        spriteId: def.id,
        role: def.role,
        width: def.sizeTiles?.[0] || 2,
        height: def.sizeTiles?.[1] || 2,
        health: def.health || 250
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

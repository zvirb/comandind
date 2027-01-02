/**
 * Streets between buildings (B19): how much room a building leaves to the ones beside it, which ones may
 * touch, and whether vehicles can still get out of a factory once something new stands there.
 *
 * Pure module: no DOM, PIXI, wall-clock timers or Math.random.
 */

import { hasBuildingCapability, roleOf } from "../../data/capabilities.js";
import { extractFriendlyBuildingFootprints, guardsRim } from "./placementRules.js";
import { isPartDefinition } from "./BuildingParts.js";
import { DIR_X as STEP_X, DIR_Y as STEP_Y, gateClassFor } from "../../pathfinding/NavMap.js";
import { hasWayOut, placesAround } from "./unitExit.js";

/** Tiles a computer player leaves between two buildings, and on the side where vehicles come out. */
export const STREET_TILES = 2;
export const EXIT_STREET_TILES = 3;
/** The lane that the player's ghost snaps to, and how far it looks for one. */
export const SNAP_LANE_TILES = 1;
export const SNAP_REACH_TILES = 2;
/** What a missing tile of street costs in a computer player's choice: a place this many tiles further away is as good. */
export const TIGHT_TILE_COST = 12;
/** The width of the widest vehicles, in tiles: what fits them lets every other one through too. */
const WIDEST_VEHICLE_TILES = 3;

/** Walls, fences, guns, lights, poles and parts of another building stand wall to wall. */
export function mayTouch(buildingType, buildingDefs) {
    const def = buildingDefs?.get?.(buildingType) ?? null;
    return guardsRim(buildingType, def)
        || Boolean(isPartDefinition(def))
        || hasBuildingCapability(buildingType, "wall", buildingDefs)
        || /(^|-)(light|lamp|pole|pylon)($|-)/.test(String(buildingType || ""));
}

export function sendsOutVehicles(buildingType, buildingDefs) {
    return hasBuildingCapability(buildingType, "build-vehicles", buildingDefs);
}

/** Free tiles between two footprints, 0 when they touch, also at a corner. */
export function laneBetween(a, b) {
    const dx = Math.max(b.tx - a.tx - a.width, a.tx - b.tx - b.width, 0);
    const dy = Math.max(b.ty - a.ty - a.height, a.ty - b.ty - b.height, 0);
    return Math.max(dx, dy);
}

/** True when `b` lies in front (south) of `a`, closer than the street vehicles need to come out. */
function crampsFront(a, b) {
    const gap = b.ty - a.ty - a.height;
    return gap >= 0 && gap < EXIT_STREET_TILES && b.tx < a.tx + a.width && b.tx + b.width > a.tx;
}

/** How many tiles of street a footprint takes away from its neighbours and itself; 0 is a place with streets all round. */
export function missingStreet(footprint, buildingType, neighbours, buildingDefs) {
    if (mayTouch(buildingType, buildingDefs)) return 0;
    const isFactory = sendsOutVehicles(buildingType, buildingDefs);
    let missing = 0;
    for (const other of neighbours) {
        const gap = laneBetween(footprint, other);
        if (gap >= EXIT_STREET_TILES || mayTouch(other.buildingType, buildingDefs)) continue;
        const inFront = (isFactory && crampsFront(footprint, other))
            || (sendsOutVehicles(other.buildingType, buildingDefs) && crampsFront(other, footprint));
        // A tile short in front of a factory is worse than one between two walls: everything it builds drives there
        missing += inFront ? 2 * (EXIT_STREET_TILES - gap) : Math.max(0, STREET_TILES - gap);
    }
    return missing;
}

/**
 * How much a place suits what a building is for, in tiles of distance, lower is better: power at the back,
 * factories towards the way out (the middle of the map), stores beside a railway station.
 */
export function useOfPlace({ buildingType, buildingDefs, x, y, center, tileMap, neighbours = [] }) {
    const { tileSize } = tileMap;
    const role = roleOf(buildingType, buildingDefs, null, "buildings") ?? buildingType;
    const vx = tileMap.width * tileSize / 2 - center.x;
    const vy = tileMap.height * tileSize / 2 - center.y;
    const length = Math.hypot(vx, vy) || 1;
    const forward = ((x - center.x) * vx + (y - center.y) * vy) / length / tileSize;
    if (role === "power" || role === "power-adv") return forward * 0.35;
    if (sendsOutVehicles(buildingType, buildingDefs)) return -forward * 0.35;
    const isStore = role === "silo" || /(^|-)(store|dump|depot|warehouse|vault)$/.test(buildingType);
    if (!isStore) return 0;
    let nearest = Infinity;
    for (const other of neighbours) {
        if (!/(rail|train)-station/.test(other.buildingType) && roleOf(other.buildingType, buildingDefs, null, "buildings") !== "rail-station") continue;
        nearest = Math.min(nearest, Math.hypot(other.tx + other.width / 2 - x / tileSize, other.ty + other.height / 2 - y / tileSize));
    }
    return Number.isFinite(nearest) ? nearest * 0.5 : 0;
}

/** The map for vehicles as it will be once `footprints` are built over. */
function withBuilt(layer, footprints) {
    const { width } = layer;
    const isFree = (x, y) => footprints.every((f) => x >= f.tx + f.width || x + width <= f.tx || y >= f.ty + f.height || y + width <= f.ty);
    return {
        mapWidth: layer.mapWidth,
        mapHeight: layer.mapHeight,
        fits: (x, y) => layer.fits(x, y) && isFree(x, y),
        // Straight steps only: the tile stepped onto is all that is newly covered
        canStep: (x, y, d) => layer.canStep(x, y, d) && isFree(x + STEP_X[d], y + STEP_Y[d])
    };
}

/** The ground for the widest vehicles of `side`, which drive through the gates of their own. */
const groundFor = (nav, size, side) => nav.layer(side && nav.hasGatesFor?.(side) ? gateClassFor("tracked", side) : "tracked", size);

/**
 * Where the widest vehicles leave a building, as `{ tx, ty, size, dx, dy }` (top left tile and the way from
 * there), once the footprints in `built` stand too. Null when nothing gets out. Units in the way don't count.
 */
export function wayOutOf(nav, building, built = [], size = WIDEST_VEHICLE_TILES, side = null) {
    const layer = withBuilt(groundFor(nav, size, side), built);
    const place = placesAround(building, size).find(({ ax, ay }) => layer.fits(ax, ay) && hasWayOut(layer, ax, ay));
    return place ? { tx: place.ax, ty: place.ay, size, dx: place.dx, dy: place.dy } : null;
}

/** Further away than this a new building can't close a factory's way out by itself. */
const CLOSES_WITHIN_TILES = 12;

/**
 * The buildings whose way out for vehicles a new one would close: neighbours that have one now and would have
 * none, and the new building itself when nothing could leave it.
 */
export function closedWaysOut(nav, footprint, buildingType, neighbours, buildingDefs, side = null) {
    if (!nav) return [];
    const closed = neighbours.filter((other) => sendsOutVehicles(other.buildingType, buildingDefs)
        && laneBetween(footprint, other) <= CLOSES_WITHIN_TILES
        && !wayOutOf(nav, other, [footprint], undefined, side) && wayOutOf(nav, other, [], undefined, side));
    if (sendsOutVehicles(buildingType, buildingDefs) && !wayOutOf(nav, footprint, [footprint], undefined, side)) closed.push({ ...footprint, buildingType });
    return closed;
}

/** The same for a stretch of wall, which may close a way out that none of its pieces closes alone (B06). */
export function waysOutClosedBy(nav, pieces, neighbours, buildingDefs, side = null) {
    if (!nav || pieces.length === 0) return [];
    return neighbours.filter((other) => sendsOutVehicles(other.buildingType, buildingDefs)
        && pieces.some((piece) => laneBetween(piece, other) <= CLOSES_WITHIN_TILES)
        && !wayOutOf(nav, other, pieces, undefined, side) && wayOutOf(nav, other, [], undefined, side));
}

/** Where the player's ghost goes: the nearest good place with a lane round it, or the place itself. */
export function snapToLane(footprint, buildingType, neighbours, buildingDefs, isGood) {
    if (mayTouch(buildingType, buildingDefs)) return footprint;
    const others = neighbours.filter((other) => laneBetween(footprint, other) <= SNAP_REACH_TILES + SNAP_LANE_TILES
        && !mayTouch(other.buildingType, buildingDefs));
    const hasLane = (spot) => others.every((other) => laneBetween(spot, other) >= SNAP_LANE_TILES);
    if (hasLane(footprint)) return footprint;
    const spots = [];
    for (let dy = -SNAP_REACH_TILES; dy <= SNAP_REACH_TILES; dy++) {
        for (let dx = -SNAP_REACH_TILES; dx <= SNAP_REACH_TILES; dx++) {
            const spot = { ...footprint, tx: footprint.tx + dx, ty: footprint.ty + dy };
            if (hasLane(spot)) spots.push({ spot, away: dx * dx + dy * dy });
        }
    }
    spots.sort((a, b) => a.away - b.away || a.spot.ty - b.spot.ty || a.spot.tx - b.spot.tx);
    return spots.find(({ spot }) => isGood(spot))?.spot ?? footprint;
}

/** Places a computer player looks at, best first, before it gives up on one that leaves every way out open. */
const TRIED_PLACES = 60;

/**
 * How a computer player weighs places for one building: `costOf(tx, ty, center)` in tiles of distance, to add
 * to a place's score, and `choose(places)` for the best of `{ tx, ty, score }` that closes no way out.
 */
export function streetPlan(baseSystem, side, buildingType) {
    const { tileMap, buildingDefs, pathfinding } = baseSystem;
    const def = buildingDefs.get(buildingType);
    const width = Math.max(1, Math.trunc(Number(def.width) || 1));
    const height = Math.max(1, Math.trunc(Number(def.height) || 1));
    const neighbours = extractFriendlyBuildingFootprints(baseSystem.world, side, tileMap.tileSize, buildingDefs);
    const at = (tx, ty) => ({ tx, ty, width, height });
    return {
        missingAt: (tx, ty) => missingStreet(at(tx, ty), buildingType, neighbours, buildingDefs),
        costOf: (tx, ty, center) => missingStreet(at(tx, ty), buildingType, neighbours, buildingDefs) * TIGHT_TILE_COST
            + useOfPlace({
                buildingType, buildingDefs, center, tileMap, neighbours,
                x: (tx + width / 2) * tileMap.tileSize, y: (ty + height / 2) * tileMap.tileSize
            }),
        choose: (places) => {
            const rounded = ({ score }) => Math.round(score * 1e6);
            places.sort((a, b) => rounded(a) - rounded(b) || a.ty - b.ty || a.tx - b.tx);
            return places.slice(0, TRIED_PLACES)
                .find(({ tx, ty }) => closedWaysOut(pathfinding?.nav, at(tx, ty), buildingType, neighbours, buildingDefs, side).length === 0) ?? null;
        }
    };
}

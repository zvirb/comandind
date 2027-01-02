/**
 * Helipads and the free way that a helicopter needs to one (B22, docs/gameplay/runways.md).
 *
 * A pad that belongs to an airfield is one of its places. Beside any other building,
 * or alone, it is a landing place by itself and `UnitComponent.parkedAirfieldId` may
 * be the pad. A helicopter comes in and leaves over one side of the pad, where two
 * tiles hold nothing taller than a wall.
 *
 * Deterministic: no DOM, PIXI, wall-clock timers or Math.random().
 */

import { TERRAIN } from "../../map/TileMap.js";
import { BuildingComponent, HealthComponent } from "../Component.js";
import { buildingMatchesParentRole, canonicalBuildingRole, footprintOfEntity } from "./BuildingParts.js";

/** The way in reaches this far out from the pad. */
export const WAY_TILES = 2;
/** Where a helicopter comes in when all sides are free. */
export const WAYS = Object.freeze([
    { dx: 0, dy: 1, name: "south" }, { dx: 1, dy: 0, name: "east" }, { dx: -1, dy: 0, name: "west" }, { dx: 0, dy: -1, name: "north" }
].map(Object.freeze));
/** Share of the fuel a second that a pad gives without a fuel store. */
const DEFAULT_FUEL_RATE = 0.5;

const TALL_GROUND = new Set([TERRAIN.TREES, TERRAIN.CLIFF]);

const overlaps = (a, b) => a.tx < b.tx + b.width && b.tx < a.tx + a.width && a.ty < b.ty + b.height && b.ty < a.ty + a.height;
const defOf = (entity, buildingDefs) => buildingDefs?.get?.(entity?.getComponent?.(BuildingComponent)?.buildingType) ?? null;

export const isHelipad = (entity, buildingDefs) => (defOf(entity, buildingDefs)?.partEffects?.heliPads ?? 0) > 0;

/** The building that a pad belongs to, or null. */
export function ownerOfPad(world, pad) {
    const id = pad.getComponent(BuildingComponent).attachedToId ?? null;
    const owner = id === null ? null : world.getEntityById(id);
    return owner?.active && !owner.getComponent(HealthComponent)?.isDead ? owner : null;
}

/** A pad that no airfield looks after. */
export function isLonePad(world, entity, buildingDefs) {
    if (!isHelipad(entity, buildingDefs)) return false;
    const owner = ownerOfPad(world, entity);
    return !owner || !buildingMatchesParentRole(owner, ["airfield"], buildingDefs);
}

/** What the building beside it makes of a pad: `partEffects.beside` of its data, by the role of that building. */
export function padWork(world, pad, buildingDefs) {
    const owner = ownerOfPad(world, pad);
    const beside = defOf(pad, buildingDefs)?.partEffects?.beside;
    const role = owner && canonicalBuildingRole(owner, buildingDefs);
    return { fuelRate: DEFAULT_FUEL_RATE, mends: false, ...beside?.[role] };
}

const stripOf = ({ tx, ty, width, height }, { dx, dy }) => (dx === 0
    ? { tx, ty: dy > 0 ? ty + height : ty - WAY_TILES, width, height: WAY_TILES }
    : { tx: dx > 0 ? tx + width : tx - WAY_TILES, ty, width: WAY_TILES, height });

const isLow = (def, type, buildingDefs) => def?.flat === true || canonicalBuildingRole(type, buildingDefs) === "wall";

/** Everything that stands higher than a wall, as footprints. */
function tallBuildings(world, buildingDefs, tileSize) {
    const tall = [];
    for (const entity of world.entities) {
        const building = entity.active && !entity.destroyed && entity.getComponent(BuildingComponent);
        if (!building || entity.getComponent(HealthComponent)?.isDead) continue;
        if (isLow(buildingDefs?.get?.(building.buildingType), building.buildingType, buildingDefs)) continue;
        const footprint = footprintOfEntity(entity, buildingDefs, tileSize);
        if (footprint) tall.push(footprint);
    }
    return tall;
}

/**
 * The sides over which a helicopter can come in, best first, and whether people find a way off the pad.
 *
 * @returns {{ ways: object[], hasWayOff: boolean }}
 */
export function waysOfPad(world, footprint, { buildingDefs, tileMap = world.tileMap, tileSize = tileMap?.tileSize ?? 48 }) {
    const tall = tallBuildings(world, buildingDefs, tileSize);
    const level = tileMap?.inBounds(footprint.tx, footprint.ty) ? tileMap.getHeight(footprint.tx, footprint.ty) : 0;
    const isFree = (strip) => {
        if (tall.some((other) => overlaps(strip, other))) return false;
        if (!tileMap) return true;
        for (let y = strip.ty; y < strip.ty + strip.height; y++) {
            for (let x = strip.tx; x < strip.tx + strip.width; x++) {
                if (!tileMap.inBounds(x, y) || tileMap.getHeight(x, y) > level || TALL_GROUND.has(tileMap.getTerrain(x, y))) return false;
            }
        }
        return true;
    };
    const { tx, ty, width, height } = footprint;
    const isGround = (x, y) => tileMap.inBounds(x, y) && tileMap.isPassable(x, y, "infantry");
    let hasWayOff = !tileMap;
    for (let x = tx; x < tx + width && !hasWayOff; x++) hasWayOff = isGround(x, ty - 1) || isGround(x, ty + height);
    for (let y = ty; y < ty + height && !hasWayOff; y++) hasWayOff = isGround(tx - 1, y) || isGround(tx + width, y);
    return { ways: WAYS.filter((way) => isFree(stripOf(footprint, way))), hasWayOff };
}

/** Where a helicopter starts its way in, and where it is on its own way again, in px. */
export function outerEndOf({ tx, ty, width, height }, { dx, dy }, tileSize) {
    return {
        x: (tx + width / 2 + dx * (width / 2 + WAY_TILES)) * tileSize,
        y: (ty + height / 2 + dy * (height / 2 + WAY_TILES)) * tileSize
    };
}

/** The way in as the placement ghost draws it: chevrons of this size from here on towards the pad. */
export function wayShown(footprint, way) {
    const strip = stripOf(footprint, way);
    const size = way.dx === 0 ? footprint.width : footprint.height;
    return {
        tx: way.dx > 0 ? strip.tx + strip.width - size : strip.tx, ty: way.dy > 0 ? strip.ty + strip.height - size : strip.ty,
        size, dx: -way.dx, dy: -way.dy
    };
}

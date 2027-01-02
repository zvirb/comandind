/**
 * What the cheats `build`, `expand`, `farm` and `spawn` share: a general name becomes the side's own thing, and a
 * building stands only where a player could put it (QA45). The words `raw` and `force` switch the two off.
 */

import { hasBuildingCapability, resolveForFaction, rosterForFaction } from "../data/capabilities.js";
import { movementClassOf } from "../data/gameData.js";
import { BuildingComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { BUILD_MESSAGES } from "../ecs/building/BaseBuildingSystem.js";
import { getAirfieldPadSummary } from "../ecs/building/BuildingParts.js";
import { isCoastalBuilding } from "../ecs/building/coastalPlacement.js";
import { PLACEMENT_REASONS } from "../ecs/building/placementRules.js";
import { findAirfieldSpot } from "../ecs/building/unitExit.js";
import { factionOfSide } from "../game/players.js";
import { TERRAIN } from "../map/TileMap.js";

/** How far a cheat without a place looks for a good one, in tiles; a coast may be further off. */
const SEARCH_TILES = 40;
const COAST_SEARCH_TILES = 110;

/** Take words such as `raw` and `force` out of a command's arguments, wherever they stand. */
export function takeWords(args, ...words) {
    const taken = Object.fromEntries(words.map((word) => [word, false]));
    const rest = args.filter((arg) => {
        const word = String(arg).toLowerCase();
        if (!Object.hasOwn(taken, word)) return true;
        taken[word] = true;
        return false;
    });
    return { ...taken, rest };
}

/**
 * The id a side really gets for a general name: the UN's `barracks` is its `hut-camp`. Another side's own things keep
 * their name, for pictures of captured ones. Null if the side has nothing of the kind.
 */
export function ownId(id, kind, side, match, defs) {
    if (!defs?.get) return id;
    const faction = factionOfSide(match, side);
    const own = resolveForFaction(id, kind, faction, defs);
    if (own) return own;
    const factions = defs.get(id)?.factions;
    const isOfOneOther = factions?.length === 1 && rosterForFaction(defs, factions[0], kind).some((def) => def.id === id);
    return isOfOneOther || !defs.has(id) ? id : null;
}

/** Whether `side` may put a building here, by the player's own rules. A side without a headquarters may start anywhere. */
export function checkPlace(base, side, id, tx, ty, facing = null) {
    let check = base.evaluateGround(side, id, tx, ty, null, null, facing);
    const startsBase = base.yardsOf(side).length === 0 || hasBuildingCapability(id, "headquarters", base.buildingDefs);
    if (!check.valid && check.reason === PLACEMENT_REASONS.TOO_FAR_FROM_BASE && startsBase) {
        check = base.refine(id, [], { ...check, valid: true, cells: check.cells.map((row) => row.map(() => true)) });
    }
    return base.checkUnits(side, id, check);
}

export const reasonOf = (check) => check.message ?? BUILD_MESSAGES[check.reason] ?? String(check.reason);

/** Tiles in rings round (tx, ty), the nearest ring first. */
function* ringsAround(tx, ty, reach) {
    yield [tx, ty];
    for (let r = 1; r <= reach; r++) {
        for (let i = -r; i <= r; i++) {
            yield [tx + i, ty + r];
            yield [tx + i, ty - r];
            if (Math.abs(i) < r) {
                yield [tx + r, ty + i];
                yield [tx - r, ty + i];
            }
        }
    }
}

/** Whether land and water meet where a building would stand. Cheap, so that a far coast is found quickly. */
function isShore(tileMap, tx, ty, { width = 1, height = 1 }) {
    const reach = Math.max(width, height) - 1;
    const corners = [[0, 0], [reach, 0], [0, reach], [reach, reach], [reach >> 1, 0], [0, reach >> 1], [reach >> 1, reach], [reach, reach >> 1]]
        .map(([dx, dy]) => tileMap.getTerrain(tx + dx, ty + dy) === TERRAIN.WATER);
    return corners.includes(true) && corners.includes(false);
}

/** The good place nearest to a tile, or null. `suits` may ask for more, such as room for what comes beside it. */
export function nearestPlace(base, side, id, tx, ty, { reach = null, suits = () => true } = {}) {
    const def = base.buildingDefs.get(id);
    const far = reach ?? (isCoastalBuilding(def) ? COAST_SEARCH_TILES : SEARCH_TILES);
    for (const [x, y] of ringsAround(tx, ty, far)) {
        if (!base.tileMap.inBounds(x, y) || (isCoastalBuilding(def) && !isShore(base.tileMap, x, y, def))) continue;
        const check = checkPlace(base, side, id, x, y);
        if (check.valid && suits(check.footprint)) return check;
    }
    return null;
}

/** Put a finished building where `check` allows it. */
export function putFinished(base, side, id, { footprint, facing = null, targetParentId = null }) {
    const entity = base.putUp(id, side, { ...footprint, facing, targetParentId });
    const building = entity?.getComponent(BuildingComponent);
    if (!building) return entity;
    Object.assign(building, { constructing: false, constructionProgress: 1, unitToBring: null });
    if (building.blocksGround !== false && !base.tileMap.getBuildingAt(footprint.tx, footprint.ty)) {
        base.tileMap.setBuildingOccupancy(entity.id, footprint.tx, footprint.ty, footprint.width, footprint.height);
    }
    if (base.power) base.power.dirty = true;
    return entity;
}

/** Free stands for new aircraft at the side's airfields, each with the airfield it belongs to. */
export function freeStands(scene, unitId, count, side) {
    const def = scene.base?.unitDefs?.get(unitId);
    if (!def || movementClassOf(def) !== "air") return [];
    const { tileSize } = scene.tileMap;
    const stands = [];
    for (const field of scene.world.entities) {
        const building = field.active && field.getComponent(BuildingComponent);
        if (!building || building.constructing || (building.playerId ?? building.faction) !== side
            || !hasBuildingCapability(building.buildingType, "build-air", scene.base.buildingDefs)) continue;
        const { x, y } = field.getComponent(TransformComponent);
        const [width, height] = [building.footprintWidth, building.footprintHeight].map((px) => Math.max(1, Math.round((px || tileSize) / tileSize)));
        const footprint = { tx: Math.round(x / tileSize - width / 2), ty: Math.round(y / tileSize - height / 2), width, height };
        while (stands.length < count) {
            const spot = findAirfieldSpot({
                building: footprint, tileSize, entities: scene.world.entities, promised: stands,
                extraFootprints: getAirfieldPadSummary(scene.world, field, scene.base.buildingDefs)?.padFootprints ?? []
            });
            if (!spot) break;
            stands.push({ ...spot, airfieldId: field.id });
        }
    }
    return stands;
}

/** Let a new aircraft stand where `freeStands` found room for it. */
export function parkAt(entity, { airfieldId }) {
    const unit = entity?.getComponent(UnitComponent);
    if (unit) unit.parkedAirfieldId = airfieldId;
}

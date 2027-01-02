/**
 * Cards for what is not the player's: enemies, wrecks, ore, oil, crystals, bridges and animals
 * (UI42, docs/design-system/click-for-options.md section 3).
 *
 * `thingAt` names what lies under a click, `describeThing` says what it is, what it takes to use it and
 * which of the player's vehicles can. Both know only what the player sees at that moment. Pure: no DOM, no PIXI.
 *
 * The view `v` has: world, tileMap, buildingDefs, unitDefs, playerId, stripMines, dieselSeeps, miningRules,
 * entityAt(x, y), isShown(entity), isTileSeen(tx, ty), isExplored(tx, ty), nameOfSide(side).
 */

import { COMMAND_TYPES } from "../core/CommandSystem.js";
import { CRYSTAL_VARIANTS } from "../ecs/economy/ResourceFieldSystem.js";
import { BuildingComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { AnimalComponent, HarvesterComponent, ResourceNodeComponent } from "../ecs/ResourceComponents.js";
import { ShipWreckComponent } from "../ecs/combat/shipWrecks.js";
import { WreckComponent } from "../ecs/combat/UnitDeathSystem.js";
import { areSidesEnemies, sideOf } from "../ecs/combat/targeting.js";
import { animalOwner, isHunter } from "../ecs/economy/HerdSystem.js";
import { isMobileMineEntity, isOilRigEntity, isSeepOccupied, MobileMineComponent } from "../ecs/economy/MobileMineSystem.js";
import { computeWreckMetals } from "../ecs/economy/WreckSalvageSystem.js";
import { FEED_REACH_TILES, foodOf, herdText } from "../game/livestock.js";
import { isCapturableBuilding, isEmptyCapturableBuilding, isEngineerEntity } from "../game/winConditions.js";
import { getSeamAtTile } from "../map/stripMines.js";
import { TERRAIN } from "../map/TileMap.js";
import { ORE_NAMES, patchHint } from "./orePatches.js";

/** A click this near a wreck, seep or crystal means it, in tiles. */
const REACH_TILES = 0.9;
const RICH_SHARE = CRYSTAL_VARIANTS.blue.harvestRate / CRYSTAL_VARIANTS.green.harvestRate;
/** What strips a wreck where it lies. */
const STRIPPER = "salvage-mechanic";
/** What a canvas copy is taken for until somebody finds it out. */
const TAKEN_FOR = { "decoy-truck": "Truck" };

const placeOf = (entity) => entity.getComponent(TransformComponent);
const isHere = (entity) => Boolean(entity?.active && !entity.destroyed);
const shipWreckHas = (wreck, tx, ty) => wreck.tiles.some((tile) => tile.tx === tx && tile.ty === ty);
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** A unit of the player that nobody has given anything to do. A harvester at its usual work counts as free. */
export function isFree(entity, playerId) {
    const unit = isHere(entity) ? entity.getComponent(UnitComponent) : null;
    if (!unit || sideOf(entity) !== playerId || entity.getComponent(HealthComponent)?.isDead) return false;
    if ((unit.embarkedInId ?? null) !== null || unit.workOrder) return false;
    if (entity.hasComponent(HarvesterComponent)) return true;
    const command = entity.getComponent(CommandComponent);
    return !entity.getComponent(MovementComponent)?.isMoving && (!command || (!command.currentCommand && command.commandQueue.length === 0));
}

/** The nearest free unit that `fits`, or null. */
function nearestFree({ world, playerId }, { x, y }, fits) {
    let best = null;
    for (const entity of world.entities) {
        if (!isFree(entity, playerId) || !fits(entity)) continue;
        const at = placeOf(entity);
        const distance = Math.hypot(at.x - x, at.y - y);
        if (!best || distance < best.distance || (distance === best.distance && entity.id < best.entity.id)) best = { entity, distance };
    }
    return best;
}

/** The button that sends somebody: `orders` are for the command queue, one tick after the other. */
function sending(v, at, { who, fits, orders, none }) {
    const found = nearestFree(v, at, fits);
    const label = `Send ${who}`;
    if (!found) return { label, disabledReason: none, orders: [] };
    const type = found.entity.getComponent(UnitComponent).unitType;
    return { label, name: v.unitDefs?.get?.(type)?.name ?? type, orders: orders([found.entity.id]) };
}

const centreOf = ({ tileMap: { tileSize } }, tx, ty) => ({ x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize });
const seepTileOf = (seep) => seep.seepTile ?? seep;

// ---- what lies under a click ------------------------------------------------

/** What is not the player's under this point, as `{ kind, ... }`, or null. Nothing that the player can't see now or never saw. */
export function thingAt(v, x, y) {
    const { tileSize } = v.tileMap;
    const tx = Math.floor(x / tileSize);
    const ty = Math.floor(y / tileSize);
    if (!v.tileMap.inBounds(tx, ty)) return null;
    const entity = v.entityAt(x, y);
    if (entity) return entity.hasComponent(AnimalComponent) ? { kind: "herd", id: entity.id } : { kind: "entity", id: entity.id };
    if (v.isTileSeen(tx, ty)) {
        let nearest = null;
        for (const other of v.world.entities) {
            if (!isHere(other)) continue;
            const ship = other.getComponent(ShipWreckComponent);
            if (ship && !ship.cleared && shipWreckHas(ship, tx, ty)) return { kind: "shipwreck", id: other.id, tx, ty };
            const isCrystal = other.getComponent(ResourceNodeComponent)?.resourceType === "crystal";
            if (!isCrystal && !other.hasComponent(WreckComponent)) continue;
            const at = placeOf(other);
            const distance = Math.hypot(at.x - x, at.y - y);
            if (distance <= REACH_TILES * tileSize && (!nearest || distance < nearest.distance)) {
                nearest = { distance, thing: { kind: isCrystal ? "crystal" : "wreck", id: other.id } };
            }
        }
        if (nearest) return nearest.thing;
    }
    if (!v.isExplored(tx, ty)) return null;
    const seep = v.dieselSeeps.find((one) => Math.max(Math.abs(seepTileOf(one).x - tx), Math.abs(seepTileOf(one).y - ty)) <= 1);
    if (seep) return { kind: "oil", id: seep.id };
    if (getSeamAtTile(v.stripMines, tx, ty)) return { kind: "ore", tx, ty };
    if (v.tileMap.getTerrain(tx, ty) === TERRAIN.BRIDGE) return { kind: "bridge", tx, ty };
    return null;
}

// ---- what the card says -----------------------------------------------------

/** What an enemy thing looks like, which for a canvas copy is not what it is. */
function looksLike(type, owner, defs, otherDefs) {
    const def = defs?.get?.(type);
    if (owner.decoyRevealed) return def?.name ?? type;
    const copied = def?.effects?.decoyBuilding?.looksLike;
    return TAKEN_FOR[type] ?? (copied ? (defs.get(copied) ?? otherDefs?.get?.(copied))?.name : null) ?? def?.name ?? type;
}

const DESCRIBE = {
    /** Name, side and health. Never what it has been told, what it makes or what it holds. */
    entity(v, { id }) {
        const entity = v.world.getEntityById(id);
        const health = entity?.getComponent(HealthComponent);
        if (!isHere(entity) || health?.isDead || !v.isShown(entity)) return null;
        const unit = entity.getComponent(UnitComponent);
        const owner = unit ?? entity.getComponent(BuildingComponent);
        const side = sideOf(entity);
        if (!owner || side === v.playerId || owner.townId) return null; // towns have their own panel (UI39)
        const title = unit ? looksLike(unit.unitType, unit, v.unitDefs) : looksLike(owner.buildingType, owner, v.buildingDefs);
        const isFoe = Boolean(side) && areSidesEnemies(v.playerId, side, v.world);
        const lines = [side ? `${capital(v.nameOfSide(side))}, ${isFoe ? "an enemy" : "not your enemy"}.` : "It belongs to nobody."];
        let send = null;
        if (!unit && (isEmptyCapturableBuilding(entity) || ((isFoe || !side) && isCapturableBuilding(entity, { playerId: v.playerId })))) {
            lines.push("An engineer who gets inside takes it over for you.");
            send = sending(v, placeOf(entity), {
                who: "an engineer", fits: (one) => isEngineerEntity(one, v.unitDefs), none: "You have no engineer free. Barracks train them.",
                orders: (entityIds) => [{ type: COMMAND_TYPES.CAPTURE, payload: { entityIds, targetId: id } }]
            });
        }
        return { title, health: health ? health.getHealthPercentage() : null, lines, send };
    },

    wreck(v, { id }) {
        const entity = v.world.getEntityById(id);
        const wreck = isHere(entity) ? entity.getComponent(WreckComponent) : null;
        if (!wreck || !isSeenAt(v, entity)) return null;
        const at = placeOf(entity);
        const { steel, copper } = computeWreckMetals(wreck, v.unitDefs);
        const metals = [steel > 0 && `${steel} steel`, copper > 0 && `${copper} copper`].filter(Boolean).join(" and ");
        const mechanic = v.unitDefs?.get?.(STRIPPER);
        const canStrip = metals && mechanic?.factions?.includes(v.faction);
        return {
            title: `Wreck: ${v.unitDefs?.get?.(wreck.unitType)?.name ?? wreck.unitType}`,
            lines: [
                metals ? `${capital(metals)} can still be got out of it.` : "There is nothing left to use in it.",
                ...(metals ? [canStrip ? `A ${mechanic.name} beside it strips it.` : `Only the Liberation Front's ${mechanic?.name ?? "mechanics"} can strip it.`] : [])
            ],
            send: canStrip ? sending(v, at, {
                who: "a mechanic", fits: (one) => one.getComponent(UnitComponent).unitType === STRIPPER, none: "You have no mechanic free. Barracks train them.",
                orders: (entityIds) => [{ type: COMMAND_TYPES.MOVE, payload: { entityIds, x: at.x, y: at.y, queued: false } }]
            }) : null
        };
    },

    shipwreck(v, { id, tx, ty }) {
        const entity = v.world.getEntityById(id);
        const wreck = isHere(entity) ? entity.getComponent(ShipWreckComponent) : null;
        if (!wreck || wreck.cleared || !v.isTileSeen(tx, ty)) return null;
        return {
            title: `Sunken ship: ${v.unitDefs?.get?.(wreck.shipType)?.name ?? wreck.shipType}`,
            lines: [["It lies deep. Ships pass over it.", "No ship can pass here.", "Large ships have to go round it."][wreck.blockLevel], ...(wreck.providesCover ? ["Soldiers find cover behind what stands out of the water."] : [])],
            send: null
        };
    },

    crystal(v, { id }) {
        const entity = v.world.getEntityById(id);
        const node = isHere(entity) ? entity.getComponent(ResourceNodeComponent) : null;
        if (!node || !isSeenAt(v, entity)) return null;
        const at = placeOf(entity);
        const field = fieldAround(v, entity);
        const left = Math.round(field.reduce((sum, one) => sum + one.currentAmount, 0));
        return {
            title: node.rich ? "Rich crystal field" : "Crystal field",
            lines: [
                `About ${left} crystal on ${field.length} ${field.length === 1 ? "tile" : "tiles"} that you see.`,
                node.regrows ? "It grows back as long as some of it is left." : `A harvester fills up ${RICH_SHARE} times as fast here as in a common field, but it doesn't grow back.`,
                "A harvester takes it to a refinery."
            ],
            send: sending(v, at, {
                who: "a harvester", fits: (one) => one.hasComponent(HarvesterComponent), none: "You have no harvester free. A vehicle factory makes them.",
                orders: (entityIds) => [{ type: COMMAND_TYPES.HARVEST, payload: { entityIds, targetId: id, x: at.x, y: at.y } }]
            })
        };
    },

    ore(v, { tx, ty }) {
        const hit = getSeamAtTile(v.stripMines, tx, ty);
        const text = hit && patchHint({ stripMines: v.stripMines, entities: v.world.entities, tx, ty, isSeen: v.isShown, rules: v.miningRules });
        if (!text) return null;
        const [title, ...rest] = text.split(/(?<=\.) /);
        const isFreePatch = text.includes("free for a mobile mine");
        const middle = patchMiddle(hit);
        return {
            title: ORE_NAMES[hit.seam.resourceType ?? hit.site.resourceType] ?? title,
            lines: ["It lies deep below.", ...rest, ...(isFreePatch ? ["A mobile mine unpacks here, and trucks fetch what it digs."] : [])],
            send: isFreePatch ? sending(v, centreOf(v, middle.x, middle.y), {
                who: "a mobile mine", fits: (one) => isMobileMineEntity(one) && !isOilRigEntity(one) && !one.getComponent(MobileMineComponent).unpacked,
                none: "You have no mobile mine free. Order one at the vehicle factory.",
                orders: (entityIds) => unpackAt(v, entityIds, middle)
            }) : null
        };
    },

    oil(v, { id }) {
        const seep = v.dieselSeeps.find((one) => one.id === id);
        if (!seep) return null;
        const tile = seepTileOf(seep);
        const rig = [...v.world.entities].find((one) => isHere(one) && isOilRigEntity(one) && one.getComponent(MobileMineComponent)?.unpacked
            && one.getComponent(MobileMineComponent).stripMineId === id && v.isShown(one));
        const isEmpty = Boolean(seep.finite) && seep.amount <= 0;
        return {
            title: "Oil seep",
            lines: [isEmpty ? "It has run dry." : rig ? "An oil rig already pumps here." : "Oil for diesel. An oil rig unpacks here and pumps it up."],
            send: isEmpty || rig ? null : sending(v, centreOf(v, tile.x, tile.y), {
                who: "an oil rig", fits: (one) => isOilRigEntity(one) && !one.getComponent(MobileMineComponent).unpacked,
                none: "You have no oil rig free. Order one at the vehicle factory.",
                orders: (entityIds) => unpackAt(v, entityIds, tile)
            })
        };
    },

    bridge(v, { tx, ty }) {
        if (v.tileMap.getTerrain(tx, ty) !== TERRAIN.BRIDGE) return null;
        return { title: "Bridge", lines: ["Soldiers and vehicles cross the water here.", "Ships can't pass it."], send: null };
    },

    herd(v, { id }) {
        const entity = v.world.getEntityById(id);
        const animal = isHere(entity) ? entity.getComponent(AnimalComponent) : null;
        if (!animal || entity.getComponent(HealthComponent)?.isDead || !isSeenAt(v, entity)) return null;
        const herd = [...v.world.entities].filter((one) => {
            const other = isHere(one) ? one.getComponent(AnimalComponent) : null;
            return other && other.farmId === animal.farmId && other.herd === animal.herd && isSeenAt(v, one);
        }).map((one) => one.getComponent(AnimalComponent));
        const title = capital(herdText(herd.map(({ species }) => species)));
        const owner = animalOwner(v.world, entity);
        if (animal.farmId !== null && owner === v.playerId) return { title, lines: ["They belong to your farm and give food every minute."], send: null };
        const food = herd.reduce((sum, { species, age }) => sum + foodOf(species, age), 0);
        return {
            title,
            lines: [
                owner ? `They belong to a farm of ${v.nameOfSide(owner)}.` : "They live in the wild.",
                `Hunting them all brings ${food} food.`,
                ...(owner ? [] : [`A farm with room draws in animals up to ${FEED_REACH_TILES} tiles away.`])
            ],
            send: sending(v, placeOf(entity), {
                who: "a hunter", fits: isHunter, none: "Nobody with a gun is free.",
                orders: (entityIds) => [{ type: COMMAND_TYPES.ATTACK, payload: { entityIds, targetId: id, hunt: true, queued: false } }]
            })
        };
    }
};

/** Title, health, lines and the button of a thing, or null once the player can't see it or it is gone. */
export function describeThing(v, thing) {
    return thing ? DESCRIBE[thing.kind]({ ...v, faction: v.faction ?? v.playerId }, thing) : null;
}

function isSeenAt(v, entity) {
    const { tx, ty } = v.tileMap.worldToTile(placeOf(entity).x, placeOf(entity).y);
    return v.isTileSeen(tx, ty);
}

const unpackAt = (v, entityIds, { x, y }) => [
    { type: COMMAND_TYPES.MOVE, payload: { entityIds, ...centreOf(v, x, y), queued: false } },
    { type: COMMAND_TYPES.DEPLOY, payload: { entityIds, deployed: true, queued: true, tx: x, ty: y } }
];

function patchMiddle({ site, seam }) {
    const tiles = site.seamTiles.filter(({ pocketId }) => pocketId === seam.pocketId);
    return tiles[Math.floor(tiles.length / 2)] ?? seam;
}

/** The crystals in sight that hang together with this one. */
function fieldAround(v, entity) {
    const nodes = new Map();
    const keyOf = (one) => {
        const { tx, ty } = v.tileMap.worldToTile(placeOf(one).x, placeOf(one).y);
        return [tx, ty];
    };
    const kind = entity.getComponent(ResourceNodeComponent).rich;
    for (const one of v.world.entities) {
        const node = isHere(one) ? one.getComponent(ResourceNodeComponent) : null;
        if (node?.resourceType !== "crystal" || node.rich !== kind) continue;
        const [tx, ty] = keyOf(one);
        if (v.isTileSeen(tx, ty)) nodes.set(`${tx},${ty}`, node);
    }
    const open = [keyOf(entity)];
    const field = [];
    while (open.length > 0) {
        const [tx, ty] = open.pop();
        const node = nodes.get(`${tx},${ty}`);
        if (!node) continue;
        nodes.delete(`${tx},${ty}`);
        field.push(node);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) open.push([tx + dx, ty + dy]);
    }
    return field;
}

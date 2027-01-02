/**
 * Where aircraft stand on an airfield (B21, docs/gameplay/runways.md).
 *
 * The airfield building has its apron, each hangar and open stand adds places,
 * each helipad one for a helicopter. A plane keeps its place while it flies:
 * `UnitComponent.airPlace` holds the building and the number of the place.
 * What stands in a hangar has the hangar in `shelteredInId` and is out of sight
 * and out of reach of every shot (TargetGrid) until the hangar falls.
 *
 * Deterministic: no DOM, PIXI, wall-clock timers or Math.random().
 */

import { hasNets } from "../StealthSystem.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../Component.js";
import { outerEndOf, waysOfPad } from "../building/helipads.js";
import { footprintOfEntity, getAirfieldPadSummary, isHelicopterType } from "../building/BuildingParts.js";

export const PLACE_KINDS = Object.freeze({ HANGAR: "hangar", APRON: "apron", STAND: "stand", HELIPAD: "helipad" });

/** Where each kind of aircraft goes first. */
const ORDER = Object.freeze({
    plane: [PLACE_KINDS.HANGAR, PLACE_KINDS.APRON, PLACE_KINDS.STAND],
    helicopter: [PLACE_KINDS.HELIPAD, PLACE_KINDS.APRON, PLACE_KINDS.STAND, PLACE_KINDS.HANGAR]
});

/** A plane with less than this share of its health goes to a hangar before the others. */
const DAMAGED = 0.999;

const isDamaged = (entity) => {
    const health = entity.getComponent(HealthComponent);
    return Boolean(health) && health.currentHealth < health.maxHealth * DAMAGED;
};

/** Every place of an airfield: `{ partId, index, kind, isNetted, x, y }` in px, a helipad with its `way` in or null, the airfield's own first. */
export function airfieldPlaces(world, field, buildingDefs, tileSize = 48) {
    const { ownPads, padParts } = getAirfieldPadSummary(world, field, buildingDefs);
    const places = [];
    const add = (entity, kind, count) => {
        const { buildingType, faction } = entity.getComponent(BuildingComponent);
        const isNetted = kind === PLACE_KINDS.STAND && hasNets(buildingDefs?.get?.(buildingType), faction);
        const { tx, ty, width, height } = footprintOfEntity(entity, buildingDefs, tileSize);
        for (let index = 0; index < count; index++) {
            const place = { partId: entity.id, index, kind, isNetted, x: (tx + ((index + 0.5) * width) / count) * tileSize, y: (ty + height / 2) * tileSize };
            if (kind === PLACE_KINDS.HELIPAD) {
                const footprint = { tx, ty, width, height };
                const [way] = waysOfPad(world, footprint, { buildingDefs, tileSize }).ways;
                place.way = way ? outerEndOf(footprint, way, tileSize) : null;
            }
            places.push(place);
        }
    };
    add(field, PLACE_KINDS.APRON, ownPads);
    for (const { entity, shelteredPads, openPads, heliPads } of padParts) {
        add(entity, PLACE_KINDS.HANGAR, shelteredPads);
        add(entity, PLACE_KINDS.STAND, openPads);
        add(entity, PLACE_KINDS.HELIPAD, heliPads);
    }
    return places;
}

/** Nobody flies through a wall to a helipad (B22). */
const canReach = ({ kind, way }) => kind !== PLACE_KINDS.HELIPAD || Boolean(way);

const isAt = (claim, place) => Boolean(claim) && claim.partId === place.partId && claim.index === place.index;

/** Who has a place on this airfield, on the ground or in the air, except `self`. */
function tenantsOf(world, field, self) {
    const tenants = [];
    for (const other of world.entities) {
        if (other === self || !other.active || other.destroyed) continue;
        const unit = other.getComponent(UnitComponent);
        if (unit?.parkedAirfieldId === field.id && unit.airPlace && !other.getComponent(HealthComponent)?.isDead) tenants.push(other);
    }
    return tenants;
}

/** The best free place on `field` for a new aircraft of this type, or null. */
export function freePlaceFor(world, field, unitType, { buildingDefs, tileSize = 48 }) {
    const tenants = tenantsOf(world, field, null);
    const order = ORDER[isHelicopterType(unitType) ? "helicopter" : "plane"];
    return airfieldPlaces(world, field, buildingDefs, tileSize)
        .filter((place) => order.includes(place.kind) && canReach(place) && !tenants.some((other) => isAt(other.getComponent(UnitComponent).airPlace, place)))
        .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))[0] ?? null;
}

/**
 * The place of an aircraft on `field`, or null while there is none. It keeps the one it has. Without one it takes the
 * best that is free. In the open it moves into a hangar as soon as one has room, and a damaged plane changes places
 * with a sound one.
 *
 * @param {(other: Entity) => boolean} [canMove] - whether another one stands still and may be sent elsewhere
 */
export function claimPlace(world, field, entity, { buildingDefs, tileSize = 48, canMove = () => false }) {
    const unit = entity.getComponent(UnitComponent);
    const places = airfieldPlaces(world, field, buildingDefs, tileSize);
    const own = places.find((place) => isAt(unit.airPlace, place)) ?? null;
    if (own?.kind === PLACE_KINDS.HANGAR || own?.kind === PLACE_KINDS.HELIPAD) return own;

    const tenants = tenantsOf(world, field, entity);
    const isFree = (place) => !tenants.some((other) => isAt(other.getComponent(UnitComponent).airPlace, place));
    const isHeli = isHelicopterType(unit.unitType);
    const order = ORDER[isHeli ? "helicopter" : "plane"];
    // Nobody lands a plane on a helipad
    const free = places.filter((place) => order.includes(place.kind) && canReach(place) && isFree(place))
        .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
    let place = own;
    // From one place in the open to another it gains nothing
    if (!own || (free[0] && free[0].kind !== PLACE_KINDS.APRON && order.indexOf(free[0].kind) < order.indexOf(own.kind))) place = free[0] ?? own;
    if (place && place.kind !== PLACE_KINDS.HANGAR && !isHeli && isDamaged(entity)) {
        const sound = tenants.find((other) => !isDamaged(other) && canMove(other)
            && places.some((one) => one.kind === PLACE_KINDS.HANGAR && isAt(other.getComponent(UnitComponent).airPlace, one)));
        if (sound) {
            const theirs = sound.getComponent(UnitComponent);
            const hangar = places.find((one) => isAt(theirs.airPlace, one));
            theirs.airPlace = { partId: place.partId, index: place.index };
            theirs.shelteredInId = null;
            place = hangar;
        }
    }
    if (place && !isAt(unit.airPlace, place)) {
        unit.airPlace = { partId: place.partId, index: place.index };
        unit.shelteredInId = null;
    }
    return place;
}

/** The hangar has fallen: what stood in it is lost with it. */
export function loseHangar(world, hangar) {
    const lost = [];
    for (const entity of world.entities) {
        const unit = entity.active && entity.getComponent(UnitComponent);
        if (!unit || unit.shelteredInId !== hangar.id) continue;
        unit.shelteredInId = null;
        const health = entity.getComponent(HealthComponent);
        if (!health || health.isDead) continue;
        health.killedBy = hangar.getComponent(HealthComponent)?.killedBy ?? null;
        health.takeDamage(health.maxHealth + health.currentHealth, "high-explosive");
        lost.push(entity);
    }
    return lost;
}

/** Aircraft of an airfield, or those in one hangar or on one stand of it, oldest first. */
export function aircraftAt(world, building, { isField = false } = {}) {
    return [...world.entities].filter((entity) => {
        const unit = entity.active && entity.getComponent(UnitComponent);
        return unit && (isField ? unit.parkedAirfieldId === building.id : unit.airPlace?.partId === building.id);
    }).sort((a, b) => a.id - b.id);
}

/** Move over the ground towards a point by at most `step` px, nose ahead. True once it is there. */
export function taxi(entity, x, y, step) {
    const at = entity.getComponent(TransformComponent);
    const [dx, dy] = [x - at.x, y - at.y];
    const way = Math.sqrt(dx * dx + dy * dy);
    if (way <= step) {
        at.x = x;
        at.y = y;
        return true;
    }
    at.x += (dx / way) * step;
    at.y += (dy / way) * step;
    at.rotation = Math.atan2(dy, dx);
    return false;
}

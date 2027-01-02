/**
 * How high aircraft are shown above the ground.
 *
 * Only for show: the match itself is flat, and an aircraft is where its
 * TransformComponent says, on the ground right below it. The height of each one
 * is kept here, outside its components, so it is never saved or part of the match.
 */

import { CombatComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent, BuildingComponent } from "../Component.js";

/** Height above the ground in px of the map (a tile is 48). `moored` is where it waits on its airfield. */
export const FLIGHT_HEIGHTS = Object.freeze({
    air: Object.freeze({ flying: 110, moored: 0 }),
    bomber: Object.freeze({ flying: 140, moored: 0 }),
    airship: Object.freeze({ flying: 170, moored: 48 })
});
/** Px a second an aircraft climbs or sinks. */
export const CLIMB_PX_S = 80;
/** One that shoots stays up at least this long. */
const FIGHTING_MS = 4000;
/** Where the sun throws the shadow, for each px of height. Less than on buildings, so that a shadow still tells whose it is. */
const SHADOW_LEAN = Object.freeze({ x: 0.3, y: 0.12 });
/** The shadow of an aircraft on the ground peeps out this far from under it. */
const PARKED_SHADOW = 5;

const lifts = new WeakMap(); // entity -> px above the ground, aircraft only
const groundLifts = new WeakMap(); // entity -> px the ground under it is shown higher (M69), set by the renderer

export const flightKindOf = (unit) => (unit?.isAirship ? "airship" : (unit?.unitType === "bomber" || unit?.unitType === "heavy-bomber") ? "bomber" : "air");

/** How many px an aircraft is above the ground under it: 0 for all that doesn't fly. */
export const airLiftOf = (entity) => (entity ? lifts.get(entity) ?? 0 : 0);

/** How many px higher the ground under something is shown, because it stands on a plateau (negative in a pit, M69). */
export const groundLiftOf = (entity) => (entity ? groundLifts.get(entity) ?? 0 : 0);

/** How many px higher on the screen than its place on the flat map something is shown: its flight and the ground under it. */
export const liftOf = (entity) => airLiftOf(entity) + groundLiftOf(entity);

export function setLift(entity, px) {
    lifts.set(entity, px);
}

/** Only for show, never part of the match: kept outside the components like the flight height. */
export function setGroundLift(entity, px) {
    if (entity) groundLifts.set(entity, px);
}

/** Whether an aircraft stands on the airfield it was built on. It keeps the airfield's id after it has flown off. */
export function isOnAirfield(entity, world, now = world?.simTimeMs ?? 0) {
    const unit = entity.getComponent(UnitComponent);
    if (!unit?.parkedAirfieldId || entity.getComponent(MovementComponent)?.isMoving) return false;
    const shotAt = entity.getComponent(CombatComponent)?.lastAttackTime ?? 0;
    if (shotAt > 0 && now - shotAt < FIGHTING_MS) return false;
    const field = world?.getEntityById?.(unit.parkedAirfieldId);
    const building = field?.getComponent(BuildingComponent);
    if (!building || !field.active || field.getComponent(HealthComponent)?.isDead) return false;
    const at = entity.getComponent(TransformComponent);
    const middle = field.getComponent(TransformComponent);
    return Math.abs(at.x - middle.x) <= (building.footprintWidth || 0) / 2
        && Math.abs(at.y - middle.y) <= (building.footprintHeight || 0) / 2;
}

/** The height an aircraft is on its way to. */
export function wantedLift(kind, parked) {
    const { flying, moored } = FLIGHT_HEIGHTS[kind] ?? FLIGHT_HEIGHTS.air;
    return parked ? moored : flying;
}

/** One step of climbing or sinking. */
export function stepLift(lift, wanted, seconds) {
    const most = CLIMB_PX_S * Math.max(0, seconds);
    return Math.abs(wanted - lift) <= most ? wanted : lift + Math.sign(wanted - lift) * most;
}

/** Where the shadow lies, seen from the place on the ground below the aircraft. */
export const shadowOffset = (lift) => ({ x: PARKED_SHADOW + lift * SHADOW_LEAN.x, y: PARKED_SHADOW + lift * SHADOW_LEAN.y });

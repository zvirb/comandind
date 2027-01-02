/**
 * How high aircraft are shown above the ground.
 *
 * Only for show: the match itself is flat, and an aircraft is where its
 * TransformComponent says, on the ground right below it. The height of each one
 * is kept here, outside its components, so it is never saved or part of the match.
 *
 * Heights are counted from level 0 of the map. Over plateaus and mountains
 * (M69, up to ten levels, Q89) an aircraft climbs ahead of the high ground and
 * sinks back to its cruise height once past it (U67).
 */

import { CombatComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent, BuildingComponent, VelocityComponent } from "../Component.js";
import { FuelComponent } from "../supply/fuel.js";
import { groundLiftAt } from "../../map/groundLift.js";

/** Height above the ground in px of the map (a tile is 48). `moored` is where it waits on its airfield. */
export const FLIGHT_HEIGHTS = Object.freeze({
    air: Object.freeze({ flying: 110, moored: 0 }),
    bomber: Object.freeze({ flying: 140, moored: 0 }),
    airship: Object.freeze({ flying: 170, moored: 48 })
});
/** Px a second an aircraft climbs or sinks. */
export const CLIMB_PX_S = 80;
/** Px it keeps above the highest ground under and ahead of it, for each kind (U67). */
export const MIN_CLEARANCE = Object.freeze({ air: 64, bomber: 80, airship: 96 });
/** While it climbs over high ground it rises this many px more a second for each px a second it flies, so fast jets clear cliffs too. */
export const CLIMB_PER_SPEED = 0.6;
/** Tiles ahead along its way it looks for higher ground (and the one it is over). */
export const LOOKAHEAD_TILES = 4;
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
    // On a stand, behind a strip that it ran off, or rolling along the runway (U37)
    const flight = entity.getComponent(FuelComponent)?.flight;
    if (Number.isFinite(flight?.leaveX)) return false; // on its way up and out from a helipad (B22)
    if (flight?.isDown || flight?.isRolling) return true;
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

/**
 * The height an aircraft is on its way to. Without `ground` it is the height
 * over flat level-0 land; `ground.under` is the lift of the ground below it or
 * its airfield, `ground.ahead` the highest ground under and ahead of it.
 */
export function wantedLift(kind, parked, ground = null) {
    const { flying, moored } = FLIGHT_HEIGHTS[kind] ?? FLIGHT_HEIGHTS.air;
    const under = ground?.under ?? 0;
    if (parked) return under + moored;
    const ahead = Math.max(under, ground?.ahead ?? under);
    return Math.max(flying, ahead + (MIN_CLEARANCE[kind] ?? MIN_CLEARANCE.air));
}

/** One step of climbing or sinking. */
export function stepLift(lift, wanted, seconds) {
    const most = CLIMB_PX_S * Math.max(0, seconds);
    return Math.abs(wanted - lift) <= most ? wanted : lift + Math.sign(wanted - lift) * most;
}

/** Unit vector of where an aircraft is going: its velocity, else its move target, else its nose. Null when none is known. */
export function headingOf(entity) {
    const velocity = entity?.getComponent?.(VelocityComponent);
    const vx = velocity?.vx || 0;
    const vy = velocity?.vy || 0;
    const speed = Math.hypot(vx, vy);
    if (speed > 1e-3) return { x: vx / speed, y: vy / speed };
    const at = entity?.getComponent?.(TransformComponent);
    const movement = entity?.getComponent?.(MovementComponent);
    if (at && movement?.isMoving && Number.isFinite(movement.targetX) && Number.isFinite(movement.targetY)) {
        const dx = movement.targetX - at.x;
        const dy = movement.targetY - at.y;
        const far = Math.hypot(dx, dy);
        if (far > 1e-3) return { x: dx / far, y: dy / far };
    }
    if (at && movement?.isMoving && Number.isFinite(at.rotation)) return { x: Math.cos(at.rotation), y: Math.sin(at.rotation) };
    return null;
}

/**
 * Highest ground lift in px under (x, y) and on the way ahead, sampled every
 * half tile for `tiles` tiles along `heading` (a unit vector, or null for only
 * the ground below). Pure: reads only the tile map.
 */
export function maxTerrainLiftAhead(tileMap, x, y, heading = null, tiles = LOOKAHEAD_TILES) {
    let most = groundLiftAt(tileMap, x, y);
    if (!tileMap || !heading) return most;
    const size = tileMap.tileSize || 48;
    const steps = Math.max(0, Math.round(tiles * 2));
    for (let k = 1; k <= steps; k++) {
        const far = (k * size) / 2;
        most = Math.max(most, groundLiftAt(tileMap, x + heading.x * far, y + heading.y * far));
    }
    return most;
}

/**
 * One frame of an aircraft's height towards `wanted`. Climbing in flight it
 * rises faster the faster it flies (`speed` px a second), so it is over high
 * ground before it gets there; it sinks back slowly. It never shows below the
 * ground under it (`groundUnder`).
 */
export function nextLift(lift, wanted, seconds, { groundUnder = 0, flying = true, speed = 0 } = {}) {
    const rate = flying && wanted > lift ? CLIMB_PX_S + CLIMB_PER_SPEED * Math.max(0, speed) : CLIMB_PX_S;
    const most = rate * Math.max(0, seconds);
    const stepped = Math.abs(wanted - lift) <= most ? wanted : lift + Math.sign(wanted - lift) * most;
    return Math.max(stepped, Math.min(wanted, groundUnder));
}

/** Where the shadow lies, seen from the place on the ground below the aircraft, for `clearance` px above that ground. */
export const shadowOffset = (clearance) => {
    const lift = Math.max(0, clearance);
    return { x: PARKED_SHADOW + lift * SHADOW_LEAN.x, y: PARKED_SHADOW + lift * SHADOW_LEAN.y };
};

/**
 * Where on the screen the shadow of an aircraft `lift` px above level 0 at map
 * point (x, y) lies: nearer under it over a mountain top, further away over a
 * valley or a quarry pit. The ground is read where the shadow falls, not only
 * under the aircraft (U67).
 */
export function shadowPlace(tileMap, x, y, lift) {
    const below = groundLiftAt(tileMap, x, y);
    const first = shadowOffset(lift - below);
    const ground = groundLiftAt(tileMap, x + first.x, y + first.y);
    const offset = shadowOffset(lift - ground);
    return { x: x + offset.x, y: y + offset.y - ground, ground, clearance: Math.max(0, lift - ground) };
}

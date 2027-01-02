/**
 * Tanks under rifle and machine-gun fire (C26).
 *
 * Bullets do no harm to a tank from the front and sides, and little from behind. They make its crew close the
 * hatches for a while: then it sees less far, turns its turret more slowly and misses soldiers right beside it.
 * Which units are closed this way is `hatches` in `units.json`; work vehicles with the same armour are not.
 *
 * Pure deterministic module: no PIXI, DOM, wall-clock timers or Math.random.
 */

import { CombatComponent, UnitComponent } from "../Component.js";
import { directionalArmourMultiplier } from "./turretAndFlank.js";

export const CLOSED_HATCHES = Object.freeze({
    durationMs: 10000,
    /** Part of a bullet's damage that gets through from behind. */
    rearShare: 0.3,
    sightShare: 0.6,
    traverseShare: 0.5,
    /** Soldiers nearer than this are not noticed through the vision slits. */
    blindTiles: 3
});

/** A unit whose armour stops bullets and whose crew can close the hatches. */
export function hasHatches(entity) {
    return entity?.getComponent?.(UnitComponent)?.hatches === true;
}

export function isBulletWeapon(weapon) {
    return weapon?.warhead === "small-arms";
}

/** True while the crew looks out through slits only. */
export function areHatchesClosed(entity, nowMs = entity?.world?.simTimeMs ?? 0) {
    return (entity?.getComponent?.(UnitComponent)?.hatchesClosedUntilMs ?? 0) > nowMs;
}

/** True if hits with `weapon` blind `target`, whether they do harm or not. */
export function canCloseHatches(weapon, target) {
    return isBulletWeapon(weapon) && hasHatches(target);
}

/**
 * Part of a bullet's damage that gets through the armour of `target`: 1 for everything without hatches.
 * `shot` is a projectile, which knows where it came from, or a weapon; then the place of `attacker` counts.
 * With neither the worst is assumed, a shot from the front.
 */
export function bulletShare(shot, target, attacker = null) {
    if (!canCloseHatches(shot?.weapon, target)) return 1;
    const from = Number.isFinite(shot.startX) && Number.isFinite(shot.startY) ? shot : { attacker };
    return directionalArmourMultiplier(from, target).zone === "rear" ? CLOSED_HATCHES.rearShare : 0;
}

/** A bullet struck: the crew closes the hatches, or keeps them closed. Returns true if it did. */
export function closeHatches(target, weapon, nowMs) {
    if (!canCloseHatches(weapon, target)) return false;
    target.getComponent(UnitComponent).hatchesClosedUntilMs = Math.trunc(nowMs) + CLOSED_HATCHES.durationMs;
    return true;
}

/** True if the crew of `attacker` does not see the soldier `distance` pixels beside it. */
export function isInBlindSpot(attacker, target, distance, tileSize = 48) {
    if (distance > CLOSED_HATCHES.blindTiles * tileSize || !hasHatches(attacker) || !areHatchesClosed(attacker)) return false;
    return target?.getComponent?.(UnitComponent)?.unitClass === "infantry"
        && attacker.getComponent(CombatComponent)?.target !== target;
}

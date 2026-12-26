/**
 * Weapon data model: what a weapon in `weapons.json` can do.
 *
 * Plain logic with no PIXI or DOM access. Distances are in tiles and times in
 * seconds, as in the data files. Damage against armour is a separate step.
 */

export const LAYERS = Object.freeze({ GROUND: "ground", AIR: "air" });
export const PROJECTILES = Object.freeze({ INSTANT: "instant", BALLISTIC: "ballistic", HOMING: "homing" });

/**
 * Rules between a weapon's fields, which the JSON schema cannot express.
 * Fields of the wrong type are skipped: the schema already reports those.
 *
 * @param {object} def - raw weapon definition
 * @returns {{path: string, message: string}[]} empty when valid
 */
export function weaponFieldErrors(def) {
    const errors = [];
    if (def?.minRange >= def?.range) {
        errors.push({ path: "minRange", message: `must be less than range (${def.range}), got ${def.minRange}` });
    }
    const { type, speed } = def?.projectile ?? {};
    if (type === PROJECTILES.INSTANT && speed !== undefined) {
        errors.push({ path: "projectile.speed", message: "must be left out for an instant weapon" });
    }
    if ((type === PROJECTILES.BALLISTIC || type === PROJECTILES.HOMING) && speed === undefined) {
        errors.push({ path: "projectile.speed", message: `is missing (required for a ${type} weapon)` });
    }
    return errors;
}

/** Shots per second. */
export function fireRate(weapon) {
    return 1 / weapon.reload;
}

/** Whether the weapon can shoot at a layer (`LAYERS`). */
export function canTarget(weapon, layer) {
    return weapon.targets.includes(layer);
}

/** Whether a target `distance` tiles away is neither too far nor too close. */
export function isInWeaponRange(weapon, distance) {
    return distance <= weapon.range && distance >= weapon.minRange;
}

/** Seconds from firing to impact over `distance` tiles. */
export function flightTime(weapon, distance) {
    return weapon.projectile.type === PROJECTILES.INSTANT ? 0 : distance / weapon.projectile.speed;
}

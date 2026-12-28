/**
 * Weapon data model: what a weapon in `weapons.json` can do.
 *
 * Plain logic with no PIXI or DOM access. Distances are in tiles and times in
 * seconds, as in the data files. Damage against armour is a separate step.
 */

export const LAYERS = Object.freeze({ GROUND: "ground", AIR: "air" });
export const PROJECTILES = Object.freeze({ INSTANT: "instant", BALLISTIC: "ballistic", HOMING: "homing" });
export const TRAJECTORIES = Object.freeze({ DIRECT: "direct", BALLISTIC: "ballistic" });

export const INDIRECT_UNIT_WEAPONS = Object.freeze({
    artillery: "artillery-shell",
    "mortar-gunner": "mortar-shell",
    "siege-howitzer": "howitzer-shell",
    "rocket-truck": "rocket-salvo",
    "chemical-mortar": "chemical-mortar-shell"
});

export const INDIRECT_FIRE_UNITS = Object.freeze(Object.keys(INDIRECT_UNIT_WEAPONS));

export const INDIRECT_WEAPON_IDS = Object.freeze([
    "artillery-shell",
    "mortar-shell",
    "howitzer-shell",
    "rocket-salvo",
    "chemical-mortar-shell",
    "bomb"
]);

/** Line-of-fire trajectory for a weapon (and optional unit type): 'direct' or 'ballistic'. */
export function weaponTrajectory(weapon, unitType = null) {
    if (weapon?.trajectory === TRAJECTORIES.BALLISTIC || weapon?.trajectory === TRAJECTORIES.DIRECT) {
        return weapon.trajectory;
    }
    if (weapon?.id && INDIRECT_WEAPON_IDS.includes(weapon.id)) {
        return TRAJECTORIES.BALLISTIC;
    }
    if (unitType && INDIRECT_FIRE_UNITS.includes(unitType)) {
        return TRAJECTORIES.BALLISTIC;
    }
    return TRAJECTORIES.DIRECT;
}

/** True iff the weapon fires on a high indirect arcing trajectory over hills and walls. */
export function isIndirectWeapon(weapon, unitType = null) {
    return weaponTrajectory(weapon, unitType) === TRAJECTORIES.BALLISTIC;
}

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
    if (typeof def?.accurateRange === "number" && typeof def?.range === "number" && def.accurateRange > def.range) {
        errors.push({ path: "accurateRange", message: `must be at most range (${def.range}), got ${def.accurateRange}` });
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

export {
    weaponAccurateRange,
    formatWeaponAccuracyTooltip,
    formatCombatItemTooltip
} from "./accuracy.js";

/**
 * Damage against armour.
 *
 * A weapon's warhead (`warheads.json`) says how well it does against each
 * armour class. A weapon can replace single values with its own `versus`.
 *
 * Plain logic with no PIXI or DOM access.
 */

/** Armour of anything that has none given. */
export const NO_ARMOUR = "none";

/**
 * Give each weapon its full `versus` table: the warhead's values, with the
 * weapon's own on top.
 *
 * @param {Map<string, object>} weapons - normalized weapon definitions
 * @param {Map<string, object>} warheads - normalized warhead definitions
 * @returns {Map<string, object>} new map; inputs are not changed
 */
export function resolveWarheads(weapons, warheads) {
    return new Map([...weapons].map(([id, weapon]) =>
        [id, { ...weapon, versus: { ...warheads.get(weapon.warhead).versus, ...weapon.versus } }]));
}

/**
 * Health one hit takes off, as a whole number so every player's game counts the
 * same. A hit that can do harm always takes at least 1.
 *
 * @param {object} weapon - a weapon from `resolveWarheads`
 * @param {string} armour - armour id of the target
 * @param {number} share - part of the damage that arrives, 0 to 1 (area damage)
 */
export function damageAgainst(weapon, armour, share = 1) {
    const damage = weapon.damage * weapon.versus[armour] * share;
    return damage > 0 ? Math.max(1, Math.round(damage)) : 0;
}

/**
 * Armour classes a warhead gives no value for.
 *
 * @returns {{path: string, message: string}[]} empty when valid
 */
export function missingArmourErrors(warhead, armourIds) {
    return [...armourIds]
        .filter((id) => warhead?.versus && warhead.versus[id] === undefined)
        .map((id) => ({ path: `versus.${id}`, message: "is missing (every armour class needs a value)" }));
}

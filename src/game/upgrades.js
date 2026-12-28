/**
 * Transport upgrades: `upgrades` in rules.json says what each one costs and
 * does, `match.upgrades[faction]` which ones a faction has.
 */

import { attachUniqueFactionAliases, resolveSideId } from "./players.js";

export const NO_EFFECTS = Object.freeze({
    speed: 1,
    length: 1,
    trainHealth: 1,
    airPowerTiles: 0,
    buried: Object.freeze([]),
    fuelRange: 1,
    cleanFuelFallback: false
});

export function hasUpgrade(match, faction, id) {
    const side = resolveSideId(match, faction);
    return match.upgrades?.[side]?.includes(id) ?? false;
}

export function addUpgrade(match, faction, id) {
    const side = resolveSideId(match, faction);
    if (hasUpgrade(match, side, id)) return;
    match.upgrades = { ...match.upgrades, [side]: [...(match.upgrades?.[side] ?? []), id] };
    if (match.players) attachUniqueFactionAliases(match.upgrades, match.players);
}

/** Upgrades the faction can ever have, as items for the tech tree. */
export function upgradesFor(rules, faction) {
    return Object.entries(rules.upgrades ?? {})
        .filter(([, { factions }]) => !factions || factions.includes(faction))
        .map(([id, upgrade]) => ({ id, ...upgrade }));
}

/** Everything a faction's upgrades do together: factors multiply, the rest adds up. */
export function upgradeEffects(match, faction, rules) {
    const side = resolveSideId(match, faction);
    const sum = { ...NO_EFFECTS };
    for (const id of match?.upgrades?.[side] ?? []) {
        const {
            speed = 1,
            length = 1,
            trainHealth = 1,
            airPowerTiles = 0,
            buried = [],
            fuelRange = 1,
            cleanFuelFallback = false
        } = rules.upgrades?.[id]?.effects ?? {};
        sum.speed *= speed;
        sum.length *= length;
        sum.trainHealth *= trainHealth;
        sum.airPowerTiles = Math.max(sum.airPowerTiles, airPowerTiles);
        sum.buried = [...sum.buried, ...buried];
        sum.fuelRange *= fuelRange;
        sum.cleanFuelFallback = sum.cleanFuelFallback || Boolean(cleanFuelFallback);
    }
    return sum;
}

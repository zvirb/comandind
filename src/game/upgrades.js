/**
 * Transport upgrades: `upgrades` in rules.json says what each one costs and
 * does, `match.upgrades[faction]` which ones a faction has.
 */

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
    return match.upgrades?.[faction]?.includes(id) ?? false;
}

export function addUpgrade(match, faction, id) {
    if (hasUpgrade(match, faction, id)) return;
    match.upgrades = { ...match.upgrades, [faction]: [...(match.upgrades?.[faction] ?? []), id] };
}

/** Upgrades the faction can ever have, as items for the tech tree. */
export function upgradesFor(rules, faction) {
    return Object.entries(rules.upgrades ?? {})
        .filter(([, { factions }]) => !factions || factions.includes(faction))
        .map(([id, upgrade]) => ({ id, ...upgrade }));
}

/** Everything a faction's upgrades do together: factors multiply, the rest adds up. */
export function upgradeEffects(match, faction, rules) {
    const sum = { ...NO_EFFECTS };
    for (const id of match?.upgrades?.[faction] ?? []) {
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

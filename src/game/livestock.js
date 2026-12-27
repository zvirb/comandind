/**
 * What the animals of the game are and how they live
 * (Markus, 27 Dec 2026: herds are "moving creatures that can be penned in near
 * farms. They self replicate based on what the farms upgrades are and tend to
 * stay nearby because of the farms feeding them").
 *
 * What a farm of each tier does for them is in FARM_TIERS (resources.js).
 * Pure numbers, no PIXI or DOM. HerdSystem runs them.
 */

/** Speeds are in tiles a second. `food` is what a grown animal gives; a young one gives half. */
export const SPECIES = Object.freeze({
    deer: Object.freeze({ name: "deer", food: 4, health: 60, walk: 0.55, run: 2.4 }),
    gazelle: Object.freeze({ name: "gazelles", food: 4, health: 60, walk: 0.55, run: 2.4 }),
    reindeer: Object.freeze({ name: "reindeer", food: 4, health: 60, walk: 0.55, run: 2.4 }),
    sheep: Object.freeze({ name: "sheep", food: 2, health: 40, walk: 0.4, run: 1.5 }),
    pig: Object.freeze({ name: "pigs", food: 3, health: 45, walk: 0.35, run: 1.3 }),
    hen: Object.freeze({ name: "hens", food: 1, health: 10, walk: 0.35, run: 1.3 }),
    cow: Object.freeze({ name: "cattle", food: 6, health: 90, walk: 0.35, run: 1.3 })
});

/** The game that lives wild on each kind of map. */
export const WILD_SPECIES = Object.freeze({ temperate: "deer", desert: "gazelle", winter: "reindeer" });

/** Animals this near a farm smell the feed and come, as long as it has room. */
export const FEED_REACH_TILES = 12;
/** A wild herd has a young one this often, up to `WILD_ROOM` animals. */
export const WILD_BIRTH_SECONDS = 150;
export const WILD_ROOM = 6;
/** How long a young animal takes to grow up. */
export const GROW_SECONDS = 60;
/** A newborn's size next to a grown one. */
export const YOUNG_SIZE = 0.55;

/** A farm brings in its harvest (`foodPerCycle` in FARM_TIERS) this often. */
export const HARVEST_SECONDS = 60;

/** 0 for a newborn, 1 for a grown animal. */
export const grownShare = (age) => Math.min(1, age / GROW_SECONDS);

export function foodOf(species, age) {
    return Math.ceil(SPECIES[species].food * (grownShare(age) < 1 ? 0.5 : 1));
}

/** "4 sheep, 2 pigs" for a list of species. */
export function herdText(species) {
    return Object.keys(SPECIES)
        .map((id) => [species.filter((other) => other === id).length, SPECIES[id].name])
        .filter(([count]) => count > 0)
        .map(([count, name]) => `${count} ${name}`)
        .join(", ");
}

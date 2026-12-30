/**
 * What the animals of the game are and how they live
 * (Markus, 27 Dec 2026: herds are "moving creatures that can be penned in near
 * farms. They self replicate based on what the farms upgrades are and tend to
 * stay nearby because of the farms feeding them").
 *
 * What a farm of each tier does for them is in FARM_TIERS (resources.js).
 * Pure numbers, no PIXI or DOM. HerdSystem runs them.
 */

/** Speeds are in tiles a second. `food` is what a grown animal gives; a young one gives half. `stridePx` is screen px per walk cycle. */
export const SPECIES = Object.freeze({
    deer: Object.freeze({ name: "deer", food: 4, health: 60, walk: 0.55, run: 2.4, stridePx: 22 }),
    gazelle: Object.freeze({ name: "gazelles", food: 4, health: 60, walk: 0.55, run: 2.4, stridePx: 22 }),
    reindeer: Object.freeze({ name: "reindeer", food: 4, health: 60, walk: 0.55, run: 2.4, stridePx: 22 }),
    kangaroo: Object.freeze({ name: "kangaroos", food: 4, health: 65, walk: 0.6, run: 2.6, stridePx: 26 }),
    "wild-boar": Object.freeze({ name: "wild boar", sprite: "n-beast-wild-boar", food: 4, health: 70, walk: 0.55, run: 2.3, stridePx: 18 }),
    "musk-ox": Object.freeze({ name: "musk oxen", sprite: "n-arctic-musk-ox", food: 6, health: 95, walk: 0.4, run: 1.8, stridePx: 22 }),
    buffalo: Object.freeze({ name: "water buffalo", sprite: "n-jungle-buffalo-wild", food: 4, health: 60, walk: 0.55, run: 2.4, stridePx: 24 }),
    tapir: Object.freeze({ name: "tapirs", sprite: "n-jungle-tapir-malayan", food: 4, health: 65, walk: 0.5, run: 2.1, stridePx: 18 }),
    sheep: Object.freeze({ name: "sheep", food: 2, health: 40, walk: 0.4, run: 1.5, stridePx: 16 }),
    pig: Object.freeze({ name: "pigs", food: 3, health: 45, walk: 0.35, run: 1.3, stridePx: 15 }),
    hen: Object.freeze({ name: "hens", food: 1, health: 10, walk: 0.35, run: 1.3, stridePx: 11 }),
    goat: Object.freeze({ name: "goats", food: 2, health: 42, walk: 0.45, run: 1.7, stridePx: 16 }),
    cow: Object.freeze({ name: "cattle", food: 6, health: 90, walk: 0.35, run: 1.3, stridePx: 20 }),
    horse: Object.freeze({ name: "horses", food: 5, health: 85, walk: 0.5, run: 2.3, stridePx: 24 }),
    camel: Object.freeze({ name: "camels", food: 6, health: 95, walk: 0.45, run: 1.9, stridePx: 24 }),
    dog: Object.freeze({ name: "dogs", food: 1, health: 35, walk: 0.55, run: 2.3, stridePx: 17 })
});

/** The game that lives wild on each kind of map. */
export const WILD_SPECIES = Object.freeze({
    temperate: "deer",
    wetland: "buffalo",
    jungle: "buffalo",
    desert: "gazelle",
    winter: "reindeer",
    arctic: "reindeer",
    australia: "kangaroo",
    "western-australia": "kangaroo"
});

/** Use the same fallback for spawning, respawning and loading the herd artwork. */
export const wildSpeciesForBiome = (biome) => WILD_SPECIES[biome] ?? WILD_SPECIES.temperate;

/** Atlas sprite id for the 16-facing 3D animal sheet of a species (RA12). */
export const animalSpriteId = (species) => SPECIES[species]?.sprite ?? `n-animal-${species}`;

const ROAMING_ALTERNATE = Object.freeze({
    deer: "wild-boar", gazelle: "camel", reindeer: "musk-ox", buffalo: "tapir"
});

/** Player herds stay equal. The stable map order alternates neutral herds without consuming match RNG. */
export function assignWildHerds(herds, biome) {
    const primary = wildSpeciesForBiome(biome);
    const alternate = ROAMING_ALTERNATE[primary] ?? primary;
    let neutral = 0;
    return herds.map((herd) => {
        if (Object.hasOwn(SPECIES, herd.species)) return herd;
        const species = herd.ownerPlayerId === null && neutral++ % 2 === 0 ? alternate : primary;
        return { ...herd, species };
    });
}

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

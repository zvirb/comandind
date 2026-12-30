/**
 * Pure catalog, sprite mapping, biome/hour bird selection, spatial/zoom
 * attenuation, pitch variation, and combat-silence rules for animal audio
 * (AU24, AU16, AU23). Zero DOM, Web Audio, or PIXI imports.
 */

export const MAX_ANIMAL_VOICES = 5;
export const SHOT_QUIET_MS = 30_000;

export const ALLOWED_ANIMAL_LICENSES = Object.freeze([
    "CC0-1.0",
    "PD-USGov-NPS",
    "PD-USGov-NOAA",
    "PD-USGov-FWS",
    "PD-Mark-1.0",
    "CC-BY-3.0",
    "CC-BY-4.0"
]);

/** Non-animal environment/marker sprite IDs inside `art/shared/n-{bird,beast,sea}-*`. */
export const NON_ANIMAL_SPRITE_IDS = Object.freeze([
    "n-bird-shadow",
    "n-beast-den-cave",
    "n-beast-den-burrow",
    "n-beast-tracks",
    "n-beast-bones",
    "n-sea-splash",
    "n-sea-route-icons",
    "n-sea-sink-a-aircraft-carrier",
    "n-sea-sink-a-container-ship",
    "n-sea-sink-a-cruiser",
    "n-sea-sink-a-frigate",
    "n-sea-sink-a-gunboat",
    "n-sea-sink-a-landing-craft",
    "n-sea-sink-a-salvage-barge",
    "n-sea-sink-b-aircraft-carrier",
    "n-sea-sink-b-container-ship",
    "n-sea-sink-b-cruiser",
    "n-sea-sink-b-frigate",
    "n-sea-sink-b-gunboat",
    "n-sea-sink-b-landing-craft",
    "n-sea-sink-b-salvage-tug",
    "n-sea-sink-c-aircraft-carrier",
    "n-sea-sink-c-container-ship",
    "n-sea-sink-c-cruiser",
    "n-sea-sink-c-frigate",
    "n-sea-sink-c-gunboat",
    "n-sea-sink-c-landing-craft",
    "n-sea-sink-c-salvage-pontoon",
    "n-sea-sink-fx"
]);

export const ANIMAL_CATEGORIES = Object.freeze([
    Object.freeze({ id: "farm", label: "Farm & Livestock" }),
    Object.freeze({ id: "wild", label: "Wild Herds" }),
    Object.freeze({ id: "pet", label: "Village Pets & Poultry" }),
    Object.freeze({ id: "bird", label: "Tree, Biome & Australian Birds" }),
    Object.freeze({ id: "beast", label: "Dangerous Animals" }),
    Object.freeze({ id: "sea", label: "Sea Animals" }),
    Object.freeze({ id: "foley", label: "Herd Foley" })
]);

function meta(name, category, {
    biomes = ["temperate"],
    activeHours = ["dawn", "day", "dusk"],
    volume = 0.72,
    pitchRange = [0.92, 1.08],
    sizeClass = "medium",
    events = ["call"]
} = {}) {
    return Object.freeze({
        name,
        category,
        biomes: Object.freeze(biomes),
        activeHours: Object.freeze(activeHours),
        volume,
        pitchRange: Object.freeze(pitchRange),
        sizeClass,
        events: Object.freeze(events)
    });
}

/** Complete metadata for all 60 animal species + shared herd foley. */
export const ANIMAL_SPECIES_META = Object.freeze({
    // 12 Farm & Wild Herds (src/game/livestock.js)
    cow: meta("Cow", "farm", { biomes: ["temperate", "western-australia"], volume: 0.78, pitchRange: [0.91, 1.07], sizeClass: "large", events: ["call", "fright", "graze", "walk"] }),
    sheep: meta("Sheep", "farm", { biomes: ["temperate", "winter", "western-australia"], volume: 0.72, pitchRange: [0.90, 1.12], sizeClass: "medium", events: ["call", "fright", "graze", "walk"] }),
    pig: meta("Pig", "farm", { biomes: ["temperate"], volume: 0.74, pitchRange: [0.90, 1.10], sizeClass: "medium", events: ["call", "fright", "graze", "walk"] }),
    hen: meta("Hen", "farm", { biomes: ["temperate", "desert", "western-australia"], volume: 0.64, pitchRange: [0.92, 1.12], sizeClass: "small", events: ["call", "fright", "graze", "walk"] }),
    goat: meta("Goat", "farm", { biomes: ["temperate", "desert"], volume: 0.70, pitchRange: [0.90, 1.12], sizeClass: "medium", events: ["call", "fright", "graze", "walk"] }),
    horse: meta("Horse", "farm", { biomes: ["temperate", "desert", "western-australia"], volume: 0.78, pitchRange: [0.92, 1.08], sizeClass: "large", events: ["call", "fright", "graze", "walk"] }),
    camel: meta("Camel", "farm", { biomes: ["desert"], volume: 0.78, pitchRange: [0.90, 1.08], sizeClass: "large", events: ["call", "fright", "graze", "walk"] }),
    dog: meta("Dog", "farm", { biomes: ["temperate", "desert", "winter", "western-australia"], activeHours: ["dawn", "day", "dusk", "night"], volume: 0.72, pitchRange: [0.88, 1.12], sizeClass: "medium", events: ["call", "fright", "graze", "walk"] }),
    deer: meta("Deer", "wild", { biomes: ["temperate"], activeHours: ["dawn", "day", "dusk"], volume: 0.74, pitchRange: [0.91, 1.09], sizeClass: "medium", events: ["call", "fright", "graze", "walk"] }),
    gazelle: meta("Gazelle", "wild", { biomes: ["desert"], activeHours: ["dawn", "day", "dusk"], volume: 0.70, pitchRange: [0.92, 1.10], sizeClass: "medium", events: ["call", "fright", "graze", "walk"] }),
    reindeer: meta("Reindeer", "wild", { biomes: ["winter", "arctic"], activeHours: ["dawn", "day", "dusk"], volume: 0.74, pitchRange: [0.91, 1.08], sizeClass: "large", events: ["call", "fright", "graze", "walk"] }),
    kangaroo: meta("Kangaroo", "wild", { biomes: ["western-australia"], activeHours: ["dawn", "day", "dusk"], volume: 0.74, pitchRange: [0.92, 1.08], sizeClass: "large", events: ["call", "fright", "graze", "walk"] }),

    buffalo: meta("Water buffalo", "wild", { biomes: ["wetland", "jungle"], sizeClass: "large", pitchRange: [0.75, 0.85], events: ["call", "fright", "graze", "walk"] }),
    tapir: meta("Tapir", "wild", { biomes: ["wetland", "jungle"], sizeClass: "medium", pitchRange: [1.1, 1.25], events: ["call", "fright", "graze", "walk"] }),
    "musk-ox": meta("Musk ox", "wild", { biomes: ["arctic", "winter"], sizeClass: "large", pitchRange: [0.65, 0.8], events: ["call", "fright", "graze", "walk"] }),

    // Shared natural herd foley
    "herd-graze": meta("Herd grazing", "foley", { biomes: ["temperate", "desert", "winter", "western-australia"], volume: 0.45, pitchRange: [0.92, 1.08], sizeClass: "medium", events: ["graze"] }),
    "herd-walk": meta("Herd walking", "foley", { biomes: ["temperate", "desert", "winter", "western-australia"], volume: 0.42, pitchRange: [0.90, 1.10], sizeClass: "medium", events: ["walk"] }),

    // 7 Village Pets & Town Poultry
    cat: meta("Cat", "pet", { biomes: ["temperate", "desert", "winter", "western-australia"], activeHours: ["dawn", "day", "dusk", "night"], volume: 0.62, pitchRange: [0.90, 1.14], sizeClass: "small", events: ["call", "fright"] }),
    cockerel: meta("Cockerel", "pet", { biomes: ["temperate", "desert", "western-australia"], activeHours: ["dawn", "day"], volume: 0.72, pitchRange: [0.92, 1.08], sizeClass: "small", events: ["call"] }),
    duck: meta("Duck", "pet", { biomes: ["temperate", "wetland"], activeHours: ["dawn", "day", "dusk"], volume: 0.66, pitchRange: [0.90, 1.12], sizeClass: "small", events: ["call", "fright"] }),
    donkey: meta("Donkey", "pet", { biomes: ["temperate", "desert"], activeHours: ["dawn", "day", "dusk"], volume: 0.76, pitchRange: [0.92, 1.08], sizeClass: "large", events: ["call"] }),
    pigeon: meta("Pigeon", "pet", { biomes: ["temperate", "desert", "winter", "western-australia"], activeHours: ["dawn", "day", "dusk"], volume: 0.56, pitchRange: [0.92, 1.10], sizeClass: "small", events: ["call", "fright"] }),
    sparrow: meta("Sparrow", "pet", { biomes: ["temperate", "desert", "western-australia"], activeHours: ["dawn", "day", "dusk"], volume: 0.52, pitchRange: [0.92, 1.12], sizeClass: "small", events: ["call"] }),
    "cage-bird": meta("Cage bird", "pet", { biomes: ["temperate", "desert", "winter", "western-australia"], activeHours: ["dawn", "day"], volume: 0.50, pitchRange: [0.94, 1.10], sizeClass: "small", events: ["call"] }),

    // 11 Tree, Biome & Australian Birds
    crow: meta("Crow", "bird", { biomes: ["temperate", "winter", "arctic"], activeHours: ["dawn", "day", "dusk"], volume: 0.64, pitchRange: [0.90, 1.10], sizeClass: "small", events: ["call"] }),
    gull: meta("Gull", "bird", { biomes: ["temperate", "winter", "desert", "western-australia", "arctic"], activeHours: ["dawn", "day", "dusk"], volume: 0.64, pitchRange: [0.90, 1.12], sizeClass: "small", events: ["call"] }),
    owl: meta("Owl", "bird", { biomes: ["temperate", "winter", "wetland", "arctic"], activeHours: ["dusk", "night"], volume: 0.62, pitchRange: [0.92, 1.08], sizeClass: "small", events: ["call"] }),
    "bird-flock": meta("Flock wing burst", "bird", { biomes: ["temperate", "desert", "winter", "western-australia", "wetland"], activeHours: ["dawn", "day", "dusk", "night"], volume: 0.72, pitchRange: [0.94, 1.06], sizeClass: "small", events: ["burst"] }),
    dove: meta("Dove", "bird", { biomes: ["temperate", "desert", "western-australia"], activeHours: ["dawn", "day", "dusk"], volume: 0.54, pitchRange: [0.93, 1.07], sizeClass: "small", events: ["call"] }),
    lark: meta("Lark", "bird", { biomes: ["temperate", "western-australia"], activeHours: ["dawn", "day"], volume: 0.54, pitchRange: [0.94, 1.10], sizeClass: "small", events: ["call"] }),
    vulture: meta("Vulture", "bird", { biomes: ["desert"], activeHours: ["day", "dusk"], volume: 0.62, pitchRange: [0.92, 1.08], sizeClass: "medium", events: ["call"] }),
    kookaburra: meta("Kookaburra", "bird", { biomes: ["western-australia"], activeHours: ["dawn", "day", "dusk"], volume: 0.72, pitchRange: [0.94, 1.08], sizeClass: "small", events: ["call"] }),
    magpie: meta("Australian magpie", "bird", { biomes: ["western-australia"], activeHours: ["dawn", "day", "dusk"], volume: 0.64, pitchRange: [0.94, 1.08], sizeClass: "small", events: ["call"] }),
    cockatoo: meta("Cockatoo", "bird", { biomes: ["western-australia"], activeHours: ["dawn", "day", "dusk"], volume: 0.68, pitchRange: [0.92, 1.10], sizeClass: "small", events: ["call"] }),
    "drop-bear": meta("Drop bear", "bird", { biomes: ["western-australia"], activeHours: ["dawn", "day", "dusk", "night"], volume: 0.80, pitchRange: [0.88, 1.04], sizeClass: "large", events: ["call"] }),

    // 26 Dangerous Animals (scripts/art/hd/animals/dangerous-animals.mjs)
    wolf: meta("Wolf", "beast", { biomes: ["temperate", "winter", "arctic"], activeHours: ["dusk", "night"], volume: 0.80, pitchRange: [0.90, 1.10], sizeClass: "medium", events: ["call", "fright"] }),
    alligator: meta("Alligator", "beast", { biomes: ["wetland"], activeHours: ["dawn", "day", "dusk", "night"], volume: 0.82, pitchRange: [0.90, 1.06], sizeClass: "large", events: ["call"] }),
    crocodile: meta("Crocodile", "beast", { biomes: ["desert", "wetland", "western-australia"], activeHours: ["dawn", "day", "dusk", "night"], volume: 0.80, pitchRange: [0.90, 1.08], sizeClass: "large", events: ["call", "fright"] }),
    "black-panther": meta("Black panther", "beast", { biomes: ["wetland"], activeHours: ["dusk", "night"], volume: 0.78, pitchRange: [0.90, 1.06], sizeClass: "large", events: ["call"] }),
    "brown-bear": meta("Brown bear", "beast", { biomes: ["temperate", "winter"], activeHours: ["dawn", "day", "dusk"], volume: 0.82, pitchRange: [0.88, 1.06], sizeClass: "large", events: ["call"] }),
    "polar-bear": meta("Polar bear", "beast", { biomes: ["winter", "arctic"], activeHours: ["dawn", "day", "dusk", "night"], volume: 0.82, pitchRange: [0.88, 1.05], sizeClass: "large", events: ["call"] }),
    "wild-boar": meta("Wild boar", "beast", { biomes: ["temperate"], activeHours: ["dawn", "dusk", "night"], volume: 0.76, pitchRange: [0.90, 1.10], sizeClass: "medium", events: ["call"] }),
    lynx: meta("Lynx", "beast", { biomes: ["temperate", "winter"], activeHours: ["dusk", "night"], volume: 0.74, pitchRange: [0.92, 1.10], sizeClass: "medium", events: ["call"] }),
    adder: meta("Adder", "beast", { biomes: ["temperate"], activeHours: ["day", "dusk"], volume: 0.60, pitchRange: [0.92, 1.10], sizeClass: "small", events: ["call"] }),
    hyena: meta("Hyena", "beast", { biomes: ["desert"], activeHours: ["dusk", "night"], volume: 0.76, pitchRange: [0.90, 1.10], sizeClass: "medium", events: ["call"] }),
    leopard: meta("Leopard", "beast", { biomes: ["desert", "wetland"], activeHours: ["dusk", "night"], volume: 0.78, pitchRange: [0.90, 1.08], sizeClass: "large", events: ["call"] }),
    cobra: meta("Cobra", "beast", { biomes: ["desert"], activeHours: ["day", "dusk"], volume: 0.64, pitchRange: [0.92, 1.10], sizeClass: "small", events: ["call"] }),
    scorpion: meta("Scorpion", "beast", { biomes: ["desert"], activeHours: ["dusk", "night"], volume: 0.56, pitchRange: [0.92, 1.12], sizeClass: "small", events: ["call"] }),
    wolverine: meta("Wolverine", "beast", { biomes: ["winter", "arctic"], activeHours: ["dawn", "day", "dusk", "night"], volume: 0.76, pitchRange: [0.90, 1.08], sizeClass: "medium", events: ["call"] }),
    walrus: meta("Walrus", "beast", { biomes: ["winter", "arctic"], activeHours: ["dawn", "day", "dusk"], volume: 0.80, pitchRange: [0.88, 1.06], sizeClass: "large", events: ["call"] }),
    hippo: meta("Hippo", "beast", { biomes: ["wetland"], activeHours: ["dawn", "day", "dusk", "night"], volume: 0.82, pitchRange: [0.88, 1.06], sizeClass: "large", events: ["call"] }),
    tiger: meta("Tiger", "beast", { biomes: ["wetland"], activeHours: ["dawn", "dusk", "night"], volume: 0.84, pitchRange: [0.88, 1.06], sizeClass: "large", events: ["call"] }),
    elephant: meta("Elephant", "beast", { biomes: ["wetland"], activeHours: ["dawn", "day", "dusk"], volume: 0.84, pitchRange: [0.90, 1.06], sizeClass: "large", events: ["call"] }),
    "giant-snake": meta("Giant snake", "beast", { biomes: ["wetland"], activeHours: ["dawn", "day", "dusk", "night"], volume: 0.66, pitchRange: [0.88, 1.06], sizeClass: "medium", events: ["call"] }),
    "mosquito-swarm": meta("Mosquito swarm", "beast", { biomes: ["wetland"], activeHours: ["dawn", "dusk", "night"], volume: 0.48, pitchRange: [0.94, 1.08], sizeClass: "small", events: ["call"] }),
    cougar: meta("Cougar", "beast", { biomes: ["temperate", "mountain"], activeHours: ["dusk", "night"], volume: 0.78, pitchRange: [0.90, 1.08], sizeClass: "large", events: ["call"] }),
    "snow-leopard": meta("Snow leopard", "beast", { biomes: ["winter", "mountain"], activeHours: ["dawn", "dusk", "night"], volume: 0.76, pitchRange: [0.90, 1.08], sizeClass: "medium", events: ["call"] }),
    eagle: meta("Eagle", "beast", { biomes: ["temperate", "mountain", "western-australia"], activeHours: ["dawn", "day"], volume: 0.72, pitchRange: [0.92, 1.10], sizeClass: "small", events: ["call"] }),
    dingo: meta("Dingo", "beast", { biomes: ["western-australia"], activeHours: ["dusk", "night"], volume: 0.78, pitchRange: [0.90, 1.10], sizeClass: "medium", events: ["call"] }),
    "brown-snake": meta("Brown snake", "beast", { biomes: ["western-australia"], activeHours: ["day", "dusk"], volume: 0.62, pitchRange: [0.92, 1.10], sizeClass: "small", events: ["call"] }),
    cassowary: meta("Cassowary", "beast", { biomes: ["western-australia", "wetland"], activeHours: ["dawn", "day", "dusk"], volume: 0.78, pitchRange: [0.88, 1.06], sizeClass: "large", events: ["call"] }),

    // 4 Sea Animals (scripts/art/hd/animals/sea-animals.mjs)
    shark: meta("Shark", "sea", { biomes: ["temperate", "desert", "western-australia", "wetland"], activeHours: ["dawn", "day", "dusk", "night"], volume: 0.72, pitchRange: [0.92, 1.08], sizeClass: "large", events: ["call"] }),
    dolphin: meta("Dolphin", "sea", { biomes: ["temperate", "desert", "western-australia", "wetland"], activeHours: ["dawn", "day", "dusk"], volume: 0.72, pitchRange: [0.94, 1.08], sizeClass: "medium", events: ["call"] }),
    "killer-whale": meta("Killer whale (Orca)", "sea", { biomes: ["temperate", "winter", "arctic"], activeHours: ["dawn", "day", "dusk", "night"], volume: 0.80, pitchRange: [0.92, 1.06], sizeClass: "large", events: ["call"] }),
    seal: meta("Seal", "sea", { biomes: ["temperate", "winter", "arctic"], activeHours: ["dawn", "day", "dusk"], volume: 0.72, pitchRange: [0.90, 1.10], sizeClass: "medium", events: ["call"] })
});

const sprite = (species, pitchScale = 1) => Object.freeze({ species, pitchScale });

/** Every non-marker animal sprite under `art/shared/n-{animal,pet,bird,beast,sea}-*`. */
export const SPRITE_TO_ANIMAL_SOUND = Object.freeze({
    // Herd / Farm sprites
    "n-animal-camel": sprite("camel"),
    "n-animal-cow": sprite("cow"),
    "n-animal-deer": sprite("deer"),
    "n-animal-dog": sprite("dog"),
    "n-animal-gazelle": sprite("gazelle"),
    "n-animal-goat": sprite("goat"),
    "n-animal-hen": sprite("hen"),
    "n-animal-horse": sprite("horse"),
    "n-animal-kangaroo": sprite("kangaroo"),
    "n-animal-pig": sprite("pig"),
    "n-animal-reindeer": sprite("reindeer"),
    "n-animal-sheep": sprite("sheep"),
    // Village pets & poultry
    "n-pet-cage-bird": sprite("cage-bird"),
    "n-pet-cat-ginger": sprite("cat", 1.03),
    "n-pet-cat-tabby": sprite("cat", 1.0),
    "n-pet-cat-tuxedo": sprite("cat", 0.97),
    "n-pet-cockerel": sprite("cockerel"),
    "n-pet-dog-hound": sprite("dog", 0.91),
    "n-pet-dog-mountain": sprite("dog", 0.86),
    "n-pet-dog-shepherd": sprite("dog", 0.96),
    "n-pet-dog-terrier": sprite("dog", 1.14),
    "n-pet-donkey": sprite("donkey"),
    "n-pet-duck": sprite("duck"),
    "n-pet-hen-chicks": sprite("hen", 1.06),
    "n-pet-pigeon": sprite("pigeon"),
    "n-pet-sparrow": sprite("sparrow"),
    "n-pet-village-goat": sprite("goat", 1.02),
    // Tree & sky birds
    "n-bird-burst": sprite("bird-flock"),
    "n-bird-crow": sprite("crow"),
    "n-bird-gull": sprite("gull"),
    "n-bird-owl": sprite("owl"),
    "n-bird-pigeon": sprite("pigeon"),
    "n-bird-small": sprite("sparrow"),
    // Dangerous animals (+ higher-pitched young)
    "n-beast-adder": sprite("adder"),
    "n-beast-alligator": sprite("alligator"),
    "n-beast-bear-cub": sprite("brown-bear", 1.24),
    "n-beast-black-panther": sprite("black-panther"),
    "n-beast-boar-piglet": sprite("wild-boar", 1.24),
    "n-beast-brown-bear": sprite("brown-bear"),
    "n-beast-brown-snake": sprite("brown-snake"),
    "n-beast-cassowary": sprite("cassowary"),
    "n-beast-cobra": sprite("cobra"),
    "n-beast-cougar": sprite("cougar"),
    "n-beast-crocodile": sprite("crocodile"),
    "n-beast-dingo": sprite("dingo"),
    "n-beast-eagle": sprite("eagle"),
    "n-beast-elephant": sprite("elephant"),
    "n-beast-giant-snake": sprite("giant-snake"),
    "n-beast-hippo": sprite("hippo"),
    "n-beast-hippo-calf": sprite("hippo", 1.24),
    "n-beast-hyena": sprite("hyena"),
    "n-beast-leopard": sprite("leopard"),
    "n-beast-lynx": sprite("lynx"),
    "n-beast-mosquito-swarm": sprite("mosquito-swarm"),
    "n-beast-polar-bear": sprite("polar-bear"),
    "n-beast-polar-bear-cub": sprite("polar-bear", 1.24),
    "n-beast-scorpion": sprite("scorpion"),
    "n-beast-snow-leopard": sprite("snow-leopard"),
    "n-beast-tiger": sprite("tiger"),
    "n-beast-walrus": sprite("walrus"),
    "n-beast-white-wolf": sprite("wolf", 0.96),
    "n-beast-wild-boar": sprite("wild-boar"),
    "n-beast-wolf": sprite("wolf"),
    "n-beast-wolf-pup": sprite("wolf", 1.24),
    "n-beast-wolverine": sprite("wolverine"),
    // Sea animals
    "n-sea-dolphin": sprite("dolphin"),
    "n-sea-dolphin-pair": sprite("dolphin", 1.03),
    "n-sea-killer-whale": sprite("killer-whale"),
    "n-sea-seal": sprite("seal"),
    "n-sea-seal-rock": sprite("seal", 0.96),
    "n-sea-shark": sprite("shark"),
    "n-sea-shark-shadow": sprite("shark", 0.94)
});

/** Ambient bird species by climate and time-of-day phase (`dawn`, `day`, `dusk`, `night`). */
export const BIOME_AMBIENT_BIRDS = Object.freeze({
    temperate: Object.freeze({
        dawn: Object.freeze(["lark", "sparrow", "pigeon", "cockerel", "dove"]),
        day: Object.freeze(["lark", "sparrow", "pigeon", "dove", "crow"]),
        dusk: Object.freeze(["dove", "crow", "sparrow", "owl"]),
        night: Object.freeze(["owl"])
    }),
    desert: Object.freeze({
        dawn: Object.freeze(["dove", "sparrow"]),
        day: Object.freeze(["dove", "vulture", "eagle"]),
        dusk: Object.freeze(["dove", "vulture"]),
        night: Object.freeze(["owl"])
    }),
    winter: Object.freeze({
        dawn: Object.freeze(["crow", "owl"]),
        day: Object.freeze(["crow", "eagle"]),
        dusk: Object.freeze(["crow", "owl"]),
        night: Object.freeze(["owl"])
    }),
    arctic: Object.freeze({
        dawn: Object.freeze(["gull", "crow"]),
        day: Object.freeze(["gull", "crow"]),
        dusk: Object.freeze(["gull", "owl"]),
        night: Object.freeze(["owl"])
    }),
    "western-australia": Object.freeze({
        dawn: Object.freeze(["kookaburra", "magpie", "cockatoo", "lark"]),
        day: Object.freeze(["magpie", "cockatoo", "kookaburra", "eagle", "dove"]),
        dusk: Object.freeze(["kookaburra", "cockatoo", "magpie"]),
        night: Object.freeze(["owl"])
    }),
    wetland: Object.freeze({
        dawn: Object.freeze(["duck", "lark", "sparrow", "dove"]),
        day: Object.freeze(["duck", "dove", "eagle", "crow"]),
        dusk: Object.freeze(["duck", "owl"]),
        night: Object.freeze(["owl"])
    })
});

/** Resolve a species key or `n-*` sprite ID to `{ species, pitchScale }` or `null`. */
export function resolveAnimalSound(speciesOrSpriteId) {
    if (!speciesOrSpriteId) return null;
    if (SPRITE_TO_ANIMAL_SOUND[speciesOrSpriteId]) {
        return SPRITE_TO_ANIMAL_SOUND[speciesOrSpriteId];
    }
    if (ANIMAL_SPECIES_META[speciesOrSpriteId]) {
        return { species: speciesOrSpriteId, pitchScale: 1 };
    }
    return null;
}

/**
 * Spatial attenuation for animals: audible inside the camera viewport,
 * loudest near the centre, gently panned across screen X, and louder when
 * zoomed in. Returns `null` if outside the viewport.
 */
export function hearAnimal(view, spot, { zoom = 1 } = {}) {
    if (!view || !spot || !(view.width > 0) || !(view.height > 0)) return null;
    const dx = (spot.x - view.x - view.width / 2) / (view.width / 2);
    const dy = (spot.y - view.y - view.height / 2) / (view.height / 2);
    const away = Math.max(Math.abs(dx), Math.abs(dy));
    if (away > 1.05) return null;

    const centreFalloff = Math.max(0.28, 1 - Math.min(1, Math.hypot(dx, dy) / 1.45) * 0.68);
    const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
    const zoomGain = Math.min(1.2, Math.max(0.25, 0.35 + 0.65 * safeZoom));
    const pan = Math.min(0.7, Math.max(-0.7, dx * 0.7));
    return {
        pan,
        gain: Number((centreFalloff * zoomGain).toFixed(4))
    };
}

/** Deterministic per-individual pitch inside `pitchRange`, raised for young animals. */
export function pitchForAnimal(entityId, pitchRange = [0.92, 1.08], ageScale = 1) {
    const id = Math.trunc(Number(entityId) || 0);
    let h = Math.imul(id ^ 0x9e3779b9, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 3266489917);
    const t = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    const [lo, hi] = pitchRange;
    return Number(((lo + (hi - lo) * t) * ageScale).toFixed(4));
}

/** True during the quiet period following nearby gunfire or explosions (AU24). */
export function isShotQuieted(nowMs, lastShotAtMs, quietMs = SHOT_QUIET_MS) {
    if (!Number.isFinite(lastShotAtMs) || lastShotAtMs < 0) return false;
    return (nowMs - lastShotAtMs) < quietMs;
}

/** Pick an appropriate bird species for the current climate, time phase, and visible terrain. */
export function pickBiomeBird(biome, phase = "day", { nearWater = false, nearForest = false, random = Math.random } = {}) {
    const climate = BIOME_AMBIENT_BIRDS[biome] ?? BIOME_AMBIENT_BIRDS.temperate;
    const hour = climate[phase] ?? climate.day;
    const pool = [...hour];
    if (nearWater && phase !== "night") {
        pool.push("gull", "gull");
        if (biome === "temperate" || biome === "wetland") pool.push("duck");
    }
    if (nearForest && phase === "dawn") {
        pool.push(biome === "western-australia" ? "kookaburra" : (biome === "winter" ? "crow" : "lark"));
    }
    if (pool.length === 0) return null;
    const idx = Math.floor(Math.min(0.999999, Math.max(0, random())) * pool.length);
    return pool[idx];
}

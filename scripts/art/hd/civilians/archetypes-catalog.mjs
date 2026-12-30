/**
 * GV30 — Catalog of all 24 standard 1950s civilian archetypes across the 4
 * climates (desert, temperate, winter, wetland), 3 body builds, interchangeable
 * headwear & trade props, grounded regional cloth dyes, and 6 idle micro-gestures.
 *
 * Strictly 1947–1956 realistic period dress: zero weapons, zero military helmets,
 * zero red-cross/crescent emblems (pale-blue armband on `doctor-nurse`),
 * zero team colour (`team: false`). Separate 2-channel cloth-tint masks ship
 * alongside as `sheet.cloth.png` (R = upper garment, G = lower + headwear).
 */

export const CIVILIAN_CLIMATES = Object.freeze(["desert", "temperate", "winter", "wetland"]);

export const BODY_BUILDS = Object.freeze(["slight", "medium", "broad-or-stooped"]);

export const IDLE_GESTURES = Object.freeze([
    "idle-watch",
    "idle-brow",
    "idle-basket",
    "idle-talk",
    "idle-stick",
    "idle-specs"
]);

export const CIVILIAN_ANIMS = Object.freeze({
    walk: Object.freeze({ frames: 4, fps: 8, loop: true }),
    "idle-watch": Object.freeze({ frames: 2, fps: 2, loop: true }),
    "idle-brow": Object.freeze({ frames: 2, fps: 2, loop: true }),
    "idle-basket": Object.freeze({ frames: 2, fps: 2, loop: true }),
    "idle-talk": Object.freeze({ frames: 2, fps: 2.5, loop: true }),
    "idle-stick": Object.freeze({ frames: 2, fps: 1.8, loop: true }),
    "idle-specs": Object.freeze({ frames: 2, fps: 2, loop: true })
});

export const HEADWEAR_POOL = Object.freeze({
    desert: Object.freeze(["kufiya", "fez", "turban", "headscarf"]),
    temperate: Object.freeze(["flatcap", "fedora", "cloche", "bare-hair"]),
    winter: Object.freeze(["ushanka", "alpine-hat", "knit-cap", "headscarf"]),
    wetland: Object.freeze(["reed-hat", "pith-sunhat", "headwrap", "bare-hair"])
});

const SKIN_BY_CLIMATE = Object.freeze({
    desert: Object.freeze(["#C2926C", "#B5825E", "#BC8C66", "#C59470"]),
    temperate: Object.freeze(["#D6A888", "#D8AC8E", "#D0A080", "#DAB092"]),
    winter: Object.freeze(["#D8AE92", "#D2A68A", "#DCBAA0", "#CFA48A"]),
    wetland: Object.freeze(["#9E6E4E", "#8F6144", "#AE7E5C", "#B88966"])
});

const DYES_BY_CLIMATE = Object.freeze({
    desert: Object.freeze([
        { upper: "#D8C9AE", lower: "#6E5A48" },
        { upper: "#C8B89A", lower: "#4B443E" },
        { upper: "#9E5D46", lower: "#CFC2A8" },
        { upper: "#4B6878", lower: "#D6C8AE" }
    ]),
    temperate: Object.freeze([
        { upper: "#6F685B", lower: "#42464E" },
        { upper: "#485664", lower: "#5C544B" },
        { upper: "#7C4C4A", lower: "#4A4E4C" },
        { upper: "#4C6A5A", lower: "#5A5348" }
    ]),
    winter: Object.freeze([
        { upper: "#434A52", lower: "#383D42" },
        { upper: "#5C5044", lower: "#464C54" },
        { upper: "#4B5D4D", lower: "#3B3732" },
        { upper: "#644448", lower: "#484E56" }
    ]),
    wetland: Object.freeze([
        { upper: "#8A8466", lower: "#4E4838" },
        { upper: "#5D6E52", lower: "#4A4336" },
        { upper: "#9A7A58", lower: "#3E4A44" },
        { upper: "#4D6C6E", lower: "#6E6248" }
    ])
});

export const CIVILIAN_ARCHETYPES = Object.freeze([
    { id: "farmer", label: "Farmer / Fieldhand", garment: "shirt", build: "medium", props: ["hoe", "grain-sack", "basket"], hatPref: { desert: "kufiya", temperate: "flatcap", winter: "alpine-hat", wetland: "reed-hat" } },
    { id: "dockworker", label: "Dockworker / Stevedore", garment: "apron", build: "broad-or-stooped", props: ["rope-coil", "crate", "hook"], hatPref: { desert: "headscarf", temperate: "flatcap", winter: "knit-cap", wetland: "headwrap" } },
    { id: "fisherman", label: "Fisherman / Boatman", garment: "shirt", build: "medium", props: ["net", "oar", "bucket"], hatPref: { desert: "kufiya", temperate: "knit-cap", winter: "ushanka", wetland: "reed-hat" } },
    { id: "market-seller", label: "Market Seller / Grocer", garment: "apron", build: "medium", props: ["basket", "scales", "crate"], hatPref: { desert: "headscarf", temperate: "cloche", winter: "headscarf", wetland: "headwrap" } },
    { id: "baker", label: "Baker / Cook", garment: "apron", build: "broad-or-stooped", props: ["bread-tray", "ladle", "grain-sack"], hatPref: { desert: "turban", temperate: "flatcap", winter: "knit-cap", wetland: "headwrap" } },
    { id: "shopkeeper-clerk", label: "Shopkeeper / Clerk", garment: "suit", build: "slight", props: ["ledger", "briefcase", "pen-pad"], hatPref: { desert: "fez", temperate: "fedora", winter: "fedora", wetland: "pith-sunhat" } },
    { id: "mechanic-worker", label: "Mechanic / Factory Hand", garment: "overalls", build: "broad-or-stooped", props: ["spanner", "oil-can", "toolbox"], hatPref: { desert: "headscarf", temperate: "flatcap", winter: "ushanka", wetland: "headwrap" } },
    { id: "miner-quarryman", label: "Miner / Quarryman", garment: "overalls", build: "broad-or-stooped", props: ["pick", "lunch-tin", "bucket"], hatPref: { desert: "turban", temperate: "flatcap", winter: "ushanka", wetland: "pith-sunhat" } },
    { id: "builder-mason", label: "Builder / Mason", garment: "overalls", build: "broad-or-stooped", props: ["trowel", "timber", "bucket"], hatPref: { desert: "kufiya", temperate: "flatcap", winter: "knit-cap", wetland: "reed-hat" } },
    { id: "doctor-nurse", label: "Town Doctor / Nurse", garment: "coat", build: "medium", medical: true, props: ["medical-bag", "clipboard", "lantern"], hatPref: { desert: "headscarf", temperate: "bare-hair", winter: "headscarf", wetland: "pith-sunhat" } },
    { id: "teacher-librarian", label: "Schoolteacher / Librarian", garment: "dress", build: "slight", props: ["books", "satchel", "clipboard"], hatPref: { desert: "headscarf", temperate: "cloche", winter: "headscarf", wetland: "bare-hair" } },
    { id: "driver-postman", label: "Driver / Postman", garment: "coat", build: "medium", props: ["satchel", "clipboard", "lantern"], hatPref: { desert: "fez", temperate: "peaked-cap", winter: "peaked-cap", wetland: "pith-sunhat" } },
    { id: "fireman", label: "Fire Brigade Crew", garment: "coat", build: "broad-or-stooped", props: ["hose", "axe", "bucket"], hatPref: { desert: "fire-helmet", temperate: "fire-helmet", winter: "fire-helmet", wetland: "fire-helmet" } },
    { id: "watchman-constable", label: "Policeman / Watchman", garment: "coat", build: "medium", props: ["lantern", "clipboard", "whistle"], hatPref: { desert: "peaked-cap", temperate: "peaked-cap", winter: "peaked-cap", wetland: "pith-sunhat" } },
    { id: "mayor-councillor", label: "Mayor / Councillor", garment: "suit", build: "broad-or-stooped", props: ["paper-roll", "umbrella", "briefcase"], hatPref: { desert: "fez", temperate: "fedora", winter: "fedora", wetland: "pith-sunhat" } },
    { id: "faith-elder", label: "Faith Elder / Clergy", garment: "robe", build: "broad-or-stooped", props: ["prayer-book", "walking-stick", "lantern"], hatPref: { desert: "turban", temperate: "cleric-cap", winter: "cleric-cap", wetland: "cleric-cap" } },
    { id: "journalist-newsboy", label: "Reporter / Newsboy", garment: "coat", build: "slight", props: ["camera", "paper-bundle", "satchel"], hatPref: { desert: "fez", temperate: "fedora", winter: "flatcap", wetland: "pith-sunhat" } },
    { id: "cafe-innkeeper", label: "Cafe / Innkeeper", garment: "apron", build: "medium", props: ["tea-tray", "kettle", "basket"], hatPref: { desert: "fez", temperate: "bare-hair", winter: "knit-cap", wetland: "headwrap" } },
    { id: "homemaker-parent", label: "Homemaker / Parent", garment: "dress", build: "medium", props: ["basket", "laundry", "bucket"], hatPref: { desert: "headscarf", temperate: "headscarf", winter: "headscarf", wetland: "headwrap" } },
    { id: "village-elder", label: "Village Elder", garment: "robe", build: "broad-or-stooped", elder: true, props: ["walking-stick", "prayer-book", "lantern"], hatPref: { desert: "turban", temperate: "fedora", winter: "ushanka", wetland: "reed-hat" } },
    { id: "apprentice-student", label: "Apprentice / Student", garment: "shirt", build: "slight", props: ["books", "satchel", "paper-roll"], hatPref: { desert: "kufiya", temperate: "bare-hair", winter: "knit-cap", wetland: "bare-hair" } },
    { id: "schoolchild", label: "Schoolchild", garment: "shirt", build: "slight", child: true, props: ["satchel", "books", "ball"], hatPref: { desert: "bare-hair", temperate: "flatcap", winter: "knit-cap", wetland: "bare-hair" } },
    { id: "evacuee-traveller", label: "Evacuee / Traveller", garment: "coat", build: "broad-or-stooped", props: ["suitcase", "bundle", "walking-stick"], hatPref: { desert: "kufiya", temperate: "fedora", winter: "ushanka", wetland: "reed-hat" } },
    { id: "musician-reveller", label: "Musician / Reveller", garment: "shirt", build: "slight", props: ["instrument", "lantern", "bottle"], hatPref: { desert: "fez", temperate: "fedora", winter: "alpine-hat", wetland: "reed-hat" } }
]);

export const CIVILIAN_SPECS = Object.freeze(
    CIVILIAN_ARCHETYPES.flatMap((arch, aIdx) =>
        CIVILIAN_CLIMATES.map((climate, cIdx) => {
            const dyes = DYES_BY_CLIMATE[climate][(aIdx + cIdx) % DYES_BY_CLIMATE[climate].length];
            const skin = SKIN_BY_CLIMATE[climate][(aIdx * 3 + cIdx) % SKIN_BY_CLIMATE[climate].length];
            const isDoctor = Boolean(arch.medical);
            const upper = isDoctor ? "#E8E6DF" : dyes.upper;
            const lower = isDoctor ? "#4B525A" : dyes.lower;
            return Object.freeze({
                id: `n-civ-${arch.id}-${climate}`,
                archetype: arch.id,
                label: arch.label,
                climate,
                garment: arch.garment,
                build: arch.build,
                child: Boolean(arch.child),
                elder: Boolean(arch.elder),
                medical: isDoctor,
                hat: arch.hatPref[climate],
                prop: arch.props[cIdx % arch.props.length],
                altProps: arch.props,
                upperColor: upper,
                lowerColor: lower,
                skinColor: skin,
                armbandColor: isDoctor ? "#7EB8E2" : null,
                facings: 8,
                size: Object.freeze([48, 48]),
                anchor: Object.freeze([0.5, 0.72]),
                seed: 8100 + aIdx * 37 + cIdx * 7
            });
        })
    )
);

/** Valid `sprite.json` matching `scripts/atlas/pack.js` schema exactly. */
export function spriteJsonForCivilian(spec) {
    return {
        size: [...spec.size],
        anchor: [...spec.anchor],
        facings: spec.facings,
        team: false,
        animations: Object.fromEntries(
            Object.entries(CIVILIAN_ANIMS).map(([name, cfg]) => [name, { frames: cfg.frames, fps: cfg.fps, loop: cfg.loop }])
        )
    };
}

/**
 * TW13 — Standard civilian archetypes and deterministic visual and behavioural variations.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 * `CIVILIAN_ARCHETYPES_DATA` mirrors `public/assets/data/civilian-archetypes.json`
 * (verified equal in Jest). Evaluated strictly outside lockstep command packets.
 */

export const CIVILIAN_ARCHETYPES_DATA = {
    regions: ["desert", "temperate", "winter", "wetland"],
    eras: ["1950", "2050"],
    maxDrawnPeopleGlobal: 120,
    bodyBuilds: ["slight", "medium", "broad-or-stooped"],
    idleGestures: ["check-watch", "wipe-brow", "shift-load", "talk-hands", "lean-stick", "adjust-specs"],
    temperaments: ["warm", "practical", "wry", "anxious", "gruff"],
    accentFamilies: [
        "north-african-levantine",
        "mediterranean-southern",
        "central-alpine",
        "british-atlantic",
        "northern-steppe",
        "tropical-wetland"
    ],
    regionalClothDyes: {
        desert: {
            upper: ["#d8c39e", "#c9a87a", "#7f8f9e", "#8f7a62", "#e2d8c5"],
            lower: ["#5c5346", "#4f6272", "#6e5c4a", "#7c6f5b", "#3e4c59"]
        },
        temperate: {
            upper: ["#8c7a6b", "#647a8c", "#9c8266", "#7a8573", "#c8bfb0"],
            lower: ["#4b4640", "#3d4f5c", "#5e5042", "#4e564a", "#5c5349"]
        },
        winter: {
            upper: ["#7d8790", "#6c5d53", "#4f6473", "#8a7866", "#b8bcc0"],
            lower: ["#3b4248", "#4a3f38", "#344450", "#524840", "#2f363c"]
        },
        wetland: {
            upper: ["#a89e78", "#6d8274", "#8a7459", "#78888d", "#c8be9e"],
            lower: ["#4e4b3c", "#3e5246", "#544634", "#445258", "#59503d"]
        }
    },
    archetypes: [
        { id: "farmer", label: "Farmer / Fieldhand", category: "workFarmsAndStores", zone: "edge", headwear: ["straw-hat", "felt-hat", "reed-hat"], props: ["hoe", "grain-sack"] },
        { id: "dockworker", label: "Dockworker / Stevedore", category: "workFarmsAndStores", zone: "waterfront", headwear: ["flat-cap", "headscarf"], props: ["rope-coil", "crate"] },
        { id: "fisherman", label: "Fisherman / Boatman", category: "workFarmsAndStores", zone: "waterfront", headwear: ["wool-cap", "woven-hat"], props: ["net-bundle", "oar"] },
        { id: "market-seller", label: "Market Seller / Grocer", category: "shopsAndInns", zone: "square", headwear: ["headscarf", "cloth-cap", "bare"], props: ["produce-basket", "brass-scales"] },
        { id: "baker", label: "Baker / Cook", category: "shopsAndInns", zone: "main-street", headwear: ["soft-cap", "headscarf"], props: ["bread-tray", "ladle"] },
        { id: "shopkeeper-clerk", label: "Shopkeeper / Office Clerk", category: "shopsAndInns", zone: "main-street", headwear: ["bare", "cloth-cap"], props: ["ledger", "pencil"] },
        { id: "mechanic-worker", label: "Mechanic / Factory Hand", category: "workFarmsAndStores", zone: "downwind", headwear: ["cloth-cap", "goggles"], props: ["spanner", "oil-can"] },
        { id: "miner-quarryman", label: "Miner / Quarryman", category: "workFarmsAndStores", zone: "downwind", headwear: ["canvas-cap", "hard-hat"], props: ["pickaxe", "lunch-tin"] },
        { id: "builder-mason", label: "Builder / Mason", category: "workFarmsAndStores", zone: "edge", headwear: ["brimmed-hat", "cloth-cap"], props: ["trowel", "timber-board"] },
        { id: "doctor-nurse", label: "Town Doctor / Nurse", category: "publicAndFaith", zone: "residential", headwear: ["linen-cap", "bare"], props: ["medical-bag", "pale-blue-armband"], emblemColor: "pale-blue" },
        { id: "teacher-librarian", label: "Schoolteacher / Librarian", category: "publicAndFaith", zone: "residential", headwear: ["bare", "shawl"], props: ["exercise-books", "chalk-box"] },
        { id: "driver-postman", label: "Bus/Lorry Driver, Postman & Rail Guard", category: "workFarmsAndStores", zone: "main-street", headwear: ["peaked-cap", "flat-cap"], props: ["satchel", "clipboard"] },
        { id: "fireman", label: "Fire Brigade Crew", category: "publicAndFaith", zone: "main-street", headwear: ["brass-helmet", "leather-helmet"], props: ["canvas-hose", "axe"] },
        { id: "watchman-constable", label: "Policeman / Night Watchman", category: "publicAndFaith", zone: "square", headwear: ["constable-cap", "peaked-cap"], props: ["lantern", "whistle"] },
        { id: "mayor-councillor", label: "Mayor / Town Councillor", category: "publicAndFaith", zone: "square", headwear: ["homburg", "bare"], props: ["paper-roll", "umbrella"] },
        { id: "faith-elder", label: "Multi-Faith Clergy / Elder", category: "publicAndFaith", zone: "square", headwear: ["turban", "headscarf", "felt-hat"], props: ["prayer-book", "staff"] },
        { id: "journalist-newsboy", label: "Reporter, Photographer & Newsboy", category: "shopsAndInns", zone: "square", headwear: ["flat-cap", "fedora"], props: ["camera", "paper-bundle"] },
        { id: "cafe-innkeeper", label: "Cafe Keeper / Innkeeper", category: "shopsAndInns", zone: "square", headwear: ["bare", "cloth-cap"], props: ["tea-tray", "coffee-pot"] },
        { id: "homemaker-parent", label: "Homemaker / Parent", category: "homes", zone: "residential", headwear: ["headscarf", "bare", "shawl"], props: ["woven-basket", "laundry-bundle"] },
        { id: "village-elder", label: "Elder / Bench Watcher", category: "homes", zone: "square", headwear: ["knitted-cap", "shawl", "flat-cap"], props: ["walking-stick", "tin-cup"] },
        { id: "apprentice-student", label: "Apprentice / University Student", category: "homes", zone: "main-street", headwear: ["bare", "cloth-cap"], props: ["book-strap", "satchel"] },
        { id: "schoolchild", label: "Schoolchild", category: "publicAndFaith", zone: "residential", headwear: ["bare", "knitted-cap"], props: ["school-bag", "football"], adultVoiceOnly: true },
        { id: "evacuee-traveller", label: "Evacuee / Traveller", category: "homes", zone: "edge", headwear: ["shawl", "cloth-cap"], props: ["suitcase", "blanket-roll"] },
        { id: "musician-reveller", label: "Town Musician / Night Reveller", category: "daysOut", zone: "square", headwear: ["flat-cap", "bare"], props: ["accordion", "oud", "lantern"] }
    ]
};

const FIRST_NAMES = Object.freeze([
    "Amina", "Arthur", "Clara", "Dario", "Elias", "Farah", "Gideon", "Hanna",
    "Idris", "Jana", "Karim", "Leila", "Martin", "Nadia", "Omar", "Petra",
    "Qasim", "Rosa", "Salim", "Tessa", "Usman", "Vera", "Willem", "Yara"
]);

const FAMILY_NAMES = Object.freeze([
    "Haddad", "Brenner", "Mansoor", "Kowalski", "Farid", "Moreau", "Lindqvist", "Boyle",
    "Nasser", "Weber", "Sato", "Darwish", "Keller", "Bazzi", "Taleb", "Novak"
]);

function hashKey(input) {
    let h = 2166136261 >>> 0;
    const s = String(input);
    for (let i = 0; i < s.length; i += 1) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function makeRng(seed) {
    let s = (Number(seed) || 1) >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Pure deterministic resident generator seeded by (matchSeed, townId, residentIndex).
 * Zero lockstep packet bloat; zero horizontal mirroring (M12 fixed sun); non-military cloth dyes.
 */
export function generateResidentIdentity({
    matchSeed = 1,
    townId = "town-1",
    residentIndex = 0,
    region = "temperate",
    era = "1950",
    archetypeId = null
} = {}, data = CIVILIAN_ARCHETYPES_DATA) {
    const safeRegion = data.regions.includes(region) ? region : "temperate";
    const safeEra = data.eras.includes(era) ? era : "1950";
    const seed = hashKey(`tw13:${matchSeed}:${townId}:${residentIndex}`);
    const rng = makeRng(seed);

    const archetype = archetypeId
        ? (data.archetypes.find((a) => a.id === archetypeId) || data.archetypes[0])
        : data.archetypes[Math.floor(rng() * data.archetypes.length)];

    const first = FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)];
    const family = FAMILY_NAMES[Math.floor(rng() * FAMILY_NAMES.length)];
    const dyes = data.regionalClothDyes[safeRegion];
    const upperDye = dyes.upper[Math.floor(rng() * dyes.upper.length)];
    const lowerDye = dyes.lower[Math.floor(rng() * dyes.lower.length)];

    return {
        id: `${townId}-res-${residentIndex}`,
        seed,
        matchSeed,
        townId,
        residentIndex,
        name: `${first} ${family}`,
        archetypeId: archetype.id,
        archetypeLabel: archetype.label,
        category: archetype.category,
        zone: archetype.zone,
        region: safeRegion,
        era: safeEra,
        bodyBuild: data.bodyBuilds[Math.floor(rng() * data.bodyBuilds.length)],
        headwear: archetype.headwear[Math.floor(rng() * archetype.headwear.length)],
        prop: archetype.props[Math.floor(rng() * archetype.props.length)],
        emblemColor: archetype.emblemColor || null,
        clothDyes: {
            upperHex: upperDye,
            lowerHex: lowerDye,
            militaryTeamColor: false
        },
        scale: Math.round((0.93 + rng() * 0.13) * 1000) / 1000,
        walkSpeedMult: Math.round((0.88 + rng() * 0.24) * 1000) / 1000,
        animPhaseOffset: Math.round(rng() * 1000) / 1000,
        idleGesture: data.idleGestures[Math.floor(rng() * data.idleGestures.length)],
        temperament: data.temperaments[Math.floor(rng() * data.temperaments.length)],
        voicePrint: {
            seed,
            accentFamily: data.accentFamilies[Math.floor(rng() * data.accentFamilies.length)],
            ageTimbre: archetype.adultVoiceOnly ? "young-adult" : ["young-adult", "middle-aged", "elder"][Math.floor(rng() * 3)],
            pitchCents: Math.round((rng() * 120) - 60),
            speakingRate: Math.round((0.94 + rng() * 0.12) * 1000) / 1000,
            eqChestDb: Math.round(((rng() * 5) - 2.5) * 10) / 10,
            eqPresenceDb: Math.round(((rng() * 5) - 2.5) * 10) / 10
        },
        mirrorX: false // Fixed HD sun direction (M12)
    };
}

/**
 * Runtime 2-channel garment-tint compositing descriptor for GV30 sprites.
 */
export function composeGarmentTintDescriptor(resident) {
    return {
        residentId: resident.id,
        archetypeId: resident.archetypeId,
        region: resident.region,
        upperChannel: "R",
        upperHex: resident.clothDyes.upperHex,
        lowerChannel: "G",
        lowerHex: resident.clothDyes.lowerHex,
        scale: resident.scale,
        noHorizontalMirror: true,
        noFactionTeamFlash: true
    };
}

/**
 * Generate a deterministic town crowd capped by maxDrawnPeopleGlobal (120).
 */
export function generateTownCrowd({
    matchSeed = 1,
    townId = "town-1",
    count = 24,
    region = "temperate",
    era = "1950"
} = {}, data = CIVILIAN_ARCHETYPES_DATA) {
    const capped = Math.max(0, Math.min(data.maxDrawnPeopleGlobal, Math.round(count)));
    const residents = [];
    for (let i = 0; i < capped; i += 1) {
        residents.push(generateResidentIdentity({ matchSeed, townId, residentIndex: i, region, era }, data));
    }
    return residents;
}

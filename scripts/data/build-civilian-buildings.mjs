/**
 * Deterministic generator for:
 *   - public/assets/data/civilian-buildings.json
 *   - src/mapgen/civilianBuildingCatalog.js
 *
 * Sources of truth:
 *   - scripts/art/buildingCatalog.js (CIVILIAN_BUILDING_SPECS_1950: 623 entries)
 *   - src/game/townTechData.js (TOWN_TECH_TREE: 269 buildings, 116 props)
 *
 * Usage:
 *   node scripts/data/build-civilian-buildings.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CIVILIAN_BUILDING_SPECS_1950 } from "../art/buildingCatalog.js";
import { TOWN_TECH_TREE } from "../../src/game/townTechData.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const JSON_OUT = path.join(REPO_ROOT, "public/assets/data/civilian-buildings.json");
const JS_OUT = path.join(REPO_ROOT, "src/mapgen/civilianBuildingCatalog.js");

/**
 * Exact 41 baseline CV09 sprite IDs plus TW51's n-1950-one-room-school (42) kept in INITIAL_SKIRMISH_CIVILIAN_IDS so
 * army-only skirmishes keep their light startup preload while growing towns
 * load additional n-1950-* atlas pages on demand.
 */
const BASELINE_CV09 = Object.freeze({
    "n-1950-desert-house-1": { role: "home", climate: "desert", category: "homes", health: 240, garrisonCapacity: 6, roofCapable: true },
    "n-1950-desert-house-2": { role: "home", climate: "desert", category: "homes", health: 280, garrisonCapacity: 8, roofCapable: true },
    "n-1950-desert-house-3": { role: "home", climate: "desert", category: "homes", health: 260, garrisonCapacity: 6, roofCapable: true },
    "n-1950-town-hall": { role: "town-hall", climate: "desert", category: "publicAndFaith", health: 420, garrisonCapacity: 8, roofCapable: true },
    "n-1950-one-room-school": { role: "one-room-school", climate: "temperate", category: "publicAndFaith", health: 205, garrisonCapacity: 4, roofCapable: true },
    "n-1950-street-tap": { role: "water-supply", climate: "shared", category: "publicAndFaith", health: 90, garrisonCapacity: 0, roofCapable: false },
    "n-1950-mosque": { role: "faith", climate: "desert", category: "publicAndFaith", health: 480, garrisonCapacity: 0, roofCapable: false },
    "n-1950-school": { role: "school", climate: "desert", category: "publicAndFaith", health: 360, garrisonCapacity: 6, roofCapable: true },
    "n-1950-chalet": { role: "home", climate: "temperate", category: "homes", health: 240, garrisonCapacity: 5, roofCapable: false },
    "n-1950-chalet-snow": { role: "home", climate: "winter", category: "homes", health: 240, garrisonCapacity: 5, roofCapable: false },
    "n-1950-inn": { role: "inn", climate: "temperate", category: "shopsAndInns", health: 300, garrisonCapacity: 6, roofCapable: false },
    "n-1950-inn-snow": { role: "inn", climate: "winter", category: "shopsAndInns", health: 300, garrisonCapacity: 6, roofCapable: false },
    "n-1950-village-hall": { role: "town-hall", climate: "temperate", category: "publicAndFaith", health: 400, garrisonCapacity: 6, roofCapable: false },
    "n-1950-village-hall-snow": { role: "town-hall", climate: "winter", category: "publicAndFaith", health: 400, garrisonCapacity: 6, roofCapable: false },
    "n-1950-village-church": { role: "faith", climate: "temperate", category: "publicAndFaith", health: 440, garrisonCapacity: 0, roofCapable: false },
    "n-1950-village-church-snow": { role: "faith", climate: "winter", category: "publicAndFaith", health: 440, garrisonCapacity: 0, roofCapable: false },
    "n-1950-village-shop": { role: "shop", climate: "temperate", category: "shopsAndInns", health: 200, garrisonCapacity: 4, roofCapable: false },
    "n-1950-village-shop-snow": { role: "shop", climate: "winter", category: "shopsAndInns", health: 200, garrisonCapacity: 4, roofCapable: false },
    "n-1950-village-grocer": { role: "shop", climate: "temperate", category: "shopsAndInns", health: 200, garrisonCapacity: 4, roofCapable: false },
    "n-1950-village-butcher": { role: "shop", climate: "temperate", category: "shopsAndInns", health: 200, garrisonCapacity: 4, roofCapable: false },
    "n-1950-village-barn": { role: "barn", climate: "temperate", category: "workFarmsAndStores", health: 240, garrisonCapacity: 4, roofCapable: false },
    "n-1950-windmill": { role: "windmill", climate: "temperate", category: "workFarmsAndStores", health: 220, garrisonCapacity: 0, roofCapable: false },
    "n-1950-cemetery-wall": { role: "cemetery", climate: "shared", category: "publicAndFaith", health: 160, garrisonCapacity: 0, roofCapable: false },
    "n-1950-alpine-terrace-1": { role: "home", climate: "temperate", category: "homes", health: 250, garrisonCapacity: 6, roofCapable: false },
    "n-1950-alpine-terrace-1-snow": { role: "home", climate: "winter", category: "homes", health: 250, garrisonCapacity: 6, roofCapable: false },
    "n-1950-alpine-terrace-2": { role: "home", climate: "temperate", category: "homes", health: 250, garrisonCapacity: 6, roofCapable: false },
    "n-1950-alpine-terrace-2-snow": { role: "home", climate: "winter", category: "homes", health: 250, garrisonCapacity: 6, roofCapable: false },
    "n-1950-doctors-house": { role: "clinic", climate: "desert", category: "publicAndFaith", health: 260, garrisonCapacity: 0, roofCapable: false },
    "n-1950-doctors-house-green": { role: "clinic", climate: "temperate", category: "publicAndFaith", health: 260, garrisonCapacity: 0, roofCapable: false },
    "n-1950-bakery": { role: "shop", climate: "desert", category: "shopsAndInns", health: 220, garrisonCapacity: 4, roofCapable: false },
    "n-1950-bakery-green": { role: "shop", climate: "temperate", category: "shopsAndInns", health: 220, garrisonCapacity: 4, roofCapable: false },
    "n-1950-repair-yard": { role: "workshop", climate: "desert", category: "workFarmsAndStores", health: 320, garrisonCapacity: 4, roofCapable: false },
    "n-1950-repair-yard-green": { role: "workshop", climate: "temperate", category: "workFarmsAndStores", health: 320, garrisonCapacity: 4, roofCapable: false },
    "n-1950-guest-house": { role: "inn", climate: "desert", category: "shopsAndInns", health: 280, garrisonCapacity: 6, roofCapable: true },
    "n-1950-guest-house-green": { role: "inn", climate: "temperate", category: "shopsAndInns", health: 280, garrisonCapacity: 6, roofCapable: false },
    "n-1950-lookout-tower": { role: "lookout", climate: "desert", category: "publicAndFaith", health: 210, garrisonCapacity: 4, roofCapable: true },
    "n-1950-lookout-tower-green": { role: "lookout", climate: "temperate", category: "publicAndFaith", health: 210, garrisonCapacity: 4, roofCapable: false },
    "n-1950-guides-hut": { role: "guide", climate: "desert", category: "shopsAndInns", health: 190, garrisonCapacity: 4, roofCapable: false },
    "n-1950-guides-hut-green": { role: "guide", climate: "temperate", category: "shopsAndInns", health: 190, garrisonCapacity: 4, roofCapable: false },
    "n-1950-quay": { role: "harbour", climate: "shared", category: "workFarmsAndStores", health: 360, garrisonCapacity: 0, roofCapable: false },
    "n-1950-boat-shed": { role: "harbour", climate: "shared", category: "workFarmsAndStores", health: 240, garrisonCapacity: 4, roofCapable: false },
    "n-1950-lighthouse": { role: "harbour", climate: "shared", category: "publicAndFaith", health: 300, garrisonCapacity: 2, roofCapable: false }
});

const INITIAL_SKIRMISH_CIVILIAN_IDS = Object.freeze(Object.keys(BASELINE_CV09));

// Word-boundary matchers for strict gameplay safety invariants.
const FAITH_OR_MED_RE = /(^|-)(mosque|minaret|madrasa|church|chapel|cathedral|synagogue|temple|shrine|monastery|abbey|convent|cemetery|graveyard|tomb|faith|hospital|clinic|doctors-house|infirmary|sanatorium|dispensary|ambulance|first-aid|isolation-wing|maternity|red-cross|red-crescent)(-|$)/i;
const FAITH_RE = /(^|-)(mosque|minaret|madrasa|church|chapel|cathedral|synagogue|temple|shrine|monastery|abbey|convent|cemetery|graveyard|tomb|faith)(-|$)/i;
const MED_RE = /(^|-)(hospital|clinic|doctors-house|infirmary|sanatorium|dispensary|ambulance|first-aid|isolation-wing|maternity|red-cross|red-crescent)(-|$)/i;
const FUEL_RE = /(^|-)(petrol|fuel|gasworks|gas-holder|gas-plant|gas-refinery|oil-derrick|oil-refinery|oil-tank|oil-store|chemical-works|munitions|fireworks)(-|$)/i;
const HIGH_FLAM_RE = /(^|-)(timber|wood|wooden|sawmill|barn|stable|stables|hay|grain|thatch|tent|tents|stall|stalls|hut|huts|chalet|cottage|shack|boat-shed|market-stall|fair-|pavilion|kiosk|cart|wagon|crates|sacks|pallet|lumber)(-|$)/i;
const NON_FLAM_RE = /(^|-)(bridge|road|track|runway|taxiway|apron|quay|pier|slipway|canal|lock|dam|well|tap|pump|fountain|reservoir|cistern|cemetery|graveyard|park|plaza|square|garden|memorial|statue|monument|quarry|mine|pit|stone|concrete|iron|steel|brickworks|foundry|smelter|wall|steps|ramp|kerb|path|lamp|bench|bollard|sign|milestone|ruin|ruins)(-|$)/i;

const OPEN_OR_NON_GARRISON_RE = /(^|-)(tent|tents|park|garden|allotments|field|orchard|paddock|pasture|meadow|court|pitch|playground|pool|pond|fountain|memorial|statue|monument|stall|stalls|cart|wagon|road|track|path|bridge|runway|taxiway|apron|pier|quay|slipway|crane|well|tap|pump|reservoir|cistern|windmill|ruin|ruins|yard|dump|scrapyard|pit|mine|quarry|derrick|substation|pylon|fence|wall|gate|steps|ramp|hedge|tree|bush|lamp|bench|sign|post|milestone|bollard|pole|barrel|crate|crates|sack|sacks|pot|pots|canopy|awning|shelter|toilet|toilets|kiosk|drum|stand|booth|signal|tracks|siding|crossing|roundabout|stop|car-park|lot|lot-empty|big-wheel|carousel|fairground|bandstand|pavilion)(-|$)/i;
const PITCHED_OR_TIMBER_RE = /(^|-)(snow|alpine|chalet|cottage|barn|stable|stables|timber|wood|wooden|thatch|tent|tents|hut|huts|shed|windmill|lighthouse|greenhouse|boathouse|boat-shed|farm|farmhouse|lodge|cabin|gazebo|pavilion|kiosk|church|chapel|cathedral|mosque|synagogue|temple|shrine|tomb|hospital|clinic|doctors-house)(-|$)/i;
const FLAT_MASONRY_RE = /(^|-)(desert-house|terrace-house|courtyard-house|town-hall|apartment|flats|city-block|courtyard-block|company-tower|office|offices|warehouse|factory|department-store|bank|exchange|post-office|station|terminal|hotel|school|college|library|museum|theatre|cinema|opera|parliament|embassy|ministry|archives|court-house|courthouse|police|fire-station|customs|hall|civic|municipal|granary|silo|bakery|arcade|plaza-building|concrete-block|works|mill|works-hall)(-|$)/i;

const DESERT_PREFIX_RE = /^n-1950-(desert-|oasis-|bazaar-|souq-|caravanserai|minaret|madrasa|hammam|kasbah|qanat|adobe-|courtyard-house|date-|camel-|mud-|wind-tower|levant-|southern-)/i;
const WINTER_PREFIX_RE = /^n-1950-(alpine-|ski-|snow-|ice-|mountain-hut|arctic-|winter-)/i;
const SHARED_BARE_IDS = new Set([
    "family-tent", "first-aid-tent", "covered-well", "street-tap",
    "quay", "lighthouse", "boat-shed", "milestone", "guides-hut",
    "guide-hut", "watch-post", "cemetery-wall", "concrete-road-bridge",
    "big-wheel", "estate-water-tower", "estate-workshop-row"
]);

// Build reverse maps from bare sprite id -> tech-tree building(s) / prop.
const techByBareArt = new Map();
const techClimatesByBareArt = new Map();
for (const entry of TOWN_TECH_TREE.buildings || []) {
    const addArt = (raw, climate = null) => {
        const bare = String(raw).replace(/^n-(1950|2050)-/, "");
        if (!techByBareArt.has(bare)) techByBareArt.set(bare, []);
        if (!techByBareArt.get(bare).includes(entry)) techByBareArt.get(bare).push(entry);
        if (climate) {
            if (!techClimatesByBareArt.has(bare)) techClimatesByBareArt.set(bare, new Set());
            techClimatesByBareArt.get(bare).add(climate);
        }
    };
    for (const a of entry.art || []) addArt(a, null);
    for (const [clim, list] of Object.entries(entry.climateArt || {})) {
        for (const a of list || []) addArt(a, clim);
    }
}
const propByBareId = new Map();
for (const prop of TOWN_TECH_TREE.props || []) {
    const bare = String(prop.id).replace(/^n-(1950|2050)-/, "");
    propByBareId.set(bare, prop);
}

function inferClimate(id, bare, techEntry) {
    if (DESERT_PREFIX_RE.test(id) || /-desert$/i.test(bare)) return "desert";
    if (WINTER_PREFIX_RE.test(id) || /-(snow|alpine)$/i.test(bare)) return "winter";
    const climates = techClimatesByBareArt.get(bare);
    if (climates && climates.size === 1) {
        const [only] = climates;
        if (only === "desert" || only === "winter" || only === "temperate") return only;
    }
    if (SHARED_BARE_IDS.has(bare)) return "shared";
    if (!techEntry && propByBareId.has(bare)) return "shared";
    return "temperate";
}

function inferCategory(bare, techEntry) {
    if (techEntry) {
        if (techEntry.branch === "homes") return "homes";
        if (techEntry.branch === "care") return "publicAndFaith";
        if (techEntry.role === "hall") return "publicAndFaith";
        if (techEntry.role === "shop") return "shopsAndInns";
        if (FAITH_RE.test(bare) || /(^|-)(school|college|university|library|museum|archive|archives|court|courthouse|police|fire-station|town-hall|village-hall|parliament|embassy|ministry|civic)(-|$)/i.test(bare)) {
            return "publicAndFaith";
        }
        if (techEntry.branch === "mind") return "daysOut";
        return "workFarmsAndStores";
    }
    if (FAITH_OR_MED_RE.test(bare) || /(^|-)(school|police|fire|hall|parliament|memorial|statue|monument|plaza|square)(-|$)/i.test(bare)) {
        return "publicAndFaith";
    }
    if (/(^|-)(house|home|terrace|chalet|cottage|flat|flats|apartment|tower-house|tent|hut|villa|bungalow)(-|$)/i.test(bare)) {
        return "homes";
    }
    if (/(^|-)(shop|store|market|bazaar|souq|bakery|grocer|butcher|inn|cafe|coffee|tea|restaurant|bar|pub|hotel|stall|kiosk|chemist)(-|$)/i.test(bare)) {
        return "shopsAndInns";
    }
    if (/(^|-)(park|garden|playground|fair|big-wheel|carousel|cinema|theatre|opera|zoo|stadium|pool|pitch|court|fountain|bandstand|pavilion)(-|$)/i.test(bare)) {
        return "daysOut";
    }
    return "workFarmsAndStores";
}

function inferRole(bare, techEntry, isProp) {
    if (bare === "street-tap" || bare === "covered-well" || bare === "water-pump") return "water-supply";
    if (FAITH_RE.test(bare)) return /(^|-)(cemetery|graveyard)(-|$)/i.test(bare) ? "cemetery" : "faith";
    if (/(^|-)(hospital|isolation-wing|teaching-hospital)(-|$)/i.test(bare)) return "hospital";
    if (MED_RE.test(bare)) return "clinic";
    if (techEntry) {
        if (techEntry.role === "hall") return "town-hall";
        if (techEntry.id === "family-tent") return "tent";
        if (techEntry.id === "town-farm") return "farm";
        if (techEntry.id === "primary-school" || techEntry.id === "village-school" || techEntry.id === "school") return "school";
        if (techEntry.id === "fire-station") return "fire-station";
        if (techEntry.id === "police-station") return "police-station";
        if (techEntry.id === "town-power-plant") return "town-power-plant";
        if (techEntry.id === "town-mine") return "town-mine";
        if (techEntry.id === "bakery") return "bakery";
        if (techEntry.id === "pocket-park") return "park";
        if (techEntry.role === "home") return "home";
        return techEntry.id;
    }
    if (isProp) return "prop";
    return bare;
}

function inferFlammability(id, bare, role) {
    if (FUEL_RE.test(id) || FUEL_RE.test(bare) || FUEL_RE.test(role)) return "fuel";
    if (HIGH_FLAM_RE.test(bare) || role === "barn" || role === "tent") return "high";
    if (NON_FLAM_RE.test(bare) || role === "water-supply" || role === "cemetery" || role === "park" || role === "harbour") {
        // Wooden boat sheds still burn easily
        if (/boat-shed/.test(bare)) return "high";
        return "none";
    }
    return "low";
}

function inferHealth(width, height, headroomTiles, isProp, role, bare) {
    if (role === "tent" || /first-aid-tent/.test(bare)) return 100;
    if (isProp && width <= 1 && height <= 1) return 90;
    const area = Math.max(1, width * height);
    const heightBoost = Math.max(0, Math.min(3, (Number(headroomTiles) || 1) - 1)) * 40;
    if (area <= 1) return Math.round(Math.min(200, Math.max(80, 110 + heightBoost * 0.6)));
    if (area <= 2) return Math.round(Math.min(280, Math.max(160, 180 + heightBoost * 0.7)));
    if (area <= 4) return Math.round(Math.min(380, Math.max(220, 220 + heightBoost * 0.9)));
    if (area <= 6) return Math.round(Math.min(520, Math.max(320, 320 + heightBoost)));
    if (area <= 9) return Math.round(Math.min(640, Math.max(420, 420 + heightBoost * 1.1)));
    return Math.round(Math.min(800, Math.max(540, 480 + area * 14 + heightBoost)));
}

function inferGarrisonAndRoof({ id, bare, role, techEntry, isProp, width, height, climate }) {
    // HARD GATE: faith and medical buildings can never be garrisoned or roof-occupied.
    const namesToCheck = [id, bare, role, techEntry?.id || ""];
    if (
        role === "faith"
        || role === "cemetery"
        || role === "clinic"
        || role === "hospital"
        || namesToCheck.some((s) => FAITH_OR_MED_RE.test(s))
    ) {
        return { garrisonCapacity: 0, roofCapable: false };
    }

    const area = Math.max(1, width * height);
    if (isProp || area <= 1 || OPEN_OR_NON_GARRISON_RE.test(bare) || role === "prop" || role === "water-supply" || role === "windmill" || role === "park" || role === "tent") {
        return { garrisonCapacity: 0, roofCapable: false };
    }

    const isPitchedOrTimber = climate === "winter" || PITCHED_OR_TIMBER_RE.test(bare);
    const isFlatMasonry = !isPitchedOrTimber && (climate === "desert" || FLAT_MASONRY_RE.test(bare) || FLAT_MASONRY_RE.test(techEntry?.id || ""));
    if (isFlatMasonry) {
        return {
            garrisonCapacity: Math.min(12, Math.max(4, area * 2)),
            roofCapable: true
        };
    }
    return {
        garrisonCapacity: Math.min(10, Math.max(2, area)),
        roofCapable: false
    };
}

function buildCatalog() {
    const buildings = {};
    const specEntries = Object.entries(CIVILIAN_BUILDING_SPECS_1950);

    for (const [id, spec] of specEntries) {
        const spriteJsonPath = path.join(REPO_ROOT, "art/buildings", id, "sprite.json");
        if (!fs.existsSync(spriteJsonPath)) {
            throw new Error(`Missing art/buildings/${id}/sprite.json referenced by CIVILIAN_BUILDING_SPECS_1950`);
        }
        const width = Math.max(1, Math.round(Number(spec.width) || 1));
        const height = Math.max(1, Math.round(Number(spec.height) || 1));
        const bare = id.replace(/^n-(1950|2050)-/, "");
        const techList = techByBareArt.get(bare) || [];
        const techEntry = techList[0] || null;
        const isProp = !techEntry && (propByBareId.has(bare) || id.startsWith("n-2050-"));
        const baseline = BASELINE_CV09[id] || null;

        if (baseline) {
            const safetyLocked = FAITH_OR_MED_RE.test(id)
                || baseline.role === "faith"
                || baseline.role === "clinic"
                || baseline.role === "hospital"
                || baseline.role === "cemetery";
            buildings[id] = {
                id,
                role: baseline.role,
                climate: baseline.climate,
                category: baseline.category,
                sizeTiles: [width, height],
                health: baseline.health,
                garrisonCapacity: safetyLocked ? 0 : baseline.garrisonCapacity,
                roofCapable: safetyLocked ? false : baseline.roofCapable,
                flammability: inferFlammability(id, bare, baseline.role)
            };
            continue;
        }

        const climate = inferClimate(id, bare, techEntry);
        const category = inferCategory(bare, techEntry);
        const role = inferRole(bare, techEntry, isProp);
        const health = inferHealth(width, height, spec.headroomTiles, isProp, role, bare);
        const { garrisonCapacity, roofCapable } = inferGarrisonAndRoof({
            id,
            bare,
            role,
            techEntry,
            isProp,
            width,
            height,
            climate
        });
        const flammability = inferFlammability(id, bare, role);

        buildings[id] = {
            id,
            role,
            climate,
            category,
            sizeTiles: [width, height],
            health,
            garrisonCapacity,
            roofCapable,
            flammability
        };
    }

    return buildings;
}

function main() {
    const buildings = buildCatalog();
    const jsonPayload = { version: 1, buildings };
    const jsonText = `${JSON.stringify(jsonPayload, null, 2)}\n`;
    const jsText = `/**
 * Mirrors public/assets/data/civilian-buildings.json as pure JS so Node v20
 * headless workers, Jest, Node v25 ESM, and Vite all import it cleanly without
 * JSON import attributes. Verified identical in townLayout.test.js.
 *
 * Generated deterministically by scripts/data/build-civilian-buildings.mjs.
 */
export const INITIAL_SKIRMISH_CIVILIAN_IDS = Object.freeze(${JSON.stringify(INITIAL_SKIRMISH_CIVILIAN_IDS, null, 2)});

export const CIVILIAN_BUILDING_CATALOG = Object.freeze(${JSON.stringify(buildings, null, 2)});
`;

    fs.mkdirSync(path.dirname(JSON_OUT), { recursive: true });
    fs.mkdirSync(path.dirname(JS_OUT), { recursive: true });
    fs.writeFileSync(JSON_OUT, jsonText, "utf8");
    fs.writeFileSync(JS_OUT, jsText, "utf8");
    console.log(`Generated ${Object.keys(buildings).length} civilian building entries (${INITIAL_SKIRMISH_CIVILIAN_IDS.length} initial skirmish IDs).`);
}

main();

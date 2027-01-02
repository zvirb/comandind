/**
 * DS14 Building art spec catalog matching `public/assets/data/buildings.json`
 * footprints (`tile = 48px`, `hq` & `factory` = 5x5, `refinery` = 4x4).
 *
 * Pure ESM so renderers, atlas builders, `draw.js`, and tests can import it.
 */
import { TILE, buildingFrame } from "../../src/theme/art.js";
import { ROSTER_1950 } from "../../src/data/roster1950.js";
import { WALL_SHAPES, joinedSpriteId } from "../../src/data/wallShapes.js";
import { CAMEO_SPEC, FACTION_PREFIXES, getSheetLayout, spriteJsonForCameo } from "./unitCatalog.js";
import { PARKS_AND_PLOTS_CATALOG_ENTRIES } from "./hd/civilian-parks-catalog.mjs";
import { TOWN_GATHERING_CATALOG_ENTRIES } from "./hd/civilian-town-gathering-catalog.mjs";
import { TOWN_SERVICES_CATALOG_ENTRIES } from "./hd/civilian-town-services-catalog.mjs";
import { TOWN_MINING_CATALOG_ENTRIES } from "./hd/civilian-town-mining-catalog.mjs";
import { WATERFRONT_CATALOG_ENTRIES } from "./hd/civilian-waterfront-catalog.mjs";
import { PORT_VILLAGE_CATALOG_ENTRIES } from "./hd/civilian-port-village-catalog.mjs";

export { CAMEO_SPEC, FACTION_PREFIXES, TILE, spriteJsonForCameo };

export const BUILDING_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 4, fps: 6, loop: true }),
    active: Object.freeze({ frames: 6, fps: 10, loop: true }),
    unpowered: Object.freeze({ frames: 1, fps: 1, loop: true }),
    damaged: Object.freeze({ frames: 1, fps: 1, loop: true }),
    critical: Object.freeze({ frames: 1, fps: 1, loop: true }),
    destroyed: Object.freeze({ frames: 1, fps: 1, loop: true }),
    build: Object.freeze({ frames: 8, fps: 5, loop: false })
});

export const CIVILIAN_BUILDING_ANIMS = Object.freeze({
    lit: Object.freeze({ frames: 4, fps: 4, loop: true }),
    dark: Object.freeze({ frames: 1, fps: 1, loop: true }),
    damaged: Object.freeze({ frames: 1, fps: 1, loop: true }),
    ruined: Object.freeze({ frames: 1, fps: 1, loop: true })
});

/** 1950s neutral civilian buildings (CV02+); no team colour, four states. */
export const CIVILIAN_BUILDING_SPECS_1950 = Object.freeze({
    // CV02: homes of a desert coast town
    "n-1950-desert-house-1": Object.freeze({ name: "Desert coast house (1)", width: 1, height: 1, headroomTiles: 1.5 }),
    "n-1950-desert-house-2": Object.freeze({ name: "Desert coast house (2)", width: 1, height: 1, headroomTiles: 1.8 }),
    "n-1950-desert-house-3": Object.freeze({ name: "Desert coast house (3)", width: 1, height: 1, headroomTiles: 1.6 }),
    "n-1950-terrace-house": Object.freeze({ name: "Desert terrace house", width: 2, height: 2, headroomTiles: 2.2 }),
    "n-1950-courtyard-house": Object.freeze({ name: "Desert courtyard house", width: 2, height: 2, headroomTiles: 1.8 }),
    "n-1950-coffee-house": Object.freeze({ name: "Corner coffee house", width: 1, height: 1, headroomTiles: 1.5 }),
    "n-1950-store-shed": Object.freeze({ name: "Desert store shed", width: 1, height: 1, headroomTiles: 1.2 }),
    // CV03: centre of a desert town
    "n-1950-mosque": Object.freeze({ name: "Desert mosque", width: 2, height: 2, headroomTiles: 3.0 }),
    "n-1950-coptic-church": Object.freeze({ name: "Coptic church", width: 2, height: 2, headroomTiles: 2.4 }),
    "n-1950-market": Object.freeze({ name: "Desert market", width: 3, height: 2, headroomTiles: 1.8 }),
    "n-1950-town-hall": Object.freeze({ name: "Desert town hall", width: 2, height: 2, headroomTiles: 2.6 }),
    "n-1950-school": Object.freeze({ name: "Desert school", width: 2, height: 2, headroomTiles: 1.9 }),
    "n-1950-street-tap": Object.freeze({ name: "Street tap and well", width: 1, height: 1, headroomTiles: 1.4 }),
    // CV04: what a friendly town gives you (desert & green)
    "n-1950-lookout-tower": Object.freeze({ name: "Lookout tower (desert)", width: 1, height: 1, headroomTiles: 2.8 }),
    "n-1950-doctors-house": Object.freeze({ name: "Doctor's house (desert)", width: 1, height: 1, headroomTiles: 1.7 }),
    "n-1950-guest-house": Object.freeze({ name: "Guest house (desert)", width: 2, height: 2, headroomTiles: 2.0 }),
    "n-1950-guides-hut": Object.freeze({ name: "Guides' hut (desert)", width: 1, height: 1, headroomTiles: 1.5 }),
    "n-1950-repair-yard": Object.freeze({ name: "Repair yard (desert)", width: 2, height: 2, headroomTiles: 1.8 }),
    "n-1950-bakery": Object.freeze({ name: "Bakery (desert)", width: 1, height: 1, headroomTiles: 1.8 }),
    "n-1950-lookout-tower-green": Object.freeze({ name: "Lookout tower (green)", width: 1, height: 1, headroomTiles: 2.8 }),
    "n-1950-doctors-house-green": Object.freeze({ name: "Doctor's house (green)", width: 1, height: 1, headroomTiles: 1.7 }),
    "n-1950-guest-house-green": Object.freeze({ name: "Guest house (green)", width: 2, height: 2, headroomTiles: 2.0 }),
    "n-1950-guides-hut-green": Object.freeze({ name: "Guides' hut (green)", width: 1, height: 1, headroomTiles: 1.5 }),
    "n-1950-repair-yard-green": Object.freeze({ name: "Repair yard (green)", width: 2, height: 2, headroomTiles: 1.8 }),
    "n-1950-bakery-green": Object.freeze({ name: "Bakery (green)", width: 1, height: 1, headroomTiles: 1.8 }),
    // CV06: green and Alpine villages, with snow
    "n-1950-farmhouse": Object.freeze({ name: "Farmhouse", width: 2, height: 2, headroomTiles: 2.2 }),
    "n-1950-chalet": Object.freeze({ name: "Alpine chalet", width: 2, height: 2, headroomTiles: 2.2 }),
    "n-1950-village-shop": Object.freeze({ name: "Village shop", width: 1, height: 1, headroomTiles: 1.7 }),
    "n-1950-inn": Object.freeze({ name: "Village inn", width: 2, height: 2, headroomTiles: 2.3 }),
    "n-1950-village-hall": Object.freeze({ name: "Village hall", width: 2, height: 2, headroomTiles: 2.8 }),
    "n-1950-village-church": Object.freeze({ name: "Village church", width: 2, height: 2, headroomTiles: 3.2 }),
    "n-1950-covered-well": Object.freeze({ name: "Covered well", width: 1, height: 1, headroomTiles: 1.5 }),
    "n-1950-town-power-plant": Object.freeze({ name: "Town power station (cold)", width: 3, height: 2, headroomTiles: 2.6 }),
    "n-1950-farmhouse-snow": Object.freeze({ name: "Farmhouse (snow)", width: 2, height: 2, headroomTiles: 2.2 }),
    "n-1950-chalet-snow": Object.freeze({ name: "Alpine chalet (snow)", width: 2, height: 2, headroomTiles: 2.2 }),
    "n-1950-village-shop-snow": Object.freeze({ name: "Village shop (snow)", width: 1, height: 1, headroomTiles: 1.7 }),
    "n-1950-inn-snow": Object.freeze({ name: "Village inn (snow)", width: 2, height: 2, headroomTiles: 2.3 }),
    "n-1950-village-hall-snow": Object.freeze({ name: "Village hall (snow)", width: 2, height: 2, headroomTiles: 2.8 }),
    "n-1950-village-church-snow": Object.freeze({ name: "Village church (snow)", width: 2, height: 2, headroomTiles: 3.2 }),
    "n-1950-covered-well-snow": Object.freeze({ name: "Covered well (snow)", width: 1, height: 1, headroomTiles: 1.5 }),
    "n-1950-town-power-plant-snow": Object.freeze({ name: "Town power station (snow)", width: 3, height: 2, headroomTiles: 2.6 }),
    // CV13: 1950s city: offices, police, fire station and public buildings
    "n-1950-office-building": Object.freeze({ name: "Office building (1)", width: 3, height: 3, headroomTiles: 4.0 }),
    "n-1950-office-building-2": Object.freeze({ name: "Office building (2)", width: 3, height: 3, headroomTiles: 4.0 }),
    "n-1950-bank": Object.freeze({ name: "Bank", width: 2, height: 2, headroomTiles: 2.3 }),
    "n-1950-post-office": Object.freeze({ name: "Post office", width: 2, height: 2, headroomTiles: 2.2 }),
    "n-1950-police-station": Object.freeze({ name: "Police station", width: 2, height: 2, headroomTiles: 2.2 }),
    "n-1950-fire-station": Object.freeze({ name: "Fire station", width: 3, height: 2, headroomTiles: 3.2 }),
    "n-1950-courthouse": Object.freeze({ name: "Courthouse", width: 3, height: 2, headroomTiles: 2.7 }),
    "n-1950-library": Object.freeze({ name: "Public library", width: 2, height: 2, headroomTiles: 2.2 }),
    "n-1950-museum": Object.freeze({ name: "City museum", width: 3, height: 2, headroomTiles: 2.6 }),
    "n-1950-secondary-school": Object.freeze({ name: "Secondary school", width: 3, height: 2, headroomTiles: 2.4 }),
    // CV05: a small harbour
    "n-1950-quay": Object.freeze({ name: "Harbour quay", width: 2, height: 1, headroomTiles: 1.2 }),
    "n-1950-boat-shed": Object.freeze({ name: "Boat shed", width: 2, height: 2, headroomTiles: 1.9 }),
    "n-1950-net-loft": Object.freeze({ name: "Net loft", width: 1, height: 1, headroomTiles: 1.7 }),
    "n-1950-customs-house": Object.freeze({ name: "Customs house", width: 2, height: 2, headroomTiles: 2.2 }),
    "n-1950-warehouse": Object.freeze({ name: "Harbour warehouse", width: 3, height: 2, headroomTiles: 2.2 }),
    "n-1950-lighthouse": Object.freeze({ name: "Lighthouse", width: 1, height: 1, headroomTiles: 3.2 }),
    "n-1950-fishing-boats": Object.freeze({ name: "Moored fishing boats", width: 2, height: 1, headroomTiles: 1.4 }),
    // CV12: 1950s city: main street with laundromat, pet shop and homes
    "n-1950-laundromat": Object.freeze({ name: "Laundromat", width: 1, height: 2, headroomTiles: 2.5 }),
    "n-1950-pet-shop": Object.freeze({ name: "Pet shop", width: 1, height: 2, headroomTiles: 2.5 }),
    "n-1950-grocer": Object.freeze({ name: "Grocer", width: 1, height: 2, headroomTiles: 2.5 }),
    "n-1950-butcher": Object.freeze({ name: "Butcher", width: 1, height: 2, headroomTiles: 2.5 }),
    "n-1950-baker": Object.freeze({ name: "Baker", width: 1, height: 2, headroomTiles: 2.5 }),
    "n-1950-barber": Object.freeze({ name: "Barber", width: 1, height: 2, headroomTiles: 2.5 }),
    "n-1950-chemist": Object.freeze({ name: "Chemist", width: 1, height: 2, headroomTiles: 2.5 }),
    "n-1950-clothes-shop": Object.freeze({ name: "Clothes shop", width: 1, height: 2, headroomTiles: 2.5 }),
    "n-1950-toy-shop": Object.freeze({ name: "Toy shop", width: 1, height: 2, headroomTiles: 2.5 }),
    "n-1950-restaurant": Object.freeze({ name: "Cafe bistro", width: 1, height: 2, headroomTiles: 2.5 }),
    "n-1950-news-kiosk": Object.freeze({ name: "News kiosk", width: 1, height: 1, headroomTiles: 1.4 }),
    "n-1950-flower-stall": Object.freeze({ name: "Flower stall", width: 1, height: 1, headroomTiles: 1.4 }),
    "n-1950-department-store": Object.freeze({ name: "Department store", width: 3, height: 3, headroomTiles: 3.2 }),
    "n-1950-row-house": Object.freeze({ name: "Row house", width: 1, height: 2, headroomTiles: 2.3 }),
    "n-1950-flats": Object.freeze({ name: "Block of flats", width: 2, height: 2, headroomTiles: 3.1 }),
    "n-1950-suburban-house": Object.freeze({ name: "Suburban house", width: 2, height: 2, headroomTiles: 2.0 }),
    // CV14: 1950s city: car yard, petrol station, buses, trains and planes
    "n-1950-car-yard": Object.freeze({ name: "Car yard", width: 3, height: 2, headroomTiles: 1.7 }),
    "n-1950-petrol-station": Object.freeze({
        name: "Petrol station",
        width: 2,
        height: 2,
        headroomTiles: 2.3,
        extraAnims: Object.freeze({ burning: Object.freeze({ frames: 4, fps: 8, loop: true }) })
    }),
    "n-1950-garage": Object.freeze({ name: "Garage and car wash", width: 2, height: 2, headroomTiles: 1.9 }),
    "n-1950-bus-station": Object.freeze({ name: "Bus station", width: 3, height: 2, headroomTiles: 2.1 }),
    "n-1950-taxi-rank": Object.freeze({ name: "Taxi rank", width: 2, height: 1, headroomTiles: 1.4 }),
    "n-1950-railway-station": Object.freeze({ name: "Railway station", width: 4, height: 2, headroomTiles: 2.6 }),
    "n-1950-civil-airfield": Object.freeze({ name: "Civil airfield", width: 4, height: 3, headroomTiles: 2.6 }),
    "n-1950-gravel-runway": Object.freeze({ name: "Gravel runway", width: 4, height: 3, headroomTiles: 1.2 }),
    "n-1950-parked-car": Object.freeze({ name: "Parked car (1950s)", width: 1, height: 1, headroomTiles: 1.0 }),
    "n-1950-parked-bus": Object.freeze({ name: "Parked bus (1950s)", width: 1, height: 1, headroomTiles: 1.2 }),
    "n-1950-parked-lorry": Object.freeze({ name: "Parked lorry (1950s)", width: 1, height: 1, headroomTiles: 1.2 }),
    // CV16: 1950s city: waste management and its grounds, factories and building site
    "n-1950-waste-works": Object.freeze({ name: "Waste works", width: 5, height: 5, headroomTiles: 3.2 }),
    "n-1950-scrapyard": Object.freeze({ name: "Scrapyard", width: 3, height: 3, headroomTiles: 2.4 }),
    "n-1950-factory-hall": Object.freeze({ name: "Factory hall", width: 4, height: 3, headroomTiles: 2.3 }),
    "n-1950-dairy": Object.freeze({ name: "Town dairy", width: 2, height: 2, headroomTiles: 1.9 }),
    "n-1950-sawmill": Object.freeze({ name: "Sawmill", width: 3, height: 2, headroomTiles: 1.9 }),
    "n-1950-building-site": Object.freeze({ name: "Building site", width: 3, height: 3, headroomTiles: 3.0 }),
    "n-1950-waterworks": Object.freeze({ name: "Waterworks", width: 3, height: 2, headroomTiles: 1.8 }),
    // CV15: 1950s city: zoo, park, cinema and other days out (amusement park is CV36)
    "n-1950-zoo": Object.freeze({
        name: "City zoo",
        width: 6,
        height: 5,
        headroomTiles: 2.5,
        extraAnims: Object.freeze({ empty: Object.freeze({ frames: 1, fps: 1, loop: true }) })
    }),
    "n-1950-cinema": Object.freeze({ name: "Cinema", width: 2, height: 2, headroomTiles: 2.2 }),
    "n-1950-theatre": Object.freeze({ name: "Theatre", width: 3, height: 2, headroomTiles: 2.4 }),
    "n-1950-hotel": Object.freeze({ name: "City hotel", width: 3, height: 3, headroomTiles: 3.6 }),
    "n-1950-sports-ground": Object.freeze({ name: "Sports ground", width: 5, height: 3, headroomTiles: 2.8 }),
    "n-1950-swimming-pool": Object.freeze({ name: "Swimming pool", width: 3, height: 2, headroomTiles: 1.8 }),
    "n-1950-park": Object.freeze({ name: "City park", width: 3, height: 3, headroomTiles: 2.2 }),
    "n-1950-camp-site": Object.freeze({ name: "Camp site", width: 2, height: 2, headroomTiles: 1.6 }),
    // CV07: refugee camp and a street in Cairo
    "n-1950-family-tent-1": Object.freeze({ name: "Refugee family tent (1)", width: 1, height: 1, headroomTiles: 1.3 }),
    "n-1950-family-tent-2": Object.freeze({ name: "Refugee family tent (2)", width: 1, height: 1, headroomTiles: 1.3 }),
    "n-1950-family-tent-3": Object.freeze({ name: "Refugee family tent (3)", width: 1, height: 1, headroomTiles: 1.3 }),
    "n-1950-camp-kitchen": Object.freeze({ name: "Camp kitchen", width: 2, height: 2, headroomTiles: 1.7 }),
    "n-1950-school-tent": Object.freeze({ name: "School tent", width: 2, height: 2, headroomTiles: 1.7 }),
    "n-1950-camp-water-tank": Object.freeze({ name: "Camp water tank", width: 1, height: 1, headroomTiles: 2.0 }),
    "n-1950-newspaper-office": Object.freeze({ name: "Newspaper office (The Cairo Lantern)", width: 3, height: 2, headroomTiles: 2.5 }),
    "n-1950-city-cafe": Object.freeze({ name: "Cairo street cafe", width: 1, height: 1, headroomTiles: 1.7 }),
    "n-1950-city-block": Object.freeze({ name: "Cairo apartment block", width: 2, height: 2, headroomTiles: 3.3 }),
    "n-1950-tram-stop": Object.freeze({ name: "Tram stop", width: 2, height: 1, headroomTiles: 1.6 }),
    // CV08: capturable neutral buildings (M13) — only civilian buildings with an owner-colour capture flag
    "n-1950-town-hospital": Object.freeze({ name: "Town hospital", width: 2, height: 2, headroomTiles: 2.6, team: true }),
    "n-1950-university-lab": Object.freeze({ name: "University laboratory", width: 2, height: 2, headroomTiles: 2.5, team: true }),
    "n-1950-oil-derrick": Object.freeze({ name: "Oil derrick", width: 1, height: 1, headroomTiles: 3.1, team: true }),
    "n-1950-grain-silo": Object.freeze({ name: "Grain silo", width: 1, height: 1, headroomTiles: 2.5, team: true }),
    "n-1950-trade-depot": Object.freeze({ name: "Trade depot", width: 2, height: 2, headroomTiles: 2.2, team: true }),
    // CV21: 1950s villages: small trades, faith, water and the edge of the village
    "n-1950-smithy": Object.freeze({ name: "Village smithy", width: 2, height: 1, headroomTiles: 1.8 }),
    "n-1950-village-grocer": Object.freeze({ name: "Village grocer", width: 1, height: 1, headroomTiles: 1.7 }),
    "n-1950-village-butcher": Object.freeze({ name: "Village butcher", width: 1, height: 1, headroomTiles: 1.7 }),
    "n-1950-tea-house": Object.freeze({ name: "Tea house", width: 1, height: 1, headroomTiles: 1.6 }),
    "n-1950-fuel-kiosk": Object.freeze({ name: "Fuel pump and kiosk", width: 1, height: 1, headroomTiles: 1.6 }),
    "n-1950-cold-store": Object.freeze({ name: "Cold store", width: 2, height: 1, headroomTiles: 1.9 }),
    "n-1950-village-barn": Object.freeze({ name: "Village barn", width: 2, height: 2, headroomTiles: 2.2 }),
    "n-1950-windmill": Object.freeze({ name: "Windmill", width: 2, height: 2, headroomTiles: 2.8 }),
    "n-1950-pump-house": Object.freeze({ name: "Pump house", width: 1, height: 1, headroomTiles: 1.7 }),
    "n-1950-wooden-jetty": Object.freeze({ name: "Short wooden jetty", width: 2, height: 1, headroomTiles: 1.2 }),
    "n-1950-duplex": Object.freeze({ name: "Village duplex", width: 2, height: 1, headroomTiles: 2.0 }),
    "n-1950-one-room-school": Object.freeze({ name: "One-room school", width: 2, height: 1, headroomTiles: 1.9 }),
    "n-1950-tiny-post-office": Object.freeze({ name: "Tiny post office", width: 1, height: 1, headroomTiles: 1.7 }),
    "n-1950-roadside-shrine": Object.freeze({ name: "Roadside shrine", width: 1, height: 1, headroomTiles: 1.6 }),
    "n-1950-chapel": Object.freeze({ name: "Village chapel", width: 2, height: 1, headroomTiles: 2.4 }),
    "n-1950-cistern": Object.freeze({ name: "Square cistern", width: 1, height: 1, headroomTiles: 1.3 }),
    "n-1950-cemetery-wall": Object.freeze({ name: "Cemetery with wall", width: 2, height: 2, headroomTiles: 1.4 }),
    "n-1950-utility-poles": Object.freeze({ name: "Telegraph and power poles", width: 1, height: 1, headroomTiles: 2.4 }),
    "n-1950-stone-bridge": Object.freeze({ name: "Small stone bridge", width: 2, height: 1, headroomTiles: 1.3 }),
    "n-1950-culvert": Object.freeze({ name: "Stone culvert", width: 1, height: 1, headroomTiles: 1.1 }),
    "n-1950-checkpoint-booth": Object.freeze({ name: "Checkpoint booth", width: 2, height: 1, headroomTiles: 1.9, team: true }),
    // CV29: 1950s Middle Eastern countryside: oasis, river village and desert road
    "n-1950-mudbrick-house-1": Object.freeze({ name: "Mud-brick house (1)", width: 1, height: 1, headroomTiles: 1.5 }),
    "n-1950-mudbrick-house-2": Object.freeze({ name: "Mud-brick house (2)", width: 1, height: 1, headroomTiles: 1.6 }),
    "n-1950-mudbrick-house-3": Object.freeze({ name: "Mud-brick house (3)", width: 1, height: 1, headroomTiles: 1.5 }),
    "n-1950-walled-farm": Object.freeze({ name: "Walled oasis farm", width: 2, height: 2, headroomTiles: 1.8 }),
    "n-1950-pigeon-tower": Object.freeze({ name: "Pigeon tower", width: 1, height: 1, headroomTiles: 2.8 }),
    "n-1950-ox-waterwheel": Object.freeze({ name: "Ox-driven waterwheel", width: 2, height: 2, headroomTiles: 1.6 }),
    "n-1950-shaduf-well": Object.freeze({ name: "Lifting pole well", width: 1, height: 1, headroomTiles: 2.0 }),
    "n-1950-village-oven": Object.freeze({ name: "Domed village oven", width: 1, height: 1, headroomTiles: 1.5 }),
    "n-1950-palm-hut": Object.freeze({ name: "Palm grove hut", width: 1, height: 1, headroomTiles: 1.4 }),
    "n-1950-threshing-floor": Object.freeze({ name: "Threshing floor", width: 2, height: 2, headroomTiles: 1.2 }),
    "n-1950-caravan-inn": Object.freeze({ name: "Caravan inn", width: 3, height: 3, headroomTiles: 2.4 }),
    "n-1950-domed-tomb": Object.freeze({ name: "Domed tomb", width: 1, height: 1, headroomTiles: 2.0 }),
    "n-1950-police-fort": Object.freeze({ name: "Desert police fort", width: 2, height: 2, headroomTiles: 2.8 }),
    "n-1950-roadside-tea-stall": Object.freeze({ name: "Roadside tea stall", width: 1, height: 1, headroomTiles: 1.5 }),
    "n-1950-petrol-drum-stand": Object.freeze({ name: "Petrol drum stand", width: 1, height: 1, headroomTiles: 1.4 }),
    "n-1950-goat-tent-open": Object.freeze({ name: "Goat-hair tent (open)", width: 2, height: 1, headroomTiles: 1.5 }),
    "n-1950-goat-tent-closed": Object.freeze({ name: "Goat-hair tent with pen", width: 2, height: 2, headroomTiles: 1.5 }),
    // CV37: 1950s industrial estate: small works, yards and loading docks
    "n-1950-estate-workshop-row": Object.freeze({ name: "Estate workshop row", width: 4, height: 2, headroomTiles: 2.1 }),
    "n-1950-brick-works-unit": Object.freeze({ name: "Brick works unit", width: 2, height: 2, headroomTiles: 2.1 }),
    "n-1950-nissen-shed": Object.freeze({ name: "Corrugated round-roof shed", width: 2, height: 2, headroomTiles: 1.8 }),
    "n-1950-loading-storehouse": Object.freeze({ name: "Loading storehouse", width: 3, height: 2, headroomTiles: 2.1 }),
    "n-1950-estate-cold-store": Object.freeze({ name: "Estate cold store", width: 2, height: 2, headroomTiles: 2.0 }),
    "n-1950-bottling-plant": Object.freeze({ name: "Bottling plant", width: 3, height: 2, headroomTiles: 2.2 }),
    "n-1950-builders-yard": Object.freeze({ name: "Builder's yard", width: 2, height: 2, headroomTiles: 1.7 }),
    "n-1950-coal-merchant": Object.freeze({ name: "Coal merchant", width: 2, height: 2, headroomTiles: 1.7 }),
    "n-1950-lorry-garage": Object.freeze({ name: "Lorry garage", width: 3, height: 2, headroomTiles: 2.0 }),
    "n-1950-estate-gate": Object.freeze({ name: "Estate gate and porter's hut", width: 2, height: 1, headroomTiles: 1.8 }),
    "n-1950-estate-weighbridge": Object.freeze({ name: "Estate weighbridge", width: 2, height: 1, headroomTiles: 1.6 }),
    "n-1950-estate-boiler-house": Object.freeze({ name: "Estate boiler house", width: 2, height: 2, headroomTiles: 2.8 }),
    "n-1950-estate-water-tower": Object.freeze({ name: "Estate water tower", width: 1, height: 1, headroomTiles: 2.7 }),
    "n-1950-estate-substation": Object.freeze({ name: "Estate substation", width: 1, height: 1, headroomTiles: 1.8 }),
    "n-1950-estate-canteen": Object.freeze({ name: "Works canteen", width: 2, height: 1, headroomTiles: 1.8 }),
    "n-1950-first-aid-hut": Object.freeze({ name: "First aid hut", width: 1, height: 1, headroomTiles: 1.7 }),
    "n-1950-bicycle-shed": Object.freeze({ name: "Bicycle shed", width: 1, height: 1, headroomTiles: 1.4 }),
    "n-1950-estate-siding": Object.freeze({
        name: "Estate rail siding",
        width: 3,
        height: 1,
        headroomTiles: 1.6,
        extraAnims: Object.freeze({ burning: Object.freeze({ frames: 4, fps: 8, loop: true }) })
    }),
    // CV36: 1950s amusement park single rides (2 facings) & stalls (4 straight facings)
    "n-1950-big-wheel": Object.freeze({ name: "Big wheel", width: 3, height: 2, headroomTiles: 5.2, facings: 2 }),
    "n-1950-carousel": Object.freeze({ name: "Carousel with horses", width: 2, height: 2, headroomTiles: 2.3, facings: 2 }),
    "n-1950-coaster-piece": Object.freeze({ name: "Wooden roller coaster track", width: 2, height: 2, headroomTiles: 2.4, facings: 2 }),
    "n-1950-dodgems": Object.freeze({ name: "Dodgems pavilion", width: 3, height: 2, headroomTiles: 2.0, facings: 2 }),
    "n-1950-swing-boats": Object.freeze({ name: "Swing boats", width: 2, height: 1, headroomTiles: 2.3, facings: 2 }),
    "n-1950-chair-swing": Object.freeze({ name: "Chair swing", width: 2, height: 2, headroomTiles: 2.8, facings: 2 }),
    "n-1950-ghost-train": Object.freeze({ name: "Ghost train", width: 3, height: 2, headroomTiles: 2.3, facings: 2 }),
    "n-1950-slide-tower": Object.freeze({ name: "Slide tower", width: 1, height: 1, headroomTiles: 2.8, facings: 2 }),
    "n-1950-roundabout": Object.freeze({ name: "Children's roundabout", width: 1, height: 1, headroomTiles: 1.2, facings: 2 }),
    "n-1950-boat-flume": Object.freeze({ name: "Boat flume", width: 4, height: 2, headroomTiles: 1.9, facings: 2 }),
    "n-1950-fair-gate": Object.freeze({ name: "Amusement park gate", width: 2, height: 1, headroomTiles: 2.2, facings: 4 }),
    "n-1950-ticket-office": Object.freeze({ name: "Ticket office", width: 1, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-shooting-gallery": Object.freeze({ name: "Shooting gallery", width: 2, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-hoopla-stall": Object.freeze({ name: "Hoopla stall", width: 1, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-tin-throwing": Object.freeze({ name: "Tin throwing booth", width: 1, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-hall-of-mirrors": Object.freeze({ name: "Hall of mirrors", width: 2, height: 2, headroomTiles: 2.2, facings: 4 }),
    "n-1950-toffee-stall": Object.freeze({ name: "Toffee apple stall", width: 1, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-sausage-stall": Object.freeze({ name: "Sausage grill stall", width: 1, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-beer-tent": Object.freeze({ name: "Refreshments tent", width: 3, height: 2, headroomTiles: 2.1, facings: 4 }),
    "n-1950-dance-floor": Object.freeze({ name: "Dance floor", width: 2, height: 2, headroomTiles: 1.6, facings: 4 }),
    "n-1950-fortune-teller": Object.freeze({ name: "Fortune teller tent", width: 1, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-photo-booth": Object.freeze({ name: "Photo booth", width: 1, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-fair-toilets": Object.freeze({ name: "Fairground toilets", width: 2, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-generator-lorry": Object.freeze({ name: "Generator lorry", width: 2, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-fair-fence-lamps": Object.freeze({ name: "Fence and string lamps", width: 2, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-fair-caravan": Object.freeze({ name: "Showman caravan", width: 2, height: 1, headroomTiles: 1.9, facings: 4 }),
    // CV22: 1950s big town: homes, clinic, shops, freight, gasworks, work and supply
    "n-1950-workers-dormitory": Object.freeze({ name: "Workers' dormitory", width: 3, height: 2, headroomTiles: 2.3 }),
    "n-1950-villa": Object.freeze({ name: "Town villa", width: 2, height: 2, headroomTiles: 2.1 }),
    "n-1950-roadside-inn": Object.freeze({ name: "Roadside inn", width: 3, height: 2, headroomTiles: 2.3 }),
    "n-1950-small-clinic": Object.freeze({ name: "Small town clinic", width: 2, height: 2, headroomTiles: 2.2 }),
    "n-1950-bath-house": Object.freeze({ name: "Public bath house", width: 2, height: 2, headroomTiles: 2.7 }),
    "n-1950-covered-market-hall": Object.freeze({ name: "Covered market hall", width: 3, height: 2, headroomTiles: 2.2 }),
    "n-1950-bandstand": Object.freeze({ name: "Park bandstand", width: 2, height: 2, headroomTiles: 2.1, facings: 1 }),
    "n-1950-hardware-shop": Object.freeze({ name: "Hardware shop", width: 1, height: 2, headroomTiles: 2.5 }),
    "n-1950-bookshop": Object.freeze({ name: "Bookshop", width: 1, height: 2, headroomTiles: 2.5 }),
    "n-1950-night-chemist": Object.freeze({ name: "Chemist (night bell)", width: 1, height: 2, headroomTiles: 2.5 }),
    "n-1950-goods-platform": Object.freeze({ name: "Goods platform", width: 3, height: 2, headroomTiles: 2.0 }),
    "n-1950-signal-box-siding": Object.freeze({ name: "Signal box and siding", width: 3, height: 1, headroomTiles: 2.2, facings: 4 }),
    "n-1950-lorry-warehouse": Object.freeze({ name: "Lorry warehouse", width: 3, height: 2, headroomTiles: 2.2 }),
    "n-1950-town-weighbridge": Object.freeze({ name: "Town weighbridge", width: 2, height: 1, headroomTiles: 1.7, facings: 4 }),
    "n-1950-concrete-road-bridge": Object.freeze({ name: "Concrete road bridge", width: 3, height: 2, headroomTiles: 1.8, facings: 4 }),
    "n-1950-gasworks": Object.freeze({
        name: "Town gasworks",
        width: 4,
        height: 3,
        headroomTiles: 3.1,
        extraAnims: Object.freeze({ burning: Object.freeze({ frames: 4, fps: 8, loop: true }) })
    }),
    "n-1950-cannery": Object.freeze({ name: "Cannery", width: 3, height: 2, headroomTiles: 2.3 }),
    "n-1950-textile-mill": Object.freeze({ name: "Textile mill", width: 3, height: 2, headroomTiles: 3.0 }),
    "n-1950-timber-yard": Object.freeze({ name: "Timber yard", width: 3, height: 2, headroomTiles: 2.1 }),
    "n-1950-small-water-works": Object.freeze({ name: "Small water works", width: 2, height: 2, headroomTiles: 2.0 }),
    "n-1950-town-substation": Object.freeze({ name: "Town substation", width: 2, height: 2, headroomTiles: 2.1 }),
    "n-1950-town-fuel-depot": Object.freeze({
        name: "Town fuel depot",
        width: 3,
        height: 2,
        headroomTiles: 2.2,
        extraAnims: Object.freeze({ burning: Object.freeze({ frames: 4, fps: 8, loop: true }) })
    }),
    "n-1950-radio-mast": Object.freeze({ name: "Radio mast", width: 1, height: 1, headroomTiles: 4.5, facings: 1 }),
    "n-1950-water-reservoir": Object.freeze({ name: "Water reservoir", width: 3, height: 3, headroomTiles: 1.5, facings: 1 }),
    // CV23: 1950s major city: homes, government, university and faith
    "n-1950-courtyard-block": Object.freeze({ name: "European courtyard block", width: 3, height: 3, headroomTiles: 3.8, facings: 4 }),
    "n-1950-tenement": Object.freeze({ name: "City tenement", width: 2, height: 2, headroomTiles: 3.2 }),
    "n-1950-apartment-tower": Object.freeze({ name: "Apartment tower (10 floors)", width: 2, height: 2, headroomTiles: 5.0, facings: 4 }),
    "n-1950-grand-residence": Object.freeze({ name: "Grand residence", width: 3, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-student-hostel": Object.freeze({ name: "Student hostel", width: 2, height: 2, headroomTiles: 2.8 }),
    "n-1950-parliament": Object.freeze({ name: "Parliament", width: 4, height: 3, headroomTiles: 3.4, facings: 2 }),
    "n-1950-ministry": Object.freeze({ name: "Ministry", width: 3, height: 2, headroomTiles: 3.0, facings: 4 }),
    "n-1950-embassy": Object.freeze({ name: "Embassy", width: 3, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-national-archive": Object.freeze({ name: "National archive", width: 3, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-statue-square": Object.freeze({ name: "Statue square and arch", width: 3, height: 3, headroomTiles: 2.8, facings: 2 }),
    "n-1950-uni-lecture-hall": Object.freeze({ name: "University lecture hall", width: 3, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-uni-laboratory": Object.freeze({ name: "University laboratory (story)", width: 2, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-uni-library": Object.freeze({ name: "University library", width: 3, height: 2, headroomTiles: 2.8, facings: 4 }),
    "n-1950-uni-dormitory": Object.freeze({ name: "University dormitory", width: 2, height: 2, headroomTiles: 2.8, facings: 4 }),
    "n-1950-cathedral": Object.freeze({ name: "Cathedral", width: 3, height: 3, headroomTiles: 4.4, facings: 2 }),
    "n-1950-grand-mosque": Object.freeze({ name: "Grand mosque", width: 3, height: 3, headroomTiles: 4.4, facings: 2 }),
    // CV24: 1950s major city: money, hospitals, grand hotel and transport
    "n-1950-stock-exchange": Object.freeze({ name: "Stock exchange and bank HQ", width: 3, height: 3, headroomTiles: 3.0, facings: 2 }),
    "n-1950-company-tower": Object.freeze({ name: "Company tower (12 floors)", width: 2, height: 2, headroomTiles: 5.4, facings: 4 }),
    "n-1950-shopping-arcade": Object.freeze({ name: "Shopping arcade", width: 3, height: 2, headroomTiles: 2.5, facings: 4 }),
    "n-1950-grand-hotel": Object.freeze({ name: "Grand hotel", width: 3, height: 3, headroomTiles: 3.8, facings: 2 }),
    "n-1950-teaching-hospital": Object.freeze({ name: "Teaching hospital", width: 4, height: 3, headroomTiles: 3.0, facings: 2 }),
    "n-1950-isolation-wing": Object.freeze({ name: "Isolation wing", width: 2, height: 2, headroomTiles: 2.2, facings: 4 }),
    "n-1950-police-hq": Object.freeze({ name: "Police headquarters", width: 3, height: 2, headroomTiles: 2.8, facings: 4 }),
    "n-1950-fire-hq": Object.freeze({ name: "Fire headquarters", width: 4, height: 2, headroomTiles: 3.2, facings: 4 }),
    "n-1950-grand-central-station": Object.freeze({ name: "Grand central station", width: 6, height: 3, headroomTiles: 3.0, facings: 2 }),
    "n-1950-metro-entrance": Object.freeze({ name: "Metro entrance", width: 1, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-airport-terminal": Object.freeze({ name: "Airport terminal and hangars", width: 4, height: 3, headroomTiles: 3.2, facings: 2 }),
    "n-1950-car-park": Object.freeze({ name: "Multi-storey car park", width: 3, height: 2, headroomTiles: 2.8, facings: 4 }),
    "n-1950-road-flyover": Object.freeze({ name: "Concrete road flyover", width: 3, height: 2, headroomTiles: 2.0, facings: 4 }),
    "n-1950-concrete-runway": Object.freeze({ name: "Concrete runway tile", width: 4, height: 4, headroomTiles: 1.0, facings: 2 }),
    "n-1950-airport-taxiway": Object.freeze({ name: "Airport taxiway tile", width: 2, height: 2, headroomTiles: 1.0, facings: 4 }),
    "n-1950-airport-apron": Object.freeze({ name: "Airport apron tile", width: 3, height: 3, headroomTiles: 1.0, facings: 1 }),
    // CV25: 1950s major city: heavy industry, power, gas refinery and culture
    "n-1950-city-power-plant": Object.freeze({ name: "City power plant", width: 4, height: 3, headroomTiles: 3.4, facings: 2 }),
    "n-1950-city-power-plant-cold": Object.freeze({ name: "City power plant (cold, chained gate)", width: 4, height: 3, headroomTiles: 3.4, facings: 2 }),
    "n-1950-steelworks": Object.freeze({ name: "Steelworks", width: 4, height: 3, headroomTiles: 3.2, facings: 2 }),
    "n-1950-oil-refinery": Object.freeze({
        name: "City oil refinery",
        width: 4,
        height: 3,
        headroomTiles: 3.2,
        facings: 2,
        extraAnims: Object.freeze({ burning: Object.freeze({ frames: 4, fps: 8, loop: true }) })
    }),
    "n-1950-chemical-works": Object.freeze({
        name: "Chemical works",
        width: 3,
        height: 3,
        headroomTiles: 3.0,
        facings: 2,
        extraAnims: Object.freeze({ burning: Object.freeze({ frames: 4, fps: 8, loop: true }) })
    }),
    "n-1950-freight-warehouse": Object.freeze({ name: "Long freight warehouse", width: 5, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-cold-storage-hall": Object.freeze({ name: "Cold-storage hall", width: 3, height: 2, headroomTiles: 2.2, facings: 4 }),
    "n-1950-pumping-station": Object.freeze({ name: "Municipal pumping station", width: 2, height: 2, headroomTiles: 2.4, facings: 4 }),
    "n-1950-gas-refinery": Object.freeze({
        name: "Gas refinery",
        width: 5,
        height: 4,
        headroomTiles: 3.8,
        facings: 2,
        extraAnims: Object.freeze({ burning: Object.freeze({ frames: 4, fps: 8, loop: true }) })
    }),
    "n-1950-opera-house": Object.freeze({ name: "Opera house", width: 4, height: 3, headroomTiles: 3.2, facings: 2 }),
    "n-1950-stadium": Object.freeze({ name: "City stadium", width: 6, height: 4, headroomTiles: 2.6, facings: 2 }),
    "n-1950-botanical-garden": Object.freeze({ name: "Botanical garden", width: 3, height: 3, headroomTiles: 2.4, facings: 1 }),
    "n-1950-grand-bazaar": Object.freeze({ name: "Grand bazaar", width: 4, height: 3, headroomTiles: 2.4, facings: 2 }),
    // CV30: 1950s Middle Eastern old town and new streets
    "n-1950-mashrabiya-house-narrow": Object.freeze({ name: "Town house with carved bay (narrow)", width: 1, height: 2, headroomTiles: 2.6 }),
    "n-1950-mashrabiya-house-wide": Object.freeze({ name: "Town house with carved bays (wide)", width: 2, height: 2, headroomTiles: 2.8, facings: 4 }),
    "n-1950-souq-lane-straight": Object.freeze({ name: "Covered souq lane (straight)", width: 2, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-souq-lane-corner": Object.freeze({ name: "Covered souq lane (corner)", width: 2, height: 2, headroomTiles: 1.8, facings: 4 }),
    "n-1950-souq-lane-crossing": Object.freeze({ name: "Covered souq lane (crossing)", width: 2, height: 2, headroomTiles: 2.0, facings: 1 }),
    "n-1950-souq-lane-gate": Object.freeze({ name: "Covered souq lane (gate)", width: 2, height: 1, headroomTiles: 2.2, facings: 4 }),
    "n-1950-hammam": Object.freeze({ name: "Old bath house (hammam)", width: 2, height: 2, headroomTiles: 2.2, facings: 4 }),
    "n-1950-madrasa": Object.freeze({ name: "Koran school (madrasa)", width: 2, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-sabil": Object.freeze({ name: "Public fountain house (sabil)", width: 1, height: 1, headroomTiles: 1.9 }),
    "n-1950-old-town-gate": Object.freeze({ name: "Old town gate and wall", width: 3, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-coppersmith": Object.freeze({ name: "Coppersmith's workshop", width: 1, height: 2, headroomTiles: 2.1 }),
    "n-1950-dyers-workshop": Object.freeze({ name: "Dyer's workshop", width: 2, height: 2, headroomTiles: 2.1, facings: 4 }),
    "n-1950-wind-tower-house": Object.freeze({ name: "Gulf wind-tower house", width: 2, height: 2, headroomTiles: 3.1, facings: 4 }),
    "n-1950-southern-tower-house": Object.freeze({ name: "Southern brick tower house", width: 2, height: 2, headroomTiles: 3.6, facings: 4 }),
    "n-1950-levant-flats": Object.freeze({ name: "1950s curved-balcony flats", width: 2, height: 2, headroomTiles: 3.3, facings: 4 }),
    "n-1950-arcaded-shops": Object.freeze({ name: "Arcaded shop street", width: 3, height: 2, headroomTiles: 2.5, facings: 4 }),
    "n-1950-desert-cinema": Object.freeze({ name: "Desert town cinema", width: 2, height: 2, headroomTiles: 2.5, facings: 2 }),
    "n-1950-colonial-station": Object.freeze({ name: "Colonial railway station", width: 3, height: 2, headroomTiles: 2.4, facings: 4 }),
    "n-1950-palm-villa": Object.freeze({ name: "Garden villa with palms", width: 2, height: 2, headroomTiles: 2.4, facings: 4 }),
    "n-1950-neighbourhood-mosque": Object.freeze({ name: "Neighbourhood mosque (square minaret)", width: 2, height: 2, headroomTiles: 3.2, facings: 2 }),
    "n-1950-eastern-church": Object.freeze({ name: "Eastern stone church", width: 2, height: 2, headroomTiles: 2.8, facings: 2 }),
    "n-1950-small-synagogue": Object.freeze({ name: "Small neighbourhood synagogue", width: 2, height: 2, headroomTiles: 2.5, facings: 2 }),
    // CV31: 1950s bazaar street (20 modular houses + ruined gap + 4 over-lane + 8 lane props/stalls + 2 hill steps/walls)
    "n-1950-bazaar-house-01": Object.freeze({ name: "Bazaar shop house (1x1, 1F, water jars)", width: 1, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-bazaar-house-02": Object.freeze({ name: "Bazaar studded-door house (1x1, 2F, cantilever)", width: 1, height: 1, headroomTiles: 2.1, facings: 4 }),
    "n-1950-bazaar-house-03": Object.freeze({ name: "Bazaar sabil house (1x1, 2F, dome)", width: 1, height: 1, headroomTiles: 2.3, facings: 4 }),
    "n-1950-bazaar-house-04": Object.freeze({ name: "Bazaar bakery arch (1x1, 1F, pergola)", width: 1, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-bazaar-house-05": Object.freeze({ name: "Bazaar blind-wall house (1x1, 2F, washing)", width: 1, height: 1, headroomTiles: 2.1, facings: 4 }),
    "n-1950-bazaar-house-06": Object.freeze({ name: "Bazaar mashrabiya house (1x1, 3F, wind scoop)", width: 1, height: 1, headroomTiles: 3.0, facings: 4 }),
    "n-1950-bazaar-house-07": Object.freeze({ name: "Bazaar corner buttress house (1x1, 2F, roof room)", width: 1, height: 1, headroomTiles: 2.4, facings: 4 }),
    "n-1950-bazaar-house-08": Object.freeze({ name: "Bazaar dead-end arch house (1x1, 2F)", width: 1, height: 1, headroomTiles: 2.1, facings: 4 }),
    "n-1950-bazaar-house-09": Object.freeze({ name: "Bazaar copper workshop (1x2, 2F, washing)", width: 1, height: 2, headroomTiles: 2.4, facings: 4 }),
    "n-1950-bazaar-house-10": Object.freeze({ name: "Bazaar twin-mashrabiya house (1x2, 3F, cantilever)", width: 1, height: 2, headroomTiles: 3.0, facings: 4 }),
    "n-1950-bazaar-house-11": Object.freeze({ name: "Bazaar arched-door house (1x2, 3F, pigeon loft)", width: 1, height: 2, headroomTiles: 3.2, facings: 4 }),
    "n-1950-bazaar-house-12": Object.freeze({ name: "Bazaar outside-stair house (1x2, 2F, roof stair)", width: 1, height: 2, headroomTiles: 2.5, facings: 4 }),
    "n-1950-bazaar-house-13": Object.freeze({ name: "Bazaar arched-loggia house (1x2, 4F, cantilever)", width: 1, height: 2, headroomTiles: 3.2, facings: 4 }),
    "n-1950-bazaar-house-14": Object.freeze({ name: "Bazaar weaver workshop (1x2, 2F, water jars)", width: 1, height: 2, headroomTiles: 2.2, facings: 4 }),
    "n-1950-bazaar-house-15": Object.freeze({ name: "Bazaar stacked shop house (1x2, 3F, pergola)", width: 1, height: 2, headroomTiles: 3.0, facings: 4 }),
    "n-1950-bazaar-house-16": Object.freeze({ name: "Bazaar tower house (1x2, 4F, wind scoop)", width: 1, height: 2, headroomTiles: 3.6, facings: 4 }),
    "n-1950-bazaar-house-17": Object.freeze({ name: "Bazaar loggia courtyard block (2x2, 2F, dome)", width: 2, height: 2, headroomTiles: 2.8, facings: 4 }),
    "n-1950-bazaar-house-18": Object.freeze({ name: "Bazaar stacked house (2x2, 3F, pigeon loft)", width: 2, height: 2, headroomTiles: 3.5, facings: 4 }),
    "n-1950-bazaar-house-19": Object.freeze({ name: "Bazaar workshop block (2x2, 3F, roof stair)", width: 2, height: 2, headroomTiles: 3.2, facings: 4 }),
    "n-1950-bazaar-house-20": Object.freeze({ name: "Bazaar corner stack (2x2, 4F, roof room)", width: 2, height: 2, headroomTiles: 3.6, facings: 4 }),
    "n-1950-bazaar-ruined-gap": Object.freeze({ name: "Bazaar ruined gap (neighbour inner walls)", width: 1, height: 2, headroomTiles: 2.2, facings: 4 }),
    "n-1950-bazaar-over-arch": Object.freeze({ name: "Bazaar stone arch over lane", width: 1, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-bazaar-over-bridge-room": Object.freeze({ name: "Bazaar bridge room (sabbat) over lane", width: 1, height: 1, headroomTiles: 2.0, facings: 4 }),
    "n-1950-bazaar-over-lattice": Object.freeze({ name: "Bazaar wooden lattice over lane", width: 1, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-bazaar-over-cloths": Object.freeze({ name: "Bazaar shade cloths over lane", width: 1, height: 1, headroomTiles: 1.8, facings: 4 }),
    "n-1950-bazaar-stall-carpet": Object.freeze({ name: "Bazaar carpet stall", width: 1, height: 1, headroomTiles: 1.4, facings: 4 }),
    "n-1950-bazaar-stall-spice": Object.freeze({ name: "Bazaar spice stall", width: 1, height: 1, headroomTiles: 1.4, facings: 4 }),
    "n-1950-bazaar-stall-copper": Object.freeze({ name: "Bazaar copperware stall", width: 1, height: 1, headroomTiles: 1.4, facings: 4 }),
    "n-1950-bazaar-stall-lamp": Object.freeze({ name: "Bazaar brass lamp stall", width: 1, height: 1, headroomTiles: 1.4, facings: 4 }),
    "n-1950-bazaar-stall-cloth": Object.freeze({ name: "Bazaar cloth stall", width: 1, height: 1, headroomTiles: 1.4, facings: 4 }),
    "n-1950-bazaar-stall-fruit": Object.freeze({ name: "Bazaar fruit stall", width: 1, height: 1, headroomTiles: 1.4, facings: 4 }),
    "n-1950-bazaar-lane-sacks-pots": Object.freeze({ name: "Bazaar sacks, water jars, cats and lantern", width: 1, height: 1, headroomTiles: 1.4, facings: 4 }),
    "n-1950-bazaar-lane-cart": Object.freeze({ name: "Bazaar wooden handcart and cat", width: 1, height: 1, headroomTiles: 1.4, facings: 4 }),
    "n-1950-bazaar-hill-steps": Object.freeze({ name: "Bazaar hill lane steps", width: 1, height: 1, headroomTiles: 1.4, facings: 4 }),
    "n-1950-bazaar-hill-wall": Object.freeze({ name: "Bazaar hill lane retaining wall and lantern", width: 1, height: 1, headroomTiles: 1.4, facings: 4 }),
    // CV33: 1950s terrace houses in whole rows (5 families x 8 variants, dry & snow; `n-1950-row-house` IS brick-terrace #1 dry)
    "n-1950-brick-terrace-2": Object.freeze({ name: "Brick terrace house (middle B)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-brick-terrace-3": Object.freeze({ name: "Brick terrace house (neglected)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-brick-terrace-4": Object.freeze({ name: "Brick terrace house (bricked window)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-brick-terrace-5": Object.freeze({ name: "Brick terrace house (repaired roof)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-brick-terrace-6": Object.freeze({ name: "Brick terrace house (end left)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-brick-terrace-7": Object.freeze({ name: "Brick terrace house (end right)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-brick-terrace-8": Object.freeze({ name: "Brick terrace house (corner shop)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-brick-terrace-1-snow": Object.freeze({ name: "Brick terrace house (middle A, snow)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-brick-terrace-2-snow": Object.freeze({ name: "Brick terrace house (middle B, snow)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-brick-terrace-3-snow": Object.freeze({ name: "Brick terrace house (neglected, snow)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-brick-terrace-4-snow": Object.freeze({ name: "Brick terrace house (bricked window, snow)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-brick-terrace-5-snow": Object.freeze({ name: "Brick terrace house (repaired roof, snow)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-brick-terrace-6-snow": Object.freeze({ name: "Brick terrace house (end left, snow)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-brick-terrace-7-snow": Object.freeze({ name: "Brick terrace house (end right, snow)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-brick-terrace-8-snow": Object.freeze({ name: "Brick terrace house (corner shop, snow)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-plaster-terrace-1": Object.freeze({ name: "Plaster town terrace (middle A)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-plaster-terrace-2": Object.freeze({ name: "Plaster town terrace (middle B)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-plaster-terrace-3": Object.freeze({ name: "Plaster town terrace (neglected)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-plaster-terrace-4": Object.freeze({ name: "Plaster town terrace (bricked window)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-plaster-terrace-5": Object.freeze({ name: "Plaster town terrace (repaired roof)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-plaster-terrace-6": Object.freeze({ name: "Plaster town terrace (end left)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-plaster-terrace-7": Object.freeze({ name: "Plaster town terrace (end right)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-plaster-terrace-8": Object.freeze({ name: "Plaster town terrace (corner shop)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-plaster-terrace-1-snow": Object.freeze({ name: "Plaster town terrace (middle A, snow)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-plaster-terrace-2-snow": Object.freeze({ name: "Plaster town terrace (middle B, snow)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-plaster-terrace-3-snow": Object.freeze({ name: "Plaster town terrace (neglected, snow)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-plaster-terrace-4-snow": Object.freeze({ name: "Plaster town terrace (bricked window, snow)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-plaster-terrace-5-snow": Object.freeze({ name: "Plaster town terrace (repaired roof, snow)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-plaster-terrace-6-snow": Object.freeze({ name: "Plaster town terrace (end left, snow)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-plaster-terrace-7-snow": Object.freeze({ name: "Plaster town terrace (end right, snow)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-plaster-terrace-8-snow": Object.freeze({ name: "Plaster town terrace (corner shop, snow)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-canal-terrace-1": Object.freeze({ name: "Canal gabled house (middle A)", width: 1, height: 2, headroomTiles: 2.9, facings: 4 }),
    "n-1950-canal-terrace-2": Object.freeze({ name: "Canal gabled house (middle B)", width: 1, height: 2, headroomTiles: 2.9, facings: 4 }),
    "n-1950-canal-terrace-3": Object.freeze({ name: "Canal gabled house (neglected)", width: 1, height: 2, headroomTiles: 2.9, facings: 4 }),
    "n-1950-canal-terrace-4": Object.freeze({ name: "Canal gabled house (bricked window)", width: 1, height: 2, headroomTiles: 2.9, facings: 4 }),
    "n-1950-canal-terrace-5": Object.freeze({ name: "Canal gabled house (repaired roof)", width: 1, height: 2, headroomTiles: 2.9, facings: 4 }),
    "n-1950-canal-terrace-6": Object.freeze({ name: "Canal gabled house (end left)", width: 1, height: 2, headroomTiles: 2.9, facings: 4 }),
    "n-1950-canal-terrace-7": Object.freeze({ name: "Canal gabled house (end right)", width: 1, height: 2, headroomTiles: 2.9, facings: 4 }),
    "n-1950-canal-terrace-8": Object.freeze({ name: "Canal gabled house (corner shop)", width: 1, height: 2, headroomTiles: 2.9, facings: 4 }),
    "n-1950-canal-terrace-1-snow": Object.freeze({ name: "Canal gabled house (middle A, snow)", width: 1, height: 2, headroomTiles: 2.9, facings: 4 }),
    "n-1950-canal-terrace-2-snow": Object.freeze({ name: "Canal gabled house (middle B, snow)", width: 1, height: 2, headroomTiles: 2.9, facings: 4 }),
    "n-1950-canal-terrace-3-snow": Object.freeze({ name: "Canal gabled house (neglected, snow)", width: 1, height: 2, headroomTiles: 2.9, facings: 4 }),
    "n-1950-canal-terrace-4-snow": Object.freeze({ name: "Canal gabled house (bricked window, snow)", width: 1, height: 2, headroomTiles: 2.9, facings: 4 }),
    "n-1950-canal-terrace-5-snow": Object.freeze({ name: "Canal gabled house (repaired roof, snow)", width: 1, height: 2, headroomTiles: 2.9, facings: 4 }),
    "n-1950-canal-terrace-6-snow": Object.freeze({ name: "Canal gabled house (end left, snow)", width: 1, height: 2, headroomTiles: 2.9, facings: 4 }),
    "n-1950-canal-terrace-7-snow": Object.freeze({ name: "Canal gabled house (end right, snow)", width: 1, height: 2, headroomTiles: 2.9, facings: 4 }),
    "n-1950-canal-terrace-8-snow": Object.freeze({ name: "Canal gabled house (corner shop, snow)", width: 1, height: 2, headroomTiles: 2.9, facings: 4 }),
    "n-1950-balcony-terrace-1": Object.freeze({ name: "Iron-balcony terrace (middle A)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-balcony-terrace-2": Object.freeze({ name: "Iron-balcony terrace (middle B)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-balcony-terrace-3": Object.freeze({ name: "Iron-balcony terrace (neglected)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-balcony-terrace-4": Object.freeze({ name: "Iron-balcony terrace (bricked window)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-balcony-terrace-5": Object.freeze({ name: "Iron-balcony terrace (repaired roof)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-balcony-terrace-6": Object.freeze({ name: "Iron-balcony terrace (end left)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-balcony-terrace-7": Object.freeze({ name: "Iron-balcony terrace (end right)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-balcony-terrace-8": Object.freeze({ name: "Iron-balcony terrace (corner shop)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-balcony-terrace-1-snow": Object.freeze({ name: "Iron-balcony terrace (middle A, snow)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-balcony-terrace-2-snow": Object.freeze({ name: "Iron-balcony terrace (middle B, snow)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-balcony-terrace-3-snow": Object.freeze({ name: "Iron-balcony terrace (neglected, snow)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-balcony-terrace-4-snow": Object.freeze({ name: "Iron-balcony terrace (bricked window, snow)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-balcony-terrace-5-snow": Object.freeze({ name: "Iron-balcony terrace (repaired roof, snow)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-balcony-terrace-6-snow": Object.freeze({ name: "Iron-balcony terrace (end left, snow)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-balcony-terrace-7-snow": Object.freeze({ name: "Iron-balcony terrace (end right, snow)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-balcony-terrace-8-snow": Object.freeze({ name: "Iron-balcony terrace (corner shop, snow)", width: 1, height: 2, headroomTiles: 2.7, facings: 4 }),
    "n-1950-alpine-terrace-1": Object.freeze({ name: "Alpine stone terrace (middle A)", width: 1, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-alpine-terrace-2": Object.freeze({ name: "Alpine stone terrace (middle B)", width: 1, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-alpine-terrace-3": Object.freeze({ name: "Alpine stone terrace (neglected)", width: 1, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-alpine-terrace-4": Object.freeze({ name: "Alpine stone terrace (bricked window)", width: 1, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-alpine-terrace-5": Object.freeze({ name: "Alpine stone terrace (repaired roof)", width: 1, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-alpine-terrace-6": Object.freeze({ name: "Alpine stone terrace (end left)", width: 1, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-alpine-terrace-7": Object.freeze({ name: "Alpine stone terrace (end right)", width: 1, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-alpine-terrace-8": Object.freeze({ name: "Alpine stone terrace (corner shop)", width: 1, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-alpine-terrace-1-snow": Object.freeze({ name: "Alpine stone terrace (middle A, snow)", width: 1, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-alpine-terrace-2-snow": Object.freeze({ name: "Alpine stone terrace (middle B, snow)", width: 1, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-alpine-terrace-3-snow": Object.freeze({ name: "Alpine stone terrace (neglected, snow)", width: 1, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-alpine-terrace-4-snow": Object.freeze({ name: "Alpine stone terrace (bricked window, snow)", width: 1, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-alpine-terrace-5-snow": Object.freeze({ name: "Alpine stone terrace (repaired roof, snow)", width: 1, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-alpine-terrace-6-snow": Object.freeze({ name: "Alpine stone terrace (end left, snow)", width: 1, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-alpine-terrace-7-snow": Object.freeze({ name: "Alpine stone terrace (end right, snow)", width: 1, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-alpine-terrace-8-snow": Object.freeze({ name: "Alpine stone terrace (corner shop, snow)", width: 1, height: 2, headroomTiles: 2.6, facings: 4 }),
    "n-1950-terrace-bombed-gap": Object.freeze({ name: "Bombed terrace gap (wallpaper & fireplaces)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-terrace-bombed-gap-snow": Object.freeze({ name: "Bombed terrace gap (snow)", width: 1, height: 2, headroomTiles: 2.3, facings: 4 }),
    "n-1950-yard-wall": Object.freeze({ name: "Backyard brick wall and gate", width: 1, height: 1, headroomTiles: 1.3, facings: 4 }),
    "n-1950-yard-shed": Object.freeze({ name: "Backyard tool shed", width: 1, height: 1, headroomTiles: 1.4, facings: 4 }),
    "n-1950-yard-washing": Object.freeze({ name: "Backyard washing line", width: 1, height: 1, headroomTiles: 1.4, facings: 4 }),
    "n-1950-yard-coal-bunker": Object.freeze({ name: "Backyard coal bunker and dustbin", width: 1, height: 1, headroomTiles: 1.3, facings: 4 }),
    "n-1950-yard-vegetables": Object.freeze({ name: "Backyard vegetable patch", width: 1, height: 1, headroomTiles: 1.3, facings: 4 }),
    "n-1950-yard-bicycle": Object.freeze({ name: "Backyard bicycle by wall", width: 1, height: 1, headroomTiles: 1.3, facings: 4 }),
    "n-1950-yard-wall-snow": Object.freeze({ name: "Backyard brick wall and gate (snow)", width: 1, height: 1, headroomTiles: 1.3, facings: 4 }),
    "n-1950-yard-shed-snow": Object.freeze({ name: "Backyard tool shed (snow)", width: 1, height: 1, headroomTiles: 1.4, facings: 4 }),
    "n-1950-yard-washing-snow": Object.freeze({ name: "Backyard washing line (snow)", width: 1, height: 1, headroomTiles: 1.4, facings: 4 }),
    "n-1950-yard-coal-bunker-snow": Object.freeze({ name: "Backyard coal bunker and dustbin (snow)", width: 1, height: 1, headroomTiles: 1.3, facings: 4 }),
    "n-1950-yard-vegetables-snow": Object.freeze({ name: "Backyard vegetable patch (snow)", width: 1, height: 1, headroomTiles: 1.3, facings: 4 }),
    "n-1950-yard-bicycle-snow": Object.freeze({ name: "Backyard bicycle by wall (snow)", width: 1, height: 1, headroomTiles: 1.3, facings: 4 }),
    // CV26: 1950s places of the story (Storyboard I: Panels 1.5, 2.4, 3.3, 4.7)
    "n-1950-harvester-loading-bay": Object.freeze({
        name: "Harvester crystal loading bay",
        width: 3,
        height: 2,
        headroomTiles: 2.8,
        facings: 4,
        extraAnims: Object.freeze({ "night-crystal": Object.freeze({ frames: 2, fps: 4, loop: true }) })
    }),
    "n-1950-annex-entrance": Object.freeze({
        name: "Geneva annex villa & bunker entrance",
        width: 2,
        height: 2,
        headroomTiles: 2.6,
        facings: 8
    }),
    "n-1950-switching-hall": Object.freeze({
        name: "Switching Hall & switchgear yard",
        width: 4,
        height: 3,
        headroomTiles: 3.1,
        facings: 4,
        extraAnims: Object.freeze({ "going-dark": Object.freeze({ frames: 4, fps: 2, loop: false }) })
    }),
    // CV35: Pieces for parks, playgrounds, avenues, paddocks, small places & 2050 variants
    ...PARKS_AND_PLOTS_CATALOG_ENTRIES,
    // CV38: 1950s places where a town gathers and makes things (green, desert, snow)
    ...TOWN_GATHERING_CATALOG_ENTRIES,
    // CV39: 1950s services that a town still lacks (European, desert)
    ...TOWN_SERVICES_CATALOG_ENTRIES,
    // CV40: 1950s mine, foundry and railway buildings of a town (green, desert, snow)
    ...TOWN_MINING_CATALOG_ENTRIES,
    // CV41: 1950s civilian waterfront: marina, marine fire/police pier, cruise terminal (green, desert, alpine snow)
    ...WATERFRONT_CATALOG_ENTRIES,
    // CV17: 1950s fishing village, industrial port, ferry port, coastguard station & small shipyard
    ...PORT_VILLAGE_CATALOG_ENTRIES
});

export const CIVILIAN_BUILDING_IDS_1950 = Object.freeze(Object.keys(CIVILIAN_BUILDING_SPECS_1950));

/** Region & U39 flat-roof garrison metadata for CV29 Middle Eastern countryside buildings (consumed by CV09/U39). */
export const MIDDLE_EAST_COUNTRY_META_1950 = Object.freeze({
    "n-1950-mudbrick-house-1": Object.freeze({ region: "egypt", roofGarrison: true }),
    "n-1950-mudbrick-house-2": Object.freeze({ region: "egypt", roofGarrison: true }),
    "n-1950-mudbrick-house-3": Object.freeze({ region: "levant", roofGarrison: true }),
    "n-1950-walled-farm": Object.freeze({ region: "egypt", roofGarrison: true }),
    "n-1950-pigeon-tower": Object.freeze({ region: "egypt", roofGarrison: false }),
    "n-1950-ox-waterwheel": Object.freeze({ region: "egypt", roofGarrison: false }),
    "n-1950-shaduf-well": Object.freeze({ region: "egypt", roofGarrison: false }),
    "n-1950-village-oven": Object.freeze({ region: "levant", roofGarrison: false }),
    "n-1950-palm-hut": Object.freeze({ region: "gulf", roofGarrison: false }),
    "n-1950-threshing-floor": Object.freeze({ region: "levant", roofGarrison: false }),
    "n-1950-caravan-inn": Object.freeze({ region: "levant", roofGarrison: true }),
    "n-1950-domed-tomb": Object.freeze({ region: "egypt", roofGarrison: false }),
    "n-1950-police-fort": Object.freeze({ region: "desert", roofGarrison: true }),
    "n-1950-roadside-tea-stall": Object.freeze({ region: "levant", roofGarrison: false }),
    "n-1950-petrol-drum-stand": Object.freeze({ region: "desert", roofGarrison: false }),
    "n-1950-goat-tent-open": Object.freeze({ region: "desert", roofGarrison: false }),
    "n-1950-goat-tent-closed": Object.freeze({ region: "desert", roofGarrison: false })
});

/** Mapping of capturable neutral tech/economy buildings (M13) to CV08 realistic sprites (GT06 files retained). */
export const CAPTURABLE_CIVILIAN_SPRITES_1950 = Object.freeze({
    hospital: "n-1950-town-hospital",
    "university-lab": "n-1950-university-lab",
    "oil-derrick": "n-1950-oil-derrick",
    "grain-silo": "n-1950-grain-silo",
    "trade-depot": "n-1950-trade-depot"
});

export const BUILDING_SPECS = Object.freeze({
    hq: Object.freeze({ name: "Headquarters", width: 5, height: 5, headroomTiles: 3.0 }),
    power: Object.freeze({ name: "Power plant", width: 2, height: 2, headroomTiles: 2.0 }),
    "power-adv": Object.freeze({ name: "Advanced power plant", width: 2, height: 3, headroomTiles: 2.4 }),
    refinery: Object.freeze({ name: "Refinery", width: 4, height: 4, headroomTiles: 2.8 }),
    barracks: Object.freeze({ name: "Barracks", width: 2, height: 2, headroomTiles: 1.6 }),
    factory: Object.freeze({ name: "Vehicle factory", width: 5, height: 5, headroomTiles: 3.0 }),
    radar: Object.freeze({ name: "Radar centre", width: 2, height: 2, headroomTiles: 2.2 }),
    repair: Object.freeze({ name: "Repair bay", width: 5, height: 5, headroomTiles: 2.4 }),
    tech: Object.freeze({ name: "Tech centre", width: 2, height: 2, headroomTiles: 2.0 }),
    turret: Object.freeze({ name: "Ground defence turret", width: 1, height: 1, headroomTiles: 1.2 }),
    "aa-site": Object.freeze({ name: "Anti-air defence", width: 1, height: 1, headroomTiles: 1.3 }),
    wall: Object.freeze({ name: "Wall segment", width: 1, height: 1, headroomTiles: 1.0 }),
    airfield: Object.freeze({ name: "Airfield", width: 3, height: 2, headroomTiles: 2.0 }),
    superweapon: Object.freeze({ name: "Superweapon", width: 3, height: 3, headroomTiles: 3.0 }),
    farm: Object.freeze({ name: "Farmstead", width: 3, height: 3, headroomTiles: 2.0 }),
    silo: Object.freeze({ name: "Cherenkovite silo", width: 2, height: 2, headroomTiles: 1.8 }),
    "concrete-wall": Object.freeze({ name: "Concrete wall", width: 1, height: 1, headroomTiles: 1.0 }),
    obelisk: Object.freeze({ name: "Obelisk of Light", width: 2, height: 2, headroomTiles: 3.0 }),
    "spore-tower": Object.freeze({ name: "Spore & Resonance Tower", width: 2, height: 2, headroomTiles: 3.0 }),
    petrochem: Object.freeze({ name: "Petrochemical plant", width: 3, height: 3, headroomTiles: 2.6 }),
    "naval-yard": Object.freeze({ name: "Naval yard", width: 6, height: 4, headroomTiles: 2.2, facings: 4 }),
    pier: Object.freeze({ name: "Pier", width: 2, height: 6, headroomTiles: 1.6, facings: 4 }),
    "rail-station": Object.freeze({ name: "Freight siding", width: 3, height: 2, headroomTiles: 1.8 }),
    pylon: Object.freeze({ name: "High-voltage pylon", width: 1, height: 1, headroomTiles: 1.8 }),
    substation: Object.freeze({ name: "Power substation", width: 2, height: 2, headroomTiles: 1.8 }),
    // B20 modular expansion parts (airfields/runways, train stations, naval-yard/pier ports)
    "runway-piece": Object.freeze({ name: "Runway piece", width: 3, height: 3, headroomTiles: 1.0 }),
    "airfield-hangar": Object.freeze({ name: "Aircraft hangar", width: 4, height: 3, headroomTiles: 2.0 }),
    "open-stand": Object.freeze({ name: "Open aircraft stand", width: 2, height: 2, headroomTiles: 1.2 }),
    "bomb-store": Object.freeze({ name: "Fuel & bomb store", width: 2, height: 2, headroomTiles: 1.4 }),
    "control-tower": Object.freeze({ name: "Control tower", width: 1, height: 1, headroomTiles: 2.6 }),
    helipad: Object.freeze({ name: "Helipad", width: 2, height: 2, headroomTiles: 1.4 }),
    "platform-piece": Object.freeze({ name: "Platform extension", width: 3, height: 2, headroomTiles: 1.8 }),
    "rail-siding": Object.freeze({ name: "Passing siding", width: 3, height: 1, headroomTiles: 1.4 }),
    "rail-ramp": Object.freeze({ name: "Loading ramp", width: 2, height: 2, headroomTiles: 1.8 }),
    "slipway-piece": Object.freeze({ name: "Slipway extension", width: 2, height: 2, headroomTiles: 1.2, facings: 4 }),
    "dry-dock": Object.freeze({ name: "Dry dock", width: 3, height: 3, headroomTiles: 1.8, facings: 4 }),
    "harbour-crane": Object.freeze({ name: "Harbour crane", width: 2, height: 2, headroomTiles: 2.8 }),
    "torpedo-store": Object.freeze({ name: "Torpedo & shell store", width: 2, height: 2, headroomTiles: 1.4 }),
    "pier-berth": Object.freeze({ name: "Pier berth extension", width: 2, height: 3, headroomTiles: 1.4, facings: 4 })
});

export const BUILDING_ROLES = Object.freeze(Object.keys(BUILDING_SPECS));

/** Buildings of the 1950s base game by sprite id, such as `a-1950-command-post` (docs/gameplay/buildings-1950.md). */
export const BUILDING_SPECS_1950 = Object.freeze(Object.fromEntries(Object.entries(ROSTER_1950).flatMap(([prefix, { buildings }]) =>
    Object.entries(buildings).map(([id, spec]) => [`${prefix}-1950-${id}`, Object.freeze(spec)]))));

/** A wall's pictures stand still, and there are 47 rows of them, so each look has one. */
export const JOINED_WALL_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 1, fps: 1, loop: true }),
    damaged: Object.freeze({ frames: 1, fps: 1, loop: true }),
    critical: Object.freeze({ frames: 1, fps: 1, loop: true }),
    destroyed: Object.freeze({ frames: 1, fps: 1, loop: true }),
    build: Object.freeze({ frames: 4, fps: 5, loop: false })
});

/** `opening` runs from shut to fully open; played backwards it shuts. `idle` is shut. */
export const GATE_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 1, fps: 1, loop: true }),
    opening: Object.freeze({ frames: 8, fps: 12, loop: false }),
    damaged: Object.freeze({ frames: 1, fps: 1, loop: true }),
    critical: Object.freeze({ frames: 1, fps: 1, loop: true }),
    destroyed: Object.freeze({ frames: 1, fps: 1, loop: true }),
    build: Object.freeze({ frames: 4, fps: 5, loop: false })
});

/** Row 0 is a gate in a wall that runs east to west, row 1 in one that runs north to south. */
export const GATE_ROWS = Object.freeze(["E-W", "N-S"]);

const joinedWall = (spriteId, name, headroomTiles) => [joinedSpriteId(spriteId), Object.freeze({
    name, width: 1, height: 1, headroomTiles, facings: WALL_SHAPES.length, wallShapes: true, anims: JOINED_WALL_ANIMS,
    frameTiles: 2 // links may reach over the edge of the tile, most of all diagonal ones
})];
const gate = (spriteId, name, headroomTiles, width = 3) => [spriteId, Object.freeze({
    name, width, height: 1, headroomTiles, facings: GATE_ROWS.length, anims: GATE_ANIMS
})];

/** Fences of towns, parks and paddocks, with the width of their gate in tiles. They join by the same rules (GV163). */
const TOWN_FENCES = [
    ["cemetery", "Cemetery wall", 0.6, 1],
    ["brick", "Brick yard wall", 0.8, 1],
    ["railings", "Park railings", 0.8, 1],
    ["estate", "Factory estate fence", 0.8, 3],
    ["fair", "Fairground fence with lamps", 0.8, 1],
    ["post-rail", "Post and rail", 0.6, 1],
    ["farm-wire", "Farm wire", 0.6, 1],
    ["hedge", "Clipped hedge", 0.6, 1],
    ["drystone", "Dry stone wall", 0.5, 1]
];

/** Walls that join up, one row for each of `WALL_SHAPES`, and the gates in them (GV111, RA08, docs/gameplay/walls-and-gates.md). */
export const WALL_SPECS_1950 = Object.freeze(Object.fromEntries([
    joinedWall("a-1950-blast-wall", "Concrete Blast Wall, joined", 0.8),
    joinedWall("a-1950-wire-fence", "Barbed Wire, joined", 0.6),
    joinedWall("a-1950-dragons-teeth", "Dragon's Teeth, joined", 0.6),
    joinedWall("b-1950-rubble-barricade", "Rubble Barricade, joined", 0.8),
    joinedWall("c-1950-perimeter-fence", "Reinforced Perimeter, joined", 0.8),
    gate("a-1950-blast-gate", "Blast Gate", 1.4),
    gate("a-1950-wire-gate", "Wire Gate", 1.0),
    gate("b-1950-barricade-gate", "Barricade Gate", 1.2),
    gate("c-1950-perimeter-gate", "Perimeter Gate", 1.4),
    ...TOWN_FENCES.flatMap(([id, name, headroomTiles, gateWidth]) => [
        joinedWall(`n-1950-fence-${id}`, `${name}, joined`, headroomTiles),
        gate(`n-1950-fence-${id}-gate`, `Gate: ${name}`, headroomTiles + 0.4, gateWidth)
    ])
]));

/** Spec of a 2050 building role (`hq`), a 1950s faction building (`a-1950-command-post`), or a 1950s civilian building (`n-1950-desert-house-1`). */
export const buildingSpec = (role) => BUILDING_SPECS[role] ?? BUILDING_SPECS_1950[role] ?? WALL_SPECS_1950[role] ?? CIVILIAN_BUILDING_SPECS_1950[role];

const ROUND_OR_OPEN_CIVILIAN_RE = /(?:^|-)((?:desert-)?well|shaduf-well|cistern|water-tower|pigeon-tower|windmill|lighthouse|domed-tomb|roadside-shrine|park|sports-ground|swimming-pool|threshing-floor|utility-poles|cemetery-wall|culvert|camp-water-tank|ox-waterwheel|village-oven|petrol-drum-stand|scrapyard|landfill|recycling-yard|builders-yard|coal-merchant|camp-site|bicycle-shed)(?:$|-snow$)/;
const LANDMARK_CIVILIAN_RE = /(?:^|-)(town-hall|city-hall|opera|cathedral|grand-mosque|university|university-lab|stadium|zoo|airport|main-station|train-station|cinema|theatre|hotel|town-hospital|hospital)(?:$|-snow$)/;
const LINEAR_4_FACING_CIVILIAN_IDS = new Set([
    "n-1950-stone-bridge",
    "n-1950-wooden-jetty",
    "n-1950-estate-gate",
    "n-1950-estate-weighbridge",
    "n-1950-checkpoint-booth",
    "n-1950-estate-siding"
]);

/**
 * CV34 facing assignment rule for 1950s neutral civilian buildings:
 *  - 1 facing  ([0]):             round/open/symmetric structures (wells, towers, parks, yards)
 *  - 2 facings ([0, 2]):          unique city landmarks (halls, cathedral, hospital, station, cinema)
 *  - 4 facings ([0, 2, 4, 6]):    large (3x3+) or wide linear directional structures
 *  - 8 facings ([0..7]):          walled homes, shops, workshops, small public buildings (<=2x2)
 */
export function civilianFacingsFor(id, spec) {
    if (Array.isArray(spec?.facingIds) && spec.facingIds.length > 0) return [...spec.facingIds];
    if (Number.isInteger(spec?.facings)) {
        if (spec.facings === 1) return [0];
        if (spec.facings === 2) return [0, 2];
        if (spec.facings === 4) return [0, 2, 4, 6];
        if (spec.facings === 8) return [0, 1, 2, 3, 4, 5, 6, 7];
    }
    if (ROUND_OR_OPEN_CIVILIAN_RE.test(id)) return [0];
    if (LANDMARK_CIVILIAN_RE.test(id)) return [0, 2];
    if (LINEAR_4_FACING_CIVILIAN_IDS.has(id) || Math.max(spec.width, spec.height) >= 3) return [0, 2, 4, 6];
    return [0, 1, 2, 3, 4, 5, 6, 7];
}

/** Build the DS14 sprite.json object for a building role, 1950s faction building or 1950s civilian building. */
export function spriteJsonForBuilding(role, { headroomTiles } = {}) {
    const spec = buildingSpec(role);
    if (!spec) throw new Error(`Unknown building role: ${role}`);
    const isCivilian = role in CIVILIAN_BUILDING_SPECS_1950;
    if (isCivilian) {
        const facingIds = civilianFacingsFor(role, spec);
        const facings = facingIds.length;
        const hasDiagonal = facingIds.some((f) => f % 2 === 1);
        const frameSpan = hasDiagonal
            ? Math.ceil((spec.width + spec.height) * Math.SQRT1_2)
            : facings > 1
                ? Math.max(spec.width, spec.height)
                : null;
        const frameW = frameSpan ?? spec.width;
        const frameH = frameSpan ?? spec.height;
        const frame = buildingFrame(frameW, frameH, headroomTiles ?? spec.headroomTiles);
        const animEntries = Object.entries(CIVILIAN_BUILDING_ANIMS).map(([name, cfg]) => [name, { ...cfg }]);
        if (spec.extraAnims) {
            for (const [name, cfg] of Object.entries(spec.extraAnims)) {
                animEntries.push([name, { ...cfg }]);
            }
        }
        const doors = facingIds.map((f) => {
            const a = (f * Math.PI) / 4;
            return {
                facing: f,
                dx: Number(((spec.height / 2) * Math.sin(a)).toFixed(3)) || 0,
                dz: Number(((spec.height / 2) * Math.cos(a)).toFixed(3)) || 0
            };
        });
        return {
            size: frame.size,
            anchor: frame.anchor,
            facings,
            facingIds,
            doors,
            team: Boolean(spec.team),
            nightMask: true,
            animations: Object.fromEntries(animEntries)
        };
    }
    const facings = spec.facings ?? 1;
    const frameW = spec.frameTiles ?? (facings > 1 ? Math.max(spec.width, spec.height) : spec.width);
    const frameH = spec.frameTiles ?? (facings > 1 ? Math.max(spec.width, spec.height) : spec.height);
    const frame = buildingFrame(frameW, frameH, headroomTiles ?? spec.headroomTiles);
    return {
        size: frame.size,
        anchor: frame.anchor,
        facings,
        team: true,
        animations: Object.fromEntries(
            Object.entries(spec.anims ?? BUILDING_ANIMS).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
}

export function getBuildingSheetLayout(spriteJson) {
    return getSheetLayout(spriteJson);
}

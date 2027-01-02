/**
 * Mirrors public/assets/data/civilian-buildings.json as pure JS so Node v20
 * headless workers, Jest, Node v25 ESM, and Vite all import it cleanly without
 * JSON import attributes. Verified identical in townLayout.test.js.
 *
 * Generated deterministically by scripts/data/build-civilian-buildings.mjs.
 */
export const INITIAL_SKIRMISH_CIVILIAN_IDS = Object.freeze([
  "n-1950-desert-house-1",
  "n-1950-desert-house-2",
  "n-1950-desert-house-3",
  "n-1950-town-hall",
  "n-1950-one-room-school",
  "n-1950-street-tap",
  "n-1950-mosque",
  "n-1950-school",
  "n-1950-chalet",
  "n-1950-chalet-snow",
  "n-1950-inn",
  "n-1950-inn-snow",
  "n-1950-village-hall",
  "n-1950-village-hall-snow",
  "n-1950-village-church",
  "n-1950-village-church-snow",
  "n-1950-village-shop",
  "n-1950-village-shop-snow",
  "n-1950-village-grocer",
  "n-1950-village-butcher",
  "n-1950-village-barn",
  "n-1950-windmill",
  "n-1950-cemetery-wall",
  "n-1950-alpine-terrace-1",
  "n-1950-alpine-terrace-1-snow",
  "n-1950-alpine-terrace-2",
  "n-1950-alpine-terrace-2-snow",
  "n-1950-doctors-house",
  "n-1950-doctors-house-green",
  "n-1950-bakery",
  "n-1950-bakery-green",
  "n-1950-repair-yard",
  "n-1950-repair-yard-green",
  "n-1950-guest-house",
  "n-1950-guest-house-green",
  "n-1950-lookout-tower",
  "n-1950-lookout-tower-green",
  "n-1950-guides-hut",
  "n-1950-guides-hut-green",
  "n-1950-quay",
  "n-1950-boat-shed",
  "n-1950-lighthouse"
]);

export const CIVILIAN_BUILDING_CATALOG = Object.freeze({
  "n-1950-desert-house-1": {
    "id": "n-1950-desert-house-1",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 240,
    "garrisonCapacity": 6,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-desert-house-2": {
    "id": "n-1950-desert-house-2",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 280,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-desert-house-3": {
    "id": "n-1950-desert-house-3",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 260,
    "garrisonCapacity": 6,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-terrace-house": {
    "id": "n-1950-terrace-house",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 263,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-courtyard-house": {
    "id": "n-1950-courtyard-house",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 249,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-coffee-house": {
    "id": "n-1950-coffee-house",
    "role": "coffee-house",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 122,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-store-shed": {
    "id": "n-1950-store-shed",
    "role": "store-shed",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 115,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-mosque": {
    "id": "n-1950-mosque",
    "role": "faith",
    "climate": "desert",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 480,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-coptic-church": {
    "id": "n-1950-coptic-church",
    "role": "faith",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 270,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-market": {
    "id": "n-1950-market",
    "role": "market",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      3,
      2
    ],
    "health": 352,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-town-hall": {
    "id": "n-1950-town-hall",
    "role": "town-hall",
    "climate": "desert",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 420,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-school": {
    "id": "n-1950-school",
    "role": "school",
    "climate": "desert",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 360,
    "garrisonCapacity": 6,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-street-tap": {
    "id": "n-1950-street-tap",
    "role": "water-supply",
    "climate": "shared",
    "category": "publicAndFaith",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-lookout-tower": {
    "id": "n-1950-lookout-tower",
    "role": "lookout",
    "climate": "desert",
    "category": "publicAndFaith",
    "sizeTiles": [
      1,
      1
    ],
    "health": 210,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-doctors-house": {
    "id": "n-1950-doctors-house",
    "role": "clinic",
    "climate": "desert",
    "category": "publicAndFaith",
    "sizeTiles": [
      1,
      1
    ],
    "health": 260,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-guest-house": {
    "id": "n-1950-guest-house",
    "role": "inn",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 280,
    "garrisonCapacity": 6,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-guides-hut": {
    "id": "n-1950-guides-hut",
    "role": "guide",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 190,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-repair-yard": {
    "id": "n-1950-repair-yard",
    "role": "workshop",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 320,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bakery": {
    "id": "n-1950-bakery",
    "role": "shop",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 220,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-lookout-tower-green": {
    "id": "n-1950-lookout-tower-green",
    "role": "lookout",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      1,
      1
    ],
    "health": 210,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-doctors-house-green": {
    "id": "n-1950-doctors-house-green",
    "role": "clinic",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      1,
      1
    ],
    "health": 260,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-guest-house-green": {
    "id": "n-1950-guest-house-green",
    "role": "inn",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 280,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-guides-hut-green": {
    "id": "n-1950-guides-hut-green",
    "role": "guide",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 190,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-repair-yard-green": {
    "id": "n-1950-repair-yard-green",
    "role": "workshop",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 320,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bakery-green": {
    "id": "n-1950-bakery-green",
    "role": "shop",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 220,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-farmhouse": {
    "id": "n-1950-farmhouse",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 263,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-chalet": {
    "id": "n-1950-chalet",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 240,
    "garrisonCapacity": 5,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-village-shop": {
    "id": "n-1950-village-shop",
    "role": "shop",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 200,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-inn": {
    "id": "n-1950-inn",
    "role": "inn",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 300,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-village-hall": {
    "id": "n-1950-village-hall",
    "role": "town-hall",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 400,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-village-church": {
    "id": "n-1950-village-church",
    "role": "faith",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 440,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-covered-well": {
    "id": "n-1950-covered-well",
    "role": "water-supply",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 122,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-town-power-plant": {
    "id": "n-1950-town-power-plant",
    "role": "town-power-plant",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 384,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-farmhouse-snow": {
    "id": "n-1950-farmhouse-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 263,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-chalet-snow": {
    "id": "n-1950-chalet-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 240,
    "garrisonCapacity": 5,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-village-shop-snow": {
    "id": "n-1950-village-shop-snow",
    "role": "shop",
    "climate": "winter",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 200,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-inn-snow": {
    "id": "n-1950-inn-snow",
    "role": "inn",
    "climate": "winter",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 300,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-village-hall-snow": {
    "id": "n-1950-village-hall-snow",
    "role": "town-hall",
    "climate": "winter",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 400,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-village-church-snow": {
    "id": "n-1950-village-church-snow",
    "role": "faith",
    "climate": "winter",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 440,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-covered-well-snow": {
    "id": "n-1950-covered-well-snow",
    "role": "covered-well",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 122,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-town-power-plant-snow": {
    "id": "n-1950-town-power-plant-snow",
    "role": "town-power-plant",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 384,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-office-building": {
    "id": "n-1950-office-building",
    "role": "office-building",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 552,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-office-building-2": {
    "id": "n-1950-office-building-2",
    "role": "office-building",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 552,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-bank": {
    "id": "n-1950-bank",
    "role": "bank",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 267,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-post-office": {
    "id": "n-1950-post-office",
    "role": "post-office",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 263,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-police-station": {
    "id": "n-1950-police-station",
    "role": "police-station",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 263,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-fire-station": {
    "id": "n-1950-fire-station",
    "role": "fire-station",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      2
    ],
    "health": 408,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-courthouse": {
    "id": "n-1950-courthouse",
    "role": "courthouse",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      2
    ],
    "health": 388,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-library": {
    "id": "n-1950-library",
    "role": "library",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 263,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-museum": {
    "id": "n-1950-museum",
    "role": "museum",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      2
    ],
    "health": 384,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-secondary-school": {
    "id": "n-1950-secondary-school",
    "role": "secondary-school",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      2
    ],
    "health": 376,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-quay": {
    "id": "n-1950-quay",
    "role": "harbour",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 360,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-boat-shed": {
    "id": "n-1950-boat-shed",
    "role": "harbour",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 240,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-net-loft": {
    "id": "n-1950-net-loft",
    "role": "net-loft",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 127,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-customs-house": {
    "id": "n-1950-customs-house",
    "role": "customs-house",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 263,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-warehouse": {
    "id": "n-1950-warehouse",
    "role": "warehouse",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 368,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-lighthouse": {
    "id": "n-1950-lighthouse",
    "role": "harbour",
    "climate": "shared",
    "category": "publicAndFaith",
    "sizeTiles": [
      1,
      1
    ],
    "health": 300,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-fishing-boats": {
    "id": "n-1950-fishing-boats",
    "role": "fishing-boats",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 191,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-laundromat": {
    "id": "n-1950-laundromat",
    "role": "laundromat",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      2
    ],
    "health": 222,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-pet-shop": {
    "id": "n-1950-pet-shop",
    "role": "pet-shop",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      2
    ],
    "health": 222,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-grocer": {
    "id": "n-1950-grocer",
    "role": "grocer",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      2
    ],
    "health": 222,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-butcher": {
    "id": "n-1950-butcher",
    "role": "butcher",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      2
    ],
    "health": 222,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-baker": {
    "id": "n-1950-baker",
    "role": "baker",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      2
    ],
    "health": 222,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-barber": {
    "id": "n-1950-barber",
    "role": "barber",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      2
    ],
    "health": 222,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-chemist": {
    "id": "n-1950-chemist",
    "role": "chemist",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      2
    ],
    "health": 222,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-clothes-shop": {
    "id": "n-1950-clothes-shop",
    "role": "clothes-shop",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      2
    ],
    "health": 222,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-toy-shop": {
    "id": "n-1950-toy-shop",
    "role": "toy-shop",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      2
    ],
    "health": 222,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-restaurant": {
    "id": "n-1950-restaurant",
    "role": "restaurant",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      2
    ],
    "health": 222,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-news-kiosk": {
    "id": "n-1950-news-kiosk",
    "role": "news-kiosk",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 120,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-flower-stall": {
    "id": "n-1950-flower-stall",
    "role": "flower-stall",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 120,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-department-store": {
    "id": "n-1950-department-store",
    "role": "department-store",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      3,
      3
    ],
    "health": 517,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-row-house": {
    "id": "n-1950-row-house",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-flats": {
    "id": "n-1950-flats",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 296,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-suburban-house": {
    "id": "n-1950-suburban-house",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-car-yard": {
    "id": "n-1950-car-yard",
    "role": "car-yard",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      3,
      2
    ],
    "health": 348,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-petrol-station": {
    "id": "n-1950-petrol-station",
    "role": "petrol-station",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 267,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "fuel"
  },
  "n-1950-garage": {
    "id": "n-1950-garage",
    "role": "garage",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 252,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bus-station": {
    "id": "n-1950-bus-station",
    "role": "bus-station",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 364,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-taxi-rank": {
    "id": "n-1950-taxi-rank",
    "role": "taxi-rank",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 191,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-railway-station": {
    "id": "n-1950-railway-station",
    "role": "railway-station",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      4,
      2
    ],
    "health": 490,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-civil-airfield": {
    "id": "n-1950-civil-airfield",
    "role": "civil-airfield",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      4,
      3
    ],
    "health": 712,
    "garrisonCapacity": 10,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-gravel-runway": {
    "id": "n-1950-gravel-runway",
    "role": "gravel-runway",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      4,
      3
    ],
    "health": 656,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-parked-car": {
    "id": "n-1950-parked-car",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-parked-bus": {
    "id": "n-1950-parked-bus",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-parked-lorry": {
    "id": "n-1950-parked-lorry",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-waste-works": {
    "id": "n-1950-waste-works",
    "role": "waste-works",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      5,
      5
    ],
    "health": 800,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-scrapyard": {
    "id": "n-1950-scrapyard",
    "role": "scrapyard",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 482,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-factory-hall": {
    "id": "n-1950-factory-hall",
    "role": "factory-hall",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      4,
      3
    ],
    "health": 700,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-dairy": {
    "id": "n-1950-dairy",
    "role": "dairy",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 252,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-sawmill": {
    "id": "n-1950-sawmill",
    "role": "sawmill",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 356,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-building-site": {
    "id": "n-1950-building-site",
    "role": "building-site",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 508,
    "garrisonCapacity": 9,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-waterworks": {
    "id": "n-1950-waterworks",
    "role": "waterworks",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 352,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-zoo": {
    "id": "n-1950-zoo",
    "role": "zoo",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      6,
      5
    ],
    "health": 800,
    "garrisonCapacity": 10,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-cinema": {
    "id": "n-1950-cinema",
    "role": "cinema",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 263,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-theatre": {
    "id": "n-1950-theatre",
    "role": "theatre",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      3,
      2
    ],
    "health": 376,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-hotel": {
    "id": "n-1950-hotel",
    "role": "hotel",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      3,
      3
    ],
    "health": 534,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-sports-ground": {
    "id": "n-1950-sports-ground",
    "role": "sports-ground",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      5,
      3
    ],
    "health": 762,
    "garrisonCapacity": 10,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-swimming-pool": {
    "id": "n-1950-swimming-pool",
    "role": "swimming-pool",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      3,
      2
    ],
    "health": 352,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-park": {
    "id": "n-1950-park",
    "role": "park",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      3,
      3
    ],
    "health": 473,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-camp-site": {
    "id": "n-1950-camp-site",
    "role": "camp-site",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 242,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-family-tent-1": {
    "id": "n-1950-family-tent-1",
    "role": "tent",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 100,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-family-tent-2": {
    "id": "n-1950-family-tent-2",
    "role": "tent",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 100,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-family-tent-3": {
    "id": "n-1950-family-tent-3",
    "role": "tent",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 100,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-camp-kitchen": {
    "id": "n-1950-camp-kitchen",
    "role": "camp-kitchen",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 245,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-school-tent": {
    "id": "n-1950-school-tent",
    "role": "school-tent",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 245,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-camp-water-tank": {
    "id": "n-1950-camp-water-tank",
    "role": "camp-water-tank",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 134,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-newspaper-office": {
    "id": "n-1950-newspaper-office",
    "role": "newspaper-office",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 380,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-city-cafe": {
    "id": "n-1950-city-cafe",
    "role": "city-cafe",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 127,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-city-block": {
    "id": "n-1950-city-block",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 303,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-tram-stop": {
    "id": "n-1950-tram-stop",
    "role": "tram-stop",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 197,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-town-hospital": {
    "id": "n-1950-town-hospital",
    "role": "hospital",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 278,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-university-lab": {
    "id": "n-1950-university-lab",
    "role": "university-lab",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 274,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-oil-derrick": {
    "id": "n-1950-oil-derrick",
    "role": "oil-derrick",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 160,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "fuel"
  },
  "n-1950-grain-silo": {
    "id": "n-1950-grain-silo",
    "role": "grain-silo",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 146,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-trade-depot": {
    "id": "n-1950-trade-depot",
    "role": "trade-depot",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 263,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-smithy": {
    "id": "n-1950-smithy",
    "role": "smithy",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 202,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-village-grocer": {
    "id": "n-1950-village-grocer",
    "role": "shop",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 200,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-village-butcher": {
    "id": "n-1950-village-butcher",
    "role": "shop",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 200,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-tea-house": {
    "id": "n-1950-tea-house",
    "role": "tea-house",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 124,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-fuel-kiosk": {
    "id": "n-1950-fuel-kiosk",
    "role": "fuel-kiosk",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 124,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "fuel"
  },
  "n-1950-cold-store": {
    "id": "n-1950-cold-store",
    "role": "cold-store",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 205,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-village-barn": {
    "id": "n-1950-village-barn",
    "role": "barn",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 240,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-windmill": {
    "id": "n-1950-windmill",
    "role": "windmill",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 220,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-pump-house": {
    "id": "n-1950-pump-house",
    "role": "pump-house",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 127,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-wooden-jetty": {
    "id": "n-1950-wooden-jetty",
    "role": "wooden-jetty",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 186,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-duplex": {
    "id": "n-1950-duplex",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      1
    ],
    "health": 208,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-one-room-school": {
    "id": "n-1950-one-room-school",
    "role": "one-room-school",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      1
    ],
    "health": 205,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-tiny-post-office": {
    "id": "n-1950-tiny-post-office",
    "role": "tiny-post-office",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 127,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-roadside-shrine": {
    "id": "n-1950-roadside-shrine",
    "role": "faith",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      1,
      1
    ],
    "health": 124,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-chapel": {
    "id": "n-1950-chapel",
    "role": "faith",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      1
    ],
    "health": 219,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-cistern": {
    "id": "n-1950-cistern",
    "role": "cistern",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 117,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-cemetery-wall": {
    "id": "n-1950-cemetery-wall",
    "role": "cemetery",
    "climate": "shared",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 160,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-utility-poles": {
    "id": "n-1950-utility-poles",
    "role": "utility-poles",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 144,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-stone-bridge": {
    "id": "n-1950-stone-bridge",
    "role": "stone-bridge",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 188,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-culvert": {
    "id": "n-1950-culvert",
    "role": "culvert",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 112,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-checkpoint-booth": {
    "id": "n-1950-checkpoint-booth",
    "role": "checkpoint-booth",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      1
    ],
    "health": 205,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-mudbrick-house-1": {
    "id": "n-1950-mudbrick-house-1",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 122,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-mudbrick-house-2": {
    "id": "n-1950-mudbrick-house-2",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 124,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-mudbrick-house-3": {
    "id": "n-1950-mudbrick-house-3",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 122,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-walled-farm": {
    "id": "n-1950-walled-farm",
    "role": "walled-farm",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 249,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-pigeon-tower": {
    "id": "n-1950-pigeon-tower",
    "role": "pigeon-tower",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 153,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-ox-waterwheel": {
    "id": "n-1950-ox-waterwheel",
    "role": "ox-waterwheel",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 242,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-shaduf-well": {
    "id": "n-1950-shaduf-well",
    "role": "shaduf-well",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 134,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-village-oven": {
    "id": "n-1950-village-oven",
    "role": "village-oven",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 122,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-palm-hut": {
    "id": "n-1950-palm-hut",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 120,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-threshing-floor": {
    "id": "n-1950-threshing-floor",
    "role": "threshing-floor",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 227,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-caravan-inn": {
    "id": "n-1950-caravan-inn",
    "role": "caravan-inn",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      3,
      3
    ],
    "health": 482,
    "garrisonCapacity": 9,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-domed-tomb": {
    "id": "n-1950-domed-tomb",
    "role": "faith",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      1,
      1
    ],
    "health": 134,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-police-fort": {
    "id": "n-1950-police-fort",
    "role": "police-fort",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 285,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-roadside-tea-stall": {
    "id": "n-1950-roadside-tea-stall",
    "role": "roadside-tea-stall",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 122,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-petrol-drum-stand": {
    "id": "n-1950-petrol-drum-stand",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "fuel"
  },
  "n-1950-goat-tent-open": {
    "id": "n-1950-goat-tent-open",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      1
    ],
    "health": 194,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-goat-tent-closed": {
    "id": "n-1950-goat-tent-closed",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 238,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-estate-workshop-row": {
    "id": "n-1950-estate-workshop-row",
    "role": "industrial-estate",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      4,
      2
    ],
    "health": 468,
    "garrisonCapacity": 8,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-brick-works-unit": {
    "id": "n-1950-brick-works-unit",
    "role": "industrial-estate",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 260,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-nissen-shed": {
    "id": "n-1950-nissen-shed",
    "role": "nissen-shed",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 249,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-loading-storehouse": {
    "id": "n-1950-loading-storehouse",
    "role": "loading-storehouse",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 364,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-estate-cold-store": {
    "id": "n-1950-estate-cold-store",
    "role": "industrial-estate",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bottling-plant": {
    "id": "n-1950-bottling-plant",
    "role": "bottling-plant",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 368,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-builders-yard": {
    "id": "n-1950-builders-yard",
    "role": "builders-yard",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 245,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-coal-merchant": {
    "id": "n-1950-coal-merchant",
    "role": "coal-merchant",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 245,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-lorry-garage": {
    "id": "n-1950-lorry-garage",
    "role": "lorry-garage",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 360,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-estate-gate": {
    "id": "n-1950-estate-gate",
    "role": "industrial-estate",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 202,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-estate-weighbridge": {
    "id": "n-1950-estate-weighbridge",
    "role": "industrial-estate",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 197,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-estate-boiler-house": {
    "id": "n-1950-estate-boiler-house",
    "role": "industrial-estate",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 285,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-estate-water-tower": {
    "id": "n-1950-estate-water-tower",
    "role": "industrial-estate",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 151,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-estate-substation": {
    "id": "n-1950-estate-substation",
    "role": "industrial-estate",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 129,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-estate-canteen": {
    "id": "n-1950-estate-canteen",
    "role": "industrial-estate",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 202,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-first-aid-hut": {
    "id": "n-1950-first-aid-hut",
    "role": "clinic",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 127,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-bicycle-shed": {
    "id": "n-1950-bicycle-shed",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-estate-siding": {
    "id": "n-1950-estate-siding",
    "role": "industrial-estate",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      1
    ],
    "health": 242,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-big-wheel": {
    "id": "n-1950-big-wheel",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      3,
      2
    ],
    "health": 440,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-carousel": {
    "id": "n-1950-carousel",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 267,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-coaster-piece": {
    "id": "n-1950-coaster-piece",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 270,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-dodgems": {
    "id": "n-1950-dodgems",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      3,
      2
    ],
    "health": 360,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-swing-boats": {
    "id": "n-1950-swing-boats",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      1
    ],
    "health": 216,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-chair-swing": {
    "id": "n-1950-chair-swing",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 285,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-ghost-train": {
    "id": "n-1950-ghost-train",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      3,
      2
    ],
    "health": 372,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-slide-tower": {
    "id": "n-1950-slide-tower",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 153,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-roundabout": {
    "id": "n-1950-roundabout",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 115,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-boat-flume": {
    "id": "n-1950-boat-flume",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      4,
      2
    ],
    "health": 460,
    "garrisonCapacity": 8,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-fair-gate": {
    "id": "n-1950-fair-gate",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      1
    ],
    "health": 214,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-ticket-office": {
    "id": "n-1950-ticket-office",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 129,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-shooting-gallery": {
    "id": "n-1950-shooting-gallery",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      1
    ],
    "health": 202,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-hoopla-stall": {
    "id": "n-1950-hoopla-stall",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 129,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-tin-throwing": {
    "id": "n-1950-tin-throwing",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 129,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-hall-of-mirrors": {
    "id": "n-1950-hall-of-mirrors",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 263,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-toffee-stall": {
    "id": "n-1950-toffee-stall",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 129,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-sausage-stall": {
    "id": "n-1950-sausage-stall",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 129,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-beer-tent": {
    "id": "n-1950-beer-tent",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      3,
      2
    ],
    "health": 364,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-dance-floor": {
    "id": "n-1950-dance-floor",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 242,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-fortune-teller": {
    "id": "n-1950-fortune-teller",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 129,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-photo-booth": {
    "id": "n-1950-photo-booth",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 129,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-fair-toilets": {
    "id": "n-1950-fair-toilets",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      1
    ],
    "health": 202,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-generator-lorry": {
    "id": "n-1950-generator-lorry",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      1
    ],
    "health": 202,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-fair-fence-lamps": {
    "id": "n-1950-fair-fence-lamps",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      1
    ],
    "health": 202,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-fair-caravan": {
    "id": "n-1950-fair-caravan",
    "role": "travelling-fair",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      1
    ],
    "health": 205,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-workers-dormitory": {
    "id": "n-1950-workers-dormitory",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      3,
      2
    ],
    "health": 372,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-villa": {
    "id": "n-1950-villa",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 260,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-roadside-inn": {
    "id": "n-1950-roadside-inn",
    "role": "roadside-inn",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      3,
      2
    ],
    "health": 372,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-small-clinic": {
    "id": "n-1950-small-clinic",
    "role": "clinic",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 263,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bath-house": {
    "id": "n-1950-bath-house",
    "role": "bath-house",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 281,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-covered-market-hall": {
    "id": "n-1950-covered-market-hall",
    "role": "covered-market-hall",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      3,
      2
    ],
    "health": 368,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-bandstand": {
    "id": "n-1950-bandstand",
    "role": "bandstand",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      2,
      2
    ],
    "health": 260,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-hardware-shop": {
    "id": "n-1950-hardware-shop",
    "role": "hardware-shop",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      2
    ],
    "health": 222,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bookshop": {
    "id": "n-1950-bookshop",
    "role": "bookshop",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      2
    ],
    "health": 222,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-night-chemist": {
    "id": "n-1950-night-chemist",
    "role": "night-chemist",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      1,
      2
    ],
    "health": 222,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-goods-platform": {
    "id": "n-1950-goods-platform",
    "role": "goods-platform",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 360,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-signal-box-siding": {
    "id": "n-1950-signal-box-siding",
    "role": "signal-box-siding",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      1
    ],
    "health": 263,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-lorry-warehouse": {
    "id": "n-1950-lorry-warehouse",
    "role": "lorry-warehouse",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 368,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-town-weighbridge": {
    "id": "n-1950-town-weighbridge",
    "role": "town-weighbridge",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 200,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-concrete-road-bridge": {
    "id": "n-1950-concrete-road-bridge",
    "role": "concrete-road-bridge",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 352,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-gasworks": {
    "id": "n-1950-gasworks",
    "role": "gasworks",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      4,
      3
    ],
    "health": 732,
    "garrisonCapacity": 10,
    "roofCapable": false,
    "flammability": "fuel"
  },
  "n-1950-cannery": {
    "id": "n-1950-cannery",
    "role": "cannery",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 372,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-textile-mill": {
    "id": "n-1950-textile-mill",
    "role": "textile-mill",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 400,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-timber-yard": {
    "id": "n-1950-timber-yard",
    "role": "timber-yard",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 364,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-small-water-works": {
    "id": "n-1950-small-water-works",
    "role": "industrial-estate",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-town-substation": {
    "id": "n-1950-town-substation",
    "role": "town-substation",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 260,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-town-fuel-depot": {
    "id": "n-1950-town-fuel-depot",
    "role": "town-fuel-depot",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 368,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "fuel"
  },
  "n-1950-radio-mast": {
    "id": "n-1950-radio-mast",
    "role": "radio-mast",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 182,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-water-reservoir": {
    "id": "n-1950-water-reservoir",
    "role": "water-reservoir",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 442,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-courtyard-block": {
    "id": "n-1950-courtyard-block",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      3,
      3
    ],
    "health": 543,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-tenement": {
    "id": "n-1950-tenement",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 299,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-apartment-tower": {
    "id": "n-1950-apartment-tower",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 328,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-grand-residence": {
    "id": "n-1950-grand-residence",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      3,
      2
    ],
    "health": 384,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-student-hostel": {
    "id": "n-1950-student-hostel",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 285,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-parliament": {
    "id": "n-1950-parliament",
    "role": "town-hall",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      4,
      3
    ],
    "health": 744,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-ministry": {
    "id": "n-1950-ministry",
    "role": "ministry",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      2
    ],
    "health": 400,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-embassy": {
    "id": "n-1950-embassy",
    "role": "embassy",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      2
    ],
    "health": 384,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-national-archive": {
    "id": "n-1950-national-archive",
    "role": "national-archive",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      2
    ],
    "health": 388,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-statue-square": {
    "id": "n-1950-statue-square",
    "role": "statue-square",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      3,
      3
    ],
    "health": 499,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-uni-lecture-hall": {
    "id": "n-1950-uni-lecture-hall",
    "role": "uni-lecture-hall",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      3,
      2
    ],
    "health": 384,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-uni-laboratory": {
    "id": "n-1950-uni-laboratory",
    "role": "uni-laboratory",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      2,
      2
    ],
    "health": 278,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-uni-library": {
    "id": "n-1950-uni-library",
    "role": "uni-library",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      2
    ],
    "health": 392,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-uni-dormitory": {
    "id": "n-1950-uni-dormitory",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 285,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-cathedral": {
    "id": "n-1950-cathedral",
    "role": "faith",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      3
    ],
    "health": 552,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-grand-mosque": {
    "id": "n-1950-grand-mosque",
    "role": "faith",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      3
    ],
    "health": 552,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-stock-exchange": {
    "id": "n-1950-stock-exchange",
    "role": "stock-exchange",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 508,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-company-tower": {
    "id": "n-1950-company-tower",
    "role": "company-tower",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 328,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-shopping-arcade": {
    "id": "n-1950-shopping-arcade",
    "role": "shopping-arcade",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      3,
      2
    ],
    "health": 380,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-grand-hotel": {
    "id": "n-1950-grand-hotel",
    "role": "grand-hotel",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      3,
      3
    ],
    "health": 543,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-teaching-hospital": {
    "id": "n-1950-teaching-hospital",
    "role": "hospital",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      4,
      3
    ],
    "health": 728,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-isolation-wing": {
    "id": "n-1950-isolation-wing",
    "role": "hospital",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 263,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-police-hq": {
    "id": "n-1950-police-hq",
    "role": "police-hq",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      2
    ],
    "health": 392,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-fire-hq": {
    "id": "n-1950-fire-hq",
    "role": "fire-hq",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      4,
      2
    ],
    "health": 517,
    "garrisonCapacity": 8,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-grand-central-station": {
    "id": "n-1950-grand-central-station",
    "role": "grand-central-station",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      6,
      3
    ],
    "health": 800,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-metro-entrance": {
    "id": "n-1950-metro-entrance",
    "role": "metro-entrance",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 129,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-airport-terminal": {
    "id": "n-1950-airport-terminal",
    "role": "airport",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      4,
      3
    ],
    "health": 736,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-car-park": {
    "id": "n-1950-car-park",
    "role": "car-park",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 392,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-road-flyover": {
    "id": "n-1950-road-flyover",
    "role": "road-flyover",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 360,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-concrete-runway": {
    "id": "n-1950-concrete-runway",
    "role": "airport",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      4,
      4
    ],
    "health": 704,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-airport-taxiway": {
    "id": "n-1950-airport-taxiway",
    "role": "airport",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 220,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-airport-apron": {
    "id": "n-1950-airport-apron",
    "role": "airport",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 420,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-city-power-plant": {
    "id": "n-1950-city-power-plant",
    "role": "city-power-plant",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      4,
      3
    ],
    "health": 744,
    "garrisonCapacity": 10,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-city-power-plant-cold": {
    "id": "n-1950-city-power-plant-cold",
    "role": "city-power-plant",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      4,
      3
    ],
    "health": 744,
    "garrisonCapacity": 10,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-steelworks": {
    "id": "n-1950-steelworks",
    "role": "steelworks",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      4,
      3
    ],
    "health": 736,
    "garrisonCapacity": 10,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-oil-refinery": {
    "id": "n-1950-oil-refinery",
    "role": "oil-refinery",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      4,
      3
    ],
    "health": 736,
    "garrisonCapacity": 10,
    "roofCapable": false,
    "flammability": "fuel"
  },
  "n-1950-chemical-works": {
    "id": "n-1950-chemical-works",
    "role": "chemical-works",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 508,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "fuel"
  },
  "n-1950-freight-warehouse": {
    "id": "n-1950-freight-warehouse",
    "role": "freight-warehouse",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      5,
      2
    ],
    "health": 672,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-cold-storage-hall": {
    "id": "n-1950-cold-storage-hall",
    "role": "cold-storage-hall",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 368,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-pumping-station": {
    "id": "n-1950-pumping-station",
    "role": "pumping-station",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 270,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-gas-refinery": {
    "id": "n-1950-gas-refinery",
    "role": "gas-refinery",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      5,
      4
    ],
    "health": 800,
    "garrisonCapacity": 10,
    "roofCapable": false,
    "flammability": "fuel"
  },
  "n-1950-opera-house": {
    "id": "n-1950-opera-house",
    "role": "opera-house",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      4,
      3
    ],
    "health": 736,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-stadium": {
    "id": "n-1950-stadium",
    "role": "stadium",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      6,
      4
    ],
    "health": 800,
    "garrisonCapacity": 10,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-botanical-garden": {
    "id": "n-1950-botanical-garden",
    "role": "botanical-garden",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      3,
      3
    ],
    "health": 482,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-grand-bazaar": {
    "id": "n-1950-grand-bazaar",
    "role": "grand-bazaar",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      4,
      3
    ],
    "health": 704,
    "garrisonCapacity": 10,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-mashrabiya-house-narrow": {
    "id": "n-1950-mashrabiya-house-narrow",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 225,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-mashrabiya-house-wide": {
    "id": "n-1950-mashrabiya-house-wide",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 285,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-souq-lane-straight": {
    "id": "n-1950-souq-lane-straight",
    "role": "souq-lane",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      1
    ],
    "health": 202,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-souq-lane-corner": {
    "id": "n-1950-souq-lane-corner",
    "role": "souq-lane",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 249,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-souq-lane-crossing": {
    "id": "n-1950-souq-lane-crossing",
    "role": "souq-lane",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-souq-lane-gate": {
    "id": "n-1950-souq-lane-gate",
    "role": "souq-lane",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      1
    ],
    "health": 214,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-hammam": {
    "id": "n-1950-hammam",
    "role": "hammam",
    "climate": "desert",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 263,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-madrasa": {
    "id": "n-1950-madrasa",
    "role": "faith",
    "climate": "desert",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 267,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-sabil": {
    "id": "n-1950-sabil",
    "role": "sabil",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 132,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-old-town-gate": {
    "id": "n-1950-old-town-gate",
    "role": "old-town-gate",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 388,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-coppersmith": {
    "id": "n-1950-coppersmith",
    "role": "coppersmith",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      2
    ],
    "health": 211,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-dyers-workshop": {
    "id": "n-1950-dyers-workshop",
    "role": "dyers-workshop",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 260,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-wind-tower-house": {
    "id": "n-1950-wind-tower-house",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 296,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-southern-tower-house": {
    "id": "n-1950-southern-tower-house",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 314,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-levant-flats": {
    "id": "n-1950-levant-flats",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 303,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-arcaded-shops": {
    "id": "n-1950-arcaded-shops",
    "role": "arcaded-shops",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      3,
      2
    ],
    "health": 380,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-desert-cinema": {
    "id": "n-1950-desert-cinema",
    "role": "desert-cinema",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 274,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-colonial-station": {
    "id": "n-1950-colonial-station",
    "role": "colonial-station",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 376,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-palm-villa": {
    "id": "n-1950-palm-villa",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 270,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-neighbourhood-mosque": {
    "id": "n-1950-neighbourhood-mosque",
    "role": "faith",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 299,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-eastern-church": {
    "id": "n-1950-eastern-church",
    "role": "faith",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 285,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-small-synagogue": {
    "id": "n-1950-small-synagogue",
    "role": "faith",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 274,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bazaar-house-01": {
    "id": "n-1950-bazaar-house-01",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 129,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bazaar-house-02": {
    "id": "n-1950-bazaar-house-02",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 136,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bazaar-house-03": {
    "id": "n-1950-bazaar-house-03",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 141,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bazaar-house-04": {
    "id": "n-1950-bazaar-house-04",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 129,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bazaar-house-05": {
    "id": "n-1950-bazaar-house-05",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 136,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bazaar-house-06": {
    "id": "n-1950-bazaar-house-06",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 158,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bazaar-house-07": {
    "id": "n-1950-bazaar-house-07",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 144,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bazaar-house-08": {
    "id": "n-1950-bazaar-house-08",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 136,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bazaar-house-09": {
    "id": "n-1950-bazaar-house-09",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 219,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-bazaar-house-10": {
    "id": "n-1950-bazaar-house-10",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 236,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-bazaar-house-11": {
    "id": "n-1950-bazaar-house-11",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 242,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-bazaar-house-12": {
    "id": "n-1950-bazaar-house-12",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 222,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-bazaar-house-13": {
    "id": "n-1950-bazaar-house-13",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 242,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-bazaar-house-14": {
    "id": "n-1950-bazaar-house-14",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 214,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-bazaar-house-15": {
    "id": "n-1950-bazaar-house-15",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 236,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-bazaar-house-16": {
    "id": "n-1950-bazaar-house-16",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 253,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-bazaar-house-17": {
    "id": "n-1950-bazaar-house-17",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 285,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-bazaar-house-18": {
    "id": "n-1950-bazaar-house-18",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 310,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-bazaar-house-19": {
    "id": "n-1950-bazaar-house-19",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 299,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-bazaar-house-20": {
    "id": "n-1950-bazaar-house-20",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 314,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-bazaar-ruined-gap": {
    "id": "n-1950-bazaar-ruined-gap",
    "role": "prop",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      2
    ],
    "health": 214,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bazaar-over-arch": {
    "id": "n-1950-bazaar-over-arch",
    "role": "prop",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bazaar-over-bridge-room": {
    "id": "n-1950-bazaar-over-bridge-room",
    "role": "prop",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-bazaar-over-lattice": {
    "id": "n-1950-bazaar-over-lattice",
    "role": "prop",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bazaar-over-cloths": {
    "id": "n-1950-bazaar-over-cloths",
    "role": "prop",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bazaar-stall-carpet": {
    "id": "n-1950-bazaar-stall-carpet",
    "role": "bazaar-stalls",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 120,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-bazaar-stall-spice": {
    "id": "n-1950-bazaar-stall-spice",
    "role": "bazaar-stalls",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 120,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-bazaar-stall-copper": {
    "id": "n-1950-bazaar-stall-copper",
    "role": "bazaar-stalls",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 120,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-bazaar-stall-lamp": {
    "id": "n-1950-bazaar-stall-lamp",
    "role": "bazaar-stalls",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 120,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-bazaar-stall-cloth": {
    "id": "n-1950-bazaar-stall-cloth",
    "role": "bazaar-stalls",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 120,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-bazaar-stall-fruit": {
    "id": "n-1950-bazaar-stall-fruit",
    "role": "bazaar-stalls",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 120,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-bazaar-lane-sacks-pots": {
    "id": "n-1950-bazaar-lane-sacks-pots",
    "role": "prop",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-bazaar-lane-cart": {
    "id": "n-1950-bazaar-lane-cart",
    "role": "prop",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-bazaar-hill-steps": {
    "id": "n-1950-bazaar-hill-steps",
    "role": "prop",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-bazaar-hill-wall": {
    "id": "n-1950-bazaar-hill-wall",
    "role": "prop",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-brick-terrace-2": {
    "id": "n-1950-brick-terrace-2",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-brick-terrace-3": {
    "id": "n-1950-brick-terrace-3",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-brick-terrace-4": {
    "id": "n-1950-brick-terrace-4",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-brick-terrace-5": {
    "id": "n-1950-brick-terrace-5",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-brick-terrace-6": {
    "id": "n-1950-brick-terrace-6",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-brick-terrace-7": {
    "id": "n-1950-brick-terrace-7",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-brick-terrace-8": {
    "id": "n-1950-brick-terrace-8",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-brick-terrace-1-snow": {
    "id": "n-1950-brick-terrace-1-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-brick-terrace-2-snow": {
    "id": "n-1950-brick-terrace-2-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-brick-terrace-3-snow": {
    "id": "n-1950-brick-terrace-3-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-brick-terrace-4-snow": {
    "id": "n-1950-brick-terrace-4-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-brick-terrace-5-snow": {
    "id": "n-1950-brick-terrace-5-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-brick-terrace-6-snow": {
    "id": "n-1950-brick-terrace-6-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-brick-terrace-7-snow": {
    "id": "n-1950-brick-terrace-7-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-brick-terrace-8-snow": {
    "id": "n-1950-brick-terrace-8-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plaster-terrace-1": {
    "id": "n-1950-plaster-terrace-1",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-plaster-terrace-2": {
    "id": "n-1950-plaster-terrace-2",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-plaster-terrace-3": {
    "id": "n-1950-plaster-terrace-3",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-plaster-terrace-4": {
    "id": "n-1950-plaster-terrace-4",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-plaster-terrace-5": {
    "id": "n-1950-plaster-terrace-5",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-plaster-terrace-6": {
    "id": "n-1950-plaster-terrace-6",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-plaster-terrace-7": {
    "id": "n-1950-plaster-terrace-7",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-plaster-terrace-8": {
    "id": "n-1950-plaster-terrace-8",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-plaster-terrace-1-snow": {
    "id": "n-1950-plaster-terrace-1-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plaster-terrace-2-snow": {
    "id": "n-1950-plaster-terrace-2-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plaster-terrace-3-snow": {
    "id": "n-1950-plaster-terrace-3-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plaster-terrace-4-snow": {
    "id": "n-1950-plaster-terrace-4-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plaster-terrace-5-snow": {
    "id": "n-1950-plaster-terrace-5-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plaster-terrace-6-snow": {
    "id": "n-1950-plaster-terrace-6-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plaster-terrace-7-snow": {
    "id": "n-1950-plaster-terrace-7-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plaster-terrace-8-snow": {
    "id": "n-1950-plaster-terrace-8-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-canal-terrace-1": {
    "id": "n-1950-canal-terrace-1",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 233,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "none"
  },
  "n-1950-canal-terrace-2": {
    "id": "n-1950-canal-terrace-2",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 233,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "none"
  },
  "n-1950-canal-terrace-3": {
    "id": "n-1950-canal-terrace-3",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 233,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "none"
  },
  "n-1950-canal-terrace-4": {
    "id": "n-1950-canal-terrace-4",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 233,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "none"
  },
  "n-1950-canal-terrace-5": {
    "id": "n-1950-canal-terrace-5",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 233,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "none"
  },
  "n-1950-canal-terrace-6": {
    "id": "n-1950-canal-terrace-6",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 233,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "none"
  },
  "n-1950-canal-terrace-7": {
    "id": "n-1950-canal-terrace-7",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 233,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "none"
  },
  "n-1950-canal-terrace-8": {
    "id": "n-1950-canal-terrace-8",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 233,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "none"
  },
  "n-1950-canal-terrace-1-snow": {
    "id": "n-1950-canal-terrace-1-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 233,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-canal-terrace-2-snow": {
    "id": "n-1950-canal-terrace-2-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 233,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-canal-terrace-3-snow": {
    "id": "n-1950-canal-terrace-3-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 233,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-canal-terrace-4-snow": {
    "id": "n-1950-canal-terrace-4-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 233,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-canal-terrace-5-snow": {
    "id": "n-1950-canal-terrace-5-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 233,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-canal-terrace-6-snow": {
    "id": "n-1950-canal-terrace-6-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 233,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-canal-terrace-7-snow": {
    "id": "n-1950-canal-terrace-7-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 233,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-canal-terrace-8-snow": {
    "id": "n-1950-canal-terrace-8-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 233,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-balcony-terrace-1": {
    "id": "n-1950-balcony-terrace-1",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-balcony-terrace-2": {
    "id": "n-1950-balcony-terrace-2",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-balcony-terrace-3": {
    "id": "n-1950-balcony-terrace-3",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-balcony-terrace-4": {
    "id": "n-1950-balcony-terrace-4",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-balcony-terrace-5": {
    "id": "n-1950-balcony-terrace-5",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-balcony-terrace-6": {
    "id": "n-1950-balcony-terrace-6",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-balcony-terrace-7": {
    "id": "n-1950-balcony-terrace-7",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-balcony-terrace-8": {
    "id": "n-1950-balcony-terrace-8",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-balcony-terrace-1-snow": {
    "id": "n-1950-balcony-terrace-1-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-balcony-terrace-2-snow": {
    "id": "n-1950-balcony-terrace-2-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-balcony-terrace-3-snow": {
    "id": "n-1950-balcony-terrace-3-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-balcony-terrace-4-snow": {
    "id": "n-1950-balcony-terrace-4-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-balcony-terrace-5-snow": {
    "id": "n-1950-balcony-terrace-5-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-balcony-terrace-6-snow": {
    "id": "n-1950-balcony-terrace-6-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-balcony-terrace-7-snow": {
    "id": "n-1950-balcony-terrace-7-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-balcony-terrace-8-snow": {
    "id": "n-1950-balcony-terrace-8-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 228,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-alpine-terrace-1": {
    "id": "n-1950-alpine-terrace-1",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 250,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-alpine-terrace-2": {
    "id": "n-1950-alpine-terrace-2",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 250,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-alpine-terrace-3": {
    "id": "n-1950-alpine-terrace-3",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 225,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-alpine-terrace-4": {
    "id": "n-1950-alpine-terrace-4",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 225,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-alpine-terrace-5": {
    "id": "n-1950-alpine-terrace-5",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 225,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-alpine-terrace-6": {
    "id": "n-1950-alpine-terrace-6",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 225,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-alpine-terrace-7": {
    "id": "n-1950-alpine-terrace-7",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 225,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-alpine-terrace-8": {
    "id": "n-1950-alpine-terrace-8",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 225,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-alpine-terrace-1-snow": {
    "id": "n-1950-alpine-terrace-1-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 250,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-alpine-terrace-2-snow": {
    "id": "n-1950-alpine-terrace-2-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 250,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-alpine-terrace-3-snow": {
    "id": "n-1950-alpine-terrace-3-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 225,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-alpine-terrace-4-snow": {
    "id": "n-1950-alpine-terrace-4-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 225,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-alpine-terrace-5-snow": {
    "id": "n-1950-alpine-terrace-5-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 225,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-alpine-terrace-6-snow": {
    "id": "n-1950-alpine-terrace-6-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 225,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-alpine-terrace-7-snow": {
    "id": "n-1950-alpine-terrace-7-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 225,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-alpine-terrace-8-snow": {
    "id": "n-1950-alpine-terrace-8-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 225,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-terrace-bombed-gap": {
    "id": "n-1950-terrace-bombed-gap",
    "role": "prop",
    "climate": "shared",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-terrace-bombed-gap-snow": {
    "id": "n-1950-terrace-bombed-gap-snow",
    "role": "prop",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      1,
      2
    ],
    "health": 216,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-yard-wall": {
    "id": "n-1950-yard-wall",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-yard-shed": {
    "id": "n-1950-yard-shed",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-yard-washing": {
    "id": "n-1950-yard-washing",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-yard-coal-bunker": {
    "id": "n-1950-yard-coal-bunker",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-yard-vegetables": {
    "id": "n-1950-yard-vegetables",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-yard-bicycle": {
    "id": "n-1950-yard-bicycle",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-yard-wall-snow": {
    "id": "n-1950-yard-wall-snow",
    "role": "prop",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-yard-shed-snow": {
    "id": "n-1950-yard-shed-snow",
    "role": "prop",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-yard-washing-snow": {
    "id": "n-1950-yard-washing-snow",
    "role": "prop",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-yard-coal-bunker-snow": {
    "id": "n-1950-yard-coal-bunker-snow",
    "role": "prop",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-yard-vegetables-snow": {
    "id": "n-1950-yard-vegetables-snow",
    "role": "prop",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-yard-bicycle-snow": {
    "id": "n-1950-yard-bicycle-snow",
    "role": "prop",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-harvester-loading-bay": {
    "id": "n-1950-harvester-loading-bay",
    "role": "farm",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 392,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-annex-entrance": {
    "id": "n-1950-annex-entrance",
    "role": "town-hospital",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 278,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-switching-hall": {
    "id": "n-1950-switching-hall",
    "role": "telephone-exchange",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      4,
      3
    ],
    "health": 732,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-playground": {
    "id": "n-1950-playground",
    "role": "playground",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-playground-swings": {
    "id": "n-1950-playground-swings",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-playground-slide": {
    "id": "n-1950-playground-slide",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-playground-seesaw": {
    "id": "n-1950-playground-seesaw",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-playground-sandpit": {
    "id": "n-1950-playground-sandpit",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-playground-climbing-frame": {
    "id": "n-1950-playground-climbing-frame",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-playground-merry-go-round": {
    "id": "n-1950-playground-merry-go-round",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-playground-hopscotch": {
    "id": "n-1950-playground-hopscotch",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-park-path-straight": {
    "id": "n-1950-park-path-straight",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-park-path-curve": {
    "id": "n-1950-park-path-curve",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-park-flower-bed-spring": {
    "id": "n-1950-park-flower-bed-spring",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-park-flower-bed-autumn": {
    "id": "n-1950-park-flower-bed-autumn",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-park-flower-bed-winter": {
    "id": "n-1950-park-flower-bed-winter",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-park-pond-ducks": {
    "id": "n-1950-park-pond-ducks",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      2,
      2
    ],
    "health": 242,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-park-fountain": {
    "id": "n-1950-park-fountain",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-park-bandstand-octagon": {
    "id": "n-1950-park-bandstand-octagon",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      2,
      2
    ],
    "health": 274,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-park-statue": {
    "id": "n-1950-park-statue",
    "role": "prop",
    "climate": "shared",
    "category": "publicAndFaith",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-park-drinking-tap": {
    "id": "n-1950-park-drinking-tap",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-park-tea-kiosk": {
    "id": "n-1950-park-tea-kiosk",
    "role": "prop",
    "climate": "shared",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-park-chess-table": {
    "id": "n-1950-park-chess-table",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-park-boat-hire-hut": {
    "id": "n-1950-park-boat-hire-hut",
    "role": "prop",
    "climate": "shared",
    "category": "homes",
    "sizeTiles": [
      2,
      1
    ],
    "health": 205,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-park-gate-railings": {
    "id": "n-1950-park-gate-railings",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      2,
      1
    ],
    "health": 202,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-park-keepers-hut": {
    "id": "n-1950-park-keepers-hut",
    "role": "prop",
    "climate": "shared",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-park-palm-water-channel": {
    "id": "n-1950-park-palm-water-channel",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      2,
      2
    ],
    "health": 270,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-park-shaded-arcade": {
    "id": "n-1950-park-shaded-arcade",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      2,
      1
    ],
    "health": 208,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-park-pond-icerink": {
    "id": "n-1950-park-pond-icerink",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      2,
      2
    ],
    "health": 238,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-park-bench-snow": {
    "id": "n-1950-park-bench-snow",
    "role": "prop",
    "climate": "winter",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-street-tree-plane-sm": {
    "id": "n-1950-street-tree-plane-sm",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-plane-md": {
    "id": "n-1950-street-tree-plane-md",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-plane-lg": {
    "id": "n-1950-street-tree-plane-lg",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-linden-sm": {
    "id": "n-1950-street-tree-linden-sm",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-linden-md": {
    "id": "n-1950-street-tree-linden-md",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-linden-lg": {
    "id": "n-1950-street-tree-linden-lg",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-oak-sm": {
    "id": "n-1950-street-tree-oak-sm",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-oak-md": {
    "id": "n-1950-street-tree-oak-md",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-oak-lg": {
    "id": "n-1950-street-tree-oak-lg",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-chestnut-sm": {
    "id": "n-1950-street-tree-chestnut-sm",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-chestnut-md": {
    "id": "n-1950-street-tree-chestnut-md",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-chestnut-lg": {
    "id": "n-1950-street-tree-chestnut-lg",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-date-palm-sm": {
    "id": "n-1950-street-tree-date-palm-sm",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-date-palm-md": {
    "id": "n-1950-street-tree-date-palm-md",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-date-palm-lg": {
    "id": "n-1950-street-tree-date-palm-lg",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-olive-sm": {
    "id": "n-1950-street-tree-olive-sm",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-olive-md": {
    "id": "n-1950-street-tree-olive-md",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-olive-lg": {
    "id": "n-1950-street-tree-olive-lg",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-jacaranda-sm": {
    "id": "n-1950-street-tree-jacaranda-sm",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-jacaranda-md": {
    "id": "n-1950-street-tree-jacaranda-md",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-jacaranda-lg": {
    "id": "n-1950-street-tree-jacaranda-lg",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-tamarisk-sm": {
    "id": "n-1950-street-tree-tamarisk-sm",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-tamarisk-md": {
    "id": "n-1950-street-tree-tamarisk-md",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-tamarisk-lg": {
    "id": "n-1950-street-tree-tamarisk-lg",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-spruce-sm": {
    "id": "n-1950-street-tree-spruce-sm",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-spruce-md": {
    "id": "n-1950-street-tree-spruce-md",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-spruce-lg": {
    "id": "n-1950-street-tree-spruce-lg",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-birch-sm": {
    "id": "n-1950-street-tree-birch-sm",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-birch-md": {
    "id": "n-1950-street-tree-birch-md",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-birch-lg": {
    "id": "n-1950-street-tree-birch-lg",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-bare-elm-sm": {
    "id": "n-1950-street-tree-bare-elm-sm",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-bare-elm-md": {
    "id": "n-1950-street-tree-bare-elm-md",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-bare-elm-lg": {
    "id": "n-1950-street-tree-bare-elm-lg",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-pine-sm": {
    "id": "n-1950-street-tree-pine-sm",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-pine-md": {
    "id": "n-1950-street-tree-pine-md",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-tree-pine-lg": {
    "id": "n-1950-street-tree-pine-lg",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-post-rail-straight": {
    "id": "n-1950-plot-post-rail-straight",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-post-rail-corner": {
    "id": "n-1950-plot-post-rail-corner",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-post-rail-gate": {
    "id": "n-1950-plot-post-rail-gate",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-wire-straight": {
    "id": "n-1950-plot-wire-straight",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-wire-corner": {
    "id": "n-1950-plot-wire-corner",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-wire-gate": {
    "id": "n-1950-plot-wire-gate",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-hedge-straight": {
    "id": "n-1950-plot-hedge-straight",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-hedge-corner": {
    "id": "n-1950-plot-hedge-corner",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-hedge-gate": {
    "id": "n-1950-plot-hedge-gate",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-drystone-straight": {
    "id": "n-1950-plot-drystone-straight",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-drystone-corner": {
    "id": "n-1950-plot-drystone-corner",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-drystone-gate": {
    "id": "n-1950-plot-drystone-gate",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-paddock-stable": {
    "id": "n-1950-paddock-stable",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 208,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-paddock-shelter": {
    "id": "n-1950-paddock-shelter",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 202,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-paddock-trough": {
    "id": "n-1950-paddock-trough",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-paddock-hay-rack": {
    "id": "n-1950-paddock-hay-rack",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-paddock-jumps": {
    "id": "n-1950-paddock-jumps",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-chicken-run": {
    "id": "n-1950-plot-chicken-run",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-dog-kennel": {
    "id": "n-1950-plot-dog-kennel",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-beehives": {
    "id": "n-1950-plot-beehives",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-greenhouse": {
    "id": "n-1950-greenhouse",
    "role": "greenhouse",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 205,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-vegetable-rows": {
    "id": "n-1950-plot-vegetable-rows",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-garden-shed": {
    "id": "n-1950-plot-garden-shed",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-plot-private-garage": {
    "id": "n-1950-plot-private-garage",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      2
    ],
    "health": 202,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-garden-path": {
    "id": "n-1950-plot-garden-path",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-plot-washing-line": {
    "id": "n-1950-plot-washing-line",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-plot-paddling-pool": {
    "id": "n-1950-plot-paddling-pool",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-allotments": {
    "id": "n-1950-allotments",
    "role": "allotments",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 242,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-football-field": {
    "id": "n-1950-football-field",
    "role": "sports-ground",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      4,
      2
    ],
    "health": 446,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-tennis-court": {
    "id": "n-1950-tennis-court",
    "role": "sports-ground",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      2
    ],
    "health": 344,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-bowls-green": {
    "id": "n-1950-bowls-green",
    "role": "park",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      2,
      2
    ],
    "health": 234,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-bus-stop-shelter": {
    "id": "n-1950-bus-stop-shelter",
    "role": "tram-stop",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 127,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-street-taxi-rank": {
    "id": "n-1950-street-taxi-rank",
    "role": "taxi-rank",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 197,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-public-toilet": {
    "id": "n-1950-public-toilet",
    "role": "park",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 127,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-war-memorial": {
    "id": "n-1950-war-memorial",
    "role": "statue-square",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 139,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-street-market-pitch": {
    "id": "n-1950-street-market-pitch",
    "role": "market",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      1
    ],
    "health": 200,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-lake-jetty": {
    "id": "n-1950-lake-jetty",
    "role": "wooden-jetty",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 194,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-2050-playground": {
    "id": "n-2050-playground",
    "role": "playground",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-2050-park-fountain": {
    "id": "n-2050-park-fountain",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-2050-park-tea-kiosk": {
    "id": "n-2050-park-tea-kiosk",
    "role": "prop",
    "climate": "shared",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-2050-street-tree-plane-md": {
    "id": "n-2050-street-tree-plane-md",
    "role": "prop",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-2050-greenhouse": {
    "id": "n-2050-greenhouse",
    "role": "greenhouse",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 205,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-2050-bus-stop-shelter": {
    "id": "n-2050-bus-stop-shelter",
    "role": "tram-stop",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 127,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-2050-public-toilet": {
    "id": "n-2050-public-toilet",
    "role": "park",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 127,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-2050-park-path-straight": {
    "id": "n-2050-park-path-straight",
    "role": "prop",
    "climate": "shared",
    "category": "daysOut",
    "sizeTiles": [
      1,
      1
    ],
    "health": 90,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-woodcutters-hut": {
    "id": "n-1950-woodcutters-hut",
    "role": "woodcutters-hut",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-woodcutters-hut-desert": {
    "id": "n-1950-woodcutters-hut-desert",
    "role": "woodcutters-hut",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-woodcutters-hut-snow": {
    "id": "n-1950-woodcutters-hut-snow",
    "role": "woodcutters-hut",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-tree-nursery": {
    "id": "n-1950-tree-nursery",
    "role": "tree-nursery",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 249,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-tree-nursery-desert": {
    "id": "n-1950-tree-nursery-desert",
    "role": "tree-nursery",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 249,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-tree-nursery-snow": {
    "id": "n-1950-tree-nursery-snow",
    "role": "tree-nursery",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 249,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-orchard": {
    "id": "n-1950-orchard",
    "role": "orchard",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 364,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-orchard-desert": {
    "id": "n-1950-orchard-desert",
    "role": "orchard",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 364,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-orchard-snow": {
    "id": "n-1950-orchard-snow",
    "role": "orchard",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 364,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-town-garden": {
    "id": "n-1950-town-garden",
    "role": "town-garden",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 120,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-town-garden-desert": {
    "id": "n-1950-town-garden-desert",
    "role": "town-garden",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 120,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-town-garden-snow": {
    "id": "n-1950-town-garden-snow",
    "role": "town-garden",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 120,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-town-pit": {
    "id": "n-1950-town-pit",
    "role": "town-pit",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-town-pit-desert": {
    "id": "n-1950-town-pit-desert",
    "role": "town-pit",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-town-pit-snow": {
    "id": "n-1950-town-pit-snow",
    "role": "town-pit",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-lime-kiln": {
    "id": "n-1950-lime-kiln",
    "role": "lime-kiln",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 136,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-lime-kiln-desert": {
    "id": "n-1950-lime-kiln-desert",
    "role": "lime-kiln",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 136,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-lime-kiln-snow": {
    "id": "n-1950-lime-kiln-snow",
    "role": "lime-kiln",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 136,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-brickworks": {
    "id": "n-1950-brickworks",
    "role": "brickworks",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 521,
    "garrisonCapacity": 9,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-brickworks-desert": {
    "id": "n-1950-brickworks-desert",
    "role": "brickworks",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 521,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "none"
  },
  "n-1950-brickworks-snow": {
    "id": "n-1950-brickworks-snow",
    "role": "brickworks",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 521,
    "garrisonCapacity": 9,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-slaughterhouse": {
    "id": "n-1950-slaughterhouse",
    "role": "slaughterhouse",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 263,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-slaughterhouse-desert": {
    "id": "n-1950-slaughterhouse-desert",
    "role": "slaughterhouse",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 263,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-slaughterhouse-snow": {
    "id": "n-1950-slaughterhouse-snow",
    "role": "slaughterhouse",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 263,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-smokehouse": {
    "id": "n-1950-smokehouse",
    "role": "smokehouse",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 134,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-smokehouse-desert": {
    "id": "n-1950-smokehouse-desert",
    "role": "smokehouse",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 134,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-smokehouse-snow": {
    "id": "n-1950-smokehouse-snow",
    "role": "smokehouse",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      1,
      1
    ],
    "health": 134,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-brewery": {
    "id": "n-1950-brewery",
    "role": "brewery",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 380,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-brewery-desert": {
    "id": "n-1950-brewery-desert",
    "role": "brewery",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 380,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-brewery-snow": {
    "id": "n-1950-brewery-snow",
    "role": "brewery",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 380,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-first-aid-tent": {
    "id": "n-1950-first-aid-tent",
    "role": "clinic",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      1,
      1
    ],
    "health": 100,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-first-aid-tent-desert": {
    "id": "n-1950-first-aid-tent-desert",
    "role": "clinic",
    "climate": "desert",
    "category": "publicAndFaith",
    "sizeTiles": [
      1,
      1
    ],
    "health": 100,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-hand-pump-shed": {
    "id": "n-1950-hand-pump-shed",
    "role": "hand-pump-shed",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      1,
      1
    ],
    "health": 124,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-hand-pump-shed-desert": {
    "id": "n-1950-hand-pump-shed-desert",
    "role": "hand-pump-shed",
    "climate": "desert",
    "category": "publicAndFaith",
    "sizeTiles": [
      1,
      1
    ],
    "health": 124,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-kindergarten": {
    "id": "n-1950-kindergarten",
    "role": "kindergarten",
    "climate": "temperate",
    "category": "daysOut",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-kindergarten-desert": {
    "id": "n-1950-kindergarten-desert",
    "role": "kindergarten",
    "climate": "desert",
    "category": "daysOut",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-old-peoples-home": {
    "id": "n-1950-old-peoples-home",
    "role": "old-peoples-home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 260,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-old-peoples-home-desert": {
    "id": "n-1950-old-peoples-home-desert",
    "role": "old-peoples-home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 260,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-technical-college": {
    "id": "n-1950-technical-college",
    "role": "technical-college",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      2
    ],
    "health": 376,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-technical-college-desert": {
    "id": "n-1950-technical-college-desert",
    "role": "technical-college",
    "climate": "desert",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      2
    ],
    "health": 376,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-sewage-works": {
    "id": "n-1950-sewage-works",
    "role": "sewage-works",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 460,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-sewage-works-desert": {
    "id": "n-1950-sewage-works-desert",
    "role": "sewage-works",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 460,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-telephone-exchange": {
    "id": "n-1950-telephone-exchange",
    "role": "telephone-exchange",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 278,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-telephone-exchange-desert": {
    "id": "n-1950-telephone-exchange-desert",
    "role": "telephone-exchange",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 278,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-tram-depot": {
    "id": "n-1950-tram-depot",
    "role": "tram-depot",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 376,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-tram-depot-desert": {
    "id": "n-1950-tram-depot-desert",
    "role": "tram-depot",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 376,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-travel-kiosk": {
    "id": "n-1950-travel-kiosk",
    "role": "travel-kiosk",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 127,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-travel-kiosk-desert": {
    "id": "n-1950-travel-kiosk-desert",
    "role": "travel-kiosk",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      1,
      1
    ],
    "health": 127,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "high"
  },
  "n-1950-public-shelter": {
    "id": "n-1950-public-shelter",
    "role": "public-shelter",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 242,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-public-shelter-desert": {
    "id": "n-1950-public-shelter-desert",
    "role": "public-shelter",
    "climate": "desert",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 242,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-warning-siren": {
    "id": "n-1950-warning-siren",
    "role": "warning-siren",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      1,
      1
    ],
    "health": 146,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-warning-siren-desert": {
    "id": "n-1950-warning-siren-desert",
    "role": "warning-siren",
    "climate": "desert",
    "category": "publicAndFaith",
    "sizeTiles": [
      1,
      1
    ],
    "health": 146,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-town-mine": {
    "id": "n-1950-town-mine",
    "role": "town-mine",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 508,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-town-mine-desert": {
    "id": "n-1950-town-mine-desert",
    "role": "town-mine",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 508,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-town-mine-snow": {
    "id": "n-1950-town-mine-snow",
    "role": "town-mine",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 508,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-winding-tower": {
    "id": "n-1950-winding-tower",
    "role": "winding-tower",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 526,
    "garrisonCapacity": 9,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-winding-tower-desert": {
    "id": "n-1950-winding-tower-desert",
    "role": "winding-tower",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 526,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-winding-tower-snow": {
    "id": "n-1950-winding-tower-snow",
    "role": "winding-tower",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 526,
    "garrisonCapacity": 9,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-coal-drift": {
    "id": "n-1950-coal-drift",
    "role": "coal-drift",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-coal-drift-desert": {
    "id": "n-1950-coal-drift-desert",
    "role": "coal-drift",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-coal-drift-snow": {
    "id": "n-1950-coal-drift-snow",
    "role": "coal-drift",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-ore-bunker": {
    "id": "n-1950-ore-bunker",
    "role": "ore-bunker",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 270,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-ore-bunker-desert": {
    "id": "n-1950-ore-bunker-desert",
    "role": "ore-bunker",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 270,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-ore-bunker-snow": {
    "id": "n-1950-ore-bunker-snow",
    "role": "ore-bunker",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 270,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-miners-washhouse": {
    "id": "n-1950-miners-washhouse",
    "role": "miners-washhouse",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-miners-washhouse-desert": {
    "id": "n-1950-miners-washhouse-desert",
    "role": "miners-washhouse",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-miners-washhouse-snow": {
    "id": "n-1950-miners-washhouse-snow",
    "role": "miners-washhouse",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-foundry": {
    "id": "n-1950-foundry",
    "role": "foundry",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 521,
    "garrisonCapacity": 9,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-foundry-desert": {
    "id": "n-1950-foundry-desert",
    "role": "foundry",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 521,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "none"
  },
  "n-1950-foundry-snow": {
    "id": "n-1950-foundry-snow",
    "role": "foundry",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 521,
    "garrisonCapacity": 9,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-wayside-halt": {
    "id": "n-1950-wayside-halt",
    "role": "wayside-halt",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 200,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-wayside-halt-desert": {
    "id": "n-1950-wayside-halt-desert",
    "role": "wayside-halt",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 200,
    "garrisonCapacity": 4,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-wayside-halt-snow": {
    "id": "n-1950-wayside-halt-snow",
    "role": "wayside-halt",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      1
    ],
    "health": 200,
    "garrisonCapacity": 2,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-engine-shed": {
    "id": "n-1950-engine-shed",
    "role": "engine-shed",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 490,
    "garrisonCapacity": 9,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-engine-shed-desert": {
    "id": "n-1950-engine-shed-desert",
    "role": "engine-shed",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 490,
    "garrisonCapacity": 9,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-engine-shed-snow": {
    "id": "n-1950-engine-shed-snow",
    "role": "engine-shed",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      3
    ],
    "health": 490,
    "garrisonCapacity": 9,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-road-yard": {
    "id": "n-1950-road-yard",
    "role": "road-yard",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-road-yard-desert": {
    "id": "n-1950-road-yard-desert",
    "role": "road-yard",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-road-yard-snow": {
    "id": "n-1950-road-yard-snow",
    "role": "road-yard",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-marina": {
    "id": "n-1950-marina",
    "role": "ferry-port",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      4,
      3
    ],
    "health": 688,
    "garrisonCapacity": 10,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-marina-desert": {
    "id": "n-1950-marina-desert",
    "role": "ferry-port",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      4,
      3
    ],
    "health": 688,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-marina-alpine": {
    "id": "n-1950-marina-alpine",
    "role": "ferry-port",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      4,
      3
    ],
    "health": 688,
    "garrisonCapacity": 10,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-marine-fire-police-pier": {
    "id": "n-1950-marine-fire-police-pier",
    "role": "coastguard-station",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      2
    ],
    "health": 380,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-marine-fire-police-pier-desert": {
    "id": "n-1950-marine-fire-police-pier-desert",
    "role": "coastguard-station",
    "climate": "desert",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      2
    ],
    "health": 380,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-marine-fire-police-pier-alpine": {
    "id": "n-1950-marine-fire-police-pier-alpine",
    "role": "coastguard-station",
    "climate": "winter",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      2
    ],
    "health": 380,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "none"
  },
  "n-1950-cruise-terminal": {
    "id": "n-1950-cruise-terminal",
    "role": "ferry-port",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      6,
      3
    ],
    "health": 796,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-cruise-terminal-desert": {
    "id": "n-1950-cruise-terminal-desert",
    "role": "ferry-port",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      6,
      3
    ],
    "health": 796,
    "garrisonCapacity": 12,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-cruise-terminal-alpine": {
    "id": "n-1950-cruise-terminal-alpine",
    "role": "ferry-port",
    "climate": "winter",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      6,
      3
    ],
    "health": 796,
    "garrisonCapacity": 10,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-stilt-house": {
    "id": "n-1950-stilt-house",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 129,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-stilt-house-b": {
    "id": "n-1950-stilt-house-b",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 129,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-stilt-house-c": {
    "id": "n-1950-stilt-house-c",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      1,
      1
    ],
    "health": 129,
    "garrisonCapacity": 0,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-fishing-smokehouse": {
    "id": "n-1950-fishing-smokehouse",
    "role": "fishing-village",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      2,
      2
    ],
    "health": 256,
    "garrisonCapacity": 4,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-industrial-port": {
    "id": "n-1950-industrial-port",
    "role": "industrial-port",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      8,
      4
    ],
    "health": 800,
    "garrisonCapacity": 10,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-ferry-port": {
    "id": "n-1950-ferry-port",
    "role": "ferry-port",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      5,
      4
    ],
    "health": 800,
    "garrisonCapacity": 10,
    "roofCapable": false,
    "flammability": "low"
  },
  "n-1950-coastguard-station": {
    "id": "n-1950-coastguard-station",
    "role": "coastguard-station",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 270,
    "garrisonCapacity": 8,
    "roofCapable": true,
    "flammability": "low"
  },
  "n-1950-small-shipyard": {
    "id": "n-1950-small-shipyard",
    "role": "small-shipyard",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 368,
    "garrisonCapacity": 6,
    "roofCapable": false,
    "flammability": "low"
  }
});

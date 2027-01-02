/**
 * Mirrors public/assets/data/civilian-buildings.json as pure JS so Node v20
 * headless workers, Jest, Node v25 ESM, and Vite all import it cleanly without
 * JSON import attributes. Verified identical in townLayout.test.js.
 */
export const CIVILIAN_BUILDING_CATALOG = Object.freeze({
  "n-1950-desert-house-1": {
    "id": "n-1950-desert-house-1",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 240,
    "garrisonCapacity": 6,
    "roofCapable": true
  },
  "n-1950-desert-house-2": {
    "id": "n-1950-desert-house-2",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 280,
    "garrisonCapacity": 8,
    "roofCapable": true
  },
  "n-1950-desert-house-3": {
    "id": "n-1950-desert-house-3",
    "role": "home",
    "climate": "desert",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 260,
    "garrisonCapacity": 6,
    "roofCapable": true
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
    "roofCapable": true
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
    "roofCapable": true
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
    "roofCapable": false
  },
  "n-1950-mosque": {
    "id": "n-1950-mosque",
    "role": "faith",
    "climate": "desert",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      3
    ],
    "health": 480,
    "garrisonCapacity": 0,
    "roofCapable": false
  },
  "n-1950-school": {
    "id": "n-1950-school",
    "role": "school",
    "climate": "desert",
    "category": "publicAndFaith",
    "sizeTiles": [
      3,
      2
    ],
    "health": 360,
    "garrisonCapacity": 6,
    "roofCapable": true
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
    "roofCapable": false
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
    "roofCapable": false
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
    "roofCapable": false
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
    "roofCapable": false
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
    "roofCapable": false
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
    "roofCapable": false
  },
  "n-1950-village-church": {
    "id": "n-1950-village-church",
    "role": "faith",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      3
    ],
    "health": 440,
    "garrisonCapacity": 0,
    "roofCapable": false
  },
  "n-1950-village-church-snow": {
    "id": "n-1950-village-church-snow",
    "role": "faith",
    "climate": "winter",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      3
    ],
    "health": 440,
    "garrisonCapacity": 0,
    "roofCapable": false
  },
  "n-1950-village-shop": {
    "id": "n-1950-village-shop",
    "role": "shop",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 200,
    "garrisonCapacity": 4,
    "roofCapable": false
  },
  "n-1950-village-shop-snow": {
    "id": "n-1950-village-shop-snow",
    "role": "shop",
    "climate": "winter",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 200,
    "garrisonCapacity": 4,
    "roofCapable": false
  },
  "n-1950-village-grocer": {
    "id": "n-1950-village-grocer",
    "role": "shop",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 200,
    "garrisonCapacity": 4,
    "roofCapable": false
  },
  "n-1950-village-butcher": {
    "id": "n-1950-village-butcher",
    "role": "shop",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 200,
    "garrisonCapacity": 4,
    "roofCapable": false
  },
  "n-1950-village-barn": {
    "id": "n-1950-village-barn",
    "role": "barn",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 240,
    "garrisonCapacity": 4,
    "roofCapable": false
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
    "roofCapable": false
  },
  "n-1950-cemetery-wall": {
    "id": "n-1950-cemetery-wall",
    "role": "cemetery",
    "climate": "shared",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      1
    ],
    "health": 160,
    "garrisonCapacity": 0,
    "roofCapable": false
  },
  "n-1950-alpine-terrace-1": {
    "id": "n-1950-alpine-terrace-1",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 250,
    "garrisonCapacity": 6,
    "roofCapable": false
  },
  "n-1950-alpine-terrace-1-snow": {
    "id": "n-1950-alpine-terrace-1-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 250,
    "garrisonCapacity": 6,
    "roofCapable": false
  },
  "n-1950-alpine-terrace-2": {
    "id": "n-1950-alpine-terrace-2",
    "role": "home",
    "climate": "temperate",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 250,
    "garrisonCapacity": 6,
    "roofCapable": false
  },
  "n-1950-alpine-terrace-2-snow": {
    "id": "n-1950-alpine-terrace-2-snow",
    "role": "home",
    "climate": "winter",
    "category": "homes",
    "sizeTiles": [
      2,
      2
    ],
    "health": 250,
    "garrisonCapacity": 6,
    "roofCapable": false
  },
  "n-1950-doctors-house": {
    "id": "n-1950-doctors-house",
    "role": "clinic",
    "climate": "desert",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 260,
    "garrisonCapacity": 0,
    "roofCapable": false
  },
  "n-1950-doctors-house-green": {
    "id": "n-1950-doctors-house-green",
    "role": "clinic",
    "climate": "temperate",
    "category": "publicAndFaith",
    "sizeTiles": [
      2,
      2
    ],
    "health": 260,
    "garrisonCapacity": 0,
    "roofCapable": false
  },
  "n-1950-bakery": {
    "id": "n-1950-bakery",
    "role": "shop",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 220,
    "garrisonCapacity": 4,
    "roofCapable": false
  },
  "n-1950-bakery-green": {
    "id": "n-1950-bakery-green",
    "role": "shop",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 220,
    "garrisonCapacity": 4,
    "roofCapable": false
  },
  "n-1950-repair-yard": {
    "id": "n-1950-repair-yard",
    "role": "workshop",
    "climate": "desert",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 320,
    "garrisonCapacity": 4,
    "roofCapable": false
  },
  "n-1950-repair-yard-green": {
    "id": "n-1950-repair-yard-green",
    "role": "workshop",
    "climate": "temperate",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 320,
    "garrisonCapacity": 4,
    "roofCapable": false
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
    "roofCapable": true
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
    "roofCapable": false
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
    "roofCapable": true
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
    "roofCapable": false
  },
  "n-1950-guides-hut": {
    "id": "n-1950-guides-hut",
    "role": "guide",
    "climate": "desert",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 190,
    "garrisonCapacity": 4,
    "roofCapable": false
  },
  "n-1950-guides-hut-green": {
    "id": "n-1950-guides-hut-green",
    "role": "guide",
    "climate": "temperate",
    "category": "shopsAndInns",
    "sizeTiles": [
      2,
      2
    ],
    "health": 190,
    "garrisonCapacity": 4,
    "roofCapable": false
  },
  "n-1950-quay": {
    "id": "n-1950-quay",
    "role": "harbour",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 360,
    "garrisonCapacity": 0,
    "roofCapable": false
  },
  "n-1950-boat-shed": {
    "id": "n-1950-boat-shed",
    "role": "harbour",
    "climate": "shared",
    "category": "workFarmsAndStores",
    "sizeTiles": [
      3,
      2
    ],
    "health": 240,
    "garrisonCapacity": 4,
    "roofCapable": false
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
    "roofCapable": false
  }
});

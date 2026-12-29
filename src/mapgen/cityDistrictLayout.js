/**
 * CV18 — Big towns and major cities laid out from districts.
 *
 * Pure deterministic ESM module (zero bare `.json` imports, zero DOM/PIXI deps).
 */

export const BIG_TOWN_MIN_BUILDINGS = 20;
export const BIG_TOWN_MAX_BUILDINGS = 35;
export const MAJOR_CITY_MIN_BUILDINGS = 60;
export const MAJOR_CITY_MAX_BUILDINGS = 90;
export const MAJOR_CITY_MIN_MAP_TILES = 384;

export const MAIN_ROAD_WIDTH = 3; // fits 3x3 builder
export const SIDE_STREET_WIDTH = 2; // fits tanks, not 3x3 builder

const FLAMMABLE_ROLES = new Set(["petrol-station", "fuel-depot", "gasworks", "oil-refinery", "gas-refinery"]);
const UNIQUE_LANDMARKS = Object.freeze([
    "town-hall",
    "cathedral",
    "grand-mosque",
    "parliament",
    "university",
    "stadium",
    "opera-house",
    "zoo",
    "amusement-park",
    "grand-central-station"
]);

function hashSeed(input) {
    let h = 2166136261 >>> 0;
    const s = String(input);
    for (let i = 0; i < s.length; i += 1) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function makeRng(seed) {
    let state = hashSeed(seed);
    return () => {
        let t = (state + 0x6d2b79f5) >>> 0;
        state = t;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function computeEquidistantCenter(mapTiles, playerStarts = []) {
    if (!Array.isArray(playerStarts) || playerStarts.length === 0) {
        return { x: Math.floor(mapTiles / 2), y: Math.floor(mapTiles / 2) };
    }
    const sx = playerStarts.reduce((acc, p) => acc + p.x, 0) / playerStarts.length;
    const sy = playerStarts.reduce((acc, p) => acc + p.y, 0) / playerStarts.length;
    return { x: Math.round(sx), y: Math.round(sy) };
}

function buildEntry(id, role, district, x, y, floors = 2, extra = {}) {
    return {
        id,
        role,
        district,
        x,
        y,
        width: 2,
        height: 2,
        floors,
        flammable: FLAMMABLE_ROLES.has(role),
        targetable: role === "zoo-animal" ? false : true,
        ...extra
    };
}

/** Generate a big town (20-35 buildings of 2-4 floors) on a paved grid. */
export function generateBigTown({
    seed = 1,
    id = "big-town-1",
    center = { x: 96, y: 96 },
    climate = "temperate",
    coastal = false
} = {}) {
    const rng = makeRng(`bt:${seed}:${id}`);
    const count = BIG_TOWN_MIN_BUILDINGS + Math.floor(rng() * (BIG_TOWN_MAX_BUILDINGS - BIG_TOWN_MIN_BUILDINGS + 1));
    const buildings = [];
    const roles = ["town-hall", "railway-station", "factory", "school", "clinic", "fire-station", "police-station", "market", "petrol-station"];

    for (let i = 0; i < count; i += 1) {
        const col = i % 6;
        const row = Math.floor(i / 6);
        const role = i < roles.length ? roles[i] : (i % 3 === 0 ? "shop" : "house");
        const district = role === "factory" ? "work" : (i < 9 ? "centre" : (role === "shop" ? "shops" : "homes"));
        const floors = 2 + Math.floor(rng() * 3); // 2-4 floors
        buildings.push(
            buildEntry(`${id}-b-${i + 1}`, role, district, center.x - 12 + col * 4, center.y - 10 + row * 4, floors)
        );
    }
    if (coastal) {
        buildings[buildings.length - 1].role = "fishing-village";
        buildings[buildings.length - 1].district = "port";
    }

    return {
        id,
        kind: "big-town",
        climate,
        coastal: Boolean(coastal),
        center: { ...center },
        mainRoadWidth: MAIN_ROAD_WIDTH,
        sideStreetWidth: SIDE_STREET_WIDTH,
        gm06TownCount: 1,
        buildings,
        railToEdge: true,
        powerToEdge: true
    };
}

/** Place 1-3 big towns equidistant from the average player starts. */
export function placeBigTownsEquidistant({ seed = 1, mapTiles = 256, playerStarts = [], count = 2, climate = "temperate" } = {}) {
    const clampedCount = Math.max(1, Math.min(3, Math.round(count)));
    const mid = computeEquidistantCenter(mapTiles, playerStarts);
    const radius = clampedCount === 1 ? 0 : Math.floor(mapTiles * 0.12);
    const towns = [];
    for (let i = 0; i < clampedCount; i += 1) {
        const angle = (i / clampedCount) * Math.PI * 2;
        const cx = Math.round(mid.x + Math.cos(angle) * radius);
        const cy = Math.round(mid.y + Math.sin(angle) * radius);
        towns.push(generateBigTown({ seed, id: `bt-${i + 1}`, center: { x: cx, y: cy }, climate }));
    }
    return towns;
}

/**
 * Generate the single major city (60-90 buildings) on maps >= 384x384 tiles.
 * Returns null if `cityEnabled` is false or `mapTiles < 384`.
 */
export function generateMajorCity({
    seed = 1,
    mapTiles = 384,
    playerStarts = [],
    climate = "temperate",
    coastal = false,
    cityEnabled = true,
    windDir = { dx: 1, dy: 0 }
} = {}) {
    if (!cityEnabled || mapTiles < MAJOR_CITY_MIN_MAP_TILES) return null;
    const rng = makeRng(`city:${seed}:${mapTiles}`);
    const center = computeEquidistantCenter(mapTiles, playerStarts);
    const total = MAJOR_CITY_MIN_BUILDINGS + Math.floor(rng() * (MAJOR_CITY_MAX_BUILDINGS - MAJOR_CITY_MIN_BUILDINGS + 1));

    const buildings = [];
    const usedLandmarks = new Set();
    let idx = 1;

    // 1. Centre district with unique landmarks & offices (never two of the same large place).
    const centreRoles = ["town-hall", "cathedral", "parliament", "grand-central-station", "university", "office-building", "company-tower", "bank", "post-office", "department-store", "grand-hotel", "hospital"];
    for (const role of centreRoles) {
        if (UNIQUE_LANDMARKS.includes(role)) {
            if (usedLandmarks.has(role)) continue;
            usedLandmarks.add(role);
        }
        const i = idx - 1;
        buildings.push(buildEntry(`city-b-${idx++}`, role, "centre", center.x - 8 + (i % 4) * 5, center.y - 6 + Math.floor(i / 4) * 5, 4));
    }

    // 2. Days out (1-2 distinct landmarks: zoo with untargetable animals + amusement park / stadium).
    const dayOut = ["zoo", "amusement-park"];
    for (const role of dayOut) {
        if (usedLandmarks.has(role)) continue;
        usedLandmarks.add(role);
        buildings.push(buildEntry(`city-b-${idx++}`, role, "days-out", center.x + 14, center.y - 12 + (role === "zoo" ? 0 : 8), 2));
    }
    const animals = [
        { id: "city-zoo-lion", role: "zoo-animal", x: center.x + 15, y: center.y - 11, targetable: false },
        { id: "city-zoo-deer", role: "zoo-animal", x: center.x + 16, y: center.y - 11, targetable: false }
    ];

    // 3. Industrial & waste district strictly downwind at the edge.
    const edgeSignX = windDir.dx >= 0 ? 1 : -1;
    const edgeSignY = windDir.dy >= 0 ? 1 : 0;
    const workRoles = ["factory", "steelworks", "waste-plant", "gasworks", "petrol-station", "fuel-depot", "warehouse", "scrapyard"];
    workRoles.forEach((role, k) => {
        buildings.push(
            buildEntry(
                `city-b-${idx++}`,
                role,
                "industrial",
                center.x + edgeSignX * 22 + (k % 2) * 4,
                center.y + edgeSignY * 14 - 8 + Math.floor(k / 2) * 5,
                2
            )
        );
    });

    // 4. Optional coastal port district.
    if (coastal) {
        const portKind = ["fishing-village", "industrial-port", "ferry-port"][Math.floor(rng() * 3)];
        buildings.push(buildEntry(`city-b-${idx++}`, portKind, "port", center.x - 24, center.y, 2));
    }

    // 5. Fill remaining slots with homes & shops along paved grid.
    let hCol = 0;
    let hRow = 0;
    while (buildings.length < total) {
        const role = buildings.length % 4 === 0 ? "shop" : (buildings.length % 3 === 0 ? "flats" : "row-house");
        const bx = center.x - 20 + hCol * 4;
        const by = center.y + 12 + hRow * 4;
        buildings.push(buildEntry(`city-b-${idx++}`, role, role === "shop" ? "shops" : "homes", bx, by, role === "flats" ? 4 : 3));
        hCol += 1;
        if (hCol >= 10) {
            hCol = 0;
            hRow += 1;
        }
    }

    const requiredAssetIds = Array.from(new Set(buildings.map((b) => `n-1950-${b.role}`))).sort();
    const streets = [
        { id: "main-ew", kind: "main", width: MAIN_ROAD_WIDTH, fitsBuilder: true, fitsTank: true },
        { id: "main-ns", kind: "main", width: MAIN_ROAD_WIDTH, fitsBuilder: true, fitsTank: true },
        { id: "side-1", kind: "side", width: SIDE_STREET_WIDTH, fitsBuilder: false, fitsTank: true },
        { id: "side-2", kind: "side", width: SIDE_STREET_WIDTH, fitsBuilder: false, fitsTank: true }
    ];

    return {
        id: "major-city-1",
        kind: "major-city",
        climate,
        coastal: Boolean(coastal),
        center,
        mapTiles,
        mainRoadWidth: MAIN_ROAD_WIDTH,
        sideStreetWidth: SIDE_STREET_WIDTH,
        streets,
        buildings,
        animals,
        uniqueLandmarks: Array.from(usedLandmarks),
        gm06TownCount: 1,
        railToEdge: true,
        powerToEdge: true,
        requiredAssetIds
    };
}

/** Off-screen city rides and lamps stop animating outside the active viewport (P02/P05). */
export function isCityPropAnimated(prop, viewport) {
    if (!prop || !viewport) return false;
    return prop.x >= viewport.x && prop.x <= viewport.x + viewport.width
        && prop.y >= viewport.y && prop.y <= viewport.y + viewport.height;
}

export function serializeCityLayout(city) {
    return JSON.parse(JSON.stringify(city));
}

export function restoreCityLayout(saved) {
    if (!saved || typeof saved !== "object") return null;
    return JSON.parse(JSON.stringify(saved));
}

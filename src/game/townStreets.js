/**
 * TW39 — You draw the streets, and people build along them.
 *
 * Pure deterministic module: zero bare `.json` imports, zero PIXI or DOM deps,
 * so HeadlessMatchRunner runs cleanly in native Node ESM workers.
 *
 * Mirrors TW01 / TW19 / TW27 / TW31 / TW44 constants directly; `checkTown`
 * invariants are verified in Jest (`src/game/__tests__/townStreets.test.js`).
 */

export const STREET_WIDTHS = Object.freeze([1, 2, 3]);
export const ZONE_TYPES = Object.freeze(["homes", "shops", "workshops", "free", "nothing"]);
export const HOME_TIERS = Object.freeze(["tent", "house", "row-house", "flats", "high-block"]);

export const CREW_CAPS = Object.freeze({
    camp: 1,
    village: 1,
    "small-town": 2,
    "big-town": 3,
    city: 5,
    "major-city": 5
});

export const MIN_ARMY_BASE_DISTANCE = 12;
export const MIN_SEAM_DISTANCE = 4;
export const MIN_WAY_CLEARANCE = 1;
export const AI_GROWTH_PAUSE_SEC = 360; // TW31 base pause (6 min) for computer-led towns
export const DEMOLISH_REFUND_RATIO = 0.5;
export const MAX_BUILDABLE_SLOPE = 2;
export const DIRTY_WORK_AVOID_RADIUS = 8;

export const HOME_TIER_CAPACITY = Object.freeze({
    tent: 4,
    house: 5,
    "row-house": 8,
    flats: 12,
    "high-block": 30
});

export const HOME_TIER_PLAN = Object.freeze({
    tent: "tents-and-kitchen",
    house: "solid-homes",
    "row-house": "rows-and-gardens",
    flats: "flats",
    "high-block": "high-blocks"
});

export const HOME_TIER_DEMAND_THRESHOLD = Object.freeze({
    tent: 0,
    house: 0.35,
    "row-house": 0.55,
    flats: 0.72,
    "high-block": 0.88
});

export const BUILDING_SPECS = Object.freeze({
    tent: { category: "homes", size: 2, zone: "homes", cost: { concrete: 4, timber: 4, coin: 4 }, buildSec: 25, workers: 0, dirty: false },
    house: { category: "homes", size: 2, zone: "homes", cost: { concrete: 12, timber: 6, coin: 12 }, buildSec: 60, workers: 0, dirty: false },
    "row-house": { category: "homes", size: 2, zone: "homes", cost: { concrete: 20, timber: 8, coin: 18 }, buildSec: 90, workers: 0, dirty: false },
    flats: { category: "homes", size: 2, zone: "homes", cost: { concrete: 34, timber: 10, coin: 28 }, buildSec: 120, workers: 0, dirty: false },
    "high-block": { category: "homes", size: 2, zone: "homes", cost: { concrete: 60, timber: 12, coin: 48 }, buildSec: 160, workers: 0, dirty: false },
    shop: { category: "shopsAndInns", size: 2, zone: "shops", cost: { concrete: 14, timber: 6, coin: 16 }, buildSec: 70, workers: 2, dirty: false },
    bakery: { category: "shopsAndInns", size: 2, zone: "shops", cost: { concrete: 12, timber: 6, coin: 14 }, buildSec: 70, workers: 2, dirty: false },
    cafe: { category: "shopsAndInns", size: 2, zone: "shops", cost: { concrete: 12, timber: 6, coin: 14 }, buildSec: 65, workers: 2, dirty: false },
    inn: { category: "shopsAndInns", size: 2, zone: "shops", cost: { concrete: 16, timber: 8, coin: 18 }, buildSec: 85, workers: 3, dirty: false },
    market: { category: "shopsAndInns", size: 2, zone: "shops", cost: { concrete: 18, timber: 10, coin: 20 }, buildSec: 90, workers: 4, dirty: false },
    workshop: { category: "workFarmsAndStores", size: 2, zone: "workshops", cost: { concrete: 16, timber: 8, coin: 18 }, buildSec: 85, workers: 4, dirty: false },
    farm: { category: "workFarmsAndStores", size: 2, zone: "workshops", cost: { concrete: 10, timber: 6, coin: 10 }, buildSec: 75, workers: 3, dirty: false },
    warehouse: { category: "workFarmsAndStores", size: 2, zone: "workshops", cost: { concrete: 18, timber: 10, coin: 18 }, buildSec: 90, workers: 3, dirty: false },
    factory: { category: "workFarmsAndStores", size: 2, zone: "workshops", cost: { concrete: 26, timber: 10, coin: 28 }, buildSec: 120, workers: 8, dirty: true },
    quay: { category: "workFarmsAndStores", size: 2, zone: "workshops", cost: { concrete: 18, timber: 12, coin: 20 }, buildSec: 95, workers: 3, dirty: false, waterfront: true },
    "town-mine": { category: "workFarmsAndStores", size: 2, zone: "workshops", cost: { concrete: 26, timber: 10, coin: 26 }, buildSec: 120, workers: 6, dirty: true, isTownMine: true },
    "coal-gallery": { category: "workFarmsAndStores", size: 2, zone: "workshops", cost: { concrete: 20, timber: 12, coin: 20 }, buildSec: 100, workers: 6, dirty: true, isTownMine: true },
    well: { category: "publicAndFaith", size: 2, zone: "free", cost: { concrete: 8, timber: 2, coin: 8 }, buildSec: 45, workers: 0, dirty: false },
    "water-supply": { category: "publicAndFaith", size: 2, zone: "free", cost: { concrete: 14, timber: 4, coin: 14 }, buildSec: 65, workers: 1, dirty: false },
    "town-hall": { category: "publicAndFaith", size: 2, zone: "free", cost: { concrete: 24, timber: 10, coin: 26 }, buildSec: 110, workers: 3, dirty: false },
    school: { category: "publicAndFaith", size: 2, zone: "free", cost: { concrete: 18, timber: 8, coin: 18 }, buildSec: 90, workers: 3, dirty: false },
    clinic: { category: "publicAndFaith", size: 2, zone: "free", cost: { concrete: 18, timber: 6, coin: 20 }, buildSec: 95, workers: 3, dirty: false },
    hospital: { category: "publicAndFaith", size: 2, zone: "free", cost: { concrete: 30, timber: 10, coin: 36 }, buildSec: 150, workers: 6, dirty: false },
    faith: { category: "publicAndFaith", size: 2, zone: "free", cost: { concrete: 16, timber: 8, coin: 16 }, buildSec: 85, workers: 1, dirty: false },
    "fire-station": { category: "publicAndFaith", size: 2, zone: "free", cost: { concrete: 20, timber: 6, coin: 22 }, buildSec: 90, workers: 3, dirty: false },
    "police-station": { category: "publicAndFaith", size: 2, zone: "free", cost: { concrete: 18, timber: 6, coin: 18 }, buildSec: 90, workers: 3, dirty: false },
    "main-station": { category: "workFarmsAndStores", size: 2, zone: "workshops", cost: { concrete: 32, timber: 12, coin: 34 }, buildSec: 130, workers: 5, dirty: false },
    park: { category: "daysOut", size: 2, zone: "free", cost: { concrete: 6, timber: 4, coin: 10 }, buildSec: 50, workers: 0, dirty: false }
});

const DIRTY_ROLES = new Set([
    "factory", "coal-plant", "gasworks", "waste-plant", "steelworks",
    "chemical-works", "scrapyard", "fuel-depot", "rail-yard", "dirty-work",
    "town-mine", "coal-gallery"
]);

const TOWN_MINE_ROLES = new Set(["town-mine", "coal-gallery", "mine", "town-pit", "winding-tower"]);

const DEFAULT_KNOWN_PLANS = Object.freeze([
    "tents-and-kitchen",
    "solid-homes",
    "gathering",
    "wells",
    "builders-yard",
    "first-aid",
    "place-to-meet",
    "cart-tracks"
]);

const REGIONAL_VARIANTS = Object.freeze({
    temperate: { house: "cottage", "row-house": "row-house", shop: "grocer", faith: "village-church" },
    desert: { house: "desert-house", "row-house": "courtyard-house", shop: "bazaar-stall", faith: "mosque" },
    winter: { house: "chalet", "row-house": "timber-row", shop: "bakery", faith: "chapel" }
});

const FENCE_BY_CLIMATE = Object.freeze({
    temperate: "hedge",
    desert: "mudbrick-wall",
    winter: "split-rail"
});

function hashSeed(input) {
    let h = 2166136261 >>> 0;
    const str = String(input);
    for (let i = 0; i < str.length; i += 1) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function nextRand(state) {
    let t = (state.rngState + 0x6d2b79f5) >>> 0;
    state.rngState = t;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function tileKey(x, y) {
    return `${x},${y}`;
}

function parseTileKey(key) {
    const [xs, ys] = key.split(",");
    return { x: Number(xs), y: Number(ys) };
}

function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
}

function isWaterTile(map, x, y) {
    if (!map) return false;
    if (typeof map.isWater === "function") return Boolean(map.isWater(x, y));
    if (map.waterTiles instanceof Set) return map.waterTiles.has(tileKey(x, y));
    if (Array.isArray(map.waterTiles)) {
        return map.waterTiles.some((t) => t.x === x && t.y === y);
    }
    return false;
}

function getElevation(map, x, y) {
    if (!map) return 0;
    if (typeof map.getHeight === "function") return Number(map.getHeight(x, y)) || 0;
    if (typeof map.elevationAt === "function") return Number(map.elevationAt(x, y)) || 0;
    if (map.elevations && typeof map.elevations === "object") {
        return Number(map.elevations[tileKey(x, y)]) || 0;
    }
    return 0;
}

function isBlockedTile(map, x, y) {
    if (!map) return false;
    if (typeof map.isBlocked === "function") return Boolean(map.isBlocked(x, y));
    if (map.blockedTiles instanceof Set) return map.blockedTiles.has(tileKey(x, y));
    if (Array.isArray(map.blockedTiles)) {
        return map.blockedTiles.some((t) => t.x === x && t.y === y);
    }
    return false;
}

function isProtectedWayTile(map, x, y) {
    if (!map) return false;
    if (typeof map.isWay === "function") return Boolean(map.isWay(x, y));
    if (map.wayTiles instanceof Set) return map.wayTiles.has(tileKey(x, y));
    if (Array.isArray(map.wayTiles)) {
        return map.wayTiles.some((t) => t.x === x && t.y === y);
    }
    return false;
}

function getMapBounds(map) {
    const width = Number.isFinite(map?.width) ? map.width : 128;
    const height = Number.isFinite(map?.height) ? map.height : 128;
    return { width, height };
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function facingFromVector(dx, dy) {
    // M58: 8-way cardinal/diagonal facing turned directly toward the street.
    const angleRad = Math.atan2(dy, dx);
    const angleDeg = ((Math.round((angleRad * 180) / Math.PI) % 360) + 360) % 360;
    const dirs = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];
    const idx = Math.round(angleDeg / 45) % 8;
    return { angleDeg, direction: dirs[idx], dx: Math.sign(dx), dy: Math.sign(dy) };
}

function normalizeStep(step) {
    if (step === "major-city") return "city";
    return CREW_CAPS[step] ? step : "camp";
}

export function getCrewCap(step) {
    return CREW_CAPS[normalizeStep(step)] || 1;
}

export function resolveBuildingVariant(role, region = "temperate") {
    const table = REGIONAL_VARIANTS[region] || REGIONAL_VARIANTS.temperate;
    return table[role] || role;
}

export function createTownStreetState({
    townId = "town-1",
    seed = 1,
    region = "temperate",
    step = "camp",
    isPlayerLed = true,
    origin = { x: 32, y: 32 },
    knownPlans = null,
    stock = null,
    population = 20,
    demand = 0.5,
    need = null,
    map = null
} = {}) {
    const plans = Array.isArray(knownPlans) ? Array.from(new Set(knownPlans)) : [...DEFAULT_KNOWN_PLANS];
    return {
        townId,
        seed,
        rngState: hashSeed(`${townId}:${seed}`),
        region,
        step: normalizeStep(step),
        isPlayerLed: Boolean(isPlayerLed),
        origin: { x: Math.round(origin.x), y: Math.round(origin.y) },
        knownPlans: plans,
        stock: {
            concrete: Number.isFinite(stock?.concrete) ? stock.concrete : 600,
            timber: Number.isFinite(stock?.timber) ? stock.timber : 400,
            coin: Number.isFinite(stock?.coin) ? stock.coin : 600
        },
        population: Math.max(0, Math.round(population)),
        demand: Math.max(0, Math.min(1, Number(demand) || 0)),
        need: need ? { ...need } : { homes: 1, shops: 0.4, workshops: 0.4 },
        nextStreetNum: 1,
        nextPlotNum: 1,
        nextBuildingNum: 1,
        nextHouseholdNum: 1,
        streets: [],
        streetTiles: [],
        bridgeTiles: [],
        plots: [],
        buildings: [],
        households: [],
        activeBuilds: [],
        keptStreets: [],
        protectedBuildings: [],
        aiPauseTimerSec: 0,
        elapsedSec: 0,
        history: [],
        mapWidth: map?.width || 128,
        mapHeight: map?.height || 128
    };
}

function getStreetTileSet(state) {
    return new Set(state.streetTiles);
}

function hasStreetTile(tileSet, x, y) {
    return tileSet.has(tileKey(x, y));
}

function footprintOverlapsStreet(state, x, y, width, height) {
    const set = getStreetTileSet(state);
    for (let dy = 0; dy < height; dy += 1) {
        for (let dx = 0; dx < width; dx += 1) {
            if (set.has(tileKey(x + dx, y + dy))) return true;
        }
    }
    return false;
}

function footprintOverlapsBuilding(state, x, y, width, height, ignoreBuildingId = null) {
    for (const b of state.buildings) {
        if (b.id === ignoreBuildingId || b.demolished) continue;
        if (rectsOverlap(x, y, width, height, b.x, b.y, b.width, b.height)) return true;
    }
    for (const job of state.activeBuilds) {
        if (job.kind === "upgrade") continue;
        if (rectsOverlap(x, y, width, height, job.x, job.y, job.width, job.height)) return true;
    }
    return false;
}

function isAdjacentToWater(map, x, y, width, height) {
    if (!map) return false;
    for (let ty = y - 1; ty <= y + height; ty += 1) {
        for (let tx = x - 1; tx <= x + width; tx += 1) {
            const inside = tx >= x && tx < x + width && ty >= y && ty < y + height;
            if (inside) continue;
            if (isWaterTile(map, tx, ty)) return true;
        }
    }
    return false;
}

function footprintSlope(map, x, y, width, height) {
    if (!map) return 0;
    let minE = Infinity;
    let maxE = -Infinity;
    for (let dy = 0; dy < height; dy += 1) {
        for (let dx = 0; dx < width; dx += 1) {
            const e = getElevation(map, x + dx, y + dy);
            if (e < minE) minE = e;
            if (e > maxE) maxE = e;
        }
    }
    return Number.isFinite(minE) && Number.isFinite(maxE) ? maxE - minE : 0;
}

function computeStreetLine(start, end) {
    const sx = Math.round(start.x);
    const sy = Math.round(start.y);
    const ex = Math.round(end.x);
    const ey = Math.round(end.y);
    const tiles = [];
    let x = sx;
    let y = sy;
    const stepX = ex >= sx ? 1 : -1;
    const stepY = ey >= sy ? 1 : -1;
    // Orthogonal L-shaped / straight segments keep plots clean and street-aligned.
    while (x !== ex) {
        tiles.push({ x, y });
        x += stepX;
    }
    while (y !== ey) {
        tiles.push({ x, y });
        y += stepY;
    }
    tiles.push({ x: ex, y: ey });
    return tiles;
}

function expandStreetTiles(centerTiles, width) {
    const seen = new Set();
    const out = [];
    const halfLow = width === 3 ? -1 : 0;
    const halfHigh = width === 1 ? 0 : 1;
    for (let i = 0; i < centerTiles.length; i += 1) {
        const cur = centerTiles[i];
        const prev = i > 0 ? centerTiles[i - 1] : centerTiles[Math.min(1, centerTiles.length - 1)];
        const dirY = Math.sign(cur.y - prev.y);
        // Perpendicular expansion vector
        const px = dirY !== 0 ? 1 : 0;
        const py = dirY !== 0 ? 0 : 1;
        for (let offset = halfLow; offset <= halfHigh; offset += 1) {
            const tx = cur.x + px * offset;
            const ty = cur.y + py * offset;
            const k = tileKey(tx, ty);
            if (!seen.has(k)) {
                seen.add(k);
                out.push({ x: tx, y: ty });
            }
        }
    }
    return out;
}

function streetJoinsNetwork(existingSet, candidateTiles) {
    if (existingSet.size === 0) return true;
    for (const t of candidateTiles) {
        if (
            existingSet.has(tileKey(t.x, t.y)) ||
            existingSet.has(tileKey(t.x + 1, t.y)) ||
            existingSet.has(tileKey(t.x - 1, t.y)) ||
            existingSet.has(tileKey(t.x, t.y + 1)) ||
            existingSet.has(tileKey(t.x, t.y - 1))
        ) {
            return true;
        }
    }
    return false;
}

function checkPlotFits(state, x, y, width, height, map) {
    const { width: mw, height: mh } = getMapBounds(map || { width: state.mapWidth, height: state.mapHeight });
    if (x < 0 || y < 0 || x + width > mw || y + height > mh) return false;
    if (footprintOverlapsStreet(state, x, y, width, height)) return false;
    for (let dy = 0; dy < height; dy += 1) {
        for (let dx = 0; dx < width; dx += 1) {
            const tx = x + dx;
            const ty = y + dy;
            if (isWaterTile(map, tx, ty)) return false;
            if (isBlockedTile(map, tx, ty)) return false;
            if (isProtectedWayTile(map, tx, ty)) return false;
        }
    }
    if (footprintSlope(map, x, y, width, height) > MAX_BUILDABLE_SLOPE) return false;
    for (const p of state.plots) {
        if (rectsOverlap(x, y, width, height, p.x, p.y, p.width, p.height)) return false;
    }
    if (footprintOverlapsBuilding(state, x, y, width, height)) return false;
    // Respect TW19 army base distance for generated plots too.
    if (Array.isArray(map?.armyBases)) {
        const cx = x + width / 2;
        const cy = y + height / 2;
        for (const base of map.armyBases) {
            if (dist(cx, cy, base.x, base.y) < MIN_ARMY_BASE_DISTANCE) return false;
        }
    }
    return true;
}

function generatePlotsForStreet(state, street, centerTiles, map) {
    const plotSize = 2;
    const halfLow = street.width === 3 ? -1 : 0;
    const halfHigh = street.width === 1 ? 0 : 1;
    const created = [];
    const streetSet = getStreetTileSet(state);

    for (let i = 0; i < centerTiles.length; i += 1) {
        const cur = centerTiles[i];
        const next = centerTiles[i + 1] || cur;
        const prev = centerTiles[i - 1] || cur;
        const dirX = Math.sign(next.x - prev.x) || 0;
        const dirY = Math.sign(next.y - prev.y) || 0;
        // Skip exact corner pivot overlap; adjacent straight segments place corner plots cleanly.
        const isHoriz = dirX !== 0 && dirY === 0;
        const isVert = dirY !== 0 && dirX === 0;
        if (!isHoriz && !isVert && i > 0 && i < centerTiles.length - 1) continue;

        const alongX = isVert ? 0 : 1;
        const alongY = isVert ? 1 : 0;
        const perpX = isVert ? 1 : 0;
        const perpY = isVert ? 0 : 1;

        for (const side of ["left", "right"]) {
            const sideSign = side === "left" ? -1 : 1;
            const zone = side === "left" ? street.zones.left : street.zones.right;
            const edgeOffset = sideSign < 0 ? halfLow - plotSize : halfHigh + 1;
            const px = cur.x + perpX * edgeOffset;
            const py = cur.y + perpY * edgeOffset;

            // Only emit plots along clean street edges (front faces street tiles).
            if (!checkPlotFits(state, px, py, plotSize, plotSize, map)) continue;

            // Confirm at least one tile on the street-facing edge touches the street.
            const frontOffset = sideSign < 0 ? plotSize : -1;
            let touchesStreet = false;
            for (let k = 0; k < plotSize; k += 1) {
                const fx = px + perpX * frontOffset + alongX * k;
                const fy = py + perpY * frontOffset + alongY * k;
                if (hasStreetTile(streetSet, fx, fy)) {
                    touchesStreet = true;
                    break;
                }
            }
            if (!touchesStreet) continue;

            const facing = facingFromVector(-perpX * sideSign, -perpY * sideSign);
            const plot = {
                id: `plot-${state.nextPlotNum++}`,
                streetId: street.id,
                side,
                zone,
                x: px,
                y: py,
                width: plotSize,
                height: plotSize,
                facing: facing.direction,
                facingDeg: facing.angleDeg,
                onSlope: footprintSlope(map, px, py, plotSize, plotSize) > 0,
                waterfront: isAdjacentToWater(map, px, py, plotSize, plotSize),
                fence: FENCE_BY_CLIMATE[state.region] || "hedge",
                buildingId: null
            };
            state.plots.push(plot);
            created.push(plot);
        }
    }
    return created;
}

/**
 * Draw a 1-, 2-, or 3-tile street from `start` to `end`.
 * Must connect to existing streets (unless it is the first street in the town).
 * Bridges across water require `allowBridge` or unlocked `"bridges"`/`"gravel-roads"` plan.
 */
export function drawStreet(state, {
    start,
    end,
    width = 1,
    allowBridge = false,
    leftZone = "homes",
    rightZone = "homes",
    map = null
} = {}) {
    if (!STREET_WIDTHS.includes(width)) {
        return { ok: false, reason: `Street width must be 1, 2, or 3 tiles (got ${width})` };
    }
    if (!ZONE_TYPES.includes(leftZone) || !ZONE_TYPES.includes(rightZone)) {
        return { ok: false, reason: "Invalid street side zone" };
    }
    if (!start || !end) {
        return { ok: false, reason: "Street start and end are required" };
    }
    const { width: mw, height: mh } = getMapBounds(map || { width: state.mapWidth, height: state.mapHeight });
    const centerTiles = computeStreetLine(start, end);
    const expanded = expandStreetTiles(centerTiles, width);

    for (const t of expanded) {
        if (t.x < 0 || t.y < 0 || t.x >= mw || t.y >= mh) {
            return { ok: false, reason: "Street leaves map bounds" };
        }
        if (isBlockedTile(map, t.x, t.y)) {
            return { ok: false, reason: `Blocked ground at (${t.x}, ${t.y})` };
        }
    }

    const canBridge = Boolean(
        allowBridge ||
        state.knownPlans.includes("bridges") ||
        state.knownPlans.includes("gravel-roads")
    );
    const bridgeTiles = [];
    for (const t of expanded) {
        if (isWaterTile(map, t.x, t.y)) {
            if (!canBridge) {
                return { ok: false, reason: `Water at (${t.x}, ${t.y}) requires a bridge plan` };
            }
            bridgeTiles.push(tileKey(t.x, t.y));
        }
    }

    // Refuse steep climbs along the centerline.
    for (let i = 1; i < centerTiles.length; i += 1) {
        const diff = Math.abs(
            getElevation(map, centerTiles[i].x, centerTiles[i].y) -
            getElevation(map, centerTiles[i - 1].x, centerTiles[i - 1].y)
        );
        if (diff > MAX_BUILDABLE_SLOPE) {
            return { ok: false, reason: `Slope too steep at (${centerTiles[i].x}, ${centerTiles[i].y})` };
        }
    }

    // Refuse army-base overlap.
    if (Array.isArray(map?.armyBases)) {
        for (const t of expanded) {
            for (const base of map.armyBases) {
                if (dist(t.x, t.y, base.x, base.y) < 3) {
                    return { ok: false, reason: "Street enters an army base" };
                }
            }
        }
    }

    const existingSet = getStreetTileSet(state);
    if (!streetJoinsNetwork(existingSet, expanded)) {
        return { ok: false, reason: "New street must join an existing street" };
    }

    // Street can never overwrite an existing building footprint.
    for (const t of expanded) {
        if (footprintOverlapsBuilding(state, t.x, t.y, 1, 1)) {
            return { ok: false, reason: `Building occupies (${t.x}, ${t.y})` };
        }
    }

    const streetId = `street-${state.nextStreetNum++}`;
    const street = {
        id: streetId,
        width,
        start: { x: Math.round(start.x), y: Math.round(start.y) },
        end: { x: Math.round(end.x), y: Math.round(end.y) },
        length: centerTiles.length,
        tiles: expanded.map((t) => tileKey(t.x, t.y)),
        bridgeTiles,
        zones: { left: leftZone, right: rightZone },
        kept: false
    };
    state.streets.push(street);
    for (const k of street.tiles) {
        if (!existingSet.has(k)) {
            existingSet.add(k);
            state.streetTiles.push(k);
        }
    }
    const existingBridges = new Set(state.bridgeTiles);
    for (const k of bridgeTiles) {
        if (!existingBridges.has(k)) {
            existingBridges.add(k);
            state.bridgeTiles.push(k);
        }
    }

    // Remove any unoccupied plots that got covered by widening/joining streets.
    state.plots = state.plots.filter((p) => {
        if (p.buildingId) return true;
        return !footprintOverlapsStreet(state, p.x, p.y, p.width, p.height);
    });

    const newPlots = generatePlotsForStreet(state, street, centerTiles, map);
    state.history.push({ t: state.elapsedSec, kind: "street", streetId, width, plots: newPlots.length });
    return { ok: true, street, plots: newPlots, bridges: bridgeTiles.length };
}

/** Mark one or both sides of a street (`homes | shops | workshops | free | nothing`). */
export function markStreetSide(state, streetId, side, zoneType) {
    if (!ZONE_TYPES.includes(zoneType)) {
        return { ok: false, reason: `Unknown zone type "${zoneType}"` };
    }
    const street = state.streets.find((s) => s.id === streetId);
    if (!street) return { ok: false, reason: `Unknown street "${streetId}"` };
    const sides = side === "both" ? ["left", "right"] : [side];
    for (const s of sides) {
        if (s !== "left" && s !== "right") {
            return { ok: false, reason: `Invalid side "${s}" (expected left, right, or both)` };
        }
        street.zones[s] = zoneType;
    }
    for (const p of state.plots) {
        if (p.streetId === streetId && sides.includes(p.side)) {
            p.zone = zoneType;
        }
    }
    return { ok: true, street };
}

export function setStreetKept(state, streetId, kept = true) {
    const street = state.streets.find((s) => s.id === streetId);
    if (!street) return { ok: false, reason: `Unknown street "${streetId}"` };
    street.kept = Boolean(kept);
    const set = new Set(state.keptStreets);
    if (kept) set.add(streetId);
    else set.delete(streetId);
    state.keptStreets = Array.from(set);
    return { ok: true, street };
}

export function setBuildingProtected(state, buildingId, isProtected = true) {
    const b = state.buildings.find((x) => x.id === buildingId && !x.demolished);
    if (!b) return { ok: false, reason: `Unknown building "${buildingId}"` };
    b.protected = Boolean(isProtected);
    const set = new Set(state.protectedBuildings);
    if (isProtected) set.add(buildingId);
    else set.delete(buildingId);
    state.protectedBuildings = Array.from(set);
    return { ok: true, building: b };
}

/**
 * Shared placement validator used by EVERY manual and automatic building placement.
 * Returns `{ ok, reason, redGround }` so UI placement previews can explain red tiles.
 */
export function checkBuildingPlacement(state, {
    role = "house",
    x,
    y,
    width = null,
    height = null,
    requiresWaterfront = false,
    requiredPlan = null,
    map = null
} = {}) {
    const spec = BUILDING_SPECS[role] || { size: 2, category: "workFarmsAndStores", dirty: DIRTY_ROLES.has(role) };
    const w = Number.isFinite(width) ? width : spec.size;
    const h = Number.isFinite(height) ? height : spec.size;
    const { width: mw, height: mh } = getMapBounds(map || { width: state.mapWidth, height: state.mapHeight });

    if (requiredPlan && !state.knownPlans.includes(requiredPlan)) {
        return { ok: false, reason: `Plan "${requiredPlan}" is not known yet`, redGround: true };
    }
    if (x < 0 || y < 0 || x + w > mw || y + h > mh) {
        return { ok: false, reason: "Out of map bounds", redGround: true };
    }
    if (footprintOverlapsStreet(state, x, y, w, h)) {
        return { ok: false, reason: "Cannot block a street", redGround: true };
    }
    if (footprintOverlapsBuilding(state, x, y, w, h)) {
        return { ok: false, reason: "Ground is already occupied", redGround: true };
    }
    for (let dy = 0; dy < h; dy += 1) {
        for (let dx = 0; dx < w; dx += 1) {
            const tx = x + dx;
            const ty = y + dy;
            if (isWaterTile(map, tx, ty)) {
                return { ok: false, reason: "Cannot build on water", redGround: true };
            }
            if (isBlockedTile(map, tx, ty)) {
                return { ok: false, reason: "Blocked ground", redGround: true };
            }
            if (isProtectedWayTile(map, tx, ty)) {
                return { ok: false, reason: "Cannot close a road or way", redGround: true };
            }
        }
    }
    if (footprintSlope(map, x, y, w, h) > MAX_BUILDABLE_SLOPE) {
        return { ok: false, reason: "Ground is too steep", redGround: true };
    }

    const cx = x + w / 2;
    const cy = y + h / 2;

    // TW19 distance rules hold for everybody (player and AI alike).
    if (Array.isArray(map?.armyBases)) {
        for (const base of map.armyBases) {
            if (dist(cx, cy, base.x, base.y) < MIN_ARMY_BASE_DISTANCE) {
                return {
                    ok: false,
                    reason: `Too close to army base (must be at least ${MIN_ARMY_BASE_DISTANCE} tiles away)`,
                    redGround: true
                };
            }
        }
    }

    // TW44 exception: the town's own mine MAY be placed on/beside a seam.
    const isTownMine = Boolean(spec.isTownMine || TOWN_MINE_ROLES.has(role));
    if (!isTownMine && Array.isArray(map?.seams)) {
        for (const seam of map.seams) {
            if (dist(cx, cy, seam.x, seam.y) < MIN_SEAM_DISTANCE) {
                return {
                    ok: false,
                    reason: "Reserved resource seam (only the town's own mine may sit here)",
                    redGround: true
                };
            }
        }
    }

    // Never close an existing main road or passage.
    if (Array.isArray(map?.mainWays)) {
        for (const way of map.mainWays) {
            if (dist(cx, cy, way.x, way.y) < MIN_WAY_CLEARANCE + Math.max(w, h) / 2) {
                return { ok: false, reason: "Must leave main way open", redGround: true };
            }
        }
    }

    const needWaterfront = Boolean(requiresWaterfront || spec.waterfront);
    if (needWaterfront && !isAdjacentToWater(map, x, y, w, h)) {
        return { ok: false, reason: "Must be built beside water", redGround: true };
    }

    return { ok: true, reason: null, redGround: false };
}

function canAfford(stock, cost) {
    return (stock.concrete >= (cost.concrete || 0))
        && (stock.timber >= (cost.timber || 0))
        && (stock.coin >= (cost.coin || 0));
}

function spendStock(stock, cost) {
    stock.concrete = Math.max(0, stock.concrete - (cost.concrete || 0));
    stock.timber = Math.max(0, stock.timber - (cost.timber || 0));
    stock.coin = Math.max(0, stock.coin - (cost.coin || 0));
}

function refundStock(stock, cost, ratio = DEMOLISH_REFUND_RATIO) {
    const refund = {
        concrete: Math.floor((cost.concrete || 0) * ratio),
        timber: Math.floor((cost.timber || 0) * ratio),
        coin: Math.floor((cost.coin || 0) * ratio)
    };
    stock.concrete += refund.concrete;
    stock.timber += refund.timber;
    stock.coin += refund.coin;
    return refund;
}

function createBuildingRecord(state, { role, x, y, width, height, facing = "S", plotId = null, streetId = null, map = null, owner = "town" }) {
    const spec = BUILDING_SPECS[role] || BUILDING_SPECS.house;
    const isHome = spec.category === "homes";
    const id = `b-${state.nextBuildingNum++}`;
    const b = {
        id,
        role,
        variant: resolveBuildingVariant(role, state.region),
        category: spec.category,
        x,
        y,
        width,
        height,
        facing,
        frontClear: true,
        onSlope: footprintSlope(map, x, y, width, height) > 0,
        waterfront: isAdjacentToWater(map, x, y, width, height),
        dirty: Boolean(spec.dirty || DIRTY_ROLES.has(role)),
        capacity: isHome ? (HOME_TIER_CAPACITY[role] || 5) : 0,
        occupants: 0,
        workers: spec.workers || 0,
        cost: { ...spec.cost },
        plotId,
        streetId,
        owner,
        protected: false,
        demolished: false
    };
    return b;
}

/**
 * Manually place any civic building (well, hall, school, clinic, works, station,
 * park, town mine) or any house by hand using the shared placement check.
 */
export function placeTownBuilding(state, {
    role = "well",
    x,
    y,
    facing = "S",
    plotId = null,
    map = null,
    immediate = false,
    owner = "player"
} = {}) {
    const spec = BUILDING_SPECS[role] || BUILDING_SPECS.house;
    const check = checkBuildingPlacement(state, {
        role,
        x,
        y,
        width: spec.size,
        height: spec.size,
        map
    });
    if (!check.ok) return { ok: false, reason: check.reason, redGround: true };
    if (!canAfford(state.stock, spec.cost)) {
        return { ok: false, reason: "Not enough materials", redGround: false };
    }
    if (!immediate && state.activeBuilds.length >= getCrewCap(state.step)) {
        return { ok: false, reason: "All building crews are busy", redGround: false };
    }

    spendStock(state.stock, spec.cost);
    const linkedPlot = plotId ? state.plots.find((p) => p.id === plotId) : null;
    const resolvedFacing = linkedPlot ? linkedPlot.facing : facing;
    if (immediate) {
        const building = createBuildingRecord(state, {
            role,
            x,
            y,
            width: spec.size,
            height: spec.size,
            facing: resolvedFacing,
            plotId: linkedPlot ? linkedPlot.id : null,
            streetId: linkedPlot ? linkedPlot.streetId : null,
            map,
            owner
        });
        state.buildings.push(building);
        if (linkedPlot) linkedPlot.buildingId = building.id;
        state.history.push({ t: state.elapsedSec, kind: "build", buildingId: building.id, role, owner });
        return { ok: true, building };
    }

    const job = {
        id: `job-${state.nextBuildingNum++}`,
        kind: "new",
        role,
        x,
        y,
        width: spec.size,
        height: spec.size,
        facing: resolvedFacing,
        plotId: linkedPlot ? linkedPlot.id : null,
        streetId: linkedPlot ? linkedPlot.streetId : null,
        remainingSec: spec.buildSec,
        totalSec: spec.buildSec,
        cost: { ...spec.cost },
        owner
    };
    state.activeBuilds.push(job);
    return { ok: true, job };
}

/**
 * Demolish a building: first relocate residents into other free homes,
 * then return 50% of its material cost to town stock and free its plot.
 */
export function demolishBuilding(state, buildingId) {
    const b = state.buildings.find((x) => x.id === buildingId && !x.demolished);
    if (!b) return { ok: false, reason: `Unknown building "${buildingId}"` };
    if (b.protected) return { ok: false, reason: "Building is protected" };

    let relocated = 0;
    let unhoused = 0;
    if (b.occupants > 0) {
        let toMove = b.occupants;
        const otherHomes = state.buildings.filter(
            (h) => !h.demolished && h.id !== b.id && h.category === "homes" && h.occupants < h.capacity
        );
        for (const home of otherHomes) {
            if (toMove <= 0) break;
            const space = home.capacity - home.occupants;
            const moved = Math.min(space, toMove);
            home.occupants += moved;
            toMove -= moved;
            relocated += moved;
        }
        unhoused = toMove;
        b.occupants = 0;

        // Re-link any households assigned to this home.
        for (const hh of state.households) {
            if (hh.homeId === b.id) {
                const target = otherHomes.find((h) => h.occupants > 0);
                hh.homeId = target ? target.id : null;
            }
        }
    }

    const refund = refundStock(state.stock, b.cost || {}, DEMOLISH_REFUND_RATIO);
    b.demolished = true;
    if (b.plotId) {
        const plot = state.plots.find((p) => p.id === b.plotId);
        if (plot && plot.buildingId === b.id) plot.buildingId = null;
    }
    state.protectedBuildings = state.protectedBuildings.filter((id) => id !== buildingId);
    state.history.push({ t: state.elapsedSec, kind: "demolish", buildingId, relocated, unhoused, refund });
    return { ok: true, buildingId, relocated, unhoused, refund };
}

function scorePlotForRole(state, plot, role) {
    const spec = BUILDING_SPECS[role] || BUILDING_SPECS.house;
    if (plot.buildingId) return -Infinity;
    if (plot.zone === "nothing") return -Infinity;
    if (plot.zone !== "free" && plot.zone !== spec.zone) return -Infinity;
    if (spec.waterfront && !plot.waterfront) return -Infinity;

    let score = 50;
    if (plot.zone === spec.zone) score += 20;
    if (!plot.onSlope) score += 10;
    if (spec.waterfront && plot.waterfront) score += 25;
    if (spec.category === "homes") {
        // Households avoid dirty work and prefer green/waterfront streets.
        for (const b of state.buildings) {
            if (!b.demolished && b.dirty) {
                const d = dist(plot.x, plot.y, b.x, b.y);
                if (d < DIRTY_WORK_AVOID_RADIUS) {
                    score -= (DIRTY_WORK_AVOID_RADIUS - d) * 6;
                }
            }
        }
        if (plot.waterfront) score += 6;
    }
    if (spec.category === "shopsAndInns") {
        // Shops prefer wider streets closer to homes.
        const street = state.streets.find((s) => s.id === plot.streetId);
        if (street) score += street.width * 5;
        let nearHomes = 0;
        for (const b of state.buildings) {
            if (!b.demolished && b.category === "homes" && dist(plot.x, plot.y, b.x, b.y) <= 10) {
                nearHomes += 1;
            }
        }
        score += nearHomes * 3;
    }
    // Slight deterministic jitter for organic fill order.
    score += nextRand(state) * 2;
    return score;
}

/** Choose the best free plot matching zone, place, and need. */
export function chooseBestPlot(state, role) {
    let best = null;
    let bestScore = -Infinity;
    for (const plot of state.plots) {
        const s = scorePlotForRole(state, plot, role);
        if (s > bestScore) {
            bestScore = s;
            best = plot;
        }
    }
    return best;
}

function nextHomeTier(currentRole) {
    const idx = HOME_TIERS.indexOf(currentRole);
    if (idx < 0 || idx >= HOME_TIERS.length - 1) return null;
    return HOME_TIERS[idx + 1];
}

function chooseAutoRole(state) {
    const counts = { homes: 0, shops: 0, workshops: 0 };
    for (const b of state.buildings) {
        if (b.demolished) continue;
        if (b.category === "homes") counts.homes += 1;
        else if (b.category === "shopsAndInns") counts.shops += 1;
        else if (b.category === "workFarmsAndStores") counts.workshops += 1;
    }
    if ((state.need.homes || 0) > 0 && chooseBestPlot(state, "house")) {
        if (counts.homes <= counts.shops * 3 + counts.workshops * 2 + 2) {
            return state.knownPlans.includes("solid-homes") ? "house" : "tent";
        }
    }
    if ((state.need.shops || 0) > 0 && chooseBestPlot(state, "shop") && counts.shops * 3 < counts.homes + 1) {
        return "shop";
    }
    if ((state.need.workshops || 0) > 0 && chooseBestPlot(state, "workshop") && counts.workshops * 3 < counts.homes + 1) {
        return "workshop";
    }
    if (chooseBestPlot(state, "house")) {
        return state.knownPlans.includes("solid-homes") ? "house" : "tent";
    }
    if (chooseBestPlot(state, "shop")) return "shop";
    if (chooseBestPlot(state, "workshop")) return "workshop";
    return null;
}

/**
 * Advance street construction, household auto-building, and home upgrades.
 * Respects crew caps (1/1/2/3/5), TW31 pauses for AI-led towns only,
 * kept streets, and protected buildings.
 */
export function tickTownStreets(state, dtSeconds = 0, { map = null, autoBuild = true, autoUpgrade = true } = {}) {
    const dt = Math.max(0, Number(dtSeconds) || 0);
    state.elapsedSec += dt;

    // 1. Progress active crew jobs.
    const completed = [];
    const remaining = [];
    for (const job of state.activeBuilds) {
        job.remainingSec -= dt;
        if (job.remainingSec <= 0) completed.push(job);
        else remaining.push(job);
    }
    state.activeBuilds = remaining;

    for (const job of completed) {
        if (job.kind === "upgrade") {
            const b = state.buildings.find((x) => x.id === job.buildingId && !x.demolished);
            if (b) {
                const newSpec = BUILDING_SPECS[job.toRole];
                b.role = job.toRole;
                b.variant = resolveBuildingVariant(job.toRole, state.region);
                b.capacity = HOME_TIER_CAPACITY[job.toRole] || b.capacity;
                b.cost = { ...newSpec.cost };
                state.history.push({ t: state.elapsedSec, kind: "upgrade", buildingId: b.id, toRole: job.toRole });
            }
        } else {
            const b = createBuildingRecord(state, {
                role: job.role,
                x: job.x,
                y: job.y,
                width: job.width,
                height: job.height,
                facing: job.facing,
                plotId: job.plotId,
                streetId: job.streetId,
                map,
                owner: job.owner
            });
            state.buildings.push(b);
            if (job.plotId) {
                const plot = state.plots.find((p) => p.id === job.plotId);
                if (plot) plot.buildingId = b.id;
            }
            if (b.category === "homes") {
                const hhId = `hh-${state.nextHouseholdNum++}`;
                const residents = Math.min(b.capacity, 4);
                b.occupants = residents;
                state.households.push({ id: hhId, homeId: b.id, members: residents });
            }
            state.history.push({ t: state.elapsedSec, kind: "build", buildingId: b.id, role: b.role, owner: b.owner });
        }
    }

    // 2. Computer-led towns honor TW31 pause between autonomous starts; player-led towns do not.
    if (!state.isPlayerLed && state.aiPauseTimerSec > 0) {
        state.aiPauseTimerSec = Math.max(0, state.aiPauseTimerSec - dt);
        return { completed, started: [] };
    }

    const started = [];
    const crewCap = getCrewCap(state.step);

    // 3. Auto-upgrade existing homes where demand is high and plan is known (skip kept streets / protected houses).
    if (autoUpgrade && state.activeBuilds.length < crewCap) {
        for (const b of state.buildings) {
            if (state.activeBuilds.length >= crewCap) break;
            if (b.demolished || b.category !== "homes" || b.protected) continue;
            if (b.streetId && state.keptStreets.includes(b.streetId)) continue;
            if (state.activeBuilds.some((j) => j.kind === "upgrade" && j.buildingId === b.id)) continue;

            const targetRole = nextHomeTier(b.role);
            if (!targetRole) continue;
            const requiredPlan = HOME_TIER_PLAN[targetRole];
            if (requiredPlan && !state.knownPlans.includes(requiredPlan)) continue;
            if (state.demand < (HOME_TIER_DEMAND_THRESHOLD[targetRole] ?? 1)) continue;

            const upgradeCost = BUILDING_SPECS[targetRole].cost;
            if (!canAfford(state.stock, upgradeCost)) continue;

            spendStock(state.stock, upgradeCost);
            const job = {
                id: `job-${state.nextBuildingNum++}`,
                kind: "upgrade",
                buildingId: b.id,
                fromRole: b.role,
                toRole: targetRole,
                x: b.x,
                y: b.y,
                width: b.width,
                height: b.height,
                remainingSec: BUILDING_SPECS[targetRole].buildSec,
                totalSec: BUILDING_SPECS[targetRole].buildSec
            };
            state.activeBuilds.push(job);
            started.push(job);
            if (!state.isPlayerLed) {
                state.aiPauseTimerSec = AI_GROWTH_PAUSE_SEC;
                break;
            }
        }
    }

    // 4. Households and shopkeepers claim the best free plot and build automatically.
    if (autoBuild) {
        while (state.activeBuilds.length < crewCap) {
            if (!state.isPlayerLed && state.aiPauseTimerSec > 0) break;
            const role = chooseAutoRole(state);
            if (!role) break;
            const plot = chooseBestPlot(state, role);
            if (!plot) break;
            const spec = BUILDING_SPECS[role];
            if (!canAfford(state.stock, spec.cost)) break;
            const check = checkBuildingPlacement(state, {
                role,
                x: plot.x,
                y: plot.y,
                width: plot.width,
                height: plot.height,
                map
            });
            if (!check.ok) {
                // Skip invalid plot by marking nothing so loop cannot spin forever.
                break;
            }
            spendStock(state.stock, spec.cost);
            const job = {
                id: `job-${state.nextBuildingNum++}`,
                kind: "new",
                role,
                x: plot.x,
                y: plot.y,
                width: plot.width,
                height: plot.height,
                facing: plot.facing,
                plotId: plot.id,
                streetId: plot.streetId,
                remainingSec: spec.buildSec,
                totalSec: spec.buildSec,
                cost: { ...spec.cost },
                owner: "household"
            };
            plot.buildingId = job.id; // reserve plot while crew builds
            state.activeBuilds.push(job);
            started.push(job);
            if (!state.isPlayerLed) {
                state.aiPauseTimerSec = AI_GROWTH_PAUSE_SEC;
                break;
            }
        }
    }

    return { completed, started };
}

/**
 * Convert town street state into the shape expected by `checkTown` in `src/mapgen/townRules.js`.
 */
export function toCheckTownInput(state) {
    const liveBuildings = state.buildings.filter((b) => !b.demolished).map((b) => ({
        id: b.id,
        role: b.role,
        category: b.category,
        x: b.x,
        y: b.y,
        width: b.width,
        height: b.height,
        facing: b.facing,
        frontClear: Boolean(b.frontClear),
        waterfront: Boolean(b.waterfront),
        onSlope: Boolean(b.onSlope)
    }));
    const widths = state.streets.map((s) => s.width);
    const maxWidth = widths.length ? Math.max(...widths) : 2;
    const minWidth = widths.length ? Math.min(...widths) : 1;
    const totalCount = liveBuildings.length;
    const derivedSize = totalCount >= 60 ? "major-city" : totalCount >= 20 ? "big-town" : totalCount >= 12 ? "small-town" : "village";
    return {
        id: state.townId,
        size: state.step === "city" || state.step === "major-city" ? "major-city" : derivedSize,
        climate: state.region,
        buildings: liveBuildings,
        streets: {
            mainRoadWidthTiles: Math.max(2, maxWidth),
            sideStreetWidthTiles: Math.max(1, minWidth),
            count: state.streets.length
        },
        tiles: state.streetTiles.map(parseTileKey)
    };
}

export function serializeTownStreets(state) {
    return JSON.parse(JSON.stringify(state));
}

export function restoreTownStreets(saved) {
    if (!saved || typeof saved !== "object") return createTownStreetState();
    return JSON.parse(JSON.stringify(saved));
}

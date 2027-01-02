/**
 * Pure helpers for the "Across the water" skirmish mode (GM41):
 * - first-time hint definitions and persistence (shown once, switchable off)
 * - starting landing-craft water spawn lookup beside a coastal base start
 * - alliance grouping derived from Skirmish Setup teams for Two shores
 *
 * No DOM or PixiJS imports so everything can be unit-tested directly in Node.
 */

import { TERRAIN } from "../map/TileMap.js";
import { tileKind } from "../mapgen/TileIds.js";

export const ACROSS_WATER_HINTS_STORAGE_KEY = "comandind.acrossWaterHints.v1";

const LANDING = Object.freeze({
    id: "first-landing",
    title: "First landing",
    show: "Show landing craft",
    place: "craft",
    doneBy: "unit",
    body: () => "Select your landing craft together with the units that go, choose Land here, and click a lit beach on the far shore."
});
const SEA_SUPPLY = Object.freeze({
    id: "sea-supply",
    title: "Supply across the water",
    show: "Show my landing",
    place: "landing",
    body: () => "Keep fuel, steel and reinforcements moving across the water so your beachhead does not stall."
});

/**
 * Three short first-time hints for each kind of water map (UI100). `place` names what the hint speaks of,
 * see acrossWaterHintFacts; a map without it doesn't get the hint. What the
 * player lands across the water, a `building` or a `unit`, is what it is `doneBy`. `body` says only what that map holds.
 */
const HINTS_BY_KIND = Object.freeze({
    islands: Object.freeze([
        Object.freeze({
            id: "middle-islands",
            title: "Island in the middle",
            show: "Show the island",
            place: "island",
            doneBy: "building",
            body: ({ island }) => `Home feeds tier 1. The island in the middle holds ${island.holds.join(" and ")}: build a base there before the others do.`
        }),
        LANDING,
        SEA_SUPPLY
    ]),
    "two-shores": Object.freeze([
        Object.freeze({
            id: "strait-islands",
            title: "Islands between the shores",
            show: "Show the nearest",
            place: "island",
            doneBy: "building",
            body: ({ island }) => `They lie halfway to the enemy's shore. The nearest holds ${island.holds.join(" and ")}: take it before you land over there.`
        }),
        LANDING,
        SEA_SUPPLY
    ]),
    "great-river": Object.freeze([
        Object.freeze({
            id: "river-bridges",
            title: "Bridges over the river",
            show: "Show the nearest",
            place: "bridge",
            body: ({ bridge }) => `${bridge.count > 1 ? `${bridge.count} long bridges cross the river` : "One long bridge crosses the river"}, for both sides. Guard the nearest, or the enemy's tanks come over it.`
        }),
        Object.freeze({
            id: "river-narrows",
            title: "Cross at the narrows",
            show: "Show the nearest",
            place: "narrows",
            doneBy: "unit",
            body: () => "Here the river is narrowest. Your landing craft brings units over where no bridge is watched."
        }),
        Object.freeze({
            id: "river-supply",
            title: "Supply over the river",
            show: "Show the crossing",
            place: "bridge",
            body: () => "An army on the far bank needs fuel. Keep a bridge open behind it, or it stalls there."
        })
    ])
});

/** The great river is about 23 tiles wide, and up to 8 where it is narrow. */
const RIVER_TILES = 25;
const NARROW_TILES = 10;

const nearestTo = (start, places = []) => places.reduce((best, at) => (
    !best || Math.hypot(at.x - start.x, at.y - start.y) < Math.hypot(best.x - start.x, best.y - start.y) ? at : best), null);

/**
 * What the hints of a water map can speak of, in tiles: the nearest `island` off the home land with what it
 * `holds`, the nearest `bridge` with the `count` of all, and the nearest `narrows`. What a map lacks is null.
 */
export function acrossWaterHintFacts(mapData, start, home) {
    const { middleIslands = [], bridges = [], narrows = [], stripMines = [], dieselSeeps = [], resources = [] } = mapData ?? {};
    const width = mapData?.terrain?.[0]?.length ?? 0;
    const things = [
        ...stripMines.map(({ centerX, centerY, resourceType }) => [centerX, centerY, resourceType]),
        ...dieselSeeps.map(({ x, y }) => [x, y, "oil"]),
        ...resources.flat().map(({ x, y }) => [x, y, "crystals"])
    ].filter(([x, y]) => !home[Math.floor(y) * width + Math.floor(x)]);
    const islands = middleIslands.map(({ x, y, radius }) => ({
        x, y,
        holds: [...new Set(things.filter(([tx, ty]) => Math.hypot(tx - x, ty - y) <= radius + 2).map(([, , what]) => what))].sort()
    })).filter(({ holds }) => holds.length > 0);
    const middleOf = ({ x0, y0, x1, y1 }) => ({ x: Math.round((x0 + x1) / 2), y: Math.round((y0 + y1) / 2) });
    // The plan of a map also lists bridges that gave way to something else, so the ground itself has to say so
    const standing = bridges.map(middleOf).filter(({ x, y }) => tileKind(mapData.terrain[y][x]) === "bridge");
    const bridge = nearestTo(start, standing);
    const isNarrow = ({ x, y }) => tileKind(mapData.terrain[y][x]) === "water"
        && mapData.terrain[y].slice(Math.max(0, x - RIVER_TILES), x + RIVER_TILES).filter((tile) => tileKind(tile) === "water").length <= NARROW_TILES;
    return {
        island: nearestTo(start, islands),
        bridge: bridge && { ...bridge, count: standing.length },
        narrows: nearestTo(start, narrows.map(middleOf).filter(isNarrow))
    };
}

/** The hints for this kind of map, each with its text, without those that speak of something it lacks. */
export function acrossWaterHintsFor(kind, facts, { hasCraft = true } = {}) {
    const needsCraft = (id) => ["first-landing", "sea-supply", "river-narrows"].includes(id);
    return (HINTS_BY_KIND[kind] ?? [])
        .filter(({ id, place }) => (hasCraft || !needsCraft(id)) && (place === "craft" || place === "landing" || facts[place]))
        .map((hint) => ({ ...hint, body: hint.body(facts) }));
}

function resolveStorage(explicitStorage) {
    if (explicitStorage !== undefined) return explicitStorage;
    try {
        return typeof globalThis !== "undefined" && globalThis.localStorage
            ? globalThis.localStorage
            : null;
    } catch {
        return null;
    }
}

/** Load persisted hint state safely, defaulting to empty/enabled. */
export function loadAcrossWaterHintState(explicitStorage) {
    const storage = resolveStorage(explicitStorage);
    if (!storage || typeof storage.getItem !== "function") {
        return { seen: [], disabled: false };
    }
    try {
        const raw = storage.getItem(ACROSS_WATER_HINTS_STORAGE_KEY);
        if (!raw) return { seen: [], disabled: false };
        const parsed = JSON.parse(raw);
        const seen = Array.isArray(parsed?.seen)
            ? [...new Set(parsed.seen.filter((id) => typeof id === "string"))]
            : [];
        return { seen, disabled: Boolean(parsed?.disabled) };
    } catch {
        return { seen: [], disabled: false };
    }
}

/** Persist hint state safely; returns true on write success. */
export function saveAcrossWaterHintState(state, explicitStorage) {
    const storage = resolveStorage(explicitStorage);
    if (!storage || typeof storage.setItem !== "function") return false;
    try {
        const payload = {
            seen: Array.isArray(state?.seen) ? [...new Set(state.seen)] : [],
            disabled: Boolean(state?.disabled)
        };
        storage.setItem(ACROSS_WATER_HINTS_STORAGE_KEY, JSON.stringify(payload));
        return true;
    } catch {
        return false;
    }
}

/** Create a tracker that serves these hints once each unless disabled. */
export function createAcrossWaterHintTracker({ hints = [], storage } = {}) {
    let state = loadAcrossWaterHintState(storage);

    const persist = () => {
        saveAcrossWaterHintState(state, storage);
    };

    return {
        getRemainingHints() {
            if (state.disabled) return [];
            const seenSet = new Set(state.seen);
            return hints.filter((hint) => !seenSet.has(hint.id));
        },
        getNextHint() {
            if (state.disabled) return null;
            const seenSet = new Set(state.seen);
            return hints.find((hint) => !seenSet.has(hint.id)) || null;
        },
        markSeen(hintId) {
            if (typeof hintId !== "string" || !hintId) return false;
            if (state.seen.includes(hintId)) return false;
            state = { ...state, seen: [...state.seen, hintId] };
            persist();
            return true;
        },
        setDisabled(disabled) {
            state = { ...state, disabled: Boolean(disabled) };
            persist();
        },
        isDisabled() {
            return Boolean(state.disabled);
        },
        getState() {
            return { seen: [...state.seen], disabled: Boolean(state.disabled) };
        }
    };
}

/** Every tile of the land that `start` lies on, as 1 in an array with one entry for each tile of the map. */
export function homeLand(tileMap, start) {
    const { width, height } = tileMap;
    const land = new Uint8Array(width * height);
    const open = [];
    const visit = (x, y) => {
        if (x < 0 || y < 0 || x >= width || y >= height || land[y * width + x]) return;
        const terrain = tileMap.getTerrain(x, y);
        if (terrain === TERRAIN.WATER || terrain === TERRAIN.BRIDGE) return;
        land[y * width + x] = 1;
        open.push(y * width + x);
    };
    visit(Math.floor(start.x), Math.floor(start.y));
    while (open.length > 0) {
        const at = open.pop();
        const [x, y] = [at % width, Math.floor(at / width)];
        visit(x + 1, y);
        visit(x - 1, y);
        visit(x, y + 1);
        visit(x, y - 1);
    }
    return land;
}

function isWaterTile(tileMap, tx, ty) {
    if (!tileMap || tx < 0 || ty < 0 || tx >= tileMap.width || ty >= tileMap.height) return false;
    return tileMap.getTerrain(tx, ty) === TERRAIN.WATER;
}

/** Which stretch of water each tile belongs to, and how many tiles each has. Land is -1. */
function watersOfMap(tileMap) {
    const { width, height } = tileMap;
    const waters = new Int32Array(width * height).fill(-1);
    const sizes = [];
    for (let start = 0; start < waters.length; start++) {
        if (waters[start] !== -1 || !isWaterTile(tileMap, start % width, Math.floor(start / width))) continue;
        const open = [start];
        waters[start] = sizes.length;
        let size = 0;
        while (open.length > 0) {
            const tile = open.pop();
            size++;
            const tx = tile % width;
            const ty = Math.floor(tile / width);
            for (const [nx, ny] of [[tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]]) {
                const next = ny * width + nx;
                if (!isWaterTile(tileMap, nx, ny) || waters[next] !== -1) continue;
                waters[next] = sizes.length;
                open.push(next);
            }
        }
        sizes.push(size);
    }
    return { waters, sizes };
}

/** Water all around, so that a craft three tiles wide floats there. */
function isOpenWater(tileMap, tx, ty) {
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) if (!isWaterTile(tileMap, tx + dx, ty + dy)) return false;
    }
    return true;
}

/**
 * The water nearest to a player's start for the landing craft it begins with: on the sea and not on a pond behind the
 * base, and where the craft has room. Only when there is no such place, any water.
 */
export function findStartingLandingCraftSpot(tileMap, startPosition, { maxRadius = 64 } = {}) {
    if (!tileMap || !startPosition || typeof tileMap.getTerrain !== "function") return null;
    const { width, height } = tileMap;
    const tileSize = tileMap.tileSize || 32;
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;

    const rawX = Number(startPosition.x);
    const rawY = Number(startPosition.y);
    if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) return null;

    // `startingPositions` are tile coords; tolerate pixel coords if clearly out of tile bounds.
    const originX = rawX >= width ? Math.floor(rawX / tileSize) : Math.floor(rawX);
    const originY = rawY >= height ? Math.floor(rawY / tileSize) : Math.floor(rawY);
    const limit = Math.max(1, Math.min(Math.floor(maxRadius), Math.max(width, height)));

    const { waters, sizes } = watersOfMap(tileMap);
    const isSea = sizes.map((size) => size >= Math.max(...sizes) / 4);
    let best = null;
    for (let ty = Math.max(0, originY - limit); ty <= Math.min(height - 1, originY + limit); ty++) {
        for (let tx = Math.max(0, originX - limit); tx <= Math.min(width - 1, originX + limit); tx++) {
            const water = waters[ty * width + tx];
            if (water === -1) continue;
            const far = (tx - originX) ** 2 + (ty - originY) ** 2;
            const fits = Number(isSea[water]) * 2 + Number(isOpenWater(tileMap, tx, ty));
            if (!best || fits > best.fits || (fits === best.fits && far < best.far)) best = { tx, ty, far, fits };
        }
    }
    if (!best) return null;
    return { tileX: best.tx, tileY: best.ty, x: (best.tx + 0.5) * tileSize, y: (best.ty + 0.5) * tileSize };
}

/**
 * Group active player indices into alliance arrays (`[[0, 2], [1, 3]]`) so
 * allied slots share a coast on Two shores maps. FFA (`"none"`) players each
 * occupy their own singleton alliance.
 */
export function buildAlliancesFromPlayers(players) {
    if (!Array.isArray(players) || players.length === 0) return [];
    const groups = new Map();
    const order = [];
    players.forEach((player, index) => {
        const team = player?.team;
        const key = (!team || team === "none") ? `ffa:${index}` : `team:${team}`;
        if (!groups.has(key)) {
            groups.set(key, []);
            order.push(key);
        }
        groups.get(key).push(index);
    });
    return order.map((key) => groups.get(key));
}

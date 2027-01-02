/**
 * Pure helpers for the "Across the water" skirmish mode (GM41):
 * - first-time hint definitions and persistence (shown once, switchable off)
 * - starting landing-craft water spawn lookup beside a coastal base start
 * - alliance grouping derived from Skirmish Setup teams for Two shores
 *
 * No DOM or PixiJS imports so everything can be unit-tested directly in Node.
 */

import { TERRAIN } from "../map/TileMap.js";

export const ACROSS_WATER_HINTS_STORAGE_KEY = "comandind.acrossWaterHints.v1";

/** Three short first-time hints for Across the water skirmish matches. */
export const ACROSS_WATER_HINTS = Object.freeze([
    Object.freeze({
        id: "middle-islands",
        title: "Middle islands",
        show: "Show the nearest",
        body: "Home feeds tier 1. Seize the middle islands for copper, oil and large crystal fields."
    }),
    Object.freeze({
        id: "first-landing",
        title: "First landing",
        show: "Show landing craft",
        body: "Load units into your landing craft and order it to a beach on the far shore to unload."
    }),
    Object.freeze({
        id: "sea-supply",
        title: "Supply across the water",
        show: "Show my landing",
        body: "Keep fuel, steel and reinforcements moving across the water so your beachhead does not stall."
    })
]);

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

/** Create a tracker that serves the 3 Across the water hints once each unless disabled. */
export function createAcrossWaterHintTracker({ storage } = {}) {
    let state = loadAcrossWaterHintState(storage);

    const persist = () => {
        saveAcrossWaterHintState(state, storage);
    };

    return {
        getRemainingHints() {
            if (state.disabled) return [];
            const seenSet = new Set(state.seen);
            return ACROSS_WATER_HINTS.filter((hint) => !seenSet.has(hint.id));
        },
        getNextHint() {
            if (state.disabled) return null;
            const seenSet = new Set(state.seen);
            return ACROSS_WATER_HINTS.find((hint) => !seenSet.has(hint.id)) || null;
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

/** The tile of the nearest oil seep or crystals across the water, which is what the first hint speaks of. */
export function nearestAcrossWater(tileMap, start, home, seeps = []) {
    let best = null;
    let least = Infinity;
    const offer = (x, y) => {
        if (home[y * tileMap.width + x]) return;
        const away = Math.hypot(x - start.x, y - start.y);
        if (away < least) [best, least] = [{ x, y }, away];
    };
    for (const { x, y } of seeps) offer(Math.floor(x), Math.floor(y));
    if (best) return best;
    for (let y = 0; y < tileMap.height; y++) {
        for (let x = 0; x < tileMap.width; x++) if (tileMap.getTerrain(x, y) === TERRAIN.CRYSTAL) offer(x, y);
    }
    return best;
}

function isWaterTile(tileMap, tx, ty) {
    if (!tileMap || tx < 0 || ty < 0 || tx >= tileMap.width || ty >= tileMap.height) return false;
    return tileMap.getTerrain(tx, ty) === TERRAIN.WATER;
}

function hasAdjacentWater(tileMap, tx, ty) {
    return (
        isWaterTile(tileMap, tx + 1, ty) ||
        isWaterTile(tileMap, tx - 1, ty) ||
        isWaterTile(tileMap, tx, ty + 1) ||
        isWaterTile(tileMap, tx, ty - 1)
    );
}

/**
 * Find the nearest water tile beside a player's starting position for spawning
 * their starting landing craft. Prefers open water tiles with at least one
 * adjacent water tile so the craft cannot start trapped in a single-tile puddle.
 */
export function findStartingLandingCraftSpot(tileMap, startPosition, { maxRadius = 28 } = {}) {
    if (!tileMap || !startPosition || typeof tileMap.getTerrain !== "function") return null;
    const width = tileMap.width;
    const height = tileMap.height;
    const tileSize = tileMap.tileSize || 32;
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        return null;
    }

    const rawX = Number(startPosition.x);
    const rawY = Number(startPosition.y);
    if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) return null;

    // `startingPositions` are tile coords; tolerate pixel coords if clearly out of tile bounds.
    const originX = rawX >= width ? Math.floor(rawX / tileSize) : Math.floor(rawX);
    const originY = rawY >= height ? Math.floor(rawY / tileSize) : Math.floor(rawY);
    const limit = Math.max(1, Math.min(Math.floor(maxRadius), Math.max(width, height)));

    let fallback = null;
    let fallbackDistSq = Infinity;

    for (let r = 0; r <= limit; r++) {
        let bestOpen = null;
        let bestOpenDistSq = Infinity;

        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                const tx = originX + dx;
                const ty = originY + dy;
                if (!isWaterTile(tileMap, tx, ty)) continue;

                const distSq = dx * dx + dy * dy;
                if (hasAdjacentWater(tileMap, tx, ty)) {
                    if (distSq < bestOpenDistSq) {
                        bestOpenDistSq = distSq;
                        bestOpen = { tileX: tx, tileY: ty };
                    }
                } else if (distSq < fallbackDistSq) {
                    fallbackDistSq = distSq;
                    fallback = { tileX: tx, tileY: ty };
                }
            }
        }

        if (bestOpen) {
            return {
                tileX: bestOpen.tileX,
                tileY: bestOpen.tileY,
                x: (bestOpen.tileX + 0.5) * tileSize,
                y: (bestOpen.tileY + 0.5) * tileSize
            };
        }
    }

    if (fallback) {
        return {
            tileX: fallback.tileX,
            tileY: fallback.tileY,
            x: (fallback.tileX + 0.5) * tileSize,
            y: (fallback.tileY + 0.5) * tileSize
        };
    }
    return null;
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

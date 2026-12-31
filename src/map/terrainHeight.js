/**
 * Signed terrain height/depth model for land tiles (M51, Q89).
 *
 * Mirrors `src/map/waterDepth.js`: up to 10 distinct land levels (`-3..+6`):
 * - `-3..-1`: quarry benches and deep pit floors
 * - `0`: base plain (and water surface level; water keeps `waterDepth` 1..3)
 * - `+1..+6`: stepped plateaus and mountains
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

export const MIN_TERRAIN_HEIGHT = -3;
export const MAX_TERRAIN_HEIGHT = 6;
export const MAX_TERRAIN_HEIGHT_LEVELS = 10;

export const DEFAULT_TERRAIN_HEIGHT_TIERS = Object.freeze([
    Object.freeze({ maxMapSide: 96, maxLevels: 4, minHeight: -2, maxHeight: 1 }),
    Object.freeze({ maxMapSide: 192, maxLevels: 6, minHeight: -2, maxHeight: 3 }),
    Object.freeze({ maxMapSide: 384, maxLevels: 8, minHeight: -3, maxHeight: 4 }),
    Object.freeze({ maxMapSide: 1024, maxLevels: 10, minHeight: -3, maxHeight: 6 })
]);

/**
 * Return `{ maxLevels, minHeight, maxHeight }` allowed for a map of size
 * `(width, height)`, configured by `rules.terrainHeight.tiers`.
 */
export function terrainHeightBoundsForMapSize(width, height, rules = null) {
    const longestSide = Math.max(
        1,
        Math.trunc(Number(width) || 0),
        Math.trunc(Number(height) || 0)
    );
    const rawTiers = Array.isArray(rules?.terrainHeight?.tiers) && rules.terrainHeight.tiers.length > 0
        ? rules.terrainHeight.tiers
        : DEFAULT_TERRAIN_HEIGHT_TIERS;
    const tiers = rawTiers
        .filter((t) => t && Number.isFinite(t.maxMapSide))
        .slice()
        .sort((a, b) => a.maxMapSide - b.maxMapSide);
    if (tiers.length === 0) {
        return {
            maxLevels: MAX_TERRAIN_HEIGHT_LEVELS,
            minHeight: MIN_TERRAIN_HEIGHT,
            maxHeight: MAX_TERRAIN_HEIGHT
        };
    }
    const chosen = tiers.find((t) => longestSide <= t.maxMapSide) ?? tiers[tiers.length - 1];
    return {
        maxLevels: chosen.maxLevels,
        minHeight: chosen.minHeight,
        maxHeight: chosen.maxHeight
    };
}

/**
 * Maximum number of distinct land height levels permitted for `(width, height)`.
 * `<= 96`: 4 levels; `128-192`: 6 levels; `256-384`: 8 levels; `512+`: 10 levels.
 */
export function maxTerrainHeightLevelsForMapSize(width, height, rules = null) {
    return terrainHeightBoundsForMapSize(width, height, rules).maxLevels;
}

/**
 * Clamp a terrain height value to integer bounds. By default clamps to
 * `[-3, +6]` so small synthetic unit-test grids can still place `+2` plateaus;
 * pass `{ clampToMapSize: true, width, height, rules }` for map-size enforcement.
 */
export function clampTerrainHeight(
    level,
    { width = null, height = null, rules = null, clampToMapSize = false } = {}
) {
    const n = Math.round(Number(level) || 0);
    if (clampToMapSize && width > 0 && height > 0) {
        const bounds = terrainHeightBoundsForMapSize(width, height, rules);
        return Math.max(bounds.minHeight, Math.min(bounds.maxHeight, n));
    }
    const minLevel = Number.isFinite(rules?.terrainHeight?.minLevel)
        ? rules.terrainHeight.minLevel
        : MIN_TERRAIN_HEIGHT;
    const maxLevel = Number.isFinite(rules?.terrainHeight?.maxLevel)
        ? rules.terrainHeight.maxLevel
        : MAX_TERRAIN_HEIGHT;
    return Math.max(minLevel, Math.min(maxLevel, n));
}

/**
 * Canonical signed terrain height query for any TileMap or map-like object.
 */
export function terrainHeightAt(tileMap, tx, ty) {
    if (!tileMap) return 0;
    if (typeof tileMap.getHeight === "function") return tileMap.getHeight(tx, ty);
    if (typeof tileMap.getElevation === "function") return tileMap.getElevation(tx, ty);
    const w = tileMap.width | 0;
    const h = tileMap.height | 0;
    if (tx < 0 || ty < 0 || tx >= w || ty >= h) return 0;
    const arr = tileMap.terrainHeight ?? tileMap.elevation;
    return arr ? (arr[ty * w + tx] | 0) : 0;
}

/**
 * Migrate a legacy unsigned `elevation` (or JSON numeric array) into a signed
 * `Int8Array`, keeping water tiles at height `0` while preserving arbitrary
 * byte markers (128..255 -> signed two's complement) used by older tests.
 */
export function migrateLegacyElevation(source, total, { terrain = null, waterTerrainId = 0 } = {}) {
    const out = new Int8Array(total);
    if (!source) return out;
    const len = Math.min(total, source.length || 0);
    for (let i = 0; i < len; i++) {
        if (terrain && terrain[i] === waterTerrainId) {
            out[i] = 0;
            continue;
        }
        const v = Number(source[i]) || 0;
        if (v >= MIN_TERRAIN_HEIGHT && v <= MAX_TERRAIN_HEIGHT) {
            out[i] = Math.round(v);
        } else if (v > 127 && v <= 255) {
            out[i] = (Math.round(v) << 24) >> 24;
        } else {
            out[i] = Math.max(-128, Math.min(127, Math.round(v)));
        }
    }
    return out;
}

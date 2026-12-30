/**
 * Map generator tile ids: the one place the tile id scheme is defined.
 *
 * A tile id is `<kind>-<variant>`, e.g. `sand-1`, `water-2`, `resource-rich-3`.
 * The kind says what the tile is; the variant picks one of its looks.
 * Code that needs to know what a tile is should use `tileKind()` or the
 * `is*` helpers rather than looking at characters of the id.
 */

/** Tile kinds and how many variants each has. */
export const TILE_KINDS = Object.freeze({
    sand: 8,
    dirt: 8,
    water: 2,
    shore: 6,
    tree: 9,
    rock: 7,
    road: 1,
    bridge: 1,
    resource: 3,
    'resource-rich': 3
});

/** Build a tile id from a kind and a 1-based variant number. */
export function tileId(kind, variant = 1) {
    const count = TILE_KINDS[kind];
    if (!count) throw new Error(`Unknown tile kind: ${kind}`);
    if (!Number.isInteger(variant) || variant < 1 || variant > count) {
        throw new Error(`Tile kind ${kind} has variants 1-${count}, got ${variant}`);
    }
    return `${kind}-${variant}`;
}

/** All variant ids of one kind, e.g. tilesOf('water') -> ['water-1', 'water-2']. */
export function tilesOf(kind) {
    const count = TILE_KINDS[kind];
    if (!count) throw new Error(`Unknown tile kind: ${kind}`);
    return Array.from({ length: count }, (_, i) => `${kind}-${i + 1}`);
}

/** Every valid tile id. */
export const ALL_TILE_IDS = Object.freeze(Object.keys(TILE_KINDS).flatMap(tilesOf));

const VALID = new Set(ALL_TILE_IDS);

/** True if `tile` is a valid tile id. */
export function isTileId(tile) {
    return typeof tile === 'string' && VALID.has(tile);
}

/** The kind of a tile id ('sand', 'resource-rich', ...), or null if it is not a valid id. */
export function tileKind(tile) {
    if (!isTileId(tile)) return null;
    return tile.slice(0, tile.lastIndexOf('-'));
}

/** The default (first) variant of a kind, e.g. 'sand-1'. */
export function baseTile(kind) {
    return tileId(kind, 1);
}

/** Kinds units and buildings can stand on. */
export const BUILDABLE_KINDS = Object.freeze(['sand', 'dirt', 'road']);

export const isSand = (tile) => tileKind(tile) === 'sand';
export const isDirt = (tile) => tileKind(tile) === 'dirt';
export const isWater = (tile) => tileKind(tile) === 'water';
export const isShore = (tile) => tileKind(tile) === 'shore';
export const isTree = (tile) => tileKind(tile) === 'tree';
export const isRock = (tile) => tileKind(tile) === 'rock';
export const isBridge = (tile) => tileKind(tile) === 'bridge';
export const isResource = (tile) => {
    const kind = tileKind(tile);
    return kind === 'resource' || kind === 'resource-rich';
};
export const isBuildable = (tile) => BUILDABLE_KINDS.includes(tileKind(tile));

/** Named shortcuts for the tiles the generators use as defaults. */
export const TILES = Object.freeze({
    SAND: 'sand-1',
    DIRT: 'dirt-1',
    WATER: 'water-1',
    SHORE: 'shore-1',
    TREE: 'tree-1',
    ROCK: 'rock-1',
    ROAD: 'road-1',
    BRIDGE: 'bridge-1',
    RESOURCE: 'resource-1',
    RESOURCE_RICH: 'resource-rich-1'
});

/**
 * AutoTiler - Advanced Bitmasking and Auto-Tiling System
 * 
 * This system provides intelligent automatic tile selection based on 
 * neighboring terrain types using bitmasking algorithms. It handles
 * complex transitions like shorelines, cliff edges, and forest borders.
 * 
 * Key Features:
 * - 8-directional bitmasking for smooth transitions
 * - Support for multiple terrain layers (base, transition, overlay)
 * - Corner handling for complex junction tiles
 * - Weighted tile selection for variation
 * - Uses the project terrain tile sets
 */

import { TERRAIN, TILE_FLAGS } from '../map/TileMap.js';
import { tilesOf } from './TileIds.js';
import { createSeededRng } from '../core/seededRandom.js';
import {
    CLIFF_TILE_SOCKETS,
    WANG_MASK_SOCKETS,
    areCliffTilesCompatible,
    areWangMasksCompatible,
    buildWfcRulesFromCliffSockets,
    buildWfcRulesFromWangSockets,
    cliffCodeToAnimName,
    cliffTopologyCode,
    findConnectingCliffTiles,
    findConnectingWangMasks,
    resolveCliffTileAt,
    selectConnectingCliffTile,
    selectConnectingWangMask,
    validateAutotileGridSockets
} from "./tileSockets.js";

export {
    CLIFF_TILE_SOCKETS,
    WANG_MASK_SOCKETS,
    areCliffTilesCompatible,
    areWangMasksCompatible,
    buildWfcRulesFromCliffSockets,
    buildWfcRulesFromWangSockets,
    cliffCodeToAnimName,
    cliffTopologyCode,
    findConnectingCliffTiles,
    findConnectingWangMasks,
    resolveCliffTileAt,
    selectConnectingCliffTile,
    selectConnectingWangMask,
    validateAutotileGridSockets
};

/** DS15 §2 material order (low to high). Only adjacent tiers meet on a tile. */
export const DS15_MATERIAL_ORDER = Object.freeze(['water', 'shore', 'ground', 'earth', 'road']);

/** DS15 / GT01 cliff & ramp frame indices matching `art/shared/terrain-<biome>/sprite.json`. */
export const CLIFF_FRAME_INDEX = Object.freeze({
    south: 0,
    north: 1,
    east: 2,
    west: 3,
    'corner-nw': 4,
    'corner-ne': 5,
    'corner-sw': 6,
    'corner-se': 7,
    'ramp-south': 8,
    'ramp-north': 9,
    'ramp-east': 10,
    'ramp-west': 11
});

const CLIFF_FRAME_NAMES = Object.freeze(Object.keys(CLIFF_FRAME_INDEX));
const BIOME_ORDER = Object.freeze(['temperate', 'desert', 'winter']);
const BIOME_RANK = Object.freeze({ temperate: 0, desert: 1, winter: 2 });

/** Compute DS15 §2 4-corner bitmask: TL=1, TR=2, BR=4, BL=8. */
export function computeCornerMask(tl, tr, br, bl) {
    return (tl ? 1 : 0) | (tr ? 2 : 0) | (br ? 4 : 0) | (bl ? 8 : 0);
}

/** True if a `TERRAIN` enum integer or mapgen tile string is a cliff/rock tile. */
export function isCliffLikeTile(tile) {
    if (typeof tile === 'number') return tile === TERRAIN.CLIFF;
    return typeof tile === 'string' && (tile.startsWith('rock-') || tile.startsWith('cliff-'));
}

/**
 * Map a `TERRAIN` integer or mapgen string tile id to its DS15 material tier
 * (`0=water`, `1=shore`, `2=ground`, `3=earth`, `4=road`).
 */
export function tileToMaterialIndex(tile) {
    if (typeof tile === 'number') {
        if (tile === TERRAIN.WATER || tile === TERRAIN.BRIDGE) return 0;
        if (tile === TERRAIN.SHORE) return 1;
        if (tile === TERRAIN.EARTH) return 3;
        if (tile === TERRAIN.ROAD) return 4;
        return 2;
    }
    if (typeof tile === 'string') {
        if (tile.startsWith('water-') || tile.startsWith('bridge-')) return 0;
        if (tile.startsWith('shore-')) return 1;
        if (tile.startsWith('dirt-')) return 3;
        if (tile.startsWith('road-')) return 4;
    }
    return 2;
}

/**
 * Derive a `(width + 1) x (height + 1)` DS15 corner material grid from a tile
 * material array (`width * height`). Water/shore dominate touching corners so
 * shorelines stay continuous; otherwise the higher land tier dominates so
 * roads and earth patches stay connected across corners.
 */
export function deriveCornerGrid(materialGrid, width, height) {
    const cw = width + 1;
    const ch = height + 1;
    const corners = new Uint8Array(cw * ch);

    for (let cy = 0; cy < ch; cy++) {
        for (let cx = 0; cx < cw; cx++) {
            let minVal = 4;
            let maxVal = 0;
            let count = 0;
            for (let dy = -1; dy <= 0; dy++) {
                const ty = cy + dy;
                if (ty < 0 || ty >= height) continue;
                for (let dx = -1; dx <= 0; dx++) {
                    const tx = cx + dx;
                    if (tx < 0 || tx >= width) continue;
                    const v = materialGrid[ty * width + tx];
                    if (v < minVal) minVal = v;
                    if (v > maxVal) maxVal = v;
                    count++;
                }
            }
            if (count === 0) {
                corners[cy * cw + cx] = 2;
            } else if (minVal <= 1) {
                corners[cy * cw + cx] = minVal;
            } else {
                corners[cy * cw + cx] = maxVal;
            }
        }
    }
    return corners;
}

/**
 * Enforce DS15 §2 adjacent material ordering (`hi - lo <= 1` on every tile)
 * in two guaranteed-convergent passes:
 *  - Phase 1: insert shore (`1`) / ground (`2`) buffer stepping down near water.
 *  - Phase 2: insert earth (`3`) shoulder buffer stepping up near roads (`4`).
 */
export function enforceAdjacentOrder(cornerGrid, width, height) {
    const cw = width + 1;

    // Guaranteed-convergent monotone-down relaxation across DS15 tiers 0..4:
    // after at most 4 passes, every tile satisfies `hi - lo <= 1` (e.g.
    // water(0) -> shore(1) -> ground(2) -> earth(3) -> road(4)).
    for (let pass = 0; pass < 4; pass++) {
        let changed = false;
        for (let ty = 0; ty < height; ty++) {
            for (let tx = 0; tx < width; tx++) {
                const i0 = ty * cw + tx;
                const i1 = i0 + 1;
                const i2 = i0 + cw + 1;
                const i3 = i0 + cw;
                const lo = Math.min(cornerGrid[i0], cornerGrid[i1], cornerGrid[i2], cornerGrid[i3]);
                const hi = Math.max(cornerGrid[i0], cornerGrid[i1], cornerGrid[i2], cornerGrid[i3]);
                if (hi > lo + 1) {
                    const cap = lo + 1;
                    if (cornerGrid[i0] > cap) { cornerGrid[i0] = cap; changed = true; }
                    if (cornerGrid[i1] > cap) { cornerGrid[i1] = cap; changed = true; }
                    if (cornerGrid[i2] > cap) { cornerGrid[i2] = cap; changed = true; }
                    if (cornerGrid[i3] > cap) { cornerGrid[i3] = cap; changed = true; }
                }
            }
        }
        if (!changed) break;
    }

    return cornerGrid;
}

/**
 * Keep roads whole. The art only blends neighbouring materials, so without this the
 * order pass wears a road down to earth, or to grass where it crosses a beach. Every
 * corner of a road tile becomes road, and the ground beside it steps up to meet it.
 * Corners that touch water stay as they are: water is never painted as land.
 */
export function raiseRoadShoulders(cornerGrid, materialGrid, width, height) {
    const cw = width + 1;
    const ch = height + 1;

    let edge = [];
    for (let ty = 0; ty < height; ty++) {
        for (let tx = 0; tx < width; tx++) {
            if (materialGrid[ty * width + tx] !== 4) continue;
            for (const [cx, cy] of [[tx, ty], [tx + 1, ty], [tx + 1, ty + 1], [tx, ty + 1]]) {
                if (cornerGrid[cy * cw + cx] === 0) continue;
                cornerGrid[cy * cw + cx] = 4;
                edge.push(cy * cw + cx);
            }
        }
    }
    for (let level = 3; level >= 2; level--) {
        const next = [];
        for (const i of edge) {
            const cx = i % cw;
            const cy = (i - cx) / cw;
            for (let ny = Math.max(0, cy - 1); ny <= Math.min(ch - 1, cy + 1); ny++) {
                for (let nx = Math.max(0, cx - 1); nx <= Math.min(cw - 1, cx + 1); nx++) {
                    const n = ny * cw + nx;
                    if (cornerGrid[n] >= level || cornerGrid[n] === 0) continue; // 0 touches water
                    cornerGrid[n] = level;
                    next.push(n);
                }
            }
        }
        edge = next;
    }
    return cornerGrid;
}

/** Rock surrounded by solid rock/plateau on all eight neighbors (`code === 255`) is flat plateau top. */
function isEnclosed(isSolidAt, x, y, width, height) {
    return x > 0 && y > 0 && x < width - 1 && y < height - 1
        && isSolidAt(x, y - 1) && isSolidAt(x, y + 1) && isSolidAt(x - 1, y) && isSolidAt(x + 1, y)
        && isSolidAt(x - 1, y - 1) && isSolidAt(x + 1, y - 1) && isSolidAt(x + 1, y + 1) && isSolidAt(x - 1, y + 1);
}

/** The finished corner grid of a whole map, for `resolveAutotileTileAt` (`grid.cornerGrid`). */
export function buildCornerGrid({ tiles, width, height }) {
    const materials = new Uint8Array(width * height);
    for (let i = 0; i < materials.length; i++) materials[i] = tileToMaterialIndex(tiles[i]);
    return cornerGridFromMaterials(materials, width, height);
}

function cornerGridFromMaterials(materials, width, height) {
    const corners = deriveCornerGrid(materials, width, height);
    raiseRoadShoulders(corners, materials, width, height);
    return enforceAdjacentOrder(corners, width, height);
}

/**
 * Pick DS15 cliff/ramp frame index (`0..11`) from 4-connected neighbor queries.
 * Explicit `explicitDir` (for ramps) or `explicitVariant` (for cliff edges)
 * override neighbor inference when map metadata supplies them.
 */
export function resolveCliffFrame(isSolidAt, isRampAt, x, y, width, height, explicitVariant = null, explicitDir = null) {
    if (explicitVariant && Object.prototype.hasOwnProperty.call(CLIFF_FRAME_INDEX, explicitVariant)) {
        return CLIFF_FRAME_INDEX[explicitVariant];
    }

    const inBounds = (nx, ny) => nx >= 0 && nx < width && ny >= 0 && ny < height;
    const solid = (nx, ny) => inBounds(nx, ny) && Boolean(isSolidAt(nx, ny));
    const n = solid(x, y - 1);
    const e = solid(x + 1, y);
    const s = solid(x, y + 1);
    const w = solid(x - 1, y);

    if (isRampAt(x, y)) {
        if (explicitDir === 'north') return CLIFF_FRAME_INDEX['ramp-north'];
        if (explicitDir === 'south') return CLIFF_FRAME_INDEX['ramp-south'];
        if (explicitDir === 'east') return CLIFF_FRAME_INDEX['ramp-east'];
        if (explicitDir === 'west') return CLIFF_FRAME_INDEX['ramp-west'];

        if (n && s && !(w && e)) {
            return (!w && e) ? CLIFF_FRAME_INDEX['ramp-west'] : CLIFF_FRAME_INDEX['ramp-east'];
        }
        return (!n && s) ? CLIFF_FRAME_INDEX['ramp-north'] : CLIFF_FRAME_INDEX['ramp-south'];
    }

    // Outer corners where two perpendicular faces meet open ground
    if (!n && !w && s && e) return CLIFF_FRAME_INDEX['corner-nw'];
    if (!n && !e && s && w) return CLIFF_FRAME_INDEX['corner-ne'];
    if (!s && !w && (n || e)) return CLIFF_FRAME_INDEX['corner-sw'];
    if (!s && !e && (n || w)) return CLIFF_FRAME_INDEX['corner-se'];

    // Cardinal cliff faces
    if (!s && (w || e || !n)) return CLIFF_FRAME_INDEX.south;
    if (!n && s) return CLIFF_FRAME_INDEX.north;
    if (!w && e) return CLIFF_FRAME_INDEX.west;
    if (!e && w) return CLIFF_FRAME_INDEX.east;
    return CLIFF_FRAME_INDEX.south;
}

/**
 * Resolve a biome edge transition descriptor at `(x, y)` from a
 * `(width + 1) x (height + 1)` biome corner grid (`0=temperate, 1=desert, 2=winter`).
 * Returns `null` when all 4 corners share one biome.
 */
export function resolveBiomeEdge(biomeCornerGrid, width, x, y, defaultBiome = 'temperate') {
    if (!biomeCornerGrid) return null;
    const cw = width + 1;
    const i0 = y * cw + x;
    const c = [
        biomeCornerGrid[i0],
        biomeCornerGrid[i0 + 1],
        biomeCornerGrid[i0 + cw + 1],
        biomeCornerGrid[i0 + cw]
    ];
    const lo = Math.min(c[0], c[1], c[2], c[3]);
    const hi = Math.max(c[0], c[1], c[2], c[3]);
    if (lo === hi) return null;
    const baseBiome = BIOME_ORDER[lo] || defaultBiome;
    const overlayBiome = BIOME_ORDER[hi] || defaultBiome;
    const mask = computeCornerMask(c[0] === hi, c[1] === hi, c[2] === hi, c[3] === hi);
    return { baseBiome, overlayBiome, mask };
}

function normalizeGridInput(input) {
    if (Array.isArray(input)) {
        const height = input.length;
        const width = height > 0 ? input[0].length : 0;
        const rawTiles = new Array(width * height);
        const materials = new Uint8Array(width * height);
        const cliffs = new Uint8Array(width * height);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const idx = y * width + x;
                const t = input[y][x];
                rawTiles[idx] = t;
                materials[idx] = tileToMaterialIndex(t);
                if (isCliffLikeTile(t)) cliffs[idx] = 1;
            }
        }
        return {
            width,
            height,
            rawTiles,
            materials,
            cliffs,
            ramps: new Uint8Array(width * height),
            plateaus: new Uint8Array(width * height),
            biome: 'temperate',
            cornerGrid: null,
            biomeCornerGrid: null,
            rampDirections: null,
            cliffVariants: null
        };
    }

    const width = input.width || 0;
    const height = input.height || 0;
    const count = width * height;
    const srcTiles = input.tiles || [];
    const flags = input.flags || null;
    const materials = new Uint8Array(count);
    const cliffs = new Uint8Array(count);
    const ramps = new Uint8Array(count);
    const plateaus = input.plateaus || new Uint8Array(count);
    const rawTiles = new Array(count);

    for (let i = 0; i < count; i++) {
        const t = srcTiles[i];
        rawTiles[i] = t;
        materials[i] = tileToMaterialIndex(t);
        if (isCliffLikeTile(t)) cliffs[i] = 1;
        if (flags && (flags[i] & TILE_FLAGS.RAMP) !== 0) ramps[i] = 1;
    }
    return {
        width,
        height,
        rawTiles,
        materials,
        cliffs,
        ramps,
        plateaus,
        biome: input.biome || 'temperate',
        cornerGrid: input.cornerGrid || null,
        biomeCornerGrid: input.biomeCornerGrid || null,
        rampDirections: input.rampDirections || null,
        cliffVariants: input.cliffVariants || null
    };
}

function variantForCoord(x, y) {
    return ((x * 7 + y * 13) ^ (x * 3)) & 3;
}

/**
 * Full-map deterministic DS15 autotiling pass.
 * Accepts either a `TileMap` / `mapDataToTileGrid` object or a 2D string array.
 */
export function resolveAutotileGrid(input) {
    const g = normalizeGridInput(input);
    const { width, height, cliffs, ramps, plateaus, biome, biomeCornerGrid, rampDirections, cliffVariants } = g;
    const cornerGrid = g.cornerGrid
        ? enforceAdjacentOrder(new Uint8Array(g.cornerGrid), width, height)
        : cornerGridFromMaterials(g.materials, width, height);

    const cw = width + 1;
    const tiles = new Array(width * height);
    const counts = { plain: 0, transitions: 0, cliffs: 0, ramps: 0, biomeEdges: 0 };
    const transitionMasks = {
        'water-shore': new Set(),
        'shore-ground': new Set(),
        'ground-earth': new Set(),
        'earth-road': new Set()
    };
    const cliffVariantsSeen = new Set();
    const cliffAnimsSeen = new Set();
    const biomeEdgesSeen = new Set();

    const isSolidAt = (nx, ny) => {
        const i = ny * width + nx;
        return cliffs[i] === 1 || ramps[i] === 1 || plateaus[i] === 1;
    };
    const isRampAt = (nx, ny) => ramps[ny * width + nx] === 1;
    const hasAdjacentCliff = (nx, ny) => (
        (ny > 0 && cliffs[(ny - 1) * width + nx] === 1)
        || (ny + 1 < height && cliffs[(ny + 1) * width + nx] === 1)
        || (nx > 0 && cliffs[ny * width + (nx - 1)] === 1)
        || (nx + 1 < width && cliffs[ny * width + (nx + 1)] === 1)
    );

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const idx = y * width + x;
            const biomeEdge = resolveBiomeEdge(biomeCornerGrid, width, x, y, biome);
            if (biomeEdge) {
                counts.biomeEdges++;
                biomeEdgesSeen.add(`${biomeEdge.baseBiome}-${biomeEdge.overlayBiome}`);
            }

            if (ramps[idx] === 1 && (hasAdjacentCliff(x, y) || (rampDirections && rampDirections.has(idx)))) {
                const explicitDir = rampDirections ? rampDirections.get(idx) : null;
                const frame = resolveCliffFrame(
                    isSolidAt, isRampAt, x, y, width, height,
                    null, explicitDir
                );
                const cliffInfo = resolveCliffTileAt(
                    isSolidAt, isRampAt, x, y, width, height,
                    null, explicitDir
                );
                counts.ramps++;
                cliffVariantsSeen.add(CLIFF_FRAME_NAMES[frame]);
                if (cliffInfo.animation) cliffAnimsSeen.add(cliffInfo.animation);
                tiles[idx] = {
                    animation: 'cliff',
                    frame,
                    cliffAnim: cliffInfo.animation,
                    cliffCode: cliffInfo.code,
                    kind: 'ramp',
                    mask: 0,
                    lowMaterial: 'ground',
                    highMaterial: 'ground',
                    biome,
                    biomeEdge
                };
                continue;
            }

            if (cliffs[idx] === 1 && !isEnclosed(isSolidAt, x, y, width, height)) {
                const explicitVariant = cliffVariants ? cliffVariants.get(idx) : null;
                const frame = resolveCliffFrame(
                    isSolidAt, isRampAt, x, y, width, height,
                    explicitVariant, null
                );
                const cliffInfo = resolveCliffTileAt(
                    isSolidAt, isRampAt, x, y, width, height,
                    explicitVariant, null
                );
                counts.cliffs++;
                cliffVariantsSeen.add(CLIFF_FRAME_NAMES[frame]);
                if (cliffInfo.animation) cliffAnimsSeen.add(cliffInfo.animation);
                tiles[idx] = {
                    animation: 'cliff',
                    frame,
                    cliffAnim: cliffInfo.animation,
                    cliffCode: cliffInfo.code,
                    kind: 'cliff',
                    mask: 0,
                    lowMaterial: 'ground',
                    highMaterial: 'ground',
                    biome,
                    biomeEdge
                };
                continue;
            }

            const i0 = y * cw + x;
            const c0 = cornerGrid[i0];
            const c1 = cornerGrid[i0 + 1];
            const c2 = cornerGrid[i0 + cw + 1];
            const c3 = cornerGrid[i0 + cw];
            const lo = Math.min(c0, c1, c2, c3);
            const hi = Math.max(c0, c1, c2, c3);

            if (lo === hi) {
                counts.plain++;
                tiles[idx] = {
                    animation: DS15_MATERIAL_ORDER[lo],
                    // Water uses animation frames (driven by game clock), not spatial variants
                    frame: lo === 0 ? 0 : variantForCoord(x, y),
                    kind: 'plain',
                    mask: 0,
                    lowMaterial: DS15_MATERIAL_ORDER[lo],
                    highMaterial: DS15_MATERIAL_ORDER[lo],
                    biome,
                    biomeEdge
                };
            } else {
                const mask = computeCornerMask(c0 > lo, c1 > lo, c2 > lo, c3 > lo);
                const anim = `${DS15_MATERIAL_ORDER[lo]}-${DS15_MATERIAL_ORDER[lo + 1]}`;
                counts.transitions++;
                if (transitionMasks[anim]) transitionMasks[anim].add(mask);
                tiles[idx] = {
                    animation: anim,
                    frame: mask,
                    kind: 'transition',
                    mask,
                    lowMaterial: DS15_MATERIAL_ORDER[lo],
                    highMaterial: DS15_MATERIAL_ORDER[lo + 1],
                    biome,
                    biomeEdge
                };
            }
        }
    }

    return {
        width,
        height,
        tiles,
        cornerGrid,
        counts,
        coverage: {
            transitions: Object.fromEntries(
                Object.entries(transitionMasks).map(([k, s]) => [k, [...s].sort((a, b) => a - b)])
            ),
            cliffs: [...cliffVariantsSeen].sort(),
            cliffAnims: [...cliffAnimsSeen].sort(),
            biomeEdges: [...biomeEdgesSeen].sort()
        }
    };
}

/**
 * O(1) local per-tile DS15 autotiler for chunked rendering on very large maps
 * (`1024x1024+`) without allocating full-map transition arrays.
 * With `underRock` it gives the ground below a cliff or ramp instead of the rock.
 */
export function resolveAutotileTileAt(grid, x, y, { underRock = false } = {}) {
    const width = grid.width;
    const height = grid.height;
    const idx = y * width + x;
    const biome = grid.biome || 'temperate';
    const biomeEdge = resolveBiomeEdge(grid.biomeCornerGrid || null, width, x, y, biome);
    const tiles = grid.tiles;
    const flags = grid.flags || null;
    const rampDirs = grid.rampDirections || null;
    const cliffVars = grid.cliffVariants || null;
    const plateaus = grid.plateaus || null;

    const isCliffAt = (nx, ny) => {
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) return false;
        return isCliffLikeTile(tiles[ny * width + nx]);
    };
    const isRampAt = (nx, ny) => {
        if (!flags || nx < 0 || nx >= width || ny < 0 || ny >= height) return false;
        return (flags[ny * width + nx] & TILE_FLAGS.RAMP) !== 0;
    };
    const isSolidAt = (nx, ny) => {
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) return false;
        const ni = ny * width + nx;
        return isCliffLikeTile(tiles[ni])
            || (flags ? (flags[ni] & TILE_FLAGS.RAMP) !== 0 : false)
            || (plateaus ? plateaus[ni] === 1 : false);
    };

    const isRamp = !underRock && isRampAt(x, y) && (
        isCliffAt(x, y - 1) || isCliffAt(x, y + 1) || isCliffAt(x - 1, y) || isCliffAt(x + 1, y)
        || (rampDirs && rampDirs.has(idx))
    );
    if (isRamp) {
        const explicitDir = rampDirs ? rampDirs.get(idx) : null;
        const frame = resolveCliffFrame(
            isSolidAt, isRampAt, x, y, width, height,
            null, explicitDir
        );
        const cliffInfo = resolveCliffTileAt(
            isSolidAt, isRampAt, x, y, width, height,
            null, explicitDir
        );
        return {
            animation: 'cliff',
            frame,
            cliffAnim: cliffInfo.animation,
            cliffCode: cliffInfo.code,
            kind: 'ramp',
            mask: 0,
            lowMaterial: 'ground',
            highMaterial: 'ground',
            biome,
            biomeEdge
        };
    }

    if (!underRock && isCliffAt(x, y) && !isEnclosed(isSolidAt, x, y, width, height)) {
        const explicitVariant = cliffVars ? cliffVars.get(idx) : null;
        const frame = resolveCliffFrame(
            isSolidAt, isRampAt, x, y, width, height,
            explicitVariant, null
        );
        const cliffInfo = resolveCliffTileAt(
            isSolidAt, isRampAt, x, y, width, height,
            explicitVariant, null
        );
        return {
            animation: 'cliff',
            frame,
            cliffAnim: cliffInfo.animation,
            cliffCode: cliffInfo.code,
            kind: 'cliff',
            mask: 0,
            lowMaterial: 'ground',
            highMaterial: 'ground',
            biome,
            biomeEdge
        };
    }

    let c0, c1, c2, c3;
    if (grid.cornerGrid) {
        const cw = width + 1;
        const i0 = y * cw + x;
        c0 = grid.cornerGrid[i0];
        c1 = grid.cornerGrid[i0 + 1];
        c2 = grid.cornerGrid[i0 + cw + 1];
        c3 = grid.cornerGrid[i0 + cw];
    } else {
        const matAt = (nx, ny) => {
            const cx = Math.max(0, Math.min(width - 1, nx));
            const cy = Math.max(0, Math.min(height - 1, ny));
            return tileToMaterialIndex(tiles[cy * width + cx]);
        };
        const cornerVal = (cx, cy) => {
            const vals = [matAt(cx - 1, cy - 1), matAt(cx, cy - 1), matAt(cx, cy), matAt(cx - 1, cy)];
            const minV = Math.min(...vals);
            if (minV <= 1) return minV;
            return Math.max(...vals);
        };
        c0 = cornerVal(x, y);
        c1 = cornerVal(x + 1, y);
        c2 = cornerVal(x + 1, y + 1);
        c3 = cornerVal(x, y + 1);
    }

    const lo = Math.min(c0, c1, c2, c3);
    const hi = Math.max(c0, c1, c2, c3);
    if (hi > lo + 1) {
        // Local safe clamp so even un-buffered raw maps stay adjacent in DS15 §2 order
        const cap = lo <= 1 ? lo + 1 : hi;
        const flr = lo <= 1 ? lo : hi - 1;
        c0 = Math.max(flr, Math.min(cap, c0));
        c1 = Math.max(flr, Math.min(cap, c1));
        c2 = Math.max(flr, Math.min(cap, c2));
        c3 = Math.max(flr, Math.min(cap, c3));
    }
    const nLo = Math.min(c0, c1, c2, c3);
    const nHi = Math.max(c0, c1, c2, c3);

    if (nLo === nHi) {
        return {
            animation: DS15_MATERIAL_ORDER[nLo],
            frame: nLo === 0 ? 0 : variantForCoord(x, y),
            kind: 'plain',
            mask: 0,
            lowMaterial: DS15_MATERIAL_ORDER[nLo],
            highMaterial: DS15_MATERIAL_ORDER[nLo],
            biome,
            biomeEdge
        };
    }
    const mask = computeCornerMask(c0 > nLo, c1 > nLo, c2 > nLo, c3 > nLo);
    return {
        animation: `${DS15_MATERIAL_ORDER[nLo]}-${DS15_MATERIAL_ORDER[nLo + 1]}`,
        frame: mask,
        kind: 'transition',
        mask,
        lowMaterial: DS15_MATERIAL_ORDER[nLo],
        highMaterial: DS15_MATERIAL_ORDER[nLo + 1],
        biome,
        biomeEdge
    };
}

/**
 * Deterministic 20x14 visual test map containing EVERY DS15 transition category:
 *  - All 4 transition pairs (water-shore, shore-ground, ground-earth, earth-road)
 *  - All 14 non-trivial corner masks (1..14)
 *  - Closed cliff plateau with all 8 orientations AND all 4 passable ramps (12/12)
 *  - Biome edge transitions: temperate <-> desert and temperate <-> winter
 */
export function buildTransitionShowcaseMap() {
    const width = 20;
    const height = 14;
    const cw = width + 1;
    const ch = height + 1;
    const tiles = new Uint8Array(width * height).fill(TERRAIN.GROUND);
    const flags = new Uint8Array(width * height);
    const plateaus = new Uint8Array(width * height);
    const cornerGrid = new Uint8Array(cw * ch).fill(2);
    const biomeCornerGrid = new Uint8Array(cw * ch).fill(BIOME_RANK.temperate);
    const rampDirections = new Map();

    const setCorner = (cx, cy, val) => {
        if (cx >= 0 && cx < cw && cy >= 0 && cy < ch) cornerGrid[cy * cw + cx] = val;
    };

    // 1. NW Pond + organic shoreline (water-shore & shore-ground)
    for (let cy = 0; cy <= 6; cy++) {
        for (let cx = 0; cx <= 6; cx++) {
            setCorner(cx, cy, 1);
        }
    }
    const waterCorners = [
        [1, 1], [2, 1], [3, 1],
        [1, 2], [2, 2], [3, 2], [4, 2],
        [2, 3], [3, 3], [4, 3],
        [2, 4], [3, 4]
    ];
    for (const [cx, cy] of waterCorners) setCorner(cx, cy, 0);
    // Single isolated island corner pair creates extra inner/outer masks
    setCorner(0, 0, 2);
    setCorner(6, 0, 2);
    setCorner(6, 6, 2);
    setCorner(0, 6, 2);
    setCorner(5, 1, 2);

    // 2. North-central earth clearing + road cross (ground-earth & earth-road)
    for (let cy = 1; cy <= 5; cy++) {
        for (let cx = 8; cx <= 14; cx++) {
            setCorner(cx, cy, 3);
        }
    }
    setCorner(8, 1, 2);
    setCorner(14, 1, 2);
    setCorner(14, 5, 2);
    for (let cy = 2; cy <= 4; cy++) {
        for (let cx = 9; cx <= 12; cx++) {
            setCorner(cx, cy, 4);
        }
    }
    setCorner(9, 2, 3);
    setCorner(12, 4, 3);

    // 3. Lower-left compact corner-mask gallery strip covering masks 1..14 cleanly
    //    (uses ground=2 / earth=3 on non-overlapping 2x2 corner cells for readability)
    const allMasks = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
    for (let i = 0; i < allMasks.length; i++) {
        const mask = allMasks[i];
        const col = i % 7;
        const row = Math.floor(i / 7);
        const tx = 1 + col * 2;
        const ty = 9 + row * 2;
        setCorner(tx, ty, (mask & 1) ? 3 : 2);
        setCorner(tx + 1, ty, (mask & 2) ? 3 : 2);
        setCorner(tx + 1, ty + 1, (mask & 4) ? 3 : 2);
        setCorner(tx, ty + 1, (mask & 8) ? 3 : 2);
    }

    enforceAdjacentOrder(cornerGrid, width, height);

    // Reflect base tile types into `tiles`
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const lo = Math.min(
                cornerGrid[y * cw + x],
                cornerGrid[y * cw + x + 1],
                cornerGrid[(y + 1) * cw + x + 1],
                cornerGrid[(y + 1) * cw + x]
            );
            if (lo === 0) tiles[y * width + x] = TERRAIN.WATER;
            else if (lo === 1) tiles[y * width + x] = TERRAIN.SHORE;
            else if (lo === 3) tiles[y * width + x] = TERRAIN.EARTH;
            else if (lo === 4) tiles[y * width + x] = TERRAIN.ROAD;
        }
    }

    // 4. Closed 2D cliff plateau (x=10..15, y=6..11) with all 8 orientations & all 4 ramps
    for (let y = 6; y <= 11; y++) {
        for (let x = 10; x <= 15; x++) {
            const onEdge = x === 10 || x === 15 || y === 6 || y === 11;
            const idx = y * width + x;
            if (onEdge) {
                tiles[idx] = TERRAIN.CLIFF;
            } else {
                plateaus[idx] = 1;
                tiles[idx] = TERRAIN.GROUND;
            }
        }
    }
    const rampSpecs = [
        [12, 6, 'north'],
        [12, 11, 'south'],
        [10, 8, 'west'],
        [15, 8, 'east']
    ];
    for (const [rx, ry, dir] of rampSpecs) {
        const idx = ry * width + rx;
        tiles[idx] = TERRAIN.GROUND;
        flags[idx] |= TILE_FLAGS.RAMP;
        rampDirections.set(idx, dir);
    }

    // Stamp lower-left 4x3 corner-mask sampler (masks 1..12) unobstructed beside the plateau
    for (let i = 0; i < 12; i++) {
        const mask = allMasks[i];
        const col = i % 4;
        const row = Math.floor(i / 4);
        const tx = 1 + col * 2;
        const ty = 7 + row * 2;
        setCorner(tx, ty, (mask & 1) ? 3 : 2);
        setCorner(tx + 1, ty, (mask & 2) ? 3 : 2);
        setCorner(tx + 1, ty + 1, (mask & 4) ? 3 : 2);
        setCorner(tx, ty + 1, (mask & 8) ? 3 : 2);
    }
    // Clear earth mask interference around the cliff plateau corners so the plateau pops
    for (let cy = 6; cy <= 12; cy++) {
        for (let cx = 10; cx <= 16; cx++) setCorner(cx, cy, 2);
    }
    // Stamp final two masks (13, 14) safely east of the plateau
    for (const [tx, ty, mask] of [[17, 9, 13], [17, 11, 14]]) {
        setCorner(tx, ty, (mask & 1) ? 3 : 2);
        setCorner(tx + 1, ty, (mask & 2) ? 3 : 2);
        setCorner(tx + 1, ty + 1, (mask & 4) ? 3 : 2);
        setCorner(tx, ty + 1, (mask & 8) ? 3 : 2);
    }
    enforceAdjacentOrder(cornerGrid, width, height);

    // 5. Biome edge transitions: temperate <-> winter (NE) and temperate <-> desert (SE)
    for (let cy = 0; cy <= 5; cy++) {
        for (let cx = 16; cx < cw; cx++) {
            biomeCornerGrid[cy * cw + cx] = BIOME_RANK.winter;
        }
    }
    biomeCornerGrid[5 * cw + 16] = BIOME_RANK.temperate;

    for (let cy = 7; cy < ch; cy++) {
        for (let cx = 17; cx < cw; cx++) {
            biomeCornerGrid[cy * cw + cx] = BIOME_RANK.desert;
        }
    }
    biomeCornerGrid[7 * cw + 17] = BIOME_RANK.temperate;

    return {
        width,
        height,
        tileSize: 48,
        biome: 'temperate',
        tiles,
        flags,
        plateaus,
        cornerGrid,
        biomeCornerGrid,
        rampDirections
    };
}

class AutoTiler {
    constructor(tileDefinitions, seed = 1) {
        this.rng = createSeededRng(seed);
        // Initialize constants first
        // Bitmasking constants for 8-directional neighbors
        this.NEIGHBORS = {
            NORTH: 1,      // 0001
            EAST: 2,       // 0010  
            SOUTH: 4,      // 0100
            WEST: 8,       // 1000
            NORTHEAST: 16, // 0001 0000
            SOUTHEAST: 32, // 0010 0000
            SOUTHWEST: 64, // 0100 0000
            NORTHWEST: 128 // 1000 0000
        };
        
        // Initialize tile definitions after NEIGHBORS is set
        this.tileDefinitions = tileDefinitions || this.getDefaultTileDefinitions();
        
        // Commonly used bitmask patterns
        this.PATTERNS = {
            ISOLATED: 0,
            HORIZONTAL: this.NEIGHBORS.EAST | this.NEIGHBORS.WEST,
            VERTICAL: this.NEIGHBORS.NORTH | this.NEIGHBORS.SOUTH,
            CORNER_NE: this.NEIGHBORS.NORTH | this.NEIGHBORS.EAST,
            CORNER_NW: this.NEIGHBORS.NORTH | this.NEIGHBORS.WEST,
            CORNER_SE: this.NEIGHBORS.SOUTH | this.NEIGHBORS.EAST,
            CORNER_SW: this.NEIGHBORS.SOUTH | this.NEIGHBORS.WEST,
            T_NORTH: this.NEIGHBORS.EAST | this.NEIGHBORS.WEST | this.NEIGHBORS.SOUTH,
            T_EAST: this.NEIGHBORS.NORTH | this.NEIGHBORS.SOUTH | this.NEIGHBORS.WEST,
            T_SOUTH: this.NEIGHBORS.EAST | this.NEIGHBORS.WEST | this.NEIGHBORS.NORTH,
            T_WEST: this.NEIGHBORS.NORTH | this.NEIGHBORS.SOUTH | this.NEIGHBORS.EAST,
            CROSS: this.NEIGHBORS.NORTH | this.NEIGHBORS.EAST | this.NEIGHBORS.SOUTH | this.NEIGHBORS.WEST
        };
        
        // Precomputed tile lookup tables for performance
        this.tileLookupCache = new Map();
        this.initializeLookupCache();
    }

    /**
     * Apply auto-tiling to a terrain map
     * @param {Array} terrainMap - 2D array of base terrain types
     * @param {Object} options - Tiling options
     * @returns {Object} - Processed map with transition tiles
     */
    autoTile(terrainMap, options = {}) {
        const {
            enableTransitions = true,
            enableCorners = true,
            enableVariation = true,
            layers = ['base', 'transition', 'overlay']
        } = options;
        
        const height = terrainMap.length;
        const width = terrainMap[0].length;
        
        // Initialize result with multiple layers
        const result = {
            base: this.deepCopy2D(terrainMap),
            transition: this.createEmptyLayer(width, height),
            overlay: this.createEmptyLayer(width, height),
            metadata: {
                width,
                height,
                processedTiles: 0,
                transitionTiles: 0,
                cornerTiles: 0
            }
        };
        
        // Process each cell for transitions
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const baseTile = terrainMap[y][x];
                const processedTile = this.processTileTransitions(
                    terrainMap, x, y, baseTile, {
                        enableTransitions,
                        enableCorners,
                        enableVariation
                    }
                );
                
                if (processedTile) {
                    if (processedTile.layer === 'base') {
                        result.base[y][x] = processedTile.tileId;
                    } else if (processedTile.layer === 'transition') {
                        result.transition[y][x] = processedTile.tileId;
                        result.metadata.transitionTiles++;
                    } else if (processedTile.layer === 'overlay') {
                        result.overlay[y][x] = processedTile.tileId;
                    }
                    
                    if (processedTile.isCorner) {
                        result.metadata.cornerTiles++;
                    }
                }
                
                result.metadata.processedTiles++;
            }
        }

        if (enableTransitions) {
            result.autotile = resolveAutotileGrid(terrainMap);
        }
        
        return result;
    }

    /**
     * Process transitions for a single tile
     */
    processTileTransitions(terrainMap, x, y, baseTile, options) {
        const height = terrainMap.length;
        const width = terrainMap[0].length;
        
        // Calculate bitmask for neighboring terrain
        let mask = 0;
        const neighbors = this.getNeighborTiles(terrainMap, x, y);
        
        // Check each direction for matching terrain type
        const terrainType = this.getTerrainType(baseTile);
        
        for (const [direction, neighborTile] of Object.entries(neighbors)) {
            if (neighborTile && this.getTerrainType(neighborTile) === terrainType) {
                mask |= this.NEIGHBORS[direction.toUpperCase()];
            }
        }
        
        // Special handling for shoreline transitions
        if (this.isWaterTile(baseTile)) {
            return this.processWaterTransition(terrainMap, x, y, mask, neighbors, options);
        }
        
        // Special handling for forest edges
        if (this.isTreeTile(baseTile)) {
            return this.processForestTransition(terrainMap, x, y, mask, neighbors, options);
        }
        
        // Special handling for cliff/elevation changes
        if (this.isRockTile(baseTile)) {
            return this.processRockTransition(terrainMap, x, y, mask, neighbors, options);
        }
        
        // Default terrain variation
        if (options.enableVariation && this.rng.chance(0.1)) {
            return this.selectVariationTile(baseTile, mask);
        }
        
        return null; // No change needed
    }

    /**
     * Process water shoreline transitions
     */
    processWaterTransition(terrainMap, x, y, mask, neighbors, options) {
        // Check if water tile is adjacent to land
        let hasLandNeighbor = false;
        const landDirections = [];
        
        for (const [direction, tile] of Object.entries(neighbors)) {
            if (tile && !this.isWaterTile(tile)) {
                hasLandNeighbor = true;
                landDirections.push(direction.toUpperCase());
            }
        }
        
        if (!hasLandNeighbor) {
            // Deep water - no transition needed
            return null;
        }
        
        // Calculate shore transition mask
        let shoreMask = 0;
        for (const direction of landDirections) {
            shoreMask |= this.NEIGHBORS[direction];
        }
        
        // Select appropriate shore tile based on mask
        const shoreTiles = this.tileDefinitions.shore;
        if (shoreTiles && shoreTiles[shoreMask]) {
            const tileOptions = shoreTiles[shoreMask];
            const selectedTile = this.selectFromWeightedList(tileOptions);
            
            return {
                tileId: selectedTile,
                layer: 'transition',
                isCorner: this.isCornerPattern(shoreMask),
                mask: shoreMask
            };
        }
        
        // Fallback to simple shore tile
        return {
            tileId: 'shore-1',
            layer: 'transition',
            isCorner: false,
            mask: shoreMask
        };
    }

    /**
     * Process forest edge transitions
     */
    processForestTransition(terrainMap, x, y, mask, neighbors, options) {
        // Check for forest edge conditions
        let hasNonTreeNeighbor = false;
        
        for (const [direction, tile] of Object.entries(neighbors)) {
            if (tile && !this.isTreeTile(tile) && !this.isWaterTile(tile)) {
                hasNonTreeNeighbor = true;
                break;
            }
        }
        
        if (!hasNonTreeNeighbor) {
            // Deep forest - might add variation
            if (options.enableVariation && this.rng.chance(0.15)) {
                const treeTiles = this.tileDefinitions.trees.variations || ['tree-1', 'tree-2', 'tree-3'];
                return {
                    tileId: this.rng.pick(treeTiles),
                    layer: 'base',
                    isCorner: false,
                    mask: mask
                };
            }
            return null;
        }
        
        // Forest edge - select appropriate tree tile
        const edgeTrees = this.tileDefinitions.trees.edge || ['tree-5', 'tree-6'];
        return {
            tileId: this.rng.pick(edgeTrees),
            layer: 'base',
            isCorner: false,
            mask: mask
        };
    }

    /**
     * Process rock formation transitions
     */
    processRockTransition(terrainMap, x, y, mask, neighbors, options) {
        // Rock formations don't typically have smooth transitions
        // Instead, we vary the rock type based on cluster size
        let rockNeighborCount = 0;
        
        for (const [direction, tile] of Object.entries(neighbors)) {
            if (tile && this.isRockTile(tile)) {
                rockNeighborCount++;
            }
        }
        
        // Select rock type based on clustering
        let rockTiles;
        if (rockNeighborCount >= 3) {
            // Dense cluster - use larger rocks
            rockTiles = ['rock-4', 'rock-5', 'rock-6', 'rock-7'];
        } else if (rockNeighborCount >= 1) {
            // Small cluster - use medium rocks
            rockTiles = ['rock-2', 'rock-3', 'rock-4'];
        } else {
            // Isolated rock - use small rocks
            rockTiles = ['rock-1', 'rock-2'];
        }
        
        return {
            tileId: this.rng.pick(rockTiles),
            layer: 'base',
            isCorner: false,
            mask: mask
        };
    }

    /**
     * Get neighboring tiles in all 8 directions
     */
    getNeighborTiles(terrainMap, x, y) {
        const height = terrainMap.length;
        const width = terrainMap[0].length;
        
        return {
            north: (y > 0) ? terrainMap[y - 1][x] : null,
            east: (x < width - 1) ? terrainMap[y][x + 1] : null,
            south: (y < height - 1) ? terrainMap[y + 1][x] : null,
            west: (x > 0) ? terrainMap[y][x - 1] : null,
            northeast: (y > 0 && x < width - 1) ? terrainMap[y - 1][x + 1] : null,
            southeast: (y < height - 1 && x < width - 1) ? terrainMap[y + 1][x + 1] : null,
            southwest: (y < height - 1 && x > 0) ? terrainMap[y + 1][x - 1] : null,
            northwest: (y > 0 && x > 0) ? terrainMap[y - 1][x - 1] : null
        };
    }

    /**
     * Initialize lookup cache for performance
     */
    initializeLookupCache() {
        // Pre-calculate common patterns
        const commonMasks = [
            0, // Isolated
            this.PATTERNS.HORIZONTAL,
            this.PATTERNS.VERTICAL,
            this.PATTERNS.CORNER_NE,
            this.PATTERNS.CORNER_NW,
            this.PATTERNS.CORNER_SE,
            this.PATTERNS.CORNER_SW,
            this.PATTERNS.CROSS
        ];
        
        for (const mask of commonMasks) {
            this.tileLookupCache.set(mask, this.calculateTileForMask(mask));
        }
    }

    /**
     * Calculate appropriate tile for a given mask
     */
    calculateTileForMask(mask) {
        // This would contain the logic for selecting tiles based on bitmask
        // Implementation depends on specific tile set organization
        return null;
    }

    /**
     * Helper functions for terrain type identification
     */
    isWaterTile(tile) {
        return tile && (tile.startsWith('water-') || tile.includes('water'));
    }

    isTreeTile(tile) {
        return tile && (tile.startsWith('tree-') || tile.includes('tree'));
    }

    isRockTile(tile) {
        return tile && (tile.startsWith('rock-') || tile.includes('rock'));
    }

    isShoreTile(tile) {
        return tile && (tile.startsWith('shore-') || tile.includes('shore'));
    }

    getTerrainType(tile) {
        if (this.isWaterTile(tile)) return 'water';
        if (this.isTreeTile(tile)) return 'tree';
        if (this.isRockTile(tile)) return 'rock';
        if (this.isShoreTile(tile)) return 'shore';
        if (tile && tile.startsWith('dirt-')) return 'dirt';
        if (tile && tile.startsWith('sand-')) return 'sand';
        return 'unknown';
    }

    /**
     * Check if mask represents a corner pattern
     */
    isCornerPattern(mask) {
        const cornerMasks = [
            this.PATTERNS.CORNER_NE,
            this.PATTERNS.CORNER_NW,
            this.PATTERNS.CORNER_SE,
            this.PATTERNS.CORNER_SW
        ];
        return cornerMasks.includes(mask);
    }

    /**
     * Select tile from weighted list
     */
    selectFromWeightedList(tileOptions) {
        if (Array.isArray(tileOptions)) {
            return this.rng.pick(tileOptions);
        }
        
        if (typeof tileOptions === 'object') {
            const tiles = Object.keys(tileOptions);
            const weights = Object.values(tileOptions);
            
            const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
            let random = this.rng.next() * totalWeight;
            
            for (let i = 0; i < tiles.length; i++) {
                random -= weights[i];
                if (random <= 0) {
                    return tiles[i];
                }
            }
            
            return tiles[tiles.length - 1];
        }
        
        return tileOptions;
    }

    /**
     * Select variation tile for base terrain
     */
    selectVariationTile(baseTile, mask) {
        const terrainType = this.getTerrainType(baseTile);
        const variations = this.tileDefinitions.variations?.[terrainType];
        
        if (variations && variations.length > 1) {
            const filteredVariations = variations.filter(tile => tile !== baseTile);
            if (filteredVariations.length > 0) {
                return {
                    tileId: this.rng.pick(filteredVariations),
                    layer: 'base',
                    isCorner: false,
                    mask: mask
                };
            }
        }
        
        return null;
    }

    /**
     * Create empty layer
     */
    createEmptyLayer(width, height) {
        const layer = [];
        for (let y = 0; y < height; y++) {
            layer[y] = new Array(width).fill(null);
        }
        return layer;
    }

    /**
     * Deep copy 2D array
     */
    deepCopy2D(array) {
        return array.map(row => [...row]);
    }

    /**
     * Get default terrain tile definitions
     */
    getDefaultTileDefinitions() {
        return {
            shore: {
                // Shore transition patterns mapped to bitmasks
                [this.NEIGHBORS.NORTH]: ['shore-1'],
                [this.NEIGHBORS.EAST]: ['shore-2'], 
                [this.NEIGHBORS.SOUTH]: ['shore-3'],
                [this.NEIGHBORS.WEST]: ['shore-4'],
                [this.NEIGHBORS.NORTH | this.NEIGHBORS.EAST]: ['shore-5'],
                [this.NEIGHBORS.SOUTH | this.NEIGHBORS.WEST]: ['shore-6']
            },
            trees: {
                variations: ['tree-1', 'tree-2', 'tree-3', 'tree-5', 'tree-6', 'tree-7', 'tree-8', 'tree-9'],
                edge: ['tree-5', 'tree-6'],
                dense: ['tree-7', 'tree-8', 'tree-9']
            },
            rocks: {
                small: ['rock-1', 'rock-2'],
                medium: ['rock-3', 'rock-4'],
                large: ['rock-5', 'rock-6', 'rock-7']
            },
            variations: {
                sand: tilesOf('sand'),
                dirt: tilesOf('dirt'),
                water: tilesOf('water')
            }
        };
    }

    /**
     * Generate tileset rules for Wave Function Collapse compatibility
     */
    generateWFCRules() {
        const rules = {};
        const tileTypes = ['sand', 'dirt', 'water', 'shore', 'tree', 'rock'];
        
        for (const [terrainType, tiles] of Object.entries(this.tileDefinitions.variations || {})) {
            for (const tile of tiles) {
                rules[tile] = {
                    frequency: this.calculateTileFrequency(tile),
                    adjacency: this.generateAdjacencyRules(tile, terrainType)
                };
            }
        }
        
        return rules;
    }

    /**
     * Calculate frequency for WFC
     */
    calculateTileFrequency(tile) {
        if (tile.startsWith('sand-')) return 0.4; // Sand is common
        if (tile.startsWith('dirt-')) return 0.3; // Dirt is moderately common
        if (tile.startsWith('water-')) return 0.1; // Water is less common
        if (tile.startsWith('shore-')) return 0.05; // Shore is rare
        if (tile.startsWith('tree-')) return 0.1; // Trees are uncommon
        if (tile.startsWith('rock-')) return 0.05; // Rocks are rare
        return 0.1;
    }

    /**
     * Generate adjacency rules for WFC
     */
    generateAdjacencyRules(tile, terrainType) {
        const adjacency = {
            up: [],
            down: [],
            left: [],
            right: []
        };
        
        // Same terrain type is always compatible
        const compatibleTiles = this.tileDefinitions.variations[terrainType] || [tile];
        
        for (const direction of ['up', 'down', 'left', 'right']) {
            adjacency[direction] = [...compatibleTiles];
            
            // Add transition rules
            if (terrainType === 'sand') {
                adjacency[direction].push(...(this.tileDefinitions.variations.dirt || []));
            }
            if (terrainType === 'water') {
                adjacency[direction].push(...(this.tileDefinitions.shore[this.NEIGHBORS.NORTH] || []));
            }
        }
        
        return adjacency;
    }
}

export default AutoTiler;
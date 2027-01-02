/**
 * What makes the ground of a map look grown instead of tiled: which version of
 * a tile is drawn, which tree stands on a forest tile, and what lies about.
 *
 * Everything follows from the position on the map, so all players and every
 * redraw of a chunk see the same picture. It is only looks: no rule reads it.
 */

import { TERRAIN, TILE_FLAGS } from "../map/TileMap.js";
import { groundMacroFieldAt, sampleSoftBorder, seedSalt } from "../map/groundBorder.js";

// Capture TERRAIN ids, Math methods, and WeakMap at module scope for fast Jest vm.Context execution.
const T_WATER = TERRAIN.WATER;
const T_SHORE = TERRAIN.SHORE;
const T_GROUND = TERRAIN.GROUND;
const T_EARTH = TERRAIN.EARTH;
const T_ROAD = TERRAIN.ROAD;
const T_CLIFF = TERRAIN.CLIFF;
const T_TREES = TERRAIN.TREES;
const T_BRIDGE = TERRAIN.BRIDGE;
const FLAG_IMPASSABLE = TILE_FLAGS.IMPASSABLE;
const FLAG_UNBUILDABLE = TILE_FLAGS.UNBUILDABLE;
const FLAG_RAMP = TILE_FLAGS.RAMP;
const FLAG_DECK = TILE_FLAGS.DECK;

const LocalMath = globalThis.Math;
const mAbs = LocalMath.abs;
const mCeil = LocalMath.ceil;
const mFloor = LocalMath.floor;
const mImul = LocalMath.imul;
const mMax = LocalMath.max;
const mMin = LocalMath.min;
const U8C = globalThis.Uint8ClampedArray;
const LocalWeakMap = globalThis.WeakMap;

/** How far, in tiles, a tree or detail and its shadow can reach out of its own tile. */
export const VARIETY_REACH = 3;

function mixSalt(salt, seed) {
    return seed === 0 ? salt : seedSalt(seed, salt);
}

/** Pseudo-random number in [0, 1) for a tile; each `salt` (and optional non-zero `seed`) gives an unrelated one. */
export function tileRandom(x, y, salt = 0, seed = 0) {
    const s = mixSalt(salt, seed);
    let h = mImul(x | 0, 374761393) ^ mImul(y | 0, 668265263) ^ mImul(s + 1, 1442695041);
    h = mImul(h ^ (h >>> 15), 2246822519);
    h = mImul(h ^ (h >>> 13), 3266489917);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth noise in [0, 1): areas about `size` tiles wide that share a value. */
export function areaNoise(x, y, size, salt = 0, seed = 0) {
    const px = x / size;
    const py = y / size;
    const ix = mFloor(px);
    const iy = mFloor(py);
    const u0 = px - ix;
    const v0 = py - iy;
    const u = u0 * u0 * (3 - 2 * u0);
    const v = v0 * v0 * (3 - 2 * v0);
    const a = tileRandom(ix, iy, salt, seed);
    const b = tileRandom(ix + 1, iy, salt, seed);
    const c = tileRandom(ix, iy + 1, salt, seed);
    const d = tileRandom(ix + 1, iy + 1, salt, seed);
    const top = a + (b - a) * u;
    return top + (c + (d - c) * u - top) * v;
}

const WEIGHT_TABLE_CACHE = new LocalWeakMap();

function getWeightTable(weights) {
    let table = WEIGHT_TABLE_CACHE.get(weights);
    if (!table) {
        const names = [];
        const cumulative = [];
        let total = 0;
        for (const name of Object.keys(weights)) {
            total += weights[name];
            names.push(name);
            cumulative.push(total);
        }
        table = { names, cumulative, total };
        WEIGHT_TABLE_CACHE.set(weights, table);
    }
    return table;
}

/** Picks a key of `weights` ({ name: weight }) with a random number in [0, 1). */
export function pickWeighted(weights, random) {
    const { names, cumulative, total } = getWeightTable(weights);
    const target = random * total;
    for (let i = 0; i < cumulative.length; i++) {
        if (target < cumulative[i]) return names[i];
    }
    return names[names.length - 1];
}

/**
 * Which version of a plain tile to draw. Of every four versions the first two
 * are quiet and common, and the last two have a feature the eye would find again.
 */
export function plainVersion(x, y, versions, seed = 0) {
    const quiet = tileRandom(x, y, 1, seed) < 0.76;
    const group = mFloor(tileRandom(x, y, 2, seed) * mCeil(versions / 4)) * 4;
    return mMin(versions - 1, group + (quiet ? 0 : 2) + (tileRandom(x, y, 3, seed) < 0.5 ? 0 : 1));
}

/** Which version of a blended edge to draw: the sheet holds the 16 corner masks again for each version. */
export function edgeVersion(x, y, mask, frames, seed = 0) {
    return mask + 16 * mFloor(tileRandom(x, y, 4, seed) * mMax(1, mFloor(frames / 16)));
}

/** Trees of a forest, by kind of wood. A wood is some ten tiles wide and has one main tree. */
const WOODS = {
    temperate: [
        { oak: 8, birch: 1, bush: 2, poplar: 0.4 },
        { pine: 9, birch: 1, bush: 1 },
        { oak: 4, autumn: 2, birch: 3, bush: 2 },
        { birch: 7, pine: 2, bush: 2 },
        { oak: 5, pine: 4, bush: 1.5, poplar: 0.5 }
    ],
    desert: [
        { palm: 8, scrub: 2, thorn: 1 },
        { acacia: 8, thorn: 3, scrub: 2, dead: 0.6 },
        { acacia: 4, palm: 3, scrub: 3 },
        { thorn: 5, scrub: 5, acacia: 2, dead: 1.2 }
    ],
    winter: [
        { fir: 9, shrub: 1, bare: 0.6 },
        { bare: 6, birch: 3, shrub: 2, fir: 1 },
        { fir: 5, birch: 3, bare: 1, shrub: 1 }
    ],
    wetland: [
        { mangrove: 8, palm: 2, dead: 1 },
        { giant: 6, palm: 3, mangrove: 2, dead: 0.8 },
        { mangrove: 5, giant: 3, palm: 2, dead: 1.4 }
    ]
};
const LOW = { temperate: { bush: 1 }, desert: { scrub: 1 }, winter: { shrub: 1 }, wetland: { dead: 1 } };

/** Colours a tree is multiplied by: a little darker, warmer or cooler than drawn. */
const LEAF_TINTS = [0xffffff, 0xf2f2ea, 0xe6e8e0, 0xfff4e2, 0xeaf2f0, 0xdcdfd6, 0xf6ead8];
const TREE_TINTS = {
    temperate: LEAF_TINTS,
    desert: LEAF_TINTS,
    winter: [0xffffff, 0xf0f3f6, 0xe4e9ee, 0xeaf2f8, 0xdadfe4],
    wetland: [0xffffff, 0xedf2e6, 0xe2ebdc, 0xf0f2e0, 0xd8e4d4, 0xe6e2d2]
};

const spot = (x, y, salt, reach, seed = 0) => (tileRandom(x, y, salt, seed) - 0.5) * 2 * reach;

/**
 * The trees and bushes on a forest tile, as `{ animation, pick, x, y, scale, tint }`:
 * `pick` in [0, 1) chooses the version, and `x` and `y` are where it stands, in tiles.
 */
export function treesOn(x, y, biome, seed = 0) {
    const woods = WOODS[biome];
    if (!woods) return [];
    // Noise gathers round the middle, so stretch it to give each kind of wood its share
    const area = mMax(0, mMin(0.999, (areaNoise(x, y, 11, 20, seed) - 0.5) * 1.7 + 0.5));
    const tints = TREE_TINTS[biome];
    const wood = woods[mFloor(area * woods.length)];
    const plant = (salt, weights, reach, low) => ({
        animation: pickWeighted(weights, tileRandom(x, y, salt, seed)),
        pick: tileRandom(x, y, salt + 1, seed),
        x: x + 0.5 + spot(x, y, salt + 2, reach, seed),
        y: y + 0.6 + spot(x, y, salt + 3, reach, seed),
        scale: (low ? 0.75 : 0.86) + tileRandom(x, y, salt + 4, seed) * 0.3,
        tint: tints[mFloor(tileRandom(x, y, salt + 5, seed) * tints.length)]
    });
    const trees = [plant(30, wood, 0.32, false)];
    if (tileRandom(x, y, 29, seed) < 0.3) trees.push(plant(40, LOW[biome], 0.45, true));
    return trees;
}

/** Bushes of their own; a wet climate has young mangroves. */
const BUSHES = { ...LOW, wetland: { mangrove: 1 } };

/** The low plant of a climate on a tile of its own, such as on ground that recovers (EC91), in the same form as `treesOn`. */
export function bushOn(x, y, biome, seed = 0, size = 1) {
    const tints = TREE_TINTS[biome] ?? LEAF_TINTS;
    return {
        animation: pickWeighted(BUSHES[biome] ?? BUSHES.temperate, tileRandom(x, y, 70, seed)),
        pick: tileRandom(x, y, 71, seed),
        x: x + 0.5 + spot(x, y, 72, 0.3, seed),
        y: y + 0.6 + spot(x, y, 73, 0.3, seed),
        scale: (0.75 + tileRandom(x, y, 74, seed) * 0.3) * size * (biome === "wetland" ? 0.55 : 1),
        tint: tints[mFloor(tileRandom(x, y, 75, seed) * tints.length)]
    };
}

/** Small things on open ground, by place: common ones first. */
const DETAILS = {
    temperate: {
        grass: { tuft: 10, tallgrass: 3, pebbles: 2, stones: 0.6, twigs: 0.8, leaves: 0.5, stump: 0.12, log: 0.12 },
        meadow: { tuft: 5, tallgrass: 5, daisies: 3, buttercups: 3, poppies: 1.2 },
        soil: { pebbles: 8, stones: 1.6, tuft: 3, twigs: 1.5 },
        woodside: { twigs: 4, leaves: 5, tuft: 4, mushrooms: 1, log: 0.8, stump: 0.8 },
        beach: { pebbles: 8, twigs: 1.2, stones: 0.8 }
    },
    desert: {
        grass: { tuft: 6, pebbles: 7, stones: 1.6, twigs: 0.8, succulent: 0.8 },
        meadow: { tuft: 6, tallgrass: 6, succulent: 1.5, blooms: 2 },
        soil: { pebbles: 9, stones: 3, twigs: 1, tuft: 1 },
        woodside: { twigs: 4, tuft: 5, tallgrass: 3, succulent: 1 },
        beach: { pebbles: 8, stones: 1, twigs: 1 }
    },
    winter: {
        grass: { drift: 8, tuft: 5, pebbles: 2, stones: 0.8, twigs: 0.6 },
        meadow: { tuft: 6, heather: 5, drift: 4 },
        soil: { pebbles: 8, stones: 1.6, drift: 3, tuft: 2, twigs: 1 },
        woodside: { twigs: 4, drift: 4, tuft: 3, log: 0.8, stump: 0.8 },
        beach: { pebbles: 8, drift: 2, stones: 1 }
    },
    wetland: {
        grass: { ferns: 8, moss: 6, reeds: 4, vines: 2, deadlog: 0.6 },
        meadow: { ferns: 6, reeds: 6, lilypads: 3, moss: 4 },
        soil: { moss: 7, roots: 5, deadlog: 2, walkway: 0.6 },
        woodside: { roots: 6, vines: 5, ferns: 5, moss: 4, deadlog: 1.5 },
        beach: { reeds: 8, lilypads: 5, ford: 2, walkway: 0.8 }
    }
};

/** Border-specific detail pools so grass reaches into dirt and stones lie along rock (M60). */
const EDGE_GRASS = {
    temperate: { tuft: 9, tallgrass: 4, pebbles: 2 },
    desert: { tuft: 8, tallgrass: 3, succulent: 1.5, pebbles: 2 },
    winter: { tuft: 8, heather: 4, drift: 3, pebbles: 1.5 },
    wetland: { ferns: 8, moss: 4, reeds: 3 }
};
const ROCK_DETAILS = { stones: 5, pebbles: 7, tuft: 1.5 };

/** Part of the tiles with something on them, in the barest and in the richest areas. */
const DETAIL_SHARE = { grass: [0.04, 0.34], meadow: [0.3, 0.75], soil: [0.04, 0.26], woodside: [0.35, 0.6], beach: [0.03, 0.2] };

/** What lies on an open tile, in the same form as `treesOn`. `terrainAt(x, y)` gives the terrain of any tile. */
export function detailsOn(x, y, biome, terrainAt, options = {}) {
    const kinds = DETAILS[biome];
    const terrain = terrainAt(x, y);
    if (!kinds || (terrain !== T_GROUND && terrain !== T_EARTH && terrain !== T_SHORE)) return [];

    const seed = typeof options === "number" ? options : (options?.seed ?? 0);
    const rockAt = typeof options === "object" && options?.rockAt ? options.rockAt : null;

    const tw = terrainAt(x - 1, y);
    const te = terrainAt(x + 1, y);
    const tn = terrainAt(x, y - 1);
    const ts = terrainAt(x, y + 1);
    const around = [tw, te, tn, ts];

    // Nothing floats at the water's edge or lies on the road/bridge
    if (around.some((t) => t === T_WATER || t === T_ROAD || t === T_BRIDGE)) return [];
    // Enclosed 1x1 hole surrounded by cliffs stays empty (matches terrainVariety.test.js)
    const cliffCardinals = (tw === T_CLIFF ? 1 : 0) + (te === T_CLIFF ? 1 : 0) + (tn === T_CLIFF ? 1 : 0) + (ts === T_CLIFF ? 1 : 0);
    if (cliffCardinals === 4) return [];

    let place = terrain === T_EARTH ? "soil" : terrain === T_SHORE ? "beach" : "grass";
    const borderSeed = seed === 0 ? 1 : seed;
    const isRockAt = (nx, ny) => (terrainAt(nx, ny) === T_CLIFF || (rockAt && rockAt(nx, ny))) ? 1 : 0;
    const rockBorder = sampleSoftBorder(isRockAt, x, y, borderSeed, 919);

    let weights = null;
    let share = 0;
    let oxBias = 0;
    let oyBias = 0;

    if (rockBorder.bleedIn > 0.28) {
        // Stones and pebbles hug cliffs and pit-rim rock without overhanging a cliff face
        weights = ROCK_DETAILS;
        share = 0.22 + rockBorder.bleedIn * 0.44;
        if (tw === T_CLIFF && te !== T_CLIFF) oxBias = 0.22;
        else if (te === T_CLIFF && tw !== T_CLIFF) oxBias = -0.22;
        if (tn === T_CLIFF && ts !== T_CLIFF) oyBias = 0.22;
        else if (ts === T_CLIFF && tn !== T_CLIFF) oyBias = -0.22;
    } else if (cliffCardinals > 0) {
        return [];
    } else if ((terrain === T_EARTH || terrain === T_SHORE) && around.includes(T_TREES)) {
        place = "woodside";
    } else if (terrain === T_EARTH || terrain === T_SHORE) {
        const isGrassAt = (nx, ny) => {
            const nt = terrainAt(nx, ny);
            return (nt === T_GROUND || nt === T_TREES) ? 1 : 0;
        };
        const grassBorder = sampleSoftBorder(isGrassAt, x, y, borderSeed, 929);
        if (grassBorder.bleedIn > 0.26) {
            weights = EDGE_GRASS[biome] ?? EDGE_GRASS.temperate;
            share = 0.18 + grassBorder.bleedIn * 0.44;
        }
    }

    if (!weights) {
        if (around.includes(T_TREES)) place = "woodside";
        else if (place === "grass" && areaNoise(x, y, 7, 50, seed) > 0.7) place = "meadow";

        const [bare, rich] = DETAIL_SHARE[place];
        const growthMod = groundMacroFieldAt(x, y, borderSeed).growth;
        const densityT = mMax(0, mMin(1, areaNoise(x, y, 9, 51, seed) * 0.60 + growthMod * 0.40));
        share = bare + (rich - bare) * densityT;
        weights = kinds[place];
    }

    const found = [];
    for (let i = 0; i < 2; i++) {
        const salt = 60 + i * 10;
        if (tileRandom(x, y, salt, seed) >= (i === 0 ? share : share * 0.4)) break;
        const reach = (oxBias !== 0 || oyBias !== 0) ? 0.28 : 0.5;
        found.push({
            animation: pickWeighted(weights, tileRandom(x, y, salt + 1, seed)),
            pick: tileRandom(x, y, salt + 2, seed),
            x: x + 0.5 + oxBias + spot(x, y, salt + 3, reach, seed),
            y: y + 0.5 + oyBias + spot(x, y, salt + 4, reach, seed),
            scale: 0.8 + tileRandom(x, y, salt + 5, seed) * 0.4,
            tint: 0xffffff
        });
    }
    return found;
}

/** Climate-scoped large rock sets (`n-rocks-<biome>`, RA02). */
export const BLOCKING_ROCK_ANIMS = Object.freeze(["boulder", "group"]);
export const PASSABLE_ROCK_ANIMS = Object.freeze(["outcrop"]);
/** Climate-scoped ruin sets (`n-ruins-<biome>`, RA02). */
export const BLOCKING_RUIN_ANIMS = Object.freeze(["wall", "car", "roof"]);
export const PASSABLE_RUIN_ANIMS = Object.freeze(["crater"]);

const ROCK_CLIMATES = new Set(["temperate", "desert", "winter"]);
const ROCK_WEIGHTS = { boulder: 5, group: 4, outcrop: 3 };
const RUIN_WEIGHTS = { wall: 3, car: 3, roof: 3, crater: 3 };

const BLOCKING_ROCK_SET = new Set(BLOCKING_ROCK_ANIMS);
const BLOCKING_RUIN_SET = new Set(BLOCKING_RUIN_ANIMS);

/** True when a placed rock/ruin entry physically blocks ground unit movement. */
export function isBlockingFeature(feature) {
    return Boolean(feature?.blocking);
}

function isOpenLandTile(terrainAt, x, y) {
    const t = terrainAt(x, y);
    return t === T_GROUND || t === T_EARTH;
}

function hasOpenCardinals(terrainAt, x, y) {
    return isOpenLandTile(terrainAt, x - 1, y)
        && isOpenLandTile(terrainAt, x + 1, y)
        && isOpenLandTile(terrainAt, x, y - 1)
        && isOpenLandTile(terrainAt, x, y + 1);
}

function hasOpenRing(terrainAt, x, y) {
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            if (!isOpenLandTile(terrainAt, x + dx, y + dy)) return false;
        }
    }
    return true;
}

/** Deterministic non-adjacent spacing filter: tile wins only if its priority beats all 8 neighbours. */
function isSpacedCandidate(x, y, salt, seed) {
    const mine = tileRandom(x, y, salt, seed);
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const other = tileRandom(x + dx, y + dy, salt, seed);
            if (other > mine || (other === mine && (dy < 0 || (dy === 0 && dx < 0)))) return false;
        }
    }
    return true;
}

function resolveFeatureOptions(options) {
    if (typeof options === "number") {
        return { seed: options, allowBlocking: true, blockedAt: null, isExcluded: null };
    }
    return {
        seed: options?.seed ?? 0,
        allowBlocking: options?.allowBlocking ?? true,
        blockedAt: typeof options?.blockedAt === "function" ? options.blockedAt : null,
        isExcluded: typeof options?.isExcluded === "function" ? options.isExcluded : null
    };
}

/**
 * Large rocks (single boulders, rock groups, flat outcrops) on an open tile.
 * `boulder` and `group` are marked `blocking: true`; `outcrop` is passable.
 * When `options.blockedAt` is passed, blocking rocks are emitted only where
 * `blockedAt(x, y)` confirms the tile is blocked on the map.
 */
export function rocksOn(x, y, biome, terrainAt, options = {}) {
    if (!ROCK_CLIMATES.has(biome) || !isOpenLandTile(terrainAt, x, y)) return [];
    const { seed, allowBlocking, blockedAt, isExcluded } = resolveFeatureOptions(options);
    if (isExcluded && isExcluded(x, y)) return [];
    if (!hasOpenCardinals(terrainAt, x, y)) return [];

    // Sparse scenic clusters (~1.3% of eligible open ground)
    const patch = areaNoise(x, y, 16, 120, seed);
    if (patch < 0.56) return [];
    const roll = tileRandom(x, y, 121, seed);
    const chance = 0.025 + (patch - 0.56) * 0.14;
    if (roll >= chance) return [];
    if (!isSpacedCandidate(x, y, 122, seed)) return [];

    const animation = pickWeighted(ROCK_WEIGHTS, tileRandom(x, y, 123, seed));
    const blocking = BLOCKING_ROCK_SET.has(animation);
    if (blocking) {
        if (!allowBlocking || !hasOpenRing(terrainAt, x, y)) return [];
        if (blockedAt && !blockedAt(x, y)) return [];
    }
    // Avoid overlapping a ruin winner on the same tile
    const ruinRoll = tileRandom(x, y, 141, seed);
    if (ruinRoll < 0.04) return [];

    return [{
        sprite: "n-rocks",
        animation,
        pick: tileRandom(x, y, 124, seed),
        x: x + 0.5,
        y: y + 0.52,
        scale: blocking ? (0.88 + tileRandom(x, y, 125, seed) * 0.22) : (0.85 + tileRandom(x, y, 125, seed) * 0.28),
        tint: 0xffffff,
        blocking,
        tx: x,
        ty: y
    }];
}

/**
 * Ruins (broken wall, burnt-out 1950s car, collapsed roof, shell hole with rubble)
 * on an open tile. `wall`, `car`, and `roof` are marked `blocking: true`;
 * `crater` is passable.
 */
export function ruinsOn(x, y, biome, terrainAt, options = {}) {
    if (!ROCK_CLIMATES.has(biome) || !isOpenLandTile(terrainAt, x, y)) return [];
    const { seed, allowBlocking, blockedAt, isExcluded } = resolveFeatureOptions(options);
    if (isExcluded && isExcluded(x, y)) return [];
    if (!hasOpenCardinals(terrainAt, x, y)) return [];

    // Sparse war-torn pockets (~0.6% of eligible open ground)
    const patch = areaNoise(x, y, 22, 140, seed);
    if (patch < 0.60) return [];
    const roll = tileRandom(x, y, 141, seed);
    const chance = 0.016 + (patch - 0.60) * 0.095;
    if (roll >= chance) return [];
    if (!isSpacedCandidate(x, y, 142, seed)) return [];

    const animation = pickWeighted(RUIN_WEIGHTS, tileRandom(x, y, 143, seed));
    const blocking = BLOCKING_RUIN_SET.has(animation);
    if (blocking) {
        if (!allowBlocking || !hasOpenRing(terrainAt, x, y)) return [];
        if (blockedAt && !blockedAt(x, y)) return [];
    }

    return [{
        sprite: "n-ruins",
        animation,
        pick: tileRandom(x, y, 144, seed),
        x: x + 0.5,
        y: y + 0.52,
        scale: 0.90 + tileRandom(x, y, 145, seed) * 0.16,
        tint: 0xffffff,
        blocking,
        tx: x,
        ty: y
    }];
}

/**
 * Marks `TILE_FLAGS.IMPASSABLE | TILE_FLAGS.UNBUILDABLE` on every tile where
 * `rocksOn` / `ruinsOn` places a blocking boulder, rock group, broken wall,
 * burnt-out car, or collapsed roof, so map passability always matches visuals.
 *
 * Returns the number of blocking tiles applied.
 */
export function applyVarietyBlockers(tileMap, options = {}) {
    if (!tileMap || !tileMap.terrain || !tileMap.flags) return 0;
    const biome = options.biome ?? tileMap.biome;
    if (!ROCK_CLIMATES.has(biome)) return 0;

    const { width, height, terrain, flags, buildingGrid } = tileMap;
    const seed = options.seed ?? tileMap.seed ?? 0;
    const margin = Math.max(2, options.margin ?? 2);
    const clearRadius = Math.max(0, options.spawnClearRadius ?? 10);
    const keepClear = Array.isArray(options.keepClear) ? options.keepClear : [];
    const excluded = new Set();

    const addRect = (rx, ry, rw, rh, pad = 1) => {
        const x0 = mMax(0, mFloor(rx) - pad);
        const y0 = mMax(0, mFloor(ry) - pad);
        const x1 = mMin(width - 1, mFloor(rx + rw) + pad);
        const y1 = mMin(height - 1, mFloor(ry + rh) + pad);
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) excluded.add(y * width + x);
        }
    };

    for (const site of options.stripMines || []) {
        for (const pt of site.pitTiles || []) excluded.add(pt.y * width + pt.x);
        for (const rt of site.rampTiles || []) excluded.add(rt.y * width + rt.x);
    }
    for (const seep of options.dieselSeeps || []) {
        const area = seep.levelArea || { x: seep.x - 1, y: seep.y - 1, width: 3, height: 3 };
        addRect(area.x, area.y, area.width, area.height, 1);
    }
    for (const seep of options.marineOilSeeps || []) {
        addRect(seep.x, seep.y, seep.width || 4, seep.height || 4, 1);
    }
    for (const crater of options.bolideCraters || []) {
        const r = (crater.radius || 3) + 1;
        addRect(crater.x - r, crater.y - r, r * 2, r * 2, 0);
    }
    for (const tree of options.blossomTrees || []) {
        addRect(tree.x, tree.y, 1, 1, 1);
    }
    for (const town of options.towns || []) {
        const b = town.bounds || town;
        const tw = b.width || (b.radius ? b.radius * 2 : 12);
        const th = b.height || (b.radius ? b.radius * 2 : 12);
        const tx = b.x !== undefined ? b.x - (b.bounds ? 0 : tw * 0.5) : town.x - tw * 0.5;
        const ty = b.y !== undefined ? b.y - (b.bounds ? 0 : th * 0.5) : town.y - th * 0.5;
        addRect(tx, ty, tw, th, 2);
    }

    const clearR2 = clearRadius * clearRadius;
    const isExcluded = (x, y) => {
        if (x < margin || y < margin || x >= width - margin || y >= height - margin) return true;
        const idx = y * width + x;
        if (excluded.has(idx)) return true;
        if (buildingGrid && buildingGrid[idx] !== 0) return true;
        const f = flags[idx];
        if ((f & (FLAG_IMPASSABLE | FLAG_UNBUILDABLE | FLAG_RAMP | FLAG_DECK)) !== 0) return true;
        for (let i = 0; i < keepClear.length; i++) {
            const p = keepClear[i];
            if (!p) continue;
            const dx = x - p.x;
            const dy = y - p.y;
            if (dx * dx + dy * dy <= clearR2) return true;
        }
        return false;
    };

    const terrainAt = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? T_CLIFF : terrain[y * width + x]);
    const featureOpts = { seed, allowBlocking: true, isExcluded };
    const blockers = new Set();

    for (let ty = margin; ty < height - margin; ty++) {
        for (let tx = margin; tx < width - margin; tx++) {
            if (terrain[ty * width + tx] !== T_GROUND && terrain[ty * width + tx] !== T_EARTH) continue;
            const list = [
                ...rocksOn(tx, ty, biome, terrainAt, featureOpts),
                ...ruinsOn(tx, ty, biome, terrainAt, featureOpts)
            ];
            for (const entry of list) {
                if (!entry.blocking) continue;
                const idx = ty * width + tx;
                flags[idx] |= FLAG_IMPASSABLE | FLAG_UNBUILDABLE;
                blockers.add(idx);
                break;
            }
        }
    }

    if (tileMap.varietyBlockers instanceof Set) {
        for (const idx of blockers) tileMap.varietyBlockers.add(idx);
    } else {
        tileMap.varietyBlockers = blockers;
    }
    return blockers.size;
}

/** Light and dark patches of the ground: [red, green, blue] laid over it where it is lighter and where it is darker. */
const PATCH_COLORS = {
    temperate: { light: [[178, 165, 104], [136, 152, 92]], dark: [[30, 44, 26], [52, 42, 28]] },
    desert: { light: [[214, 192, 146], [196, 150, 104]], dark: [[92, 60, 38], [84, 72, 50]] },
    winter: { light: [[214, 224, 232], [198, 206, 210]], dark: [[74, 90, 108], [92, 98, 100]] },
    wetland: { light: [[116, 134, 88], [134, 124, 84]], dark: [[24, 38, 22], [44, 36, 22]] }
};

/**
 * Pixels (RGBA) of a seamless square of soft patches, laid over the whole map
 * at two sizes. Even the same tile looks different ten tiles further on.
 */
export function patchPixels(biome, size = 256, strength = 0.19, seed = 0) {
    const colors = PATCH_COLORS[biome] ?? PATCH_COLORS.temperate;
    const pixels = new U8C(size * size * 4);
    /** Noise that repeats after `cells` cells. */
    const wrapped = (px, py, cells, salt) => {
        const x = (px / size) * cells;
        const y = (py / size) * cells;
        const ix = mFloor(x);
        const iy = mFloor(y);
        const u0 = x - ix;
        const v0 = y - iy;
        const u = u0 * u0 * (3 - 2 * u0);
        const v = v0 * v0 * (3 - 2 * v0);
        const x0 = ix % cells;
        const y0 = iy % cells;
        const x1 = (ix + 1) % cells;
        const y1 = (iy + 1) % cells;
        const a = tileRandom(x0, y0, salt, seed);
        const b = tileRandom(x1, y0, salt, seed);
        const c = tileRandom(x0, y1, salt, seed);
        const d = tileRandom(x1, y1, salt, seed);
        const top = a + (b - a) * u;
        return top + (c + (d - c) * u - top) * v;
    };
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const tone = (wrapped(x, y, 8, 80) * 0.5 + wrapped(x, y, 17, 81) * 0.28 + wrapped(x, y, 37, 82) * 0.14 + wrapped(x, y, 83, 83) * 0.08 - 0.5) * 2;
            const stretched = mMax(-1, mMin(1, tone * 1.42));
            const [one, two] = stretched > 0 ? colors.light : colors.dark;
            const hue = mMax(0, mMin(1, (wrapped(x, y, 7, 84) - 0.5) * 3 + 0.5));
            const i = (y * size + x) * 4;
            pixels[i] = one[0] + (two[0] - one[0]) * hue;
            pixels[i + 1] = one[1] + (two[1] - one[1]) * hue;
            pixels[i + 2] = one[2] + (two[2] - one[2]) * hue;
            pixels[i + 3] = mMin(1, mAbs(stretched) * 1.9) * strength * 255;
        }
    }
    return pixels;
}

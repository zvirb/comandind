/**
 * What makes the ground of a map look grown instead of tiled: which version of
 * a tile is drawn, which tree stands on a forest tile, and what lies about.
 *
 * Everything follows from the position on the map, so all players and every
 * redraw of a chunk see the same picture. It is only looks: no rule reads it.
 */

import { TERRAIN } from "../map/TileMap.js";

/** How far, in tiles, a tree or detail and its shadow can reach out of its own tile. */
export const VARIETY_REACH = 3;

/** Pseudo-random number in [0, 1) for a tile; each `salt` gives an unrelated one. */
export function tileRandom(x, y, salt = 0) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(salt + 1, 1442695041);
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h = Math.imul(h ^ (h >>> 13), 3266489917);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth noise in [0, 1): areas about `size` tiles wide that share a value. */
export function areaNoise(x, y, size, salt = 0) {
    const [px, py] = [x / size, y / size];
    const [ix, iy] = [Math.floor(px), Math.floor(py)];
    const ease = (t) => t * t * (3 - 2 * t);
    const [u, v] = [ease(px - ix), ease(py - iy)];
    const at = (dx, dy) => tileRandom(ix + dx, iy + dy, salt);
    const top = at(0, 0) + (at(1, 0) - at(0, 0)) * u;
    const low = at(0, 1) + (at(1, 1) - at(0, 1)) * u;
    return top + (low - top) * v;
}

/** Picks a key of `weights` ({ name: weight }) with a random number in [0, 1). */
export function pickWeighted(weights, random) {
    const entries = Object.entries(weights);
    let left = random * entries.reduce((sum, [, weight]) => sum + weight, 0);
    for (const [name, weight] of entries) {
        left -= weight;
        if (left < 0) return name;
    }
    return entries[entries.length - 1][0];
}

/**
 * Which version of a plain tile to draw. Of every four versions the first two
 * are quiet and common, and the last two have a feature the eye would find again.
 */
export function plainVersion(x, y, versions) {
    const quiet = tileRandom(x, y, 1) < 0.76;
    const group = Math.floor(tileRandom(x, y, 2) * Math.ceil(versions / 4)) * 4;
    return Math.min(versions - 1, group + (quiet ? 0 : 2) + (tileRandom(x, y, 3) < 0.5 ? 0 : 1));
}

/** Which version of a blended edge to draw: the sheet holds the 16 corner masks again for each version. */
export function edgeVersion(x, y, mask, frames) {
    return mask + 16 * Math.floor(tileRandom(x, y, 4) * Math.max(1, Math.floor(frames / 16)));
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
const LOW = { temperate: "bush", desert: "scrub", winter: "shrub", wetland: "dead" };

/** Colours a tree is multiplied by: a little darker, warmer or cooler than drawn. */
const LEAF_TINTS = [0xffffff, 0xf2f2ea, 0xe6e8e0, 0xfff4e2, 0xeaf2f0, 0xdcdfd6, 0xf6ead8];
const TREE_TINTS = {
    temperate: LEAF_TINTS,
    desert: LEAF_TINTS,
    winter: [0xffffff, 0xf0f3f6, 0xe4e9ee, 0xeaf2f8, 0xdadfe4],
    wetland: [0xffffff, 0xedf2e6, 0xe2ebdc, 0xf0f2e0, 0xd8e4d4, 0xe6e2d2]
};

const spot = (x, y, salt, reach) => (tileRandom(x, y, salt) - 0.5) * 2 * reach;

/**
 * The trees and bushes on a forest tile, as `{ animation, pick, x, y, scale, tint }`:
 * `pick` in [0, 1) chooses the version, and `x` and `y` are where it stands, in tiles.
 */
export function treesOn(x, y, biome) {
    const woods = WOODS[biome];
    if (!woods) return [];
    // Noise gathers round the middle, so stretch it to give each kind of wood its share
    const area = Math.max(0, Math.min(0.999, (areaNoise(x, y, 11, 20) - 0.5) * 1.7 + 0.5));
    const tints = TREE_TINTS[biome];
    const wood = woods[Math.floor(area * woods.length)];
    const plant = (salt, weights, reach, low) => ({
        animation: pickWeighted(weights, tileRandom(x, y, salt)),
        pick: tileRandom(x, y, salt + 1),
        x: x + 0.5 + spot(x, y, salt + 2, reach),
        y: y + 0.6 + spot(x, y, salt + 3, reach),
        scale: (low ? 0.75 : 0.86) + tileRandom(x, y, salt + 4) * 0.3,
        tint: tints[Math.floor(tileRandom(x, y, salt + 5) * tints.length)]
    });
    const trees = [plant(30, wood, 0.32, false)];
    if (tileRandom(x, y, 29) < 0.3) trees.push(plant(40, { [LOW[biome]]: 1 }, 0.45, true));
    return trees;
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
/** Part of the tiles with something on them, in the barest and in the richest areas. */
const DETAIL_SHARE = { grass: [0.04, 0.34], meadow: [0.3, 0.75], soil: [0.04, 0.26], woodside: [0.35, 0.6], beach: [0.03, 0.2] };

/** What lies on an open tile, in the same form as `treesOn`. `terrainAt(x, y)` gives the terrain of any tile. */
export function detailsOn(x, y, biome, terrainAt) {
    const kinds = DETAILS[biome];
    const terrain = terrainAt(x, y);
    if (!kinds || (terrain !== TERRAIN.GROUND && terrain !== TERRAIN.EARTH && terrain !== TERRAIN.SHORE)) return [];

    let place = terrain === TERRAIN.EARTH ? "soil" : terrain === TERRAIN.SHORE ? "beach" : "grass";
    const around = [terrainAt(x - 1, y), terrainAt(x + 1, y), terrainAt(x, y - 1), terrainAt(x, y + 1)];
    // Nothing floats at the water's edge, lies on the road or hangs from a cliff
    if (around.some((t) => t === TERRAIN.WATER || t === TERRAIN.ROAD || t === TERRAIN.CLIFF || t === TERRAIN.BRIDGE)) return [];
    if (around.includes(TERRAIN.TREES)) place = "woodside";
    else if (place === "grass" && areaNoise(x, y, 7, 50) > 0.7) place = "meadow";

    const [bare, rich] = DETAIL_SHARE[place];
    const share = bare + (rich - bare) * areaNoise(x, y, 9, 51);
    const found = [];
    for (let i = 0; i < 2; i++) {
        const salt = 60 + i * 10;
        if (tileRandom(x, y, salt) >= (i === 0 ? share : share * 0.4)) break;
        found.push({
            animation: pickWeighted(kinds[place], tileRandom(x, y, salt + 1)),
            pick: tileRandom(x, y, salt + 2),
            x: x + 0.5 + spot(x, y, salt + 3, 0.5),
            y: y + 0.5 + spot(x, y, salt + 4, 0.5),
            scale: 0.8 + tileRandom(x, y, salt + 5) * 0.4,
            tint: 0xffffff
        });
    }
    return found;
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
export function patchPixels(biome, size = 256, strength = 0.19) {
    const colors = PATCH_COLORS[biome] ?? PATCH_COLORS.temperate;
    const pixels = new Uint8ClampedArray(size * size * 4);
    const ease = (t) => t * t * (3 - 2 * t);
    /** Noise that repeats after `cells` cells. */
    const wrapped = (px, py, cells, salt) => {
        const [x, y] = [(px / size) * cells, (py / size) * cells];
        const [ix, iy] = [Math.floor(x), Math.floor(y)];
        const [u, v] = [ease(x - ix), ease(y - iy)];
        const at = (dx, dy) => tileRandom((ix + dx) % cells, (iy + dy) % cells, salt);
        const top = at(0, 0) + (at(1, 0) - at(0, 0)) * u;
        return top + (at(0, 1) + (at(1, 1) - at(0, 1)) * u - top) * v;
    };
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const tone = (wrapped(x, y, 8, 80) * 0.5 + wrapped(x, y, 17, 81) * 0.28 + wrapped(x, y, 37, 82) * 0.14 + wrapped(x, y, 83, 83) * 0.08 - 0.5) * 2;
            const [one, two] = tone > 0 ? colors.light : colors.dark;
            const hue = Math.max(0, Math.min(1, (wrapped(x, y, 7, 84) - 0.5) * 3 + 0.5));
            const i = (y * size + x) * 4;
            for (let c = 0; c < 3; c++) pixels[i + c] = one[c] + (two[c] - one[c]) * hue;
            pixels[i + 3] = Math.min(1, Math.abs(tone) * 1.9) * strength * 255;
        }
    }
    return pixels;
}

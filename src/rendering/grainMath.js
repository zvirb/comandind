/**
 * The fine grain of the ground (M107): blades, crumbs, ripples and snow crust of 1 to 3 pixels, and which ground has which.
 * Plain numbers, so that tests can check them; `GroundGrain` draws them.
 */

import { TERRAIN } from "../map/TileMap.js";

/** Side of the picture of the grain, which repeats, in world pixels. */
export const GRAIN_SIZE = 512;
/** Levels of graphics without grain. */
const PLAIN_QUALITIES = new Set(["low", "medium"]);

export function hasGrain(quality = "high") {
    return !PLAIN_QUALITIES.has(String(quality ?? "high").trim().toLowerCase());
}

/** How much of the grain shows, 0 to 1, where one pixel of the screen covers so many of the world: none below 60% zoom. */
export function grainStrength(worldPixels) {
    return Math.min(1, Math.max(0, (1.66 - worldPixels) / 0.5));
}

const GRASS = [1, 0, 0, 0];
const CRUMBS = [0, 1, 0, 0];
const RIPPLES = [0, 0, 1, 0];
const CRUST = [0, 0, 0, 1];
const blend = (a, b, share) => a.map((part, i) => part * (1 - share) + b[i] * share);

/**
 * For each climate what its ground, earth and shore are made of: shares of blades, crumbs, ripples and crust, the colour
 * of what catches the light and of what lies in the shade, and how strong it is.
 */
export const GRAIN_LOOKS = Object.freeze({
    temperate: {
        ground: { mix: blend(GRASS, CRUMBS, 0.12), light: [0.6, 0.68, 0.36], dark: [0.1, 0.16, 0.07], strength: 0.62 },
        earth: { mix: CRUMBS, light: [0.72, 0.64, 0.5], dark: [0.14, 0.1, 0.07], strength: 0.34 },
        shore: { mix: blend(RIPPLES, CRUMBS, 0.5), light: [0.86, 0.79, 0.62], dark: [0.25, 0.2, 0.14], strength: 0.42 }
    },
    desert: {
        ground: { mix: blend(RIPPLES, CRUMBS, 0.35), light: [0.98, 0.86, 0.64], dark: [0.4, 0.25, 0.13], strength: 0.46 },
        earth: { mix: CRUMBS, light: [0.9, 0.72, 0.52], dark: [0.28, 0.16, 0.09], strength: 0.34 },
        shore: { mix: blend(RIPPLES, CRUMBS, 0.3), light: [1, 0.9, 0.7], dark: [0.4, 0.28, 0.17], strength: 0.42 }
    },
    winter: {
        ground: { mix: blend(CRUST, RIPPLES, 0.4), light: [1, 0.985, 0.95], dark: [0.42, 0.53, 0.72], strength: 0.5 },
        earth: { mix: blend(CRUMBS, CRUST, 0.3), light: [0.84, 0.82, 0.8], dark: [0.16, 0.15, 0.17], strength: 0.5 },
        shore: { mix: blend(CRUST, CRUMBS, 0.4), light: [0.95, 0.97, 1], dark: [0.34, 0.42, 0.54], strength: 0.46 }
    },
    wetland: {
        ground: { mix: blend(GRASS, CRUMBS, 0.2), light: [0.5, 0.58, 0.3], dark: [0.06, 0.11, 0.06], strength: 0.62 },
        earth: { mix: CRUMBS, light: [0.52, 0.45, 0.33], dark: [0.08, 0.06, 0.04], strength: 0.34 },
        shore: { mix: blend(CRUMBS, RIPPLES, 0.4), light: [0.62, 0.56, 0.42], dark: [0.14, 0.11, 0.07], strength: 0.42 }
    }
});

const KIND = new Map([
    [TERRAIN.GROUND, 0], [TERRAIN.TREES, 0], [TERRAIN.CRYSTAL, 0], [TERRAIN.EARTH, 1], [TERRAIN.SHORE, 2]
]);

const BARE = new Set([TERRAIN.WATER, TERRAIN.CLIFF, TERRAIN.BRIDGE]);

/**
 * One pixel for each tile: red is ground, green earth, blue shore, and alpha says that grain may run out over it. Roads
 * have none of their own; water, rock and bridges end it.
 */
export function grainMap({ tiles, width, height }, into = new Uint8Array(width * height * 4)) {
    into.fill(0);
    for (let i = 0; i < width * height; i++) {
        const kind = KIND.get(tiles[i]);
        if (kind !== undefined) into[i * 4 + kind] = 255;
        if (!BARE.has(tiles[i])) into[i * 4 + 3] = 255;
    }
    return into;
}

function randomOf(seed) {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Noise that repeats after `size` pixels, with one value every `cell` pixels. */
function softNoise(size, cell, random) {
    const count = size / cell;
    const values = Float32Array.from({ length: count * count }, random);
    const ease = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
        const [px, py] = [x / cell, y / cell];
        const [ix, iy] = [Math.floor(px), Math.floor(py)];
        const [u, v] = [ease(px - ix), ease(py - iy)];
        const at = (a, b) => values[(((b % count) + count) % count) * count + (((a % count) + count) % count)];
        const top = at(ix, iy) * (1 - u) + at(ix + 1, iy) * u;
        return top * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v;
    };
}

/**
 * The four grains in the channels of one picture. 128 is the plain ground, more is lit from the upper left, less is shade.
 * It repeats at its edges.
 */
export function buildGrainPicture(size = GRAIN_SIZE) {
    const random = randomOf(90721);
    const layers = Array.from({ length: 4 }, () => new Float32Array(size * size));
    const put = (layer, x, y, value) => {
        const at = (((y % size) + size) % size) * size + (((x % size) + size) % size);
        layer[at] = layer[at] * (1 - Math.min(1, Math.abs(value))) + value;
    };
    const [blades, crumbs, ripples, crust] = layers;
    const share = (size * size) / (512 * 512);
    const clumps = softNoise(size, 32, random);

    // Blades: short strokes that lean, each with its shade to the lower right, thicker in clumps
    for (let i = 0; i < 17000 * share; i++) {
        const [x, y] = [random() * size, random() * size];
        if (random() > 0.25 + clumps(x, y)) continue;
        const long = 3 + random() * 4;
        const lean = (random() - 0.5) * 1.5;
        const bright = 0.35 + random() * 0.6;
        for (let step = 0; step < long; step++) {
            const [px, py] = [Math.floor(x + (lean * step * step) / long), Math.floor(y - step)];
            const fade = 1 - (step / long) * 0.3;
            put(blades, px + 1, py + 1, -0.6 * bright * fade);
            put(blades, px, py, (random() < 0.25 ? -0.5 : 1) * bright * fade);
        }
    }

    // Crumbs: grains of soil, and now and then a small stone with a lit and a dark side
    for (let i = 0; i < 15000 * share; i++) {
        const [x, y] = [Math.floor(random() * size), Math.floor(random() * size)];
        if (random() > 0.3 + clumps(y, x)) continue;
        const wide = random() < 0.06 ? 2 : random() < 0.3 ? 1 : 0;
        const bright = 0.3 + random() * 0.55;
        for (let dy = 0; dy <= wide; dy++) for (let dx = 0; dx <= wide; dx++) put(crumbs, x + dx, y + dy, dx + dy > wide ? -bright * 0.4 : bright);
        for (let d = 0; d <= wide; d++) {
            put(crumbs, x + d + 1, y + wide + 1, -bright * 0.8);
            put(crumbs, x + wide + 1, y + d + 1, -bright * 0.6);
        }
    }

    // Ripples run across the wind, bent and broken by slow noise, steep on the far side
    const bend = softNoise(size, 64, random);
    const calm = softNoise(size, 32, random);
    const fine = softNoise(size, 2, random);
    const [turnX, turnY] = [size / 32, size / 11]; // whole turns, so that the picture repeats
    // Crust: fine crystals, small hollows, and a few that glitter
    const hollow = softNoise(size, 8, random);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const at = y * size + x;
            const turn = (((x * Math.round(turnX) + y * Math.round(turnY)) / size + bend(x, y) * 2.4) % 1 + 1) % 1;
            const wave = turn < 0.68 ? turn / 0.68 : (1 - turn) / 0.32;
            ripples[at] = (wave - 0.5) * 1.3 * Math.max(0, calm(x, y) * 1.5 - 0.3) + (fine(x, y) - 0.5) * 0.45;
            const slope = hollow(x + 2, y + 2) - hollow(x - 1, y - 1);
            crust[at] = slope * 1.1 + (fine(y, x) - 0.5) * 0.6 + (random() < 0.004 ? 0.8 : 0);
        }
    }

    const data = new Uint8Array(size * size * 4);
    layers.forEach((layer, channel) => {
        let sum = 0;
        for (const value of layer) sum += value;
        const middle = sum / layer.length; // so that the grain makes no ground lighter or darker as a whole
        for (let i = 0; i < layer.length; i++) {
            data[i * 4 + channel] = Math.round(Math.min(1, Math.max(0, 0.5 + (layer[i] - middle) * 0.5)) * 255);
        }
    });
    return { data, size };
}

/**
 * Versioned JSON map file format and loader with RLE-packed tile layers (M09).
 *
 * Stores terrain, elevation, flags, resource fields, strip mine sites, diesel
 * seeps, wild herds, Blossom Trees, starting positions, props, and neutral
 * buildings. Run-length encoding keeps even a 1024x1024 map compact (a few MB
 * or far less) while preserving exact byte-for-byte round-trip fidelity.
 *
 * Pure module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { DEFAULT_TILE_SIZE, TileMap } from "./TileMap.js";

export const MAP_FORMAT_VERSION = 1;
export const LAYER_ENCODING = "rle-v1";

/**
 * Run-length encode a numeric array/TypedArray into flat `[value, count, ...]` pairs.
 */
export function encodeRle(data) {
    if (!data || data.length === 0) return [];
    const out = [];
    let current = data[0];
    let count = 1;
    for (let i = 1; i < data.length; i++) {
        const val = data[i];
        if (val === current) {
            count++;
        } else {
            out.push(current, count);
            current = val;
            count = 1;
        }
    }
    out.push(current, count);
    return out;
}

/**
 * Decode a flat `[value, count, ...]` RLE array into a TypedArray of `expectedLength`.
 */
export function decodeRle(encoded, expectedLength, ArrayCtor = Uint8Array) {
    if (!Array.isArray(encoded) || encoded.length % 2 !== 0) {
        throw new Error("Invalid RLE layer: expected even-length [value, count] array");
    }
    const out = new ArrayCtor(expectedLength);
    let offset = 0;
    for (let i = 0; i < encoded.length; i += 2) {
        const value = encoded[i];
        const count = encoded[i + 1];
        if (!Number.isInteger(count) || count < 0) {
            throw new Error(`Invalid RLE run count: ${String(count)}`);
        }
        if (offset + count > expectedLength) {
            throw new Error(`RLE layer exceeds expected length ${expectedLength}`);
        }
        out.fill(value, offset, offset + count);
        offset += count;
    }
    if (offset !== expectedLength) {
        throw new Error(`RLE layer length mismatch: decoded ${offset}, expected ${expectedLength}`);
    }
    return out;
}

function cloneJsonValue(value, fallback) {
    if (value === undefined || value === null) return fallback;
    return JSON.parse(JSON.stringify(value));
}

/**
 * Serialize a map and all gameplay layers to a versioned JSON string.
 */
export function saveMapFile({
    tileMap,
    resources = [],
    stripMines = [],
    dieselSeeps = [],
    marineOilSeeps = [],
    wildHerds = [],
    blossomTrees = [],
    bolideCraters = [],
    startingPositions = [],
    props = [],
    neutralBuildings = [],
    meta = null
} = {}) {
    if (!tileMap || !(tileMap.terrain instanceof Uint8Array)) {
        throw new Error("saveMapFile requires a TileMap instance");
    }

    const expected = tileMap.width * tileMap.height;
    const elevation = ArrayBuffer.isView(tileMap.elevation)
        ? tileMap.elevation
        : new Uint8Array(expected);
    const flags = ArrayBuffer.isView(tileMap.flags)
        ? tileMap.flags
        : new Uint8Array(expected);

    const payload = {
        version: MAP_FORMAT_VERSION,
        width: tileMap.width,
        height: tileMap.height,
        tileSize: tileMap.tileSize ?? DEFAULT_TILE_SIZE,
        biome: tileMap.biome || "temperate",
        layers: {
            encoding: LAYER_ENCODING,
            terrain: encodeRle(tileMap.terrain),
            elevation: encodeRle(elevation),
            flags: encodeRle(flags)
        },
        resources: cloneJsonValue(resources, []),
        stripMines: cloneJsonValue(stripMines, []),
        dieselSeeps: cloneJsonValue(dieselSeeps, []),
        marineOilSeeps: cloneJsonValue(marineOilSeeps, []),
        wildHerds: cloneJsonValue(wildHerds, []),
        blossomTrees: cloneJsonValue(blossomTrees, []),
        bolideCraters: cloneJsonValue(bolideCraters, []),
        startingPositions: cloneJsonValue(startingPositions, []),
        props: cloneJsonValue(props, []),
        neutralBuildings: cloneJsonValue(neutralBuildings, []),
        meta: cloneJsonValue(meta, null)
    };

    return JSON.stringify(payload);
}

/**
 * Parse, validate, and unpack a versioned JSON map file.
 */
export function loadMapFile(json) {
    if (typeof json !== "string") {
        throw new Error("loadMapFile expects a JSON string");
    }
    const data = JSON.parse(json);
    if (!data || typeof data !== "object" || data.version !== MAP_FORMAT_VERSION) {
        throw new Error(`Unsupported map format version: ${String(data?.version)}`);
    }
    const { width, height } = data;
    if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
        throw new Error(`Invalid map dimensions: ${String(width)}x${String(height)}`);
    }
    if (!data.layers || data.layers.encoding !== LAYER_ENCODING) {
        throw new Error(`Unsupported map layer encoding: ${String(data.layers?.encoding)}`);
    }

    const total = width * height;
    const terrain = decodeRle(data.layers.terrain, total, Uint8Array);
    const elevation = decodeRle(data.layers.elevation, total, Uint8Array);
    const flags = decodeRle(data.layers.flags, total, Uint8Array);

    const tileMap = new TileMap({
        width,
        height,
        tileSize: data.tileSize ?? DEFAULT_TILE_SIZE,
        biome: data.biome || "temperate"
    });
    tileMap.terrain.set(terrain);
    tileMap.elevation.set(elevation);
    tileMap.flags.set(flags);

    return {
        version: data.version,
        tileMap,
        resources: Array.isArray(data.resources) ? data.resources : [],
        stripMines: Array.isArray(data.stripMines) ? data.stripMines : [],
        dieselSeeps: Array.isArray(data.dieselSeeps) ? data.dieselSeeps : [],
        marineOilSeeps: Array.isArray(data.marineOilSeeps) ? data.marineOilSeeps : [],
        wildHerds: Array.isArray(data.wildHerds) ? data.wildHerds : [],
        blossomTrees: Array.isArray(data.blossomTrees) ? data.blossomTrees : [],
        bolideCraters: Array.isArray(data.bolideCraters) ? data.bolideCraters : [],
        startingPositions: Array.isArray(data.startingPositions) ? data.startingPositions : [],
        props: Array.isArray(data.props) ? data.props : [],
        neutralBuildings: Array.isArray(data.neutralBuildings) ? data.neutralBuildings : [],
        meta: data.meta && typeof data.meta === "object" ? data.meta : null
    };
}

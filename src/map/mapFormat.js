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

import { DEFAULT_TILE_SIZE, TileMap, migrateLegacyElevation, stampStripMineOnTileMap } from "./TileMap.js";
import {
    DEFAULT_ERA,
    DEFAULT_GAME_VERSION,
    FORMAT_ERROR_CODES,
    FormatDurabilityError,
    buildEnvelope,
    cloneSafeJson,
    normalizeCampaignMeta,
    normalizeEra,
    runMigrations,
    safeJsonParse,
    verifyEnvelopeChecksum
} from "../core/formatEnvelope.js";

export const MAP_FORMAT_VERSION = 2;
export const LAYER_ENCODING = "rle-v1";

const MAP_MIGRATIONS = Object.freeze({
    1: (legacy) => {
        const era = normalizeEra(legacy.meta?.era ?? DEFAULT_ERA, { kind: "map" });
        return {
            ...legacy,
            version: 2,
            bolideCraters: Array.isArray(legacy.bolideCraters) ? legacy.bolideCraters : [],
            envelope: buildEnvelope({
                kind: "map",
                formatVersion: 2,
                gameVersion: legacy.meta?.gameVersion ?? DEFAULT_GAME_VERSION,
                era,
                campaign: normalizeCampaignMeta(legacy.meta?.campaign ?? null),
                rulesHash: legacy.meta?.rulesHash ?? null,
                customRulesPatch: legacy.meta?.customRulesPatch ?? null,
                stateHash: null,
                payload: undefined
            })
        };
    }
});

function extractMapPayload(data) {
    return {
        width: data.width,
        height: data.height,
        tileSize: data.tileSize,
        biome: data.biome,
        layers: data.layers,
        resources: data.resources ?? [],
        stripMines: data.stripMines ?? [],
        dieselSeeps: data.dieselSeeps ?? [],
        marineOilSeeps: data.marineOilSeeps ?? [],
        wildHerds: data.wildHerds ?? [],
        ...(data.roamingHerds?.length ? { roamingHerds: data.roamingHerds } : {}),
        blossomTrees: data.blossomTrees ?? [],
        bolideCraters: data.bolideCraters ?? [],
        startingPositions: data.startingPositions ?? [],
        props: data.props ?? [],
        neutralBuildings: data.neutralBuildings ?? [],
        meta: data.meta ?? null
    };
}

/**
 * Step a parsed map object sequentially from v1..current to MAP_FORMAT_VERSION.
 */
export function migrateMap(rawMap) {
    const parsed = typeof rawMap === "string" ? safeJsonParse(rawMap, { kind: "map" }) : rawMap;
    return runMigrations(parsed, {
        kind: "map",
        targetVersion: MAP_FORMAT_VERSION,
        migrations: MAP_MIGRATIONS
    });
}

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
    return cloneSafeJson(value);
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
    roamingHerds = [],
    blossomTrees = [],
    bolideCraters = [],
    startingPositions = [],
    props = [],
    neutralBuildings = [],
    meta = null,
    gameVersion = DEFAULT_GAME_VERSION,
    era = DEFAULT_ERA,
    campaign = null,
    rulesHash = null,
    customRulesPatch = null
} = {}) {
    if (!tileMap || !(tileMap.terrain instanceof Uint8Array)) {
        throw new Error("saveMapFile requires a TileMap instance");
    }

    const expected = tileMap.width * tileMap.height;
    const terrainHeight = tileMap.terrainHeight instanceof Int8Array
        ? tileMap.terrainHeight
        : migrateLegacyElevation(tileMap.elevation, expected, { terrain: tileMap.terrain });
    const flags = ArrayBuffer.isView(tileMap.flags)
        ? tileMap.flags
        : new Uint8Array(expected);
    const waterDepth = ArrayBuffer.isView(tileMap.waterDepth)
        ? tileMap.waterDepth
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
            terrainHeight: encodeRle(terrainHeight),
            elevation: encodeRle(terrainHeight),
            flags: encodeRle(flags),
            waterDepth: encodeRle(waterDepth)
        },
        resources: cloneJsonValue(resources, []),
        stripMines: cloneJsonValue(stripMines, []),
        dieselSeeps: cloneJsonValue(dieselSeeps, []),
        marineOilSeeps: cloneJsonValue(marineOilSeeps, []),
        wildHerds: cloneJsonValue(wildHerds, []),
        ...(roamingHerds?.length ? { roamingHerds: cloneJsonValue(roamingHerds, []) } : {}),
        blossomTrees: cloneJsonValue(blossomTrees, []),
        bolideCraters: cloneJsonValue(bolideCraters, []),
        startingPositions: cloneJsonValue(startingPositions, []),
        props: cloneJsonValue(props, []),
        neutralBuildings: cloneJsonValue(neutralBuildings, []),
        meta: cloneJsonValue(meta, null)
    };

    payload.envelope = buildEnvelope({
        kind: "map",
        formatVersion: MAP_FORMAT_VERSION,
        gameVersion,
        era,
        campaign,
        rulesHash,
        customRulesPatch,
        stateHash: typeof tileMap.hash === "function" ? tileMap.hash() : null,
        payload: extractMapPayload(payload)
    });

    return JSON.stringify(payload);
}

/**
 * Parse, validate, and unpack a versioned JSON map file.
 */
export function loadMapFile(json, { verifyChecksum = true } = {}) {
    if (typeof json !== "string") {
        throw new Error("loadMapFile expects a JSON string");
    }
    const data = migrateMap(json);
    verifyEnvelopeChecksum(data.envelope, extractMapPayload(data), { kind: "map", verifyChecksum });

    const { width, height } = data;
    if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.INVALID_PAYLOAD,
            `Invalid map dimensions: ${String(width)}x${String(height)}`,
            {
                kind: "map",
                version: data.version,
                userMessage: `This map file has invalid dimensions (${String(width)}x${String(height)}).`
            }
        );
    }
    if (!data.layers || data.layers.encoding !== LAYER_ENCODING) {
        throw new FormatDurabilityError(
            FORMAT_ERROR_CODES.UNSUPPORTED_ENCODING,
            `Unsupported map layer encoding: ${String(data.layers?.encoding)}`,
            {
                kind: "map",
                version: data.version,
                userMessage: `This map file uses an unsupported layer encoding (${String(data.layers?.encoding)}).`
            }
        );
    }

    const total = width * height;
    const terrain = decodeRle(data.layers.terrain, total, Uint8Array);
    const hasSignedHeight = Array.isArray(data.layers.terrainHeight);
    const flags = decodeRle(data.layers.flags, total, Uint8Array);

    const tileMap = new TileMap({
        width,
        height,
        tileSize: data.tileSize ?? DEFAULT_TILE_SIZE,
        biome: data.biome || "temperate"
    });
    tileMap.terrain.set(terrain);
    if (hasSignedHeight) {
        tileMap.terrainHeight.set(decodeRle(data.layers.terrainHeight, total, Int8Array));
    } else {
        const legacyElev = decodeRle(data.layers.elevation, total, Uint8Array);
        tileMap.terrainHeight.set(migrateLegacyElevation(legacyElev, total, { terrain: tileMap.terrain }));
        tileMap._migratedFromLegacyElevation = true;
    }
    tileMap.flags.set(flags);
    if (Array.isArray(data.layers.waterDepth)) {
        tileMap.waterDepth.set(decodeRle(data.layers.waterDepth, total, Uint8Array));
    } else {
        // Old maps without stored depth get it computed by distance from shore (M46).
        tileMap.recomputeWaterDepth({ addSandbanks: false });
    }
    if (!hasSignedHeight && Array.isArray(data.stripMines) && data.stripMines.length > 0) {
        for (const site of data.stripMines) {
            if (site) stampStripMineOnTileMap(tileMap, site);
        }
    }
    tileMap.syncCliffPieces({
        stripMines: Array.isArray(data.stripMines) ? data.stripMines : [],
        bolideCraters: Array.isArray(data.bolideCraters) ? data.bolideCraters : []
    });

    return {
        version: data.version,
        envelope: data.envelope ? cloneSafeJson(data.envelope) : null,
        era: data.envelope?.era ?? DEFAULT_ERA,
        campaign: data.envelope?.campaign ? cloneSafeJson(data.envelope.campaign) : null,
        rulesHash: data.envelope?.rulesHash ?? null,
        customRulesPatch: data.envelope?.customRulesPatch ? cloneSafeJson(data.envelope.customRulesPatch) : null,
        tileMap,
        resources: Array.isArray(data.resources) ? data.resources : [],
        stripMines: Array.isArray(data.stripMines) ? data.stripMines : [],
        dieselSeeps: Array.isArray(data.dieselSeeps) ? data.dieselSeeps : [],
        marineOilSeeps: Array.isArray(data.marineOilSeeps) ? data.marineOilSeeps : [],
        wildHerds: Array.isArray(data.wildHerds) ? data.wildHerds : [],
        roamingHerds: Array.isArray(data.roamingHerds) ? data.roamingHerds : [],
        blossomTrees: Array.isArray(data.blossomTrees) ? data.blossomTrees : [],
        bolideCraters: Array.isArray(data.bolideCraters) ? data.bolideCraters : [],
        startingPositions: Array.isArray(data.startingPositions) ? data.startingPositions : [],
        props: Array.isArray(data.props) ? data.props : [],
        neutralBuildings: Array.isArray(data.neutralBuildings) ? data.neutralBuildings : [],
        meta: data.meta && typeof data.meta === "object" ? data.meta : null
    };
}

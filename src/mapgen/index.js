/**
 * Advanced Map Generation System - Entry Point
 *
 * Exports the map generation components for game integration.
 * ML evaluation is intentionally NOT imported statically so default skirmish
 * map generation never pulls TensorFlow.js into the New Game path (M04).
 */

import AdvancedMapGenerator from './AdvancedMapGenerator.js';
import WaveFunctionCollapse from './WaveFunctionCollapse.js';
import AutoTiler, {
    CLIFF_FRAME_INDEX,
    DS15_MATERIAL_ORDER,
    buildTransitionShowcaseMap,
    computeCornerMask,
    resolveAutotileGrid,
    resolveAutotileTileAt
} from './AutoTiler.js';
import {
    CLIFF_TILE_SOCKETS,
    WANG_MASK_SOCKETS,
    QUARRY_RAMP_SOCKETS,
    resolveCliffTileAt,
    areCliffTilesCompatible,
    findConnectingCliffTiles,
    selectConnectingCliffTile,
    areWangMasksCompatible,
    findConnectingWangMasks,
    selectConnectingWangMask,
    buildWfcRulesFromCliffSockets,
    buildWfcRulesFromWangSockets,
    validateAutotileGridSockets
} from "./tileSockets.js";
import ResourcePlacer, {
    DEFAULT_FAIRNESS_RADIUS,
    STARTER_FIELD_STEP,
    START_CRYSTAL_CLEAR_RADIUS
} from './ResourcePlacer.js';
import SymmetricGenerator from './SymmetricGenerator.js';
import MapValidator from './MapValidator.js';
import {
    CRUISER_CHANNEL_WIDTH,
    DEFAULT_WATER_MODE,
    MAX_SHORE_DISTANCE,
    MIN_STRAIGHT_SHORE_LEN,
    WATER_MODES,
    WATER_MODE_LABELS,
    buildWaterClearanceAnchors,
    carveCoastSea,
    carveIslandsSea,
    findStraightShoreNear,
    normalizeWaterMode,
    validateSeaConnectivity
} from './SeaMapBuilder.js';
import {
    ACROSS_WATER_KINDS,
    BEACH_KINDS,
    BEACH_WIDTHS,
    buildOceanIslandsMap,
    buildTwoShoresMap,
    computeSeaWidthTiles,
    normalizeAcrossWaterKind,
    validateAcrossTheWaterMap
} from './AcrossTheWaterBuilder.js';
import {
    buildGreatRiverMap,
    validateGreatRiverMap
} from './GreatRiverBuilder.js';
import {
    DEFAULT_ACROSS_WATER_SHARES,
    MIDDLE_POI_KINDS,
    planAcrossWaterResources,
    summarizeAcrossWaterResources
} from './AcrossWaterResources.js';

/** Match sizes the skirmish setup offers. */
export const PLAYER_COUNTS = Object.freeze([2, 4, 6, 8]);

/** Side of a map for two players in tiles, unless another size is asked for. Campaign maps start smaller and double (Q57, Q61). */
export const MAP_AREA_TILES = 256;

/** Q21 + M37: Biomes available in skirmish setup. */
export const SKIRMISH_BIOMES = Object.freeze(['temperate', 'desert', 'winter', 'wetland']);

export const BIOME_LABELS = Object.freeze({
    temperate: 'Temperate',
    desert: 'Desert',
    winter: 'Winter',
    wetland: 'Wetland & Jungle'
});

/** Normalize any seed input to a deterministic non-negative 32-bit integer. */
export function normalizeSeed(seed) {
    if (typeof seed === 'number' && Number.isFinite(seed)) {
        return Math.trunc(Math.abs(seed)) % 1000000000;
    }
    if (typeof seed === 'string' && seed.trim().length > 0) {
        const numeric = Number(seed.trim());
        if (Number.isFinite(numeric)) {
            return Math.trunc(Math.abs(numeric)) % 1000000000;
        }
        let hash = 2166136261;
        for (let i = 0; i < seed.length; i++) {
            hash ^= seed.charCodeAt(i);
            hash = Math.imul(hash, 16777619) >>> 0;
        }
        return hash % 1000000000;
    }
    return randomSeed();
}

import { generateFreshSeed } from "../core/seededRandom.js";

export function randomSeed() {
    return generateFreshSeed();
}

/** Map size for a number of players (Q19), from `mapSizes` in rules.json: [{ maxPlayers, tiles }], smallest first. */
export function getMapSizeForPlayers(playerCount, mapSizes, requestedTiles) {
    if (mapSizes.some(({ tiles }) => tiles === requestedTiles && tiles > 0)) {
        return { width: requestedTiles, height: requestedTiles };
    }
    const { tiles } = mapSizes.find(({ maxPlayers }) => playerCount <= maxPlayers) ?? mapSizes[mapSizes.length - 1];
    return { width: tiles, height: tiles };
}

export { MAP_LAYOUTS, MAP_LAYOUT_LABELS, normalizeMapLayout } from './NaturalTerrain.js';
export { measureMapFairness } from './mapFairness.js';

// Main exports
export {
    AdvancedMapGenerator,
    WaveFunctionCollapse,
    AutoTiler,
    CLIFF_FRAME_INDEX,
    DS15_MATERIAL_ORDER,
    buildTransitionShowcaseMap,
    computeCornerMask,
    resolveAutotileGrid,
    resolveAutotileTileAt,
    CLIFF_TILE_SOCKETS,
    WANG_MASK_SOCKETS,
    QUARRY_RAMP_SOCKETS,
    resolveCliffTileAt,
    areCliffTilesCompatible,
    findConnectingCliffTiles,
    selectConnectingCliffTile,
    areWangMasksCompatible,
    findConnectingWangMasks,
    selectConnectingWangMask,
    buildWfcRulesFromCliffSockets,
    buildWfcRulesFromWangSockets,
    validateAutotileGridSockets,
    ResourcePlacer,
    DEFAULT_FAIRNESS_RADIUS,
    STARTER_FIELD_STEP,
    START_CRYSTAL_CLEAR_RADIUS,
    SymmetricGenerator,
    MapValidator,
    CRUISER_CHANNEL_WIDTH,
    DEFAULT_WATER_MODE,
    MAX_SHORE_DISTANCE,
    MIN_STRAIGHT_SHORE_LEN,
    WATER_MODES,
    WATER_MODE_LABELS,
    buildWaterClearanceAnchors,
    carveCoastSea,
    carveIslandsSea,
    findStraightShoreNear,
    normalizeWaterMode,
    validateSeaConnectivity,
    ACROSS_WATER_KINDS,
    BEACH_KINDS,
    BEACH_WIDTHS,
    buildOceanIslandsMap,
    buildTwoShoresMap,
    computeSeaWidthTiles,
    normalizeAcrossWaterKind,
    validateAcrossTheWaterMap,
    buildGreatRiverMap,
    validateGreatRiverMap,
    DEFAULT_ACROSS_WATER_SHARES,
    MIDDLE_POI_KINDS,
    planAcrossWaterResources,
    summarizeAcrossWaterResources
};

// Default export is the main generator
export default AdvancedMapGenerator;

// Convenience factory functions
export const createMapGenerator = (options = {}) => {
    return new AdvancedMapGenerator(options);
};

/**
 * Create a competitive skirmish map generator: the same ground and resources
 * for every player (LM01), supported biomes (Q21), and optional ML evaluation
 * disabled by default (M04). Pass the size from getMapSizeForPlayers().
 */
export const createCompetitiveGenerator = (playerCount = 2, options = {}) => {
    const biome = SKIRMISH_BIOMES.includes(options.biome) ? options.biome : 'temperate';
    return new AdvancedMapGenerator({
        width: MAP_AREA_TILES,
        height: MAP_AREA_TILES,
        algorithm: 'skirmish',
        climate: biome === 'winter' ? 'arctic' : biome,
        resourceBalance: true,
        enableAutoTiling: false,
        enableValidation: true,
        enableMLEvaluation: false,
        symmetricStartingResources: true,
        optimizeForPerformance: true,
        ...options,
        playerCount: PLAYER_COUNTS.includes(playerCount) || (options.layout === 'natural' && playerCount >= 2 && playerCount <= 8)
            ? playerCount
            : 2,
        seed: options.seed !== undefined ? normalizeSeed(options.seed) : undefined
    });
};

export const createCampaignGenerator = (options = {}) => {
    const presets = AdvancedMapGenerator.getPresets();
    const config = { ...presets.campaign, enableMLEvaluation: false, ...options };
    return new AdvancedMapGenerator(config);
};

export const createMLEnhancedGenerator = (options = {}) => {
    const config = {
        enableMLEvaluation: true,
        enableValidation: true,
        mlQualityThreshold: 70,
        qualityThreshold: 75,
        maxGenerationAttempts: 3,
        ...options
    };
    return new AdvancedMapGenerator(config);
};

// Utility functions
export const validateMap = (mapData, options = {}) => {
    const validator = new MapValidator(options);
    return validator.validateMap(mapData);
};

export const evaluateMapWithML = async (mapData, options = {}) => {
    const { default: MLMapQualityEvaluator } = await import('./MLMapQualityEvaluator.js');
    const mlEvaluator = new MLMapQualityEvaluator(options);
    const initialized = await mlEvaluator.initialize();

    if (!initialized) {
        throw new Error('Failed to initialize ML evaluator');
    }

    const result = await mlEvaluator.evaluateMap(mapData);
    mlEvaluator.cleanup();

    return result;
};

export const getAvailablePresets = () => {
    return AdvancedMapGenerator.getPresets();
};

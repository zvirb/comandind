/**
 * Advanced Map Generation System - Entry Point
 *
 * Exports the map generation components for game integration.
 * ML evaluation is intentionally NOT imported statically so default skirmish
 * map generation never pulls TensorFlow.js into the New Game path (M04).
 */

import AdvancedMapGenerator from './AdvancedMapGenerator.js';
import WaveFunctionCollapse from './WaveFunctionCollapse.js';
import AutoTiler from './AutoTiler.js';
import ResourcePlacer from './ResourcePlacer.js';
import SymmetricGenerator from './SymmetricGenerator.js';
import MapValidator from './MapValidator.js';

/** Q19: One map size per supported player count. */
export const MAP_SIZES_BY_PLAYER_COUNT = Object.freeze({
    2: Object.freeze({ width: 48, height: 36 }),
    4: Object.freeze({ width: 64, height: 48 }),
    6: Object.freeze({ width: 80, height: 60 }),
    8: Object.freeze({ width: 96, height: 72 })
});

/** Q21: Biomes available at launch. */
export const SKIRMISH_BIOMES = Object.freeze(['temperate', 'desert', 'winter']);

export const BIOME_LABELS = Object.freeze({
    temperate: 'Temperate',
    desert: 'Desert',
    winter: 'Winter'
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

export function randomSeed() {
    return Math.floor(Math.random() * 900000) + 100000;
}

/** Return the canonical map dimensions for a given player count (Q19). */
export function getMapSizeForPlayers(playerCount = 2) {
    return MAP_SIZES_BY_PLAYER_COUNT[playerCount] || MAP_SIZES_BY_PLAYER_COUNT[2];
}

// Main exports
export {
    AdvancedMapGenerator,
    WaveFunctionCollapse,
    AutoTiler,
    ResourcePlacer,
    SymmetricGenerator,
    MapValidator
};

// Default export is the main generator
export default AdvancedMapGenerator;

// Convenience factory functions
export const createMapGenerator = (options = {}) => {
    return new AdvancedMapGenerator(options);
};

/**
 * Create a competitive skirmish map generator with optional ML evaluation
 * disabled by default, one size per player count (Q19), supported biomes
 * (Q21), and symmetric starting resources so every seed validates cleanly (M04).
 */
export const createCompetitiveGenerator = (playerCount = 2, options = {}) => {
    const validPlayers = MAP_SIZES_BY_PLAYER_COUNT[playerCount] ? playerCount : 2;
    const size = getMapSizeForPlayers(validPlayers);
    const biome = SKIRMISH_BIOMES.includes(options.biome) ? options.biome : 'temperate';
    const seed = options.seed !== undefined ? normalizeSeed(options.seed) : undefined;
    const presets = AdvancedMapGenerator.getPresets();

    let baseConfig;
    switch (validPlayers) {
    case 2:
        baseConfig = presets.skirmish1v1;
        break;
    case 4:
        baseConfig = presets.competitive2v2;
        break;
    default:
        baseConfig = {
            playerCount: validPlayers,
            algorithm: 'symmetric',
            symmetryType: 'rotational',
            resourceBalance: true,
            enableValidation: true
        };
    }

    const config = {
        ...baseConfig,
        width: size.width,
        height: size.height,
        playerCount: validPlayers,
        symmetryType: validPlayers === 2 ? 'mirror' : 'rotational',
        climate: biome === 'winter' ? 'arctic' : biome,
        enableAutoTiling: false,
        enableValidation: true,
        enableMLEvaluation: false,
        symmetricStartingResources: true,
        optimizeForPerformance: validPlayers >= 6,
        ...options,
        seed
    };

    return new AdvancedMapGenerator(config);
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

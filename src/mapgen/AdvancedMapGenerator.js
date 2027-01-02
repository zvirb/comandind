/**
 * AdvancedMapGenerator - Main Map Generation System
 * 
 * This is the primary map generation system that combines all advanced
 * algorithms including Wave Function Collapse, Auto-Tiling, Resource
 * Placement, Symmetric Generation, and Validation systems.
 * 
 * Key Features:
 * - Unified interface for all map generation systems
 * - Customizable generation parameters inspired by Genesis Project
 * - Support for single-player and multiplayer maps
 * - Comprehensive validation and balance checking
 * - Integration with the project tile system
 * - Performance optimization and caching
 */

import { createNoise2D } from 'simplex-noise';
import WaveFunctionCollapse from './WaveFunctionCollapse.js';
import AutoTiler from './AutoTiler.js';
import ResourcePlacer from './ResourcePlacer.js';
import SymmetricGenerator from './SymmetricGenerator.js';
import MapValidator from './MapValidator.js';
import { START_DISTANCE, expansionFields, skirmishHeights, skirmishTerrain } from './SkirmishTerrain.js';
import { MIN_NATURAL_SIZE, drawNaturalTerrain, planNaturalMap } from './NaturalTerrain.js';
import { measureMapFairness } from './mapFairness.js';
import { createRngFn, generateFreshSeed } from '../core/seededRandom.js';
import { placeStripMineSites } from '../map/stripMines.js';
import { buildMiningDistricts, ensureDeepShore } from '../map/miningDistricts.js';
import { placeMapFeatures } from '../map/mapFeatures.js';
import { computeWaterDepth } from '../map/waterDepth.js';
import { connectMapRoads } from '../map/roadNetwork.js';
import { tileKind, baseTile, TILE_KINDS, isBuildable } from './TileIds.js';
import { carveCoastSea, carveIslandsSea, normalizeWaterMode } from './SeaMapBuilder.js';
import { buildOceanIslandsMap, buildTwoShoresMap, normalizeAcrossWaterKind } from './AcrossTheWaterBuilder.js';
import { buildGreatRiverMap } from './GreatRiverBuilder.js';
import { planAcrossWaterResources } from './AcrossWaterResources.js';

/**
 * Places that stay at level 0 when plateaus rise (M70): crystal, pits and map
 * features, each as `{ x, y, radius }` in tiles.
 */
function flatSpotsFor({ resources = [], stripMines = [], features = {} }) {
    const spots = [];
    const add = (item, pad) => {
        if (!item) return;
        const b = item.pitBounds || item.bounds;
        if (b && Number.isFinite(b.x)) {
            spots.push({ x: b.x + b.width / 2, y: b.y + b.height / 2, radius: Math.hypot(b.width, b.height) / 2 + pad });
            return;
        }
        if (!Number.isFinite(item.x) || !Number.isFinite(item.y)) return;
        const w = Number(item.width ?? item.w) || 0;
        const h = Number(item.height ?? item.h) || 0;
        const r = Number(item.radius) || Math.hypot(w, h) / 2 || 1;
        spots.push({ x: item.x + w / 2, y: item.y + h / 2, radius: r + pad });
    };
    for (const field of resources || []) for (const node of (Array.isArray(field) ? field : [])) add(node, 3);
    for (const site of stripMines || []) {
        add(site, 4);
        // Copper mountains stand one step up (M53)
        // The wide outer copper canyons lie in the low ground, as canyons do
        if (site.districtKind === 'copper' && !String(site.id).startsWith('copper-outer-') && spots.length > 0) {
            // Copper mountains stand one step up (M53), inside level ground that a ramp can climb from
            // The top reaches well past the pit, so a 3-wide truck gets round it to the plateau's ramp
            const around = spots[spots.length - 1];
            const b = site.pitBounds || site;
            const top = Math.hypot(b.width, b.height) / 2 + 5;
            around.radius = Math.max(around.radius, top + 5);
            around.aroundRise = true;
            spots.push({ x: around.x, y: around.y, radius: top, level: 1 });
        }
    }
    // Oil basins lie on flat plains (M53)
    for (const basin of stripMines?.oilBasins || []) spots.push({ x: basin.centerX, y: basin.centerY, radius: basin.radius + 2 });
    for (const key of ['towns', 'dieselSeeps', 'wildHerds', 'blossomTrees', 'marineOilSeeps', 'bolideCraters']) {
        for (const item of features?.[key] || []) add(item, 4);
    }
    return spots;
}

/** How many maps without a mirror are drawn at most before the fairest of them is taken. */
const NATURAL_ATTEMPTS = 24;

class AdvancedMapGenerator {
    constructor(options = {}) {
        // Default generation parameters
        this.config = {
            // Map dimensions
            width: 40,
            height: 30,
            tileSize: 32,
            
            // Generation method
            algorithm: 'hybrid', // 'skirmish', 'wfc', 'symmetric', 'hybrid', 'classic'
            
            // Environment parameters (Genesis Project inspired)
            climate: 'temperate', // 'desert', 'temperate', 'arctic', 'volcanic'
            waterMode: 'land', // 'land', 'coast', 'islands' (NV08)
            mountainDensity: 0.1, // 0.0 - 1.0
            waterCoverage: 0.15, // 0.0 - 0.5
            forestDensity: 0.2, // 0.0 - 0.5
            
            // Resource parameters
            resourceDensity: 0.08, // Percentage of map with resources
            resourceBalance: true,
            multipleResourceTypes: true,
            
            // Multiplayer settings
            playerCount: 1,
            symmetryType: 'rotational', // 'rotational', 'mirror', 'point'
            startingAreaSize: 8,
            expansionSites: 2,
            symmetricStartingResources: false,
            placeStripMines: true,
            seed: undefined,
            
            // Quality settings
            enableAutoTiling: true,
            enableValidation: true,
            enableMLEvaluation: false,
            maxGenerationAttempts: 5,
            qualityThreshold: 75, // Minimum validation score
            mlQualityThreshold: 70, // Minimum ML evaluation score
            
            // Performance settings
            useWFC: true,
            wfcIterations: 1000,
            optimizeForPerformance: false,
            
            ...options
        };
        
        // Initialize noise generators (seeded when options.seed is provided)
        this.initializeNoiseGenerators(this.config.seed);
        
        // Initialize subsystems
        this.initializeSubsystems();
        
        // Called with a number from 0 to 1 while a map is being built
        this.onProgress = () => {};

        // Generation state
        this.lastGenerationResult = null;
        this.generationStats = {
            totalAttempts: 0,
            successfulGenerations: 0,
            averageScore: 0,
            generationTimes: []
        };
    }

    /**
     * Generate a complete map based on configuration
     * @param {Object} customConfig - Override default configuration
     * @returns {Object} - Complete map data with terrain, resources, and metadata
     */
    async generateMap(customConfig = {}) {
        const startTime = performance.now();
        const config = { ...this.config, ...customConfig };
        if (config.seed === undefined || !Number.isFinite(Number(config.seed))) {
            config.seed = this.config.seed !== undefined && Number.isFinite(Number(this.config.seed))
                ? (Math.trunc(Number(this.config.seed)) >>> 0)
                : generateFreshSeed();
        } else {
            config.seed = Math.trunc(Number(config.seed)) >>> 0;
        }
        this.initializeNoiseGenerators(config.seed);
        if (config.enableMLEvaluation && !this.mlEvaluator) {
            await this.ensureMLEvaluator();
        }
        
        let bestResult = null;
        let bestScore = 0;
        
        // Land without a mirror is drawn again until the starts are alike (M41)
        const attempts = this.isNaturalLand(config)
            ? Math.max(NATURAL_ATTEMPTS, config.maxGenerationAttempts)
            : config.maxGenerationAttempts;
        for (let attempt = 1; attempt <= attempts; attempt++) {
            try {
                console.log(`Map generation attempt ${attempt}/${attempts}`);
                
                // Generate map based on algorithm choice
                const result = await this.generateMapInternal(config, attempt);
                
                if (result.metadata.layout === 'natural') {
                    result.fairness = measureMapFairness(result);
                    if (!result.fairness.fair) {
                        // Kept only in case no attempt is fair: the fairest one
                        const score = (result.fairness.connected ? 50 : 10) * (10 / (10 + result.fairness.worstPct));
                        if (score > bestScore) {
                            bestScore = score;
                            bestResult = result;
                            bestResult.combinedScore = score;
                        }
                        continue;
                    }
                }
                
                // Validate if enabled
                let validationResult = null;
                let mlEvaluationResult = null;
                
                if (config.enableValidation) {
                    validationResult = this.validator.validateMap(result);
                    result.validation = validationResult;
                    
                    console.log(`Validation score: ${validationResult.overall.score}/100 (${validationResult.overall.grade})`);
                }
                
                // ML evaluation if enabled
                if (config.enableMLEvaluation && this.mlEvaluator && this.mlEvaluator.isInitialized) {
                    mlEvaluationResult = await this.mlEvaluator.evaluateMap(result);
                    result.mlEvaluation = mlEvaluationResult;
                    
                    console.log(`ML evaluation score: ${mlEvaluationResult.overall.score}/100 (${mlEvaluationResult.overall.grade}) - Confidence: ${mlEvaluationResult.confidence}%`);
                    
                    if (mlEvaluationResult.recommendations && mlEvaluationResult.recommendations.length > 0) {
                        console.log(`ML recommendations: ${mlEvaluationResult.recommendations.length} suggestions`);
                    }
                }
                
                // Calculate combined score
                let combinedScore = 0;
                if (validationResult && mlEvaluationResult) {
                    // Weight traditional validation and ML evaluation
                    combinedScore = (validationResult.overall.score * 0.6) + (mlEvaluationResult.overall.score * 0.4);
                } else if (validationResult) {
                    combinedScore = validationResult.overall.score;
                } else if (mlEvaluationResult) {
                    combinedScore = mlEvaluationResult.overall.score;
                } else {
                    combinedScore = 75; // Default acceptable score
                }
                
                // Check if this result is better than previous attempts
                if (combinedScore > bestScore) {
                    bestScore = combinedScore;
                    bestResult = result;
                    bestResult.combinedScore = combinedScore;
                }
                
                // Determine if score meets threshold
                const meetsValidationThreshold = !config.enableValidation || (validationResult && validationResult.overall.score >= config.qualityThreshold);
                const meetsMLThreshold = !config.enableMLEvaluation || !this.mlEvaluator?.isInitialized || (mlEvaluationResult && mlEvaluationResult.overall.score >= config.mlQualityThreshold);
                
                if (meetsValidationThreshold && meetsMLThreshold) {
                    bestResult = result;
                    bestResult.combinedScore = combinedScore;
                    break;
                }
                
                if (!config.enableValidation && !config.enableMLEvaluation) {
                    bestResult = result;
                    break;
                }
                
            } catch (error) {
                console.warn(`Generation attempt ${attempt} failed:`, error.message);
                continue;
            }
            
            this.generationStats.totalAttempts++;
        }
        
        if (!bestResult) {
            throw new Error('Failed to generate acceptable map after maximum attempts');
        }
        
        if (config.enableValidation && !bestResult.validation) {
            bestResult.validation = this.validator.validateMap(bestResult);
        }
        
        // Record statistics
        const endTime = performance.now();
        const generationTime = endTime - startTime;
        this.updateGenerationStats(bestResult, generationTime);
        
        this.lastGenerationResult = bestResult;
        this.onProgress(1);
        return bestResult;
    }

    /** Whether this map is drawn without a mirror (M41): on dry land only, as the sea maps lay out their own shores. */
    isNaturalLand(config) {
        return config.layout === 'natural' && config.algorithm === 'skirmish'
            && normalizeWaterMode(config.waterMode) === 'land' && !normalizeAcrossWaterKind(config.acrossWaterKind)
            && config.playerCount >= 2 && config.playerCount <= 8
            && Math.min(config.width, config.height) >= MIN_NATURAL_SIZE;
    }

    /**
     * Internal map generation logic
     */
    async generateMapInternal(config, attempt) {
        // Step 1: Generate base terrain
        config.naturalPlan = this.isNaturalLand(config)
            ? planNaturalMap({
                width: config.width,
                height: config.height,
                playerCount: config.playerCount,
                climate: config.climate,
                seed: config.seed,
                attempt,
                noise: { elevation: this.elevationNoise, moisture: this.moistureNoise, detail: this.detailNoise }
            })
            : null;
        const terrain = await this.generateBaseTerrain(config, attempt);
        
        const plan = config.naturalPlan;
        
        // Step 2: Apply auto-tiling if enabled
        let processedTerrain = terrain;
        if (config.enableAutoTiling) {
            const tilingResult = this.autoTiler.autoTile(terrain, {
                enableTransitions: true,
                enableCorners: true,
                enableVariation: true
            });
            processedTerrain = tilingResult.base;
        }
        
        // Step 3: Generate starting positions
        const startingPositions = this.generateStartingPositions(config, processedTerrain);

        // Step 3b: Carve shared sea / separate islands / ocean-crossing maps (NV08 / M66)
        const acrossWaterKind = normalizeAcrossWaterKind(config.acrossWaterKind);
        const waterMode = normalizeWaterMode(config.waterMode);
        let beaches = [];
        let middleIslands = [];
        let coastOf = null;
        let bridges = [];
        let narrows = [];
        if (acrossWaterKind === 'two-shores') {
            const res = buildTwoShoresMap(processedTerrain, startingPositions, config.width, config.height, {
                alliances: config.alliances ?? null,
                seed: (config.seed ?? 1) + attempt * 997,
                seaWidthTiles: config.seaWidthTiles ?? null
            });
            beaches = res.beaches;
            middleIslands = res.middleIslands;
            coastOf = res.coastOf;
        } else if (acrossWaterKind === 'islands') {
            const res = buildOceanIslandsMap(processedTerrain, startingPositions, config.width, config.height, {
                seed: (config.seed ?? 1) + attempt * 997,
                seaWidthTiles: config.seaWidthTiles ?? null
            });
            beaches = res.beaches;
            middleIslands = res.middleIslands;
        } else if (acrossWaterKind === 'great-river') {
            const res = buildGreatRiverMap(processedTerrain, startingPositions, config.width, config.height, {
                seed: (config.seed ?? 1) + attempt * 997
            });
            beaches = res.beaches;
            middleIslands = res.middleIslands;
            bridges = res.bridges;
            narrows = res.narrows;
        } else if (waterMode === 'coast' || waterMode === 'islands') {
            const seaRng = createRngFn((config.seed ?? 1) + attempt * 997 + 17);
            if (waterMode === 'coast') {
                carveCoastSea(processedTerrain, startingPositions, config.width, config.height, seaRng);
            } else {
                carveIslandsSea(processedTerrain, startingPositions, config.width, config.height, seaRng);
            }
        }
        // Step 3c: Wetland & jungle winding river channel, fords, thick woods, and 3-wide builder routes (M37)
        if (config.climate === 'wetland' && !plan) {
            this.applyWetlandEffects(processedTerrain, config, startingPositions);
        }
        
        // Step 4: Place resources
        const resources = this.generateResources(config, processedTerrain, startingPositions);
        
        // Step 5: Add final touches
        const finalizedMap = this.finalizeMap(processedTerrain, resources, config);

        // Step 5b: Place strip mine sites & concrete quarries (HM01)
        const stripMines = config.placeStripMines !== false
            ? placeStripMineSites(finalizedMap, startingPositions, {
                width: config.width,
                height: config.height,
                seed: config.seed,
                copperSpots: plan?.sites.filter((site) => site.kind === 'copper')
                    .map((site) => ({ x: site.x, y: site.y, role: site.role, towards: startingPositions[site.owner] })),
                resources
            })
            : [];
        if (config.algorithm === 'skirmish') this.clearAroundMines(finalizedMap, stripMines);

        // Step 5c: Place bolide craters, diesel seeps, wild herds, and green-field Blossom Trees (HM05 / M17)
        const features = config.placeMapFeatures !== false
            ? placeMapFeatures(finalizedMap, startingPositions, {
                width: config.width,
                height: config.height,
                climate: config.climate,
                resources,
                stripMines,
                oilBasins: stripMines.oilBasins || [],
                avoidRoads: Boolean(plan),
                seed: config.seed ?? 1
            })
            : { dieselSeeps: [], wildHerds: [], roamingHerds: [], blossomTrees: [], marineOilSeeps: [], bolideCraters: [] };
        // Step 5c2: The kinds of country the pits and seeps lie in (M53)
        const miningDistricts = buildMiningDistricts({
            stripMines,
            dieselSeeps: features.dieselSeeps || [],
            startingPositions
        });
        if (config.algorithm === 'skirmish' && waterMode === 'land' && !acrossWaterKind) {
            connectMapRoads(finalizedMap, {
                startingPositions,
                stripMines,
                towns: features.towns || [],
                dieselSeeps: features.dieselSeeps || [],
                wildHerds: features.wildHerds || [],
                blossomTrees: features.blossomTrees || [],
                marineOilSeeps: features.marineOilSeeps || [],
                bolideCraters: features.bolideCraters || [],
                resources,
                seed: config.seed ?? 1
            });
        }
        // Step 5d: Stepped plateaus with 4-tile ramps instead of rock strips (M70)
        const heightField = config.algorithm === 'skirmish'
            ? skirmishHeights({
                width: config.width,
                height: config.height,
                playerCount: config.playerCount,
                terrain: finalizedMap,
                noise: { elevation: this.elevationNoise },
                startingPositions,
                ridge: plan?.ridge,
                keepFlat: flatSpotsFor({ resources, stripMines, features })
            })
            : null;
        this.onProgress(0.8);

        // Compute deterministic per-tile water depth including open-water sandbanks (M46)
        const flatTerrain = new Uint8Array(config.width * config.height);
        for (let y = 0; y < config.height; y++) {
            const row = finalizedMap[y] || [];
            for (let x = 0; x < config.width; x++) {
                flatTerrain[y * config.width + x] = tileKind(row[x]) === 'water' ? 0 : 2;
            }
        }
        const waterDepth = computeWaterDepth(flatTerrain, config.width, config.height, {
            seed: config.seed ?? 1,
            addSandbanks: true
        });
        // Deep shore for a container quay near every start and near the districts (M53, NV17)
        if (config.algorithm === 'skirmish') {
            ensureDeepShore({ width: config.width, height: config.height, terrain: finalizedMap, waterDepth }, [
                ...startingPositions,
                ...miningDistricts.filter((d) => d.kind !== 'ironstone').map((d) => ({ x: d.centerX, y: d.centerY }))
            ]);
        }
        
        // Step 6: Create complete result
        const acrossWaterResources = acrossWaterKind
            ? planAcrossWaterResources(
                { startingPositions, middleIslands, metadata: { width: config.width, height: config.height, acrossWaterKind } },
                { seed: config.seed ?? 1, shares: config.acrossWaterShares ?? null }
            )
            : null;
        return {
            terrain: finalizedMap,
            waterDepth: waterDepth,
            ...(heightField ? { terrainHeight: heightField.terrainHeight, rampAxes: heightField.rampAxes } : {}),
            resources: resources,
            startingPositions: startingPositions,
            beaches: beaches,
            middleIslands: middleIslands,
            bridges: bridges,
            narrows: narrows,
            acrossWaterResources: acrossWaterResources,
            coastOf: coastOf,
            stripMines: stripMines,
            miningDistricts: miningDistricts,
            dieselSeeps: features.dieselSeeps,
            wildHerds: features.wildHerds,
            roamingHerds: features.roamingHerds || [],
            blossomTrees: features.blossomTrees,
            marineOilSeeps: features.marineOilSeeps || [],
            bolideCraters: features.bolideCraters || [],
            metadata: {
                width: config.width,
                height: config.height,
                algorithm: config.algorithm,
                climate: config.climate,
                waterMode,
                layout: plan ? 'natural' : 'mirrored',
                acrossWaterKind,
                playerCount: config.playerCount,
                seed: config.seed,
                generationAttempt: attempt,
                timestamp: Date.now(),
                config: { ...config, naturalPlan: undefined }
            }
        };
    }

    /**
     * Generate base terrain using selected algorithm
     */
    async generateBaseTerrain(config, attempt) {
        switch (config.algorithm) {
            case 'skirmish':
                if (config.naturalPlan) {
                    return drawNaturalTerrain(config.naturalPlan, {
                        noise: { elevation: this.elevationNoise, temperature: this.temperatureNoise },
                        onRow: (done) => this.onProgress(done * 0.7)
                    });
                }
                return skirmishTerrain({
                    width: config.width,
                    height: config.height,
                    playerCount: config.playerCount,
                    climate: config.climate,
                    noise: {
                        elevation: this.elevationNoise,
                        moisture: this.moistureNoise,
                        temperature: this.temperatureNoise,
                        detail: this.detailNoise
                    },
                    onRow: (done) => this.onProgress(done * 0.7)
                });

            case 'wfc':
                return this.generateTerrainWithWFC(config, attempt);
                
            case 'symmetric':
                return this.generateSymmetricTerrain(config, attempt);
                
            case 'hybrid':
                return this.generateHybridTerrain(config, attempt);
                
            case 'classic':
            default:
                return this.generateClassicTerrain(config, attempt);
        }
    }

    /**
     * Generate terrain using Wave Function Collapse
     */
    generateTerrainWithWFC(config, attempt) {
        // Create terrain rules based on climate and parameters
        const tileRules = this.createWFCRules(config);
        
        // Initialize WFC system
        const wfc = new WaveFunctionCollapse(config.width, config.height, tileRules);
        
        // Generate terrain
        const terrain = wfc.generate();
        
        // Post-process based on climate
        return this.applyClimateEffects(terrain, config);
    }

    /**
     * Generate symmetric terrain for multiplayer
     */
    generateSymmetricTerrain(config, attempt) {
        if (config.playerCount < 2) {
            throw new Error('Symmetric generation requires at least 2 players');
        }
        
        // Create symmetric generator
        const symGenerator = new SymmetricGenerator(
            config.width, 
            config.height, 
            config.playerCount,
            {
                symmetryType: config.symmetryType,
                startingAreaRadius: config.startingAreaSize,
                resourceBalance: config.resourceBalance,
                seed: (config.seed ?? 0) + attempt * 1013
            }
        );
        
        // Use classic generator as base
        const baseGenerator = (width, height, rng) => {
            return this.generateClassicTerrainInternal(width, height, config, rng);
        };
        
        const result = symGenerator.generateSymmetricMap(baseGenerator);
        return result.terrain;
    }

    /**
     * Generate hybrid terrain combining multiple techniques
     */
    generateHybridTerrain(config, attempt) {
        // Start with WFC for coherent base
        const wfcTerrain = this.generateTerrainWithWFC(config, attempt);
        
        // Apply symmetric constraints for multiplayer
        if (config.playerCount > 1) {
            return this.applySymmetricConstraints(wfcTerrain, config);
        }
        
        return wfcTerrain;
    }

    /**
     * Generate classic terrain (enhanced version of existing TerrainGenerator)
     */
    generateClassicTerrain(config, attempt) {
        const baseSeed = config.seed !== undefined ? config.seed : Date.now();
        return this.generateClassicTerrainInternal(
            config.width, 
            config.height, 
            config,
            this.createSeededRNG(baseSeed + attempt)
        );
    }

    /**
     * Internal classic terrain generation
     */
    generateClassicTerrainInternal(width, height, config, rng) {
        const terrain = [];
        
        // Initialize with base terrain
        for (let y = 0; y < height; y++) {
            terrain[y] = [];
            for (let x = 0; x < width; x++) {
                terrain[y][x] = this.selectBaseTerrain(x, y, config, rng);
            }
        }
        
        // Add features based on climate
        this.addClimateFeatures(terrain, config, rng);
        
        return terrain;
    }

    /**
     * Select base terrain type based on position and climate using enhanced noise
     */
    selectBaseTerrain(x, y, config, rng) {
        // Use multi-layered simplex noise for more natural terrain
        const baseNoise = this.getEnhancedNoise(x, y, config);
        const detailNoise = this.noise2D(x * 0.3, y * 0.3) * 0.2;
        const combinedNoise = baseNoise + detailNoise;
        
        // Add some randomness for variation
        const randomFactor = (rng() - 0.5) * 0.1;
        const finalNoise = combinedNoise + randomFactor;
        
        return this.selectTerrainByClimate(finalNoise, config.climate);
    }

    /**
     * Add climate-specific features to terrain using enhanced biome generation
     */
    addClimateFeatures(terrain, config, rng) {
        const width = terrain[0].length;
        const height = terrain.length;
        
        // Generate biome maps for intelligent feature placement
        const biomeData = this.generateBiomeData(width, height, config);
        
        // Add water features based on coverage and elevation
        if (config.waterCoverage > 0) {
            this.addEnhancedWaterFeatures(terrain, config, biomeData, rng);
        }
        
        // Add forests based on moisture and temperature
        if (config.forestDensity > 0 && config.climate !== 'desert') {
            this.addBiomeAwareForests(terrain, config, biomeData, rng);
        }
        
        // Add mountains/rocks based on elevation and climate
        if (config.mountainDensity > 0) {
            this.addElevationBasedMountains(terrain, config, biomeData, rng);
        }
        
        // Add climate-specific decorative features
        this.addClimateDecorations(terrain, config, biomeData, rng);
    }

    /**
     * Add water features to terrain
     */
    addWaterFeatures(terrain, config, rng) {
        const width = terrain[0].length;
        const height = terrain.length;
        const targetWaterTiles = Math.floor(width * height * config.waterCoverage);
        
        // Place water bodies
        const waterBodies = Math.max(1, Math.floor(rng() * 3) + 1);
        
        for (let i = 0; i < waterBodies; i++) {
            const centerX = Math.floor(rng() * width);
            const centerY = Math.floor(rng() * height);
            const radius = Math.floor(rng() * 8) + 3;
            
            this.addWaterBody(terrain, centerX, centerY, radius, rng);
        }
    }

    /**
     * Add forest features to terrain
     */
    addForestFeatures(terrain, config, rng) {
        const width = terrain[0].length;
        const height = terrain.length;
        const forestClusters = Math.floor(config.forestDensity * 10) + 2;
        
        for (let i = 0; i < forestClusters; i++) {
            const centerX = Math.floor(rng() * width);
            const centerY = Math.floor(rng() * height);
            const size = Math.floor(rng() * 12) + 4;
            
            this.addForestCluster(terrain, centerX, centerY, size, config, rng);
        }
    }

    /**
     * Add mountain/rock features to terrain
     */
    addMountainFeatures(terrain, config, rng) {
        const width = terrain[0].length;
        const height = terrain.length;
        const rockFormations = Math.floor(config.mountainDensity * 15) + 3;
        
        for (let i = 0; i < rockFormations; i++) {
            const x = Math.floor(rng() * width);
            const y = Math.floor(rng() * height);
            const clusterSize = Math.floor(rng() * 4) + 2;
            
            this.addRockFormation(terrain, x, y, clusterSize, rng);
        }
    }

    /**
     * Generate starting positions based on player count and map type
     */
    generateStartingPositions(config, terrain) {
        if (config.naturalPlan) return config.naturalPlan.starts;
        if (config.playerCount === 1) {
            return [{
                playerId: 0,
                x: Math.floor(config.width * 0.25),
                y: Math.floor(config.height * 0.25),
                team: 0
            }];
        }
        
        // For multiplayer, generate balanced positions
        const positions = [];
        const centerX = Math.floor(config.width / 2);
        const centerY = Math.floor(config.height / 2);
        const radius = Math.floor(Math.min(config.width, config.height) * START_DISTANCE);
        
        for (let i = 0; i < config.playerCount; i++) {
            const angle = (i * 2 * Math.PI) / config.playerCount;
            const offsetX = Math.cos(angle) * radius;
            const offsetY = Math.sin(angle) * radius;
            const x = centerX + Math.sign(offsetX) * Math.round(Math.abs(offsetX));
            const y = centerY + Math.sign(offsetY) * Math.round(Math.abs(offsetY));
            
            positions.push({
                playerId: i,
                x: Math.max(config.startingAreaSize, Math.min(config.width - config.startingAreaSize, x)),
                y: Math.max(config.startingAreaSize, Math.min(config.height - config.startingAreaSize, y)),
                team: i % 2 // Simple team assignment
            });
        }
        
        return positions;
    }

    /**
     * Generate resources using ResourcePlacer
     */
    generateResources(config, terrain, startingPositions) {
        const resourcePlacer = new ResourcePlacer(config.width, config.height, {
            resourceDensity: config.resourceDensity,
            playerPositions: startingPositions,
            resourceTypes: config.multipleResourceTypes ? ['green', 'blue'] : ['green'],
            expansionResources: config.expansionSites > 0,
            balanceRadius: config.startingAreaSize * 1.5,
            symmetricStartingResources: Boolean(config.symmetricStartingResources),
            centerField: !config.naturalPlan,
            expansionFields: config.naturalPlan
                ? config.naturalPlan.sites.filter((site) => site.kind !== 'copper').map(({ kind, x, y, radius }) => ({ x, y, type: kind, radius }))
                : config.algorithm === 'skirmish'
                    ? expansionFields(config.width, config.height, config.playerCount)
                    : [],
            seed: config.seed !== undefined ? (config.seed + 7919) : undefined
        });
        
        return resourcePlacer.placeResources(terrain, startingPositions);
    }

    /**
     * Apply final touches and optimizations to map
     */
    finalizeMap(terrain, resources, config) {
        // Ensure starting areas are clear and buildable
        this.clearStartingAreas(terrain, config, resources);
        
        // Apply final terrain smoothing
        if (!config.optimizeForPerformance) {
            this.smoothTerrain(terrain);
        }
        
        return terrain;
    }

    /**
     * Initialize all subsystems
     */
    initializeSubsystems() {
        // Initialize auto-tiler with the project tile set
        this.autoTiler = new AutoTiler();
        
        // Initialize validator with appropriate thresholds
        this.validator = new MapValidator({
            resourceBalanceTolerance: 0.15,
            minBuildablePercentage: 0.6,
            validateBalance: this.config.playerCount > 1
        });
        
        // ML evaluator is strictly optional and dynamically loaded so default
        // skirmish map generation never pulls TensorFlow.js into the bundle.
        this.mlEvaluator = null;
        if (this.config.enableMLEvaluation) {
            this.ensureMLEvaluator().catch(error => {
                console.warn('⚠️ ML evaluator initialization failed, continuing without ML evaluation:', error.message);
                this.mlEvaluator = null;
            });
        }
    }

    async ensureMLEvaluator() {
        if (this.mlEvaluator) return this.mlEvaluator;
        const { default: MLMapQualityEvaluator } = await import('./MLMapQualityEvaluator.js');
        this.mlEvaluator = new MLMapQualityEvaluator({
            terrainVariety: 0.25,
            resourceBalance: 0.30,
            strategicBalance: 0.25,
            aestheticQuality: 0.20,
            useGPUAcceleration: true
        });
        await this.mlEvaluator.initialize();
        return this.mlEvaluator;
    }

    /**
     * Create WFC rules based on configuration
     */
    createWFCRules(config) {
        const rules = {};
        
        // Base terrain tiles
        const sandTiles = ['sand-1', 'sand-2', 'sand-3', 'sand-4'];
        const dirtTiles = ['dirt-1', 'dirt-2', 'dirt-3', 'dirt-4'];
        const waterTiles = ['water-1', 'water-2'];
        const shoreTiles = ['shore-1', 'shore-2', 'shore-3'];
        const treeTiles = ['tree-1', 'tree-2', 'tree-3', 'tree-5'];
        const rockTiles = ['rock-1', 'rock-2', 'rock-3'];
        
        // Create rules for each tile
        this.createTileRules(rules, sandTiles, 0.5, sandTiles.concat(dirtTiles, shoreTiles));
        this.createTileRules(rules, dirtTiles, 0.3, dirtTiles.concat(sandTiles, treeTiles));
        this.createTileRules(rules, waterTiles, config.waterCoverage, waterTiles.concat(shoreTiles));
        this.createTileRules(rules, shoreTiles, 0.05, shoreTiles.concat(sandTiles, waterTiles));
        this.createTileRules(rules, treeTiles, config.forestDensity, treeTiles.concat(dirtTiles));
        this.createTileRules(rules, rockTiles, config.mountainDensity, rockTiles.concat(sandTiles, dirtTiles));
        
        return rules;
    }

    /**
     * Create adjacency rules for a set of tiles
     */
    createTileRules(rules, tiles, frequency, adjacentTiles) {
        for (const tile of tiles) {
            rules[tile] = {
                frequency: frequency / tiles.length,
                adjacency: {
                    up: adjacentTiles,
                    down: adjacentTiles,
                    left: adjacentTiles,
                    right: adjacentTiles
                }
            };
        }
    }

    /**
     * Apply climate effects to generated terrain
     */
    applyClimateEffects(terrain, config) {
        // Climate-specific post-processing
        switch (config.climate) {
            case 'desert':
                this.applyDesertEffects(terrain, this.createSeededRNG((config.seed ?? 0) + 17));
                break;
            case 'arctic':
            case 'winter':
                this.applyArcticEffects(terrain);
                break;
            case 'wetland':
                this.applyWetlandEffects(terrain, config, this.generateStartingPositions(config, terrain));
                break;
            case 'volcanic':
                this.applyVolcanicEffects(terrain, this.createSeededRNG((config.seed ?? 0) + 31));
                break;
        }
        
        return terrain;
    }

    /**
     * Apply symmetric constraints to terrain
     */
    applySymmetricConstraints(terrain, config) {
        // This would apply symmetry rules to make terrain balanced
        // Implementation depends on specific symmetry requirements
        return terrain;
    }

    /**
     * Clear starting areas to ensure they're buildable
     */
    clearStartingAreas(terrain, config, resources = null) {
        const positions = this.generateStartingPositions(config, terrain);
        
        for (const pos of positions) {
            const radius = config.startingAreaSize;
            
            for (let y = pos.y - radius; y <= pos.y + radius; y++) {
                for (let x = pos.x - radius; x <= pos.x + radius; x++) {
                    if (x >= 0 && x < config.width && y >= 0 && y < config.height) {
                        const distance = Math.sqrt((x - pos.x) ** 2 + (y - pos.y) ** 2);
                        if (distance <= radius) {
                            const cur = terrain[y][x];
                            if (distance <= 3.5 || !isBuildable(cur)) {
                                terrain[y][x] = 'sand-1'; // Clear HQ pad and obstacles while keeping incoming roads
                            }
                        }
                    }
                }
            }
        }
        if (Array.isArray(resources) && positions.length > 0) {
            for (let i = resources.length - 1; i >= 0; i--) {
                const field = resources[i];
                if (!Array.isArray(field)) continue;
                const filtered = field.filter((node) => !node || !positions.some((pos) => (
                    Math.abs(Math.trunc(node.x) - pos.x) <= 2 && Math.abs(Math.trunc(node.y) - pos.y) <= 2
                )));
                if (filtered.length === 0) resources.splice(i, 1);
                else if (filtered.length !== field.length) resources[i] = filtered;
            }
        }
    }

    /**
     * Keep room for the largest vehicles to drive round every strip mine
     */
    clearAroundMines(terrain, stripMines) {
        const margin = 4;
        const inPit = (x, y) => stripMines.some((site) =>
            x >= site.x - 1 && x <= site.x + site.width && y >= site.y - 1 && y <= site.y + site.height);
        for (const site of stripMines) {
            for (let y = site.y - margin; y < site.y + site.height + margin; y++) {
                for (let x = site.x - margin; x < site.x + site.width + margin; x++) {
                    const kind = tileKind(terrain[y]?.[x]);
                    if ((kind === 'water' || kind === 'rock' || kind === 'tree') && !inPit(x, y)) {
                        terrain[y][x] = baseTile('dirt');
                    }
                }
            }
        }
    }

    /**
     * Update generation statistics
     */
    updateGenerationStats(result, generationTime) {
        this.generationStats.totalAttempts++;
        if (result) {
            this.generationStats.successfulGenerations++;
            this.generationStats.generationTimes.push(generationTime);
            
            if (result.validation) {
                const scores = [...(this.generationStats.scores || []), result.validation.overall.score];
                this.generationStats.averageScore = scores.reduce((sum, score) => sum + score, 0) / scores.length;
                this.generationStats.scores = scores.slice(-10); // Keep last 10 scores
            }
        }
    }

    /**
     * Get generation statistics and performance info
     */
    getStats() {
        const avgTime = this.generationStats.generationTimes.length > 0 ?
            this.generationStats.generationTimes.reduce((sum, time) => sum + time, 0) / 
            this.generationStats.generationTimes.length : 0;
        
        return {
            ...this.generationStats,
            averageGenerationTime: avgTime,
            successRate: this.generationStats.totalAttempts > 0 ?
                this.generationStats.successfulGenerations / this.generationStats.totalAttempts : 0,
            lastGeneration: this.lastGenerationResult ? {
                timestamp: this.lastGenerationResult.metadata.timestamp,
                score: this.lastGenerationResult.validation?.overall.score,
                algorithm: this.lastGenerationResult.metadata.algorithm
            } : null
        };
    }

    /**
     * Get recommended settings for different map types
     */
    static getPresets() {
        return {
            competitive2v2: {
                playerCount: 4,
                algorithm: 'symmetric',
                symmetryType: 'rotational',
                resourceBalance: true,
                qualityThreshold: 85,
                enableValidation: true
            },
            
            skirmish1v1: {
                playerCount: 2,
                algorithm: 'symmetric', 
                symmetryType: 'mirror',
                resourceBalance: true,
                qualityThreshold: 80
            },
            
            campaign: {
                playerCount: 1,
                algorithm: 'hybrid',
                resourceBalance: false,
                qualityThreshold: 70,
                enableValidation: false
            },
            
            largeMap: {
                width: 60,
                height: 45,
                algorithm: 'wfc',
                resourceDensity: 0.12,
                qualityThreshold: 75
            },
            
            desertStorm: {
                climate: 'desert',
                waterCoverage: 0.05,
                forestDensity: 0.02,
                mountainDensity: 0.15
            },
            
            temperateValley: {
                climate: 'temperate',
                waterCoverage: 0.2,
                forestDensity: 0.25,
                mountainDensity: 0.1
            }
        };
    }

    // Enhanced utility methods
    initializeNoiseGenerators(seed = undefined) {
        // Create multiple noise generators for different terrain features (seeded when provided)
        if (seed !== undefined && Number.isFinite(Number(seed))) {
            const base = Math.trunc(Number(seed)) >>> 0;
            this.noise2D = createNoise2D(this.createSeededRNG(base + 1));
            this.elevationNoise = createNoise2D(this.createSeededRNG(base + 101));
            this.moistureNoise = createNoise2D(this.createSeededRNG(base + 211));
            this.temperatureNoise = createNoise2D(this.createSeededRNG(base + 307));
            this.detailNoise = createNoise2D(this.createSeededRNG(base + 401));
        } else {
            this.noise2D = createNoise2D();
            this.elevationNoise = createNoise2D();
            this.moistureNoise = createNoise2D();
            this.temperatureNoise = createNoise2D();
            this.detailNoise = createNoise2D();
        }
    }
    
    /**
     * Get enhanced multi-octave noise for terrain generation
     */
    getEnhancedNoise(x, y, config) {
        const scale = 0.05; // Base scale for terrain features
        
        // Multiple octaves for varied terrain detail
        const octave1 = this.noise2D(x * scale, y * scale) * 0.5;
        const octave2 = this.noise2D(x * scale * 2, y * scale * 2) * 0.25;
        const octave3 = this.noise2D(x * scale * 4, y * scale * 4) * 0.125;
        const octave4 = this.noise2D(x * scale * 8, y * scale * 8) * 0.0625;
        
        return octave1 + octave2 + octave3 + octave4;
    }
    
    /**
     * Get elevation-based noise for height mapping
     */
    getElevationNoise(x, y) {
        const scale = 0.03;
        return this.elevationNoise(x * scale, y * scale);
    }
    
    /**
     * Get moisture-based noise for vegetation placement
     */
    getMoistureNoise(x, y) {
        const scale = 0.08;
        return this.moistureNoise(x * scale, y * scale);
    }
    
    /**
     * Get temperature-based noise for climate variation
     */
    getTemperatureNoise(x, y) {
        const scale = 0.04;
        return this.temperatureNoise(x * scale, y * scale);
    }
    
    /**
     * Select terrain type based on climate and noise value
     */
    selectTerrainByClimate(noise, climate) {
        switch (climate) {
            case 'desert':
                if (noise > 0.4) return 'sand-1';
                else if (noise > 0.1) return 'sand-5';
                else if (noise > -0.2) return 'dirt-1';
                else return 'dirt-5';
                
            case 'temperate':
                if (noise > 0.5) return 'sand-1';
                else if (noise > 0.2) return 'sand-2';
                else if (noise > -0.1) return 'dirt-1';
                else if (noise > -0.4) return 'dirt-2';
                else return 'sand-2';
                
            case 'arctic':
                if (noise > 0.3) return 'sand-7';
                else if (noise > 0.0) return 'sand-8';
                else if (noise > -0.3) return 'sand-7';
                else return 'sand-8';

            case 'wetland':
                if (noise > 0.35) return 'sand-2';
                else if (noise > 0.05) return 'dirt-1';
                else if (noise > -0.25) return 'dirt-2';
                else return 'sand-2';
                
            case 'volcanic':
                if (noise > 0.4) return 'dirt-7';
                else if (noise > 0.1) return 'dirt-8';
                else if (noise > -0.2) return 'dirt-7';
                else return 'sand-5';
                
            default:
                return noise > 0.0 ? 'sand-1' : 'dirt-1';
        }
    }
    
    /**
     * Legacy coherent noise method (kept for compatibility)
     */
    coherentNoise(x, y, rng) {
        // Use simplex noise instead of sine/cosine approximation
        return this.getEnhancedNoise(x, y, {}) + (rng() - 0.5) * 0.1;
    }

    createSeededRNG(seed) {
        let currentSeed = seed;
        return function() {
            currentSeed = (currentSeed * 9301 + 49297) % 233280;
            return currentSeed / 233280;
        };
    }

    // Placeholder methods for terrain feature addition
    addWaterBody(terrain, centerX, centerY, radius, rng) {
        for (let y = centerY - radius; y <= centerY + radius; y++) {
            for (let x = centerX - radius; x <= centerX + radius; x++) {
                if (x >= 0 && x < terrain[0].length && y >= 0 && y < terrain.length) {
                    const distance = Math.sqrt((x - centerX) ** 2 + (y - centerY) ** 2);
                    if (distance <= radius - rng() * 2) {
                        terrain[y][x] = distance < radius - 1 ? 'water-1' : 'shore-1';
                    }
                }
            }
        }
    }

    /**
     * Generate biome data maps for intelligent feature placement
     */
    generateBiomeData(width, height, config) {
        const biomeData = {
            elevation: [],
            moisture: [],
            temperature: []
        };
        
        for (let y = 0; y < height; y++) {
            biomeData.elevation[y] = [];
            biomeData.moisture[y] = [];
            biomeData.temperature[y] = [];
            
            for (let x = 0; x < width; x++) {
                biomeData.elevation[y][x] = this.getElevationNoise(x, y);
                biomeData.moisture[y][x] = this.getMoistureNoise(x, y);
                biomeData.temperature[y][x] = this.getTemperatureNoise(x, y);
            }
        }
        
        return biomeData;
    }
    
    /**
     * Add enhanced water features based on elevation and moisture
     */
    addEnhancedWaterFeatures(terrain, config, biomeData, rng) {
        const width = terrain[0].length;
        const height = terrain.length;
        
        // Find low elevation areas for water placement
        const waterCandidates = [];
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (biomeData.elevation[y][x] < -0.2 && biomeData.moisture[y][x] > 0.1) {
                    waterCandidates.push({ x, y, score: -biomeData.elevation[y][x] + biomeData.moisture[y][x] });
                }
            }
        }
        
        // Sort by suitability and place water bodies
        waterCandidates.sort((a, b) => b.score - a.score);
        const maxWaterBodies = Math.floor(config.waterCoverage * 20);
        const waterBodiesPlaced = [];
        
        for (let i = 0; i < Math.min(maxWaterBodies, waterCandidates.length); i++) {
            const candidate = waterCandidates[i];
            
            // Check if too close to existing water bodies
            const tooClose = waterBodiesPlaced.some(existing => 
                Math.sqrt((existing.x - candidate.x) ** 2 + (existing.y - candidate.y) ** 2) < 8
            );
            
            if (!tooClose) {
                const radius = Math.floor(rng() * 6) + 3;
                this.addWaterBody(terrain, candidate.x, candidate.y, radius, rng);
                waterBodiesPlaced.push(candidate);
            }
        }
    }
    
    /**
     * Add forests based on biome conditions
     */
    addBiomeAwareForests(terrain, config, biomeData, rng) {
        const width = terrain[0].length;
        const height = terrain.length;
        
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const elevation = biomeData.elevation[y][x];
                const moisture = biomeData.moisture[y][x];
                const temperature = biomeData.temperature[y][x];
                
                // Calculate forest probability based on biome conditions
                let forestProbability = 0;
                
                if (config.climate === 'temperate') {
                    forestProbability = Math.max(0, moisture * 0.5 + temperature * 0.2 - Math.abs(elevation) * 0.3);
                } else if (config.climate === 'arctic') {
                    forestProbability = Math.max(0, (moisture - 0.2) * 0.3 - temperature * 0.2);
                } else if (config.climate === 'volcanic') {
                    forestProbability = Math.max(0, moisture * 0.4 - elevation * 0.6);
                }
                
                forestProbability *= config.forestDensity * 2;
                
                if (rng() < forestProbability && !terrain[y][x].startsWith('water-') && !terrain[y][x].startsWith('shore-')) {
                    const treeTiles = this.getClimateTreeTiles(config.climate);
                    terrain[y][x] = treeTiles[Math.floor(rng() * treeTiles.length)];
                }
            }
        }
    }
    
    /**
     * Add mountains based on elevation data
     */
    addElevationBasedMountains(terrain, config, biomeData, rng) {
        const width = terrain[0].length;
        const height = terrain.length;
        
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const elevation = biomeData.elevation[y][x];
                
                if (elevation > 0.4) {
                    const mountainProbability = (elevation - 0.4) * config.mountainDensity * 3;
                    
                    if (rng() < mountainProbability) {
                        const rockTiles = this.getClimateRockTiles(config.climate);
                        terrain[y][x] = rockTiles[Math.floor(rng() * rockTiles.length)];
                    }
                }
            }
        }
    }
    
    /**
     * Add climate-specific decorative features
     */
    addClimateDecorations(terrain, config, biomeData, rng) {
        const width = terrain[0].length;
        const height = terrain.length;
        
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (rng() < 0.02) { // 2% chance for decorative features
                    this.addClimateSpecificDecoration(terrain, x, y, config, rng);
                }
            }
        }
    }
    
    /**
     * Get climate-appropriate tree tiles
     */
    getClimateTreeTiles(climate) {
        switch (climate) {
            case 'temperate':
                return ['tree-1', 'tree-2', 'tree-3', 'tree-5'];
            case 'arctic':
                return ['tree-5', 'tree-1']; // More sparse, hardy trees
            case 'volcanic':
                return ['tree-3', 'tree-5']; // More resistant vegetation
            default:
                return ['tree-1', 'tree-2', 'tree-3', 'tree-5'];
        }
    }
    
    /**
     * Get climate-appropriate rock tiles
     */
    getClimateRockTiles(climate) {
        switch (climate) {
            case 'volcanic':
                return ['rock-3', 'rock-2']; // Darker, volcanic rocks
            case 'arctic':
                return ['rock-1', 'rock-2']; // Lighter rocks
            default:
                return ['rock-1', 'rock-2', 'rock-3'];
        }
    }
    
    /**
     * Add climate-specific decorative elements
     */
    addClimateSpecificDecoration(terrain, x, y, config, rng) {
        if (terrain[y][x].startsWith('water-') || terrain[y][x].startsWith('shore-') || 
            terrain[y][x].startsWith('tree-') || terrain[y][x].startsWith('rock-')) {
            return; // Don't place decorations on occupied tiles
        }
        
        // Add subtle terrain variations based on climate
        const currentTile = terrain[y][x];
        const tileType = tileKind(currentTile);
        
        if (config.climate === 'desert' && tileType === 'sand') {
            // Add sand dune variations
            const sandVariations = ['sand-3', 'sand-4', 'sand-5', 'sand-6'];
            if (rng() < 0.3) {
                terrain[y][x] = sandVariations[Math.floor(rng() * sandVariations.length)];
            }
        } else if (config.climate === 'temperate' && tileType === 'dirt') {
            // Add dirt variations
            const dirtVariations = ['dirt-2', 'dirt-3', 'dirt-4'];
            if (rng() < 0.2) {
                terrain[y][x] = dirtVariations[Math.floor(rng() * dirtVariations.length)];
            }
        }
    }
    
    addForestCluster(terrain, centerX, centerY, size, config, rng) {
        // This method is now largely replaced by addBiomeAwareForests
        // but kept for backward compatibility
        for (let i = 0; i < size; i++) {
            const angle = rng() * 2 * Math.PI;
            const distance = rng() * 5;
            const x = Math.round(centerX + Math.cos(angle) * distance);
            const y = Math.round(centerY + Math.sin(angle) * distance);
            
            if (x >= 0 && x < terrain[0].length && y >= 0 && y < terrain.length) {
                if (!terrain[y][x].startsWith('water-') && !terrain[y][x].startsWith('shore-')) {
                    const treeTiles = this.getClimateTreeTiles(config.climate);
                    terrain[y][x] = treeTiles[Math.floor(rng() * treeTiles.length)];
                }
            }
        }
    }

    addRockFormation(terrain, x, y, clusterSize, rng) {
        const rockTiles = ['rock-1', 'rock-2', 'rock-3'];
        
        if (x >= 0 && x < terrain[0].length && y >= 0 && y < terrain.length) {
            terrain[y][x] = rockTiles[Math.floor(rng() * rockTiles.length)];
            
            // Add adjacent rocks
            const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];
            let placed = 1;
            
            for (let i = 0; i < directions.length && placed < clusterSize; i++) {
                const [dx, dy] = directions[i];
                const nx = x + dx;
                const ny = y + dy;
                
                if (nx >= 0 && nx < terrain[0].length && ny >= 0 && ny < terrain.length &&
                    rng() < 0.6) {
                    terrain[ny][nx] = rockTiles[Math.floor(rng() * rockTiles.length)];
                    placed++;
                }
            }
        }
    }

    applyDesertEffects(terrain, rng = createRngFn(this.config.seed)) {
        // Convert some terrain to more desert-appropriate tiles
        for (let y = 0; y < terrain.length; y++) {
            for (let x = 0; x < terrain[y].length; x++) {
                if (terrain[y][x].startsWith('dirt-')) {
                    // Convert some dirt to sand in desert climate
                    if (rng() < 0.3) {
                        terrain[y][x] = 'sand-5'; // More desert-like sand
                    }
                }
            }
        }
    }

    applyArcticEffects(terrain) {
        // Convert terrain to lighter, ice-like colors
        for (let y = 0; y < terrain.length; y++) {
            for (let x = 0; x < terrain[y].length; x++) {
                if (terrain[y][x].startsWith('sand-')) {
                    terrain[y][x] = 'sand-7'; // Lighter sand for snow/ice
                } else if (terrain[y][x].startsWith('dirt-')) {
                    terrain[y][x] = 'sand-8'; // Convert dirt to icy terrain
                }
            }
        }
    }

    /**
     * Wetland & jungle post-processing (M37):
     *   - Winding brown river channel navigable far inland by small boats
     *   - Firm islands around every starting position
     *   - Thick jungle tree clusters away from bases and roads
     *   - Shallow fords / bridges and guaranteed 3-tile-wide builder routes between all starts
     */
    applyWetlandEffects(terrain, config = {}, startingPositions = []) {
        const h = terrain.length;
        const w = h > 0 ? terrain[0].length : 0;
        if (w < 8 || h < 8) return;
        const rng = createRngFn((config.seed ?? this.config.seed ?? 1) + 73);
        const starts = Array.isArray(startingPositions) ? startingPositions : [];

        const distToNearestStart = (x, y) => {
            let best = Infinity;
            for (const s of starts) {
                const d = Math.hypot(x - s.x, y - s.y);
                if (d < best) best = d;
            }
            return best;
        };

        // 1. Keep firm ground islands (radius 7) around every starting position
        for (const s of starts) {
            const sx = Math.round(s.x);
            const sy = Math.round(s.y);
            for (let y = Math.max(0, sy - 7); y <= Math.min(h - 1, sy + 7); y++) {
                for (let x = Math.max(0, sx - 7); x <= Math.min(w - 1, sx + 7); x++) {
                    const d = Math.hypot(x - sx, y - sy);
                    if (d <= 6.2) {
                        const cur = terrain[y][x];
                        if (cur.startsWith('water-') || cur.startsWith('shore-') || cur.startsWith('rock-') || cur.startsWith('tree-')) {
                            terrain[y][x] = d <= 3.5 ? 'sand-2' : 'dirt-1';
                        }
                    }
                }
            }
        }

        // 2. Carve a winding navigable brown river channel reaching deep inland for small boats
        const riverPhase = rng() * Math.PI * 2;
        const riverHalfWidth = 1.4;
        const shoreWidth = riverHalfWidth + 0.9;
        const minX = 2;
        const maxX = w - 3;
        for (let y = 0; y < h; y++) {
            const t = y / Math.max(1, h - 1);
            const wave = Math.sin(t * Math.PI * 2.5 + riverPhase) * (w * 0.14)
                + Math.sin(t * Math.PI * 5.0 + riverPhase * 1.7) * (w * 0.04);
            const cx = Math.max(minX + 2, Math.min(maxX - 2, Math.round(w * 0.5 + wave)));
            for (let x = Math.max(0, cx - Math.ceil(shoreWidth)); x <= Math.min(w - 1, cx + Math.ceil(shoreWidth)); x++) {
                if (distToNearestStart(x, y) < 8) continue;
                const cur = terrain[y][x];
                if (cur.startsWith('road-') || cur.startsWith('bridge-')) {
                    if (Math.abs(x - cx) <= riverHalfWidth) terrain[y][x] = 'bridge-1';
                    continue;
                }
                const dist = Math.abs(x - cx);
                if (dist <= riverHalfWidth) {
                    terrain[y][x] = 'water-1';
                } else if (dist <= shoreWidth && !cur.startsWith('water-')) {
                    terrain[y][x] = 'shore-1';
                }
            }
        }

        // 3. Carve guaranteed shallow fords across the river (every ~16 tiles)
        const fordStep = Math.max(10, Math.floor(h / 4));
        for (let y = fordStep; y < h - 4; y += fordStep) {
            for (let dy = -1; dy <= 1; dy++) {
                const ry = y + dy;
                if (ry < 0 || ry >= h) continue;
                for (let x = 0; x < w; x++) {
                    if (terrain[ry][x] === 'water-1') {
                        terrain[ry][x] = 'shore-1';
                    }
                }
            }
        }

        // 4. Add thick jungle tree clusters away from bases, roads, and rivers
        const clusters = Math.max(4, Math.min(18, Math.floor((w * h) / 1400)));
        for (let i = 0; i < clusters; i++) {
            const cx = Math.floor(4 + rng() * Math.max(1, w - 8));
            const cy = Math.floor(4 + rng() * Math.max(1, h - 8));
            const r = 2 + Math.floor(rng() * 3);
            for (let y = Math.max(1, cy - r); y <= Math.min(h - 2, cy + r); y++) {
                for (let x = Math.max(1, cx - r); x <= Math.min(w - 2, cx + r); x++) {
                    if (distToNearestStart(x, y) < 9) continue;
                    const cur = terrain[y][x];
                    if (cur.startsWith('water-') || cur.startsWith('shore-') || cur.startsWith('road-') || cur.startsWith('bridge-') || cur.startsWith('rock-')) continue;
                    if (Math.hypot(x - cx, y - cy) <= r && rng() < 0.62) {
                        terrain[y][x] = 'tree-1';
                    }
                }
            }
        }

        // 5. Guarantee a 3-tile-wide firm/road/bridge builder corridor connecting every start to start[0]
        const carveBuilderCorridor = (a, b) => {
            let x = Math.max(1, Math.min(w - 2, Math.round(a.x)));
            let y = Math.max(1, Math.min(h - 2, Math.round(a.y)));
            const tx = Math.max(1, Math.min(w - 2, Math.round(b.x)));
            const ty = Math.max(1, Math.min(h - 2, Math.round(b.y)));
            const stamp = (px, py) => {
                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        const nx = px + dx;
                        const ny = py + dy;
                        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
                        const cur = terrain[ny][nx];
                        if (cur.startsWith('water-')) {
                            terrain[ny][nx] = 'bridge-1';
                        } else if (!cur.startsWith('bridge-')) {
                            terrain[ny][nx] = 'road-1';
                        }
                    }
                }
            };
            while (x !== tx) {
                stamp(x, y);
                x += x < tx ? 1 : -1;
            }
            while (y !== ty) {
                stamp(x, y);
                y += y < ty ? 1 : -1;
            }
            stamp(tx, ty);
        };
        if (starts.length >= 2) {
            for (let i = 1; i < starts.length; i++) {
                carveBuilderCorridor(starts[0], starts[i]);
            }
        }
    }

    applyVolcanicEffects(terrain, rng = createRngFn(this.config.seed)) {
        // Add darker, more volcanic terrain
        for (let y = 0; y < terrain.length; y++) {
            for (let x = 0; x < terrain[y].length; x++) {
                if (terrain[y][x].startsWith('sand-') && rng() < 0.4) {
                    terrain[y][x] = 'dirt-8'; // Darker, volcanic dirt
                }
            }
        }
    }

    smoothTerrain(terrain) {
        // Apply basic smoothing to reduce harsh transitions
        const smoothed = terrain.map(row => [...row]);
        
        for (let y = 1; y < terrain.length - 1; y++) {
            for (let x = 1; x < terrain[y].length - 1; x++) {
                const neighbors = [
                    terrain[y-1][x], terrain[y+1][x],
                    terrain[y][x-1], terrain[y][x+1]
                ];
                
                // Find most common neighbor type
                const typeCount = {};
                for (const neighbor of neighbors) {
                    const type = tileKind(neighbor) ?? neighbor;
                    typeCount[type] = (typeCount[type] || 0) + 1;
                }
                
                const mostCommon = Object.entries(typeCount)
                    .sort(([,a], [,b]) => b - a)[0];
                
                if (mostCommon && mostCommon[1] >= 3) {
                    // If 3+ neighbors are same type, convert this tile
                    const currentType = tileKind(terrain[y][x]) ?? terrain[y][x];
                    if (currentType !== mostCommon[0] && 
                        !terrain[y][x].startsWith('rock-') &&
                        !terrain[y][x].startsWith('tree-')) {
                        
                        const newTile = TILE_KINDS[mostCommon[0]] ? baseTile(mostCommon[0]) : terrain[y][x];
                        smoothed[y][x] = newTile;
                    }
                }
            }
        }
        
        // Copy smoothed result back
        for (let y = 0; y < terrain.length; y++) {
            for (let x = 0; x < terrain[y].length; x++) {
                terrain[y][x] = smoothed[y][x];
            }
        }
    }
}

export default AdvancedMapGenerator;
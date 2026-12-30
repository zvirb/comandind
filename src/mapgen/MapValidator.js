/**
 * MapValidator - Comprehensive Map Validation and Balance Checking
 * 
 * This system validates generated maps for gameplay balance, fairness,
 * and technical correctness. It ensures maps meet quality standards
 * for competitive play.
 * 
 * Key Features:
 * - Terrain accessibility validation
 * - Resource balance checking  
 * - Starting position fairness analysis
 * - Path length and chokepoint analysis
 * - Buildable area distribution
 * - Performance impact assessment
 * - Fix suggestions for common issues
 */

import {
    DEFAULT_FAIRNESS_RADIUS,
    START_CRYSTAL_CLEAR_RADIUS
} from './ResourcePlacer.js';
import {
    STRIP_MINE_RESOURCES,
    areStripMinePatchesReachable,
    computeStripMineFairness,
    isStripMineReachable
} from '../map/stripMines.js';
import { TileMap } from '../map/TileMap.js';
import { NavMap } from '../pathfinding/NavMap.js';
import { mapDataToTileGrid } from '../rendering/terrainChunkMath.js';
import {
    checkFeatureOverlaps,
    computeMapFeatureFairness,
    isMarineSeepAmphibiouslyReachable,
    isTileReachableByGround
} from '../map/mapFeatures.js';
import { validateSeaConnectivity } from './SeaMapBuilder.js';
import { validateAcrossTheWaterMap } from './AcrossTheWaterBuilder.js';
import { validateGreatRiverMap } from './GreatRiverBuilder.js';

class MapValidator {
    constructor(options = {}) {
        this.options = {
            // Balance thresholds
            resourceBalanceTolerance: 0.15, // 15% tolerance for resource differences
            pathLengthTolerance: 0.2, // 20% tolerance for path length differences
            buildableAreaTolerance: 0.1, // 10% tolerance for buildable area differences
            
            // Minimum requirements
            minBuildablePercentage: 0.6, // 60% of map should be buildable
            minResourcesPerPlayer: 500, // Minimum resource value per player
            minPathWidth: 2, // Minimum path width in tiles
            maxChokepointRatio: 0.3, // Maximum percentage of map that can be chokepoints
            
            // Performance thresholds
            maxComplexityScore: 1000,
            maxTransitionTiles: 500,
            
            // Validation options
            validateAccessibility: true,
            validateBalance: true,
            validatePerformance: true,
            generateFixes: true,
            
            ...options
        };
        
        // Validation results storage
        this.results = {
            overall: { valid: false, score: 0 },
            terrain: { valid: false, issues: [] },
            resources: { valid: false, issues: [] },
            accessibility: { valid: false, issues: [] },
            balance: { valid: false, issues: [] },
            performance: { valid: false, issues: [] },
            suggestions: []
        };

    }

    /**
     * Validate a complete map configuration
     * @param {Object} mapData - Complete map data including terrain, resources, starting positions
     * @returns {Object} - Validation results with scores and suggestions
     */
    validateMap(mapData) {
        const { terrain, resources, startingPositions, stripMines, dieselSeeps, marineOilSeeps, wildHerds, blossomTrees, bolideCraters, metadata } = mapData;
        
        this.resetResults();
        
        // Basic structure validation
        if (!this.validateMapStructure(mapData)) {
            return this.results;
        }
        
        // Terrain validation
        this.validateTerrain(terrain, metadata);
        
        // Resource validation
        if (resources && resources.length > 0) {
            this.validateResources(terrain, resources, startingPositions, metadata, mapData);
        } else {
            this.results.resources.valid = true;
        }
        
        // Accessibility validation  
        if (this.options.validateAccessibility) {
            this.validateAccessibility(terrain, startingPositions, metadata);
        } else {
            this.results.accessibility.valid = true;
        }
        
        // Balance validation
        if (this.options.validateBalance && startingPositions.length > 1) {
            this.validateBalance(terrain, resources, startingPositions);
        } else {
            this.results.balance.valid = true;
        }

        // Sea & straight-shore validation (NV08 / M66 / M67)
        if (metadata?.acrossWaterKind === 'great-river') {
            const river = validateGreatRiverMap(mapData);
            this.results.sea = {
                valid: river.valid,
                issues: river.issues
            };
        } else if (metadata?.acrossWaterKind === 'two-shores' || metadata?.acrossWaterKind === 'islands') {
            const sea = validateAcrossTheWaterMap(mapData, { alliances: metadata.alliances ?? null });
            this.results.sea = {
                valid: sea.valid,
                issues: sea.issues,
                crossingSpread: sea.crossingSpread
            };
        } else if (metadata?.waterMode === 'coast' || metadata?.waterMode === 'islands') {
            const sea = validateSeaConnectivity(terrain, startingPositions, {
                waterMode: metadata.waterMode
            });
            this.results.sea = {
                valid: sea.valid,
                issues: sea.issues,
                shores: sea.shores,
                seaComponentSize: sea.seaComponentSize
            };
        } else {
            this.results.sea = { valid: true, issues: [] };
        }
        
        // Performance validation
        if (this.options.validatePerformance) {
            this.validatePerformance(terrain, resources);
        } else {
            this.results.performance.valid = true;
        }

        // Strip mine site validation (HM01 / M51)
        if (Array.isArray(stripMines) && stripMines.length > 0) {
            this.validateStripMines(terrain, stripMines, startingPositions || [], {
                ...mapData,
                tileMap: mapData.tileMap || this.options.tileMap || null,
                nav: mapData.nav || this.options.nav || null
            });
        } else {
            this.results.stripMines = { valid: true, issues: [] };
        }

        // Diesel seeps, marine oil seeps, wild herds, Blossom Trees, and bolide craters validation (HM05 / HM08 / M17)
        if (Array.isArray(dieselSeeps) || Array.isArray(marineOilSeeps) || Array.isArray(wildHerds) || Array.isArray(blossomTrees) || Array.isArray(bolideCraters)) {
            this.validateMapFeatures(terrain, {
                dieselSeeps: dieselSeeps || [],
                marineOilSeeps: marineOilSeeps || [],
                wildHerds: wildHerds || [],
                blossomTrees: blossomTrees || [],
                bolideCraters: bolideCraters || [],
                resources: resources || [],
                stripMines: stripMines || [],
                startingPositions: startingPositions || []
            });
        } else {
            this.results.mapFeatures = { valid: true, issues: [] };
        }
        
        // Calculate overall validation score
        this.calculateOverallScore();
        
        // Generate improvement suggestions
        if (this.options.generateFixes) {
            this.generateFixSuggestions();
        }
        
        return this.results;
    }

    /**
     * Validate basic map structure
     */
    validateMapStructure(mapData) {
        const errors = [];
        
        if (!mapData.terrain || !Array.isArray(mapData.terrain)) {
            errors.push('Invalid terrain data structure');
        }
        
        if (!mapData.metadata || !mapData.metadata.width || !mapData.metadata.height) {
            errors.push('Missing or invalid map metadata');
        }
        
        const { terrain, metadata } = mapData;
        if (terrain && (terrain.length !== metadata.height || 
                       terrain[0]?.length !== metadata.width)) {
            errors.push('Terrain dimensions do not match metadata');
        }
        
        if (errors.length > 0) {
            this.results.overall.valid = false;
            this.results.terrain.issues = errors;
            return false;
        }
        
        return true;
    }

    /**
     * Validate terrain properties
     */
    validateTerrain(terrain, metadata) {
        const issues = [];
        let buildableTiles = 0;
        let totalTiles = 0;
        let waterTiles = 0;
        let transitionTiles = 0;
        
        const terrainAnalysis = {
            sand: 0, dirt: 0, water: 0, shore: 0, 
            trees: 0, rocks: 0, unknown: 0
        };
        
        // Analyze terrain distribution
        for (let y = 0; y < terrain.length; y++) {
            for (let x = 0; x < terrain[y].length; x++) {
                const tile = terrain[y][x];
                totalTiles++;
                
                // Categorize terrain type
                const category = this.categorizeTerrainTile(tile);
                terrainAnalysis[category]++;
                
                // Check buildability
                if (this.isBuildableTerrain(tile)) {
                    buildableTiles++;
                }
                
                if (this.isWaterTerrain(tile)) {
                    waterTiles++;
                }
                
                if (this.isTransitionTerrain(tile)) {
                    transitionTiles++;
                }
                
                // Check for problematic tile combinations
                this.checkTileNeighborhood(terrain, x, y, issues);
            }
        }
        
        // Validate buildable area percentage
        const buildablePercentage = buildableTiles / totalTiles;
        if (buildablePercentage < this.options.minBuildablePercentage) {
            issues.push({
                type: 'insufficient_buildable_area',
                severity: 'high',
                message: `Only ${(buildablePercentage * 100).toFixed(1)}% buildable (minimum: ${(this.options.minBuildablePercentage * 100)}%)`,
                value: buildablePercentage,
                threshold: this.options.minBuildablePercentage
            });
        }
        
        // Check for excessive water
        const waterPercentage = waterTiles / totalTiles;
        if (waterPercentage > 0.25) {
            issues.push({
                type: 'excessive_water',
                severity: 'medium',
                message: `${(waterPercentage * 100).toFixed(1)}% water coverage may limit gameplay`,
                value: waterPercentage
            });
        }
        
        // Check transition tile ratio
        if (transitionTiles > this.options.maxTransitionTiles) {
            issues.push({
                type: 'excessive_transitions',
                severity: 'low',
                message: `High transition tile count may impact performance`,
                value: transitionTiles,
                threshold: this.options.maxTransitionTiles
            });
        }
        
        this.results.terrain = {
            valid: issues.length === 0 || !issues.some(i => i.severity === 'high'),
            issues,
            analysis: terrainAnalysis,
            buildablePercentage,
            waterPercentage
        };
    }

    /**
     * Validate resource distribution and balance
     */
    validateResources(terrain, resources, startingPositions, metadata = {}, mapData = {}) {
        const issues = [];
        const resourceAnalysis = {
            totalFields: resources.length,
            totalTiles: 0,
            totalValue: 0,
            typeDistribution: {},
            playerAnalysis: []
        };

        // Check crystal-free ring around every player start (M55).
        // Hand-made, editor, and mission maps remain valid with a low-severity note.
        const isExemptMap = Boolean(
            metadata?.fromEditor
            || metadata?.editorVersion
            || metadata?.kind === "handmade"
            || metadata?.handmade
            || metadata?.handMade
            || metadata?.mission
            || mapData?.version
        );
        const mapW = metadata?.width || terrain[0]?.length || 0;
        const mapH = metadata?.height || terrain.length || 0;
        const minDim = Math.min(mapW, mapH);
        const clearRadius = minDim >= 96
            ? START_CRYSTAL_CLEAR_RADIUS
            : Math.min(START_CRYSTAL_CLEAR_RADIUS, Math.max(4, Math.floor(minDim * 0.1)));
        let closestViolation = null;
        if (Array.isArray(startingPositions) && startingPositions.length > 0 && clearRadius > 0) {
            for (const field of resources) {
                if (!Array.isArray(field)) continue;
                for (const tile of field) {
                    if (!tile) continue;
                    for (const pos of startingPositions) {
                        const d = Math.hypot(tile.x - pos.x, tile.y - pos.y);
                        if (d < clearRadius && (!closestViolation || d < closestViolation.distance)) {
                            closestViolation = { distance: d, tile, pos };
                        }
                    }
                }
            }
        }
        if (closestViolation) {
            issues.push({
                type: 'crystal_near_start',
                severity: isExemptMap ? 'low' : 'high',
                message: `Crystal tile (${closestViolation.tile.x}, ${closestViolation.tile.y}) is ${closestViolation.distance.toFixed(1)} tiles from start (${closestViolation.pos.x}, ${closestViolation.pos.y}), inside the ${clearRadius}-tile base clearing`,
                value: closestViolation.distance,
                threshold: clearRadius
            });
        }
        
        // Analyze overall resource distribution
        for (const field of resources) {
            for (const tile of field) {
                resourceAnalysis.totalTiles++;
                resourceAnalysis.totalValue += tile.value || 0;
                
                const type = tile.type || 'unknown';
                resourceAnalysis.typeDistribution[type] = 
                    (resourceAnalysis.typeDistribution[type] || 0) + 1;
            }
        }
        
        // Validate minimum resource requirements
        if (startingPositions.length > 0) {
            const avgResourcesPerPlayer = resourceAnalysis.totalValue / startingPositions.length;
            if (avgResourcesPerPlayer < this.options.minResourcesPerPlayer) {
                issues.push({
                    type: 'insufficient_resources',
                    severity: 'high',
                    message: `Average ${avgResourcesPerPlayer.toFixed(0)} resources per player (minimum: ${this.options.minResourcesPerPlayer})`,
                    value: avgResourcesPerPlayer,
                    threshold: this.options.minResourcesPerPlayer
                });
            }
        }
        
        // Analyze resource balance per player
        if (startingPositions.length > 1) {
            const playerResourceValues = this.calculatePlayerResourceValues(
                resources, startingPositions
            );
            
            const resourceBalance = this.analyzeResourceBalance(playerResourceValues);
            resourceAnalysis.playerAnalysis = playerResourceValues;
            
            if (!resourceBalance.balanced) {
                issues.push({
                    type: 'resource_imbalance',
                    severity: 'high',
                    message: `Resource imbalance detected: ${resourceBalance.maxDifference.toFixed(1)}% difference`,
                    value: resourceBalance.maxDifference,
                    threshold: this.options.resourceBalanceTolerance * 100
                });
            }
        }
        
        // Check resource accessibility
        const inaccessibleResources = this.findInaccessibleResources(terrain, resources, startingPositions);
        if (inaccessibleResources.length > 0) {
            issues.push({
                type: 'inaccessible_resources',
                severity: 'high',
                message: `${inaccessibleResources.length} resource fields are inaccessible`,
                value: inaccessibleResources
            });
        }
        
        this.results.resources = {
            valid: issues.length === 0 || !issues.some(i => i.severity === 'high'),
            issues,
            analysis: resourceAnalysis
        };
    }

    /**
     * Validate map accessibility and connectivity
     */
    validateAccessibility(terrain, startingPositions, metadata = null) {
        const issues = [];
        const accessibilityAnalysis = {
            connectedAreas: 0,
            chokepoints: [],
            deadEnds: [],
            isolatedAreas: []
        };
        
        // Find all connected regions
        const connectedRegions = this.findConnectedRegions(terrain);
        accessibilityAnalysis.connectedAreas = connectedRegions.length;
        
        // Check if all starting positions are connected and have a buildable 5x5 HQ pad (AI34)
        // Islands / Two shores maps intentionally separate rivals by open sea (NV08 / M66).
        if (startingPositions.length > 1 && metadata?.waterMode !== 'islands' && !metadata?.acrossWaterKind) {
            const connectivity = this.checkStartingPositionConnectivity(
                terrain, startingPositions, connectedRegions
            );
            
            if (!connectivity.allConnected) {
                issues.push({
                    type: 'disconnected_starts',
                    severity: 'critical',
                    message: `${connectivity.isolatedPlayers.length} starting positions are isolated`,
                    value: connectivity.isolatedPlayers
                });
            }
        }
        const height = terrain.length;
        const width = terrain[0]?.length || 0;
        if (height >= 16 && width >= 16 && startingPositions.length > 0) {
            for (const pos of startingPositions) {
                let blocked = false;
                for (let dy = -2; dy <= 2 && !blocked; dy++) {
                    for (let dx = -2; dx <= 2; dx++) {
                        const gx = pos.x + dx;
                        const gy = pos.y + dy;
                        if (gx < 0 || gx >= width || gy < 0 || gy >= height) {
                            blocked = true;
                            break;
                        }
                        const tile = terrain[gy][gx];
                        if (!tile || (!tile.startsWith('sand-') && !tile.startsWith('dirt-') && !tile.startsWith('road-'))) {
                            blocked = true;
                            break;
                        }
                    }
                }
                if (blocked) {
                    issues.push({
                        type: 'blocked_starting_hq',
                        severity: 'high',
                        message: `Starting HQ 5x5 pad blocked at (${pos.x}, ${pos.y})`,
                        position: { x: pos.x, y: pos.y }
                    });
                }
            }
        }
        
        // Identify chokepoints
        const chokepoints = this.identifyChokepoints(terrain);
        accessibilityAnalysis.chokepoints = chokepoints;
        
        const chokepointRatio = chokepoints.length / (terrain.length * terrain[0].length);
        if (chokepointRatio > this.options.maxChokepointRatio) {
            issues.push({
                type: 'excessive_chokepoints',
                severity: 'medium',
                message: `${(chokepointRatio * 100).toFixed(1)}% of map consists of chokepoints`,
                value: chokepointRatio,
                threshold: this.options.maxChokepointRatio
            });
        }
        
        // Find dead ends
        const deadEnds = this.findDeadEnds(terrain);
        accessibilityAnalysis.deadEnds = deadEnds;
        
        if (deadEnds.length > terrain.length * terrain[0].length * 0.05) {
            issues.push({
                type: 'excessive_dead_ends',
                severity: 'low',
                message: `High number of dead-end areas may limit tactical options`,
                value: deadEnds.length
            });
        }
        
        this.results.accessibility = {
            valid: issues.length === 0 || !issues.some(i => i.severity === 'critical' || i.severity === 'high'),
            issues,
            analysis: accessibilityAnalysis
        };
    }

    /**
     * Validate balance for multiplayer gameplay
     */
    validateBalance(terrain, resources, startingPositions) {
        const issues = [];
        const balanceAnalysis = {
            pathLengthBalance: null,
            expansionBalance: null,
            tacticalBalance: null
        };
        
        // Analyze path lengths between players
        const pathAnalysis = this.analyzePathLengths(terrain, startingPositions);
        balanceAnalysis.pathLengthBalance = pathAnalysis;
        
        if (!pathAnalysis.balanced) {
            issues.push({
                type: 'path_length_imbalance',
                severity: 'medium',
                message: `Path length variance: ${pathAnalysis.variance.toFixed(1)}%`,
                value: pathAnalysis.variance,
                threshold: this.options.pathLengthTolerance * 100
            });
        }
        
        // Analyze expansion opportunities
        const expansionAnalysis = this.analyzeExpansionOpportunities(terrain, startingPositions);
        balanceAnalysis.expansionBalance = expansionAnalysis;
        
        if (!expansionAnalysis.balanced) {
            issues.push({
                type: 'expansion_imbalance',
                severity: 'medium',
                message: 'Unequal expansion opportunities detected',
                value: expansionAnalysis
            });
        }
        
        // Analyze tactical advantages
        const tacticalAnalysis = this.analyzeTacticalBalance(terrain, startingPositions);
        balanceAnalysis.tacticalBalance = tacticalAnalysis;
        
        if (tacticalAnalysis.imbalances.length > 0) {
            issues.push({
                type: 'tactical_imbalance',
                severity: 'low',
                message: `${tacticalAnalysis.imbalances.length} tactical imbalances detected`,
                value: tacticalAnalysis.imbalances
            });
        }
        
        this.results.balance = {
            valid: issues.length === 0 || !issues.some(i => i.severity === 'high'),
            issues,
            analysis: balanceAnalysis
        };
    }

    /**
     * Validate performance characteristics
     */
    validatePerformance(terrain, resources) {
        const issues = [];
        const performanceAnalysis = {
            complexityScore: 0,
            renderingComplexity: 0,
            pathfindingComplexity: 0
        };
        
        // Calculate terrain complexity
        const terrainComplexity = this.calculateTerrainComplexity(terrain);
        performanceAnalysis.complexityScore = terrainComplexity.total;
        performanceAnalysis.renderingComplexity = terrainComplexity.rendering;
        performanceAnalysis.pathfindingComplexity = terrainComplexity.pathfinding;
        
        if (terrainComplexity.total > this.options.maxComplexityScore) {
            issues.push({
                type: 'high_complexity',
                severity: 'medium',
                message: `High map complexity may impact performance`,
                value: terrainComplexity.total,
                threshold: this.options.maxComplexityScore
            });
        }
        
        // Check resource field complexity
        if (resources) {
            const resourceComplexity = this.calculateResourceComplexity(resources);
            if (resourceComplexity > 200) {
                issues.push({
                    type: 'complex_resources',
                    severity: 'low',
                    message: `Complex resource distribution may impact performance`,
                    value: resourceComplexity
                });
            }
        }
        
        this.results.performance = {
            valid: issues.length === 0 || !issues.some(i => i.severity === 'high'),
            issues,
            analysis: performanceAnalysis
        };
    }

    /**
     * Validate strip mine sites for seam tiles, reachability, and 5% fairness (HM01, HM06).
     */
    validateStripMines(terrain, stripMines, startingPositions, options = {}) {
        const issues = [];
        const { tileMap = null, nav = null } = options || {};
        for (const site of stripMines) {
            if (!Array.isArray(site.seamTiles) || site.seamTiles.length === 0) {
                issues.push({
                    type: 'missing_seams',
                    severity: 'high',
                    message: `Strip mine ${site.id} has no seam tiles`
                });
            } else {
                const invalidSeam = site.seamTiles.some(
                    (s) => !STRIP_MINE_RESOURCES.includes(s.resourceType)
                );
                if (invalidSeam) {
                    issues.push({
                        type: 'invalid_seam_resource',
                        severity: 'high',
                        message: `Strip mine ${site.id} contains an invalid seam resource type`
                    });
                }
                const rampSet = new Set((site.rampTiles || []).map((t) => `${t.x},${t.y}`));
                if (site.seamTiles.some((s) => rampSet.has(`${s.x},${s.y}`))) {
                    issues.push({
                        type: 'seam_on_ramp',
                        severity: 'high',
                        message: `Strip mine ${site.id} places a seam tile on a haul ramp`
                    });
                }
                if (Array.isArray(site.pitTiles) && site.pitTiles.some((p) => p.depth === 2)) {
                    const depthByKey = new Map(site.pitTiles.map((p) => [`${p.x},${p.y}`, p.depth]));
                    const pockets = Array.isArray(site.seamPockets) && site.seamPockets.length > 0
                        ? site.seamPockets
                        : [{ id: `${site.id}-default`, tiles: site.seamTiles }];
                    for (const pocket of pockets) {
                        const tiles = Array.isArray(pocket?.tiles) ? pocket.tiles : [];
                        if (!tiles.some((s) => depthByKey.get(`${s.x},${s.y}`) === 2)) {
                            issues.push({
                                type: 'seam_not_on_floor',
                                severity: 'high',
                                message: `Strip mine ${site.id} pocket ${pocket.id} has no deep pit floor seam tile`
                            });
                        }
                    }
                }
            }
            if (site.width < 12 || site.height < 12) {
                issues.push({
                    type: 'strip_mine_too_small',
                    severity: 'high',
                    message: `Strip mine ${site.id} bounding size ${site.width}x${site.height} is below 12x12 minimum (HM07)`
                });
            }
            if ((site.rampWidth || 0) < 4) {
                issues.push({
                    type: 'strip_mine_ramp_narrow',
                    severity: 'high',
                    message: `Strip mine ${site.id} ramp width ${site.rampWidth} is below 4-tile minimum`
                });
            }
            if (Array.isArray(site.seamPockets) && site.seamPockets.length < 2) {
                issues.push({
                    type: 'strip_mine_few_pockets',
                    severity: 'high',
                    message: `Strip mine ${site.id} has fewer than 2 distinct seam pockets`
                });
            }
            if ('minePad' in site) {
                issues.push({
                    type: 'legacy_mine_pad',
                    severity: 'high',
                    message: `Strip mine ${site.id} still carries removed minePad`
                });
            }
        }
        if (startingPositions.length > 0) {
            const fairness = computeStripMineFairness(stripMines, startingPositions, 5);
            if (!fairness.allHaveStarterPair) {
                issues.push({
                    type: 'missing_starter_mine',
                    severity: 'high',
                    message: 'Each player start requires both a steel strip mine and a concrete quarry'
                });
            }
            if (!fairness.fair) {
                issues.push({
                    type: 'strip_mine_imbalance',
                    severity: 'high',
                    message: `Strip mine value imbalance ${fairness.maxDiffPct.toFixed(1)}% exceeds 5%`
                });
            }
            if (tileMap || nav) {
                for (const pos of startingPositions) {
                    const pid = pos.playerId ?? pos.id ?? 0;
                    const starter = stripMines.filter((s) => s.ownerPlayerId === pid);
                    for (const site of starter) {
                        if (!isStripMineReachable(terrain, pos, site, { tileMap, nav, navWidth: 2, allPockets: true })) {
                            issues.push({
                                type: 'unreachable_strip_mine_pocket',
                                severity: 'high',
                                message: `Strip mine ${site.id} has a seam pocket unreachable by a 2x vehicle from player ${pid}`
                            });
                        }
                    }
                }
            }
            for (const pos of startingPositions) {
                const pid = pos.playerId ?? pos.id ?? 0;
                const owned = stripMines.filter((s) => s.ownerPlayerId === pid);
                for (const site of owned) {
                    if (!isStripMineReachable(terrain, pos, site)) {
                        issues.push({
                            type: 'strip_mine_unreachable',
                            severity: 'high',
                            message: `Strip mine ${site.id} is unreachable from player ${pid} start`
                        });
                    }
                }
            }
        }
        this.results.stripMines = {
            valid: !issues.some((i) => i.severity === 'high'),
            issues
        };
    }

    /**
     * Validate diesel seeps, wild herds, Blossom Trees, and bolide craters (HM05 / HM08 / M17).
     */
    validateMapFeatures(terrain, { dieselSeeps, marineOilSeeps = [], wildHerds, blossomTrees, bolideCraters = [], resources, stripMines, startingPositions }) {
        const issues = [];
        for (const msg of checkFeatureOverlaps({ dieselSeeps, marineOilSeeps, wildHerds, bolideCraters, stripMines, resources, startingPositions })) {
            issues.push({ type: 'feature_overlap', severity: 'high', message: msg });
        }
        if (startingPositions.length > 0) {
            const fairness = computeMapFeatureFairness({ dieselSeeps, marineOilSeeps, wildHerds, bolideCraters }, startingPositions, 5);
            if (!fairness.diesel.ok) {
                issues.push({ type: 'diesel_imbalance', severity: 'high', message: `Diesel seep imbalance ${fairness.diesel.maxDiffPct.toFixed(1)}%` });
            }
            if (!fairness.marine.ok) {
                issues.push({ type: 'marine_oil_imbalance', severity: 'high', message: `Marine oil seep imbalance ${fairness.marine.maxDiffPct.toFixed(1)}%` });
            }
            if (!fairness.food.ok) {
                issues.push({ type: 'herd_imbalance', severity: 'high', message: `Wild herd food imbalance ${fairness.food.maxDiffPct.toFixed(1)}%` });
            }
            if (!fairness.craters.ok) {
                issues.push({ type: 'bolide_crater_imbalance', severity: 'high', message: `Bolide crater core imbalance ${fairness.craters.maxDiffPct.toFixed(1)}%` });
            }
            for (const pos of startingPositions) {
                const pid = pos.playerId ?? pos.id ?? 0;
                const seep = dieselSeeps.find((s) => s.ownerPlayerId === pid);
                const marineSeep = marineOilSeeps.find((s) => s.ownerPlayerId === pid);
                const herd = wildHerds.find((h) => h.ownerPlayerId === pid);
                if (seep && !isTileReachableByGround(terrain, pos, seep)) {
                    issues.push({ type: 'diesel_unreachable', severity: 'high', message: `${seep.id} unreachable from player ${pid}` });
                }
                if (marineOilSeeps.length > 0) {
                    if (!marineSeep) {
                        issues.push({ type: 'marine_oil_missing', severity: 'high', message: `Missing marine oil seep for player ${pid}` });
                    } else if (!isMarineSeepAmphibiouslyReachable(terrain, pos, marineSeep)) {
                        issues.push({ type: 'marine_oil_unreachable', severity: 'high', message: `${marineSeep.id} not amphibiously reachable from player ${pid}` });
                    }
                }
                if (herd && !isTileReachableByGround(terrain, pos, herd)) {
                    issues.push({ type: 'herd_unreachable', severity: 'high', message: `${herd.id} unreachable from player ${pid}` });
                }
            }
            for (const crater of bolideCraters) {
                if (crater.regrows !== false || (crater.coreValue || 0) <= 0) {
                    issues.push({ type: 'bolide_crater_invalid_core', severity: 'high', message: `${crater.id} must hold a non-regrowing positive-value core` });
                }
                if (!Array.isArray(crater.rimTiles) || crater.rimTiles.length === 0) {
                    issues.push({ type: 'bolide_crater_missing_rim', severity: 'high', message: `${crater.id} is missing raised rim tiles` });
                }
                if ((crater.anomalyRadiusTiles || 0) <= 0) {
                    issues.push({ type: 'bolide_crater_missing_anomaly', severity: 'high', message: `${crater.id} is missing magnetic anomaly radius` });
                }
                const refStart = crater.contested || crater.ownerPlayerId === null
                    ? startingPositions[0]
                    : (startingPositions.find((p) => (p.playerId ?? p.id ?? 0) === crater.ownerPlayerId) ?? startingPositions[0]);
                if (refStart && !isTileReachableByGround(terrain, refStart, { x: crater.centerX, y: crater.centerY }, 96)) {
                    issues.push({ type: 'bolide_crater_unreachable', severity: 'high', message: `${crater.id} core unreachable by ground` });
                }
            }
        }
        for (let i = 0; i < resources.length; i++) {
            const field = resources[i];
            if (!Array.isArray(field) || field.length === 0) continue;
            const isGreen = field.some((t) => t && t.type === 'green');
            const isBlue = field.some((t) => t && t.type === 'blue');
            const count = blossomTrees.filter((b) => b.fieldIndex === i).length;
            if (isGreen && !isBlue && count !== 1) {
                issues.push({ type: 'missing_blossom_tree', severity: 'high', message: `Green field ${i} should have 1 Blossom Tree, found ${count}` });
            }
            if (isBlue && count > 0) {
                issues.push({ type: 'blue_blossom_tree', severity: 'high', message: `Blue rich field ${i} must not have a Blossom Tree` });
            }
        }
        this.results.mapFeatures = {
            valid: !issues.some((i) => i.severity === 'high'),
            issues
        };
    }

    /**
     * Calculate overall validation score
     */
    calculateOverallScore() {
        const weights = {
            terrain: 0.25,
            resources: 0.20,
            accessibility: 0.25,
            balance: 0.20,
            performance: 0.10
        };
        
        let totalScore = 0;
        let validCategories = 0;
        
        for (const [category, weight] of Object.entries(weights)) {
            if (this.results[category]) {
                const categoryScore = this.results[category].valid ? 100 : 
                    this.calculateCategoryScore(this.results[category]);
                totalScore += categoryScore * weight;
                validCategories++;
            }
        }
        
        const overallScore = validCategories > 0 ? totalScore : 0;
        const allValid = Object.entries(this.results)
            .filter(([key, r]) => key !== 'overall' && r && typeof r === 'object' && 'valid' in r)
            .every(([, r]) => r.valid);
        
        this.results.overall = {
            valid: allValid,
            score: Math.round(overallScore),
            grade: this.getScoreGrade(overallScore)
        };
    }

    /**
     * Generate suggestions for fixing issues
     */
    generateFixSuggestions() {
        const suggestions = [];
        
        // Analyze issues and generate specific suggestions
        for (const [category, result] of Object.entries(this.results)) {
            if (result.issues && result.issues.length > 0) {
                for (const issue of result.issues) {
                    const suggestion = this.generateSuggestionForIssue(category, issue);
                    if (suggestion) {
                        suggestions.push(suggestion);
                    }
                }
            }
        }
        
        // Add general improvement suggestions
        if (this.results.overall.score < 80) {
            suggestions.push({
                type: 'general',
                priority: 'medium',
                message: 'Consider regenerating the map with adjusted parameters',
                action: 'regenerate'
            });
        }
        
        this.results.suggestions = suggestions.sort((a, b) => {
            const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
            return priorityOrder[a.priority] - priorityOrder[b.priority];
        });
    }

    // Helper methods for terrain analysis
    categorizeTerrainTile(tile) {
        if (!tile) return 'unknown';
        if (tile.startsWith('sand-')) return 'sand';
        if (tile.startsWith('dirt-')) return 'dirt';
        if (tile.startsWith('water-')) return 'water';
        if (tile.startsWith('shore-')) return 'shore';
        if (tile.startsWith('tree-')) return 'trees';
        if (tile.startsWith('rock-')) return 'rocks';
        return 'unknown';
    }

    isBuildableTerrain(tile) {
        return tile && (tile.startsWith('sand-') || tile.startsWith('dirt-'));
    }

    isWaterTerrain(tile) {
        return tile && tile.startsWith('water-');
    }

    isTransitionTerrain(tile) {
        return tile && tile.startsWith('shore-');
    }

    checkTileNeighborhood(terrain, x, y, issues) {
        // Check for problematic tile combinations
        const tile = terrain[y][x];
        const neighbors = this.getNeighborTiles(terrain, x, y);
        
        // Check for isolated water tiles
        if (this.isWaterTerrain(tile)) {
            const waterNeighbors = neighbors.filter(n => this.isWaterTerrain(n)).length;
            if (waterNeighbors === 0) {
                issues.push({
                    type: 'isolated_water',
                    severity: 'low',
                    message: `Isolated water tile at (${x}, ${y})`,
                    position: { x, y }
                });
            }
        }
    }

    getNeighborTiles(terrain, x, y) {
        const neighbors = [];
        const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        
        for (const [dx, dy] of directions) {
            const nx = x + dx;
            const ny = y + dy;
            
            if (nx >= 0 && nx < terrain[0].length && 
                ny >= 0 && ny < terrain.length) {
                neighbors.push(terrain[ny][nx]);
            }
        }
        
        return neighbors;
    }

    calculatePlayerResourceValues(resources, startingPositions) {
        const playerValues = startingPositions.map(pos => ({
            playerId: pos.playerId || pos.id,
            position: pos,
            nearbyValue: 0,
            accessibleValue: 0
        }));
        
        const checkRadius = DEFAULT_FAIRNESS_RADIUS; // Encloses the full starter crystal field (M55)
        
        for (const field of resources) {
            for (const tile of field) {
                for (const player of playerValues) {
                    const distance = Math.sqrt(
                        Math.pow(tile.x - player.position.x, 2) +
                        Math.pow(tile.y - player.position.y, 2)
                    );
                    
                    if (distance <= checkRadius) {
                        const distanceMultiplier = Math.max(0.1, 1.0 - (distance / checkRadius));
                        player.nearbyValue += (tile.value || 0) * distanceMultiplier;
                    }
                }
            }
        }
        
        return playerValues;
    }

    analyzeResourceBalance(playerValues) {
        if (playerValues.length < 2) {
            return { balanced: true, maxDifference: 0 };
        }
        
        const values = playerValues.map(p => p.nearbyValue);
        const avgValue = values.reduce((sum, val) => sum + val, 0) / values.length;
        const maxDifference = Math.max(...values.map(val => 
            Math.abs(val - avgValue) / avgValue
        ));
        
        return {
            balanced: maxDifference <= this.options.resourceBalanceTolerance,
            maxDifference: maxDifference * 100,
            values: values,
            average: avgValue
        };
    }

    findInaccessibleResources(terrain, resources, startingPositions) {
        const reached = this.floodFrom(terrain, startingPositions);
        const width = terrain[0].length;
        return resources.flatMap((field, i) => (
            field.length > 0 && !reached[field[0].y * width + field[0].x] ? [i] : []
        ));
    }

    /**
     * Mark every tile that can be reached from any of these positions
     */
    floodFrom(terrain, positions) {
        const width = terrain[0].length;
        const reached = new Uint8Array(width * terrain.length);
        const queue = [];
        const visit = (x, y) => {
            if (reached[y * width + x]) return;
            reached[y * width + x] = 1;
            queue.push({ x, y });
        };
        for (const { x, y } of positions) visit(x, y);
        for (let head = 0; head < queue.length; head++) {
            for (const { x, y } of this.getPassableNeighbors(terrain, queue[head].x, queue[head].y)) visit(x, y);
        }
        return reached;
    }

    // Additional helper methods...
    findConnectedRegions(terrain) {
        // Implementation for connected component analysis
        return []; // Placeholder
    }

    checkStartingPositionConnectivity(terrain, startingPositions, regions) {
        const reached = this.floodFrom(terrain, startingPositions.slice(0, 1));
        const isolatedPlayers = startingPositions
            .filter(({ x, y }) => !reached[y * terrain[0].length + x])
            .map((pos) => pos.playerId ?? pos.id);
        return { allConnected: isolatedPlayers.length === 0, isolatedPlayers };
    }

    identifyChokepoints(terrain) {
        // Implementation for chokepoint identification
        return []; // Placeholder
    }

    findDeadEnds(terrain) {
        // Implementation for dead-end detection
        return []; // Placeholder
    }

    analyzePathLengths(terrain, startingPositions) {
        // Implementation for path length analysis
        return { balanced: true, variance: 0 }; // Placeholder
    }

    analyzeExpansionOpportunities(terrain, startingPositions) {
        // Implementation for expansion analysis
        return { balanced: true }; // Placeholder
    }

    analyzeTacticalBalance(terrain, startingPositions) {
        // Implementation for tactical analysis
        return { imbalances: [] }; // Placeholder
    }

    calculateTerrainComplexity(terrain) {
        let complexity = 0;
        let transitionCount = 0;
        
        for (let y = 0; y < terrain.length; y++) {
            for (let x = 0; x < terrain[y].length; x++) {
                const tile = terrain[y][x];
                const neighbors = this.getNeighborTiles(terrain, x, y);
                
                // Count terrain transitions
                const uniqueNeighbors = new Set(neighbors).size;
                if (uniqueNeighbors > 2) {
                    transitionCount++;
                }
                
                // Add complexity based on terrain type
                if (this.isTransitionTerrain(tile)) complexity += 2;
                else if (this.isWaterTerrain(tile)) complexity += 1.5;
                else complexity += 1;
            }
        }
        
        return {
            total: complexity + transitionCount * 3,
            rendering: transitionCount * 2,
            pathfinding: complexity * 0.5
        };
    }

    calculateResourceComplexity(resources) {
        let complexity = 0;
        
        for (const field of resources) {
            complexity += field.length;
            
            // Add complexity for irregular shapes
            if (field.length > 10) {
                complexity += Math.floor(field.length / 10);
            }
        }
        
        return complexity;
    }

    calculateCategoryScore(categoryResult) {
        if (!categoryResult.issues) return 100;
        
        const severityPenalties = {
            critical: 40,
            high: 25,
            medium: 10,
            low: 5
        };
        
        let penalty = 0;
        for (const issue of categoryResult.issues) {
            penalty += severityPenalties[issue.severity] || 5;
        }
        
        return Math.max(0, 100 - penalty);
    }

    getScoreGrade(score) {
        if (score >= 90) return 'A';
        if (score >= 80) return 'B';
        if (score >= 70) return 'C';
        if (score >= 60) return 'D';
        return 'F';
    }

    generateSuggestionForIssue(category, issue) {
        const suggestionMap = {
            insufficient_buildable_area: {
                message: 'Reduce water/obstacle coverage or add more buildable terrain',
                action: 'modify_terrain',
                priority: 'high'
            },
            resource_imbalance: {
                message: 'Redistribute resources to ensure fairness between players',
                action: 'rebalance_resources',
                priority: 'high'
            },
            disconnected_starts: {
                message: 'Add paths to connect isolated starting positions',
                action: 'add_connections',
                priority: 'critical'
            },
            excessive_chokepoints: {
                message: 'Widen narrow passages to improve unit movement',
                action: 'widen_paths',
                priority: 'medium'
            }
        };
        
        const template = suggestionMap[issue.type];
        if (!template) return null;
        
        return {
            type: issue.type,
            category,
            priority: template.priority,
            message: template.message,
            action: template.action,
            targetValue: issue.threshold
        };
    }

    resetResults() {
        this.results = {
            overall: { valid: false, score: 0 },
            terrain: { valid: false, issues: [] },
            resources: { valid: false, issues: [] },
            accessibility: { valid: false, issues: [] },
            balance: { valid: false, issues: [] },
            performance: { valid: false, issues: [] },
            suggestions: []
        };
    }

    getPassableNeighbors(terrain, x, y) {
        const neighbors = [];
        const directions = [[0, 1], [1, 0], [0, -1], [-1, 0]];
        
        for (const [dx, dy] of directions) {
            const nx = x + dx;
            const ny = y + dy;
            
            if (nx >= 0 && nx < terrain[0].length && 
                ny >= 0 && ny < terrain.length &&
                this.isPassable(terrain[ny][nx])) {
                neighbors.push({ x: nx, y: ny });
            }
        }
        
        return neighbors;
    }
    
    isPassable(tile) {
        return tile && !tile.startsWith('water-') && !tile.startsWith('rock-');
    }
}

export default MapValidator;
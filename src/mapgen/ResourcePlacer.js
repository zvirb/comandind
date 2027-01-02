/**
 * ResourcePlacer - Intelligent Resource Distribution System
 * 
 * This system provides strategic and balanced placement of resource fields
 * across the map, ensuring fair gameplay while maintaining natural-looking
 * distribution patterns.
 * 
 * Key Features:
 * - Strategic resource placement algorithms
 * - Balanced distribution for multiplayer fairness
 * - Natural clustering and organic shapes
 * - Distance-based balancing
 * - Support for multiple resource types
 * - Expansion resource placement
 */

import { tileKind, tilesOf } from './TileIds.js';
import { generateFreshSeed } from '../core/seededRandom.js';
import { growSeam, placeWithRoom, seamAmounts } from './crystalSeam.js';
import { groundBeside, openWaysThroughWoods } from './wayThroughWoods.js';

/** Default resource field properties (Q07 crystal fields, Q08 regrowth). */
export const RESOURCE_DEFAULTS = Object.freeze({
    green: Object.freeze({
        value: 100,
        amountPerTile: 100,
        regrows: true,
        regrowRate: 2
    }),
    blue: Object.freeze({
        value: 300,
        amountPerTile: 300,
        regrows: false,
        regrowRate: 0
    })
});

/**
 * Create a single crystal resource tile with depletion and regrowth data (Q08).
 */
export function createResourceTile(x, y, type, tileId, density = 1.0) {
    const def = RESOURCE_DEFAULTS[type] || RESOURCE_DEFAULTS.green;
    const clampedDensity = Math.max(0, Math.min(1, density));
    const maxAmount = Math.round(def.amountPerTile * clampedDensity);
    return {
        x,
        y,
        type,
        tileId,
        density: clampedDensity,
        value: def.value * clampedDensity,
        amount: maxAmount,
        maxAmount,
        depleted: maxAmount <= 0,
        regrows: def.regrows,
        regrowRate: def.regrowRate * clampedDensity // a small crystal grows back more slowly, so a field gives the same however many it has
    };
}

/**
 * Harvest up to `requestedAmount` from a resource tile.
 * Returns `{ harvested, remaining, depleted }`.
 */
export function harvestResourceTile(tile, requestedAmount) {
    if (!tile || tile.depleted || tile.amount <= 0 || requestedAmount <= 0) {
        return { harvested: 0, remaining: tile?.amount ?? 0, depleted: true };
    }
    const harvested = Math.min(tile.amount, requestedAmount);
    tile.amount -= harvested;
    if (tile.amount <= 0) {
        tile.amount = 0;
        tile.depleted = true;
    }
    return { harvested, remaining: tile.amount, depleted: tile.depleted };
}

/**
 * Advance regrowth on a single resource tile by `dtSeconds`.
 * Rich (blue) crystal fields do not regrow (Q08).
 */
export function regrowResourceTile(tile, dtSeconds) {
    if (!tile || !tile.regrows || tile.regrowRate <= 0 || dtSeconds <= 0) {
        return { regrown: 0, amount: tile?.amount ?? 0, depleted: Boolean(tile?.depleted) };
    }
    if (tile.amount >= tile.maxAmount) {
        return { regrown: 0, amount: tile.amount, depleted: false };
    }
    const next = Math.min(tile.maxAmount, tile.amount + tile.regrowRate * dtSeconds);
    const regrown = next - tile.amount;
    tile.amount = next;
    tile.depleted = tile.amount <= 0;
    return { regrown, amount: tile.amount, depleted: tile.depleted };
}

/** Advance regrowth across an array of resource fields. Returns total regrown. */
export function stepResourceFields(fields, dtSeconds) {
    if (!Array.isArray(fields) || dtSeconds <= 0) return 0;
    let total = 0;
    for (const field of fields) {
        if (!Array.isArray(field)) continue;
        for (const tile of field) {
            total += regrowResourceTile(tile, dtSeconds).regrown;
        }
    }
    return total;
}

/** Ground that a seam of crystal may run through. */
const OPEN_KINDS = new Set(['sand', 'dirt']);
const WOODED_KINDS = new Set(['sand', 'dirt', 'tree']);

/** Default crystal clearance radius around every player start (M55). */
export const START_CRYSTAL_CLEAR_RADIUS = 10;
/** Target center-to-center distance for each player's first crystal field (M55). */
export const STARTER_FIELD_STEP = 14;
/** Default fairness check radius capturing the entire starter field (M55). */
export const DEFAULT_FAIRNESS_RADIUS = 22;

/**
 * Compute per-player resource fairness within `radius` tiles of each start.
 * `maxDiffPct` is `(max - min) / average * 100`; `fair` requires `<= tolerancePct`.
 */
export function computePlayerResourceFairness(fields, startingPositions, radius = DEFAULT_FAIRNESS_RADIUS, tolerancePct = 5) {
    const playerValues = startingPositions.map((pos) => {
        let rawValue = 0;
        let weightedValue = 0;
        let totalAmount = 0;
        for (const field of fields) {
            if (!Array.isArray(field)) continue;
            for (const tile of field) {
                const dx = tile.x - pos.x;
                const dy = tile.y - pos.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist <= radius) {
                    const weight = Math.max(0.1, 1 - dist / radius);
                    rawValue += tile.value || 0;
                    weightedValue += (tile.value || 0) * weight;
                    totalAmount += tile.amount ?? tile.value ?? 0;
                }
            }
        }
        return {
            playerId: pos.playerId ?? pos.id ?? 0,
            rawValue,
            weightedValue,
            totalAmount
        };
    });

    const values = playerValues.map((p) => p.weightedValue);
    const rawList = playerValues.map((p) => p.rawValue);
    const avg = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    const minValue = values.length > 0 ? Math.min(...values) : 0;
    const maxValue = values.length > 0 ? Math.max(...values) : 0;
    const maxDiffPct = avg > 0 ? ((maxValue - minValue) / avg) * 100 : 0;

    const rawAvg = rawList.length > 0 ? rawList.reduce((a, b) => a + b, 0) / rawList.length : 0;
    const rawDiffPct = rawAvg > 0 ? ((Math.max(...rawList) - Math.min(...rawList)) / rawAvg) * 100 : 0;

    return {
        playerValues,
        minValue,
        maxValue,
        average: avg,
        maxDiffPct,
        rawDiffPct,
        fair: values.length < 2 || (maxDiffPct <= tolerancePct && rawDiffPct <= tolerancePct)
    };
}

class ResourcePlacer {
    constructor(mapWidth, mapHeight, options = {}) {
        this.width = mapWidth;
        this.height = mapHeight;
        
        // Configuration options
        this.options = {
            resourceDensity: 0.08, // Percentage of map covered by resources
            clusterCount: 6, // Number of main resource clusters
            playerPositions: [], // Starting positions for balance calculations
            resourceTypes: ['green', 'blue'], // Types of resources to place
            minimumDistance: 5, // Minimum distance between resource clusters
            expansionResources: true, // Place resources for base expansion
            naturalVariation: 0.3, // How organic the resource shapes should be
            balanceRadius: 8, // Radius for resource balance calculations
            expansionFields: [], // Extra fields as { x, y, type, radius }, placed for all players alike
            centerField: true, // Rich crystal in the exact middle; a map without a mirror (M41) picks its own places
            symmetricStartingResources: false, // Guarantee balanced symmetric patches per player
            ...options
        };
        
        // Resource type definitions (Q07 crystal fields, Q08 regrowth settings)
        this.resourceTypes = {
            green: {
                tiles: tilesOf('resource'),
                frequency: 0.8, // 80% of resources are green
                clusterSize: { min: 8, max: 20 },
                value: RESOURCE_DEFAULTS.green.value,
                amountPerTile: RESOURCE_DEFAULTS.green.amountPerTile,
                regrows: RESOURCE_DEFAULTS.green.regrows,
                regrowRate: RESOURCE_DEFAULTS.green.regrowRate
            },
            blue: {
                tiles: tilesOf('resource-rich'),
                frequency: 0.2, // 20% of resources are blue (rare, does not regrow)
                clusterSize: { min: 4, max: 10 },
                value: RESOURCE_DEFAULTS.blue.value,
                amountPerTile: RESOURCE_DEFAULTS.blue.amountPerTile,
                regrows: RESOURCE_DEFAULTS.blue.regrows,
                regrowRate: RESOURCE_DEFAULTS.blue.regrowRate
            }
        };
        
        // Placed resource fields
        this.resourceFields = [];
        this.placedClusters = [];
        
        // Random seed for deterministic placement
        this.seed = options.seed !== undefined && Number.isFinite(Number(options.seed))
            ? (Math.trunc(Number(options.seed)) >>> 0)
            : generateFreshSeed();
        this.rng = this.createSeededRNG(this.seed);
    }

    /**
     * Place resources on the terrain map
     * @param {Array} terrainMap - 2D array of terrain tiles
     * @param {Array} playerPositions - Array of {x, y} player starting positions
     * @returns {Array} - Array of resource fields
     */
    placeResources(terrainMap, playerPositions = []) {
        this.options.playerPositions = playerPositions;
        this.resourceFields = [];
        this.placedClusters = [];

        if (this.options.symmetricStartingResources && playerPositions.length >= 2) {
            return this.placeSymmetricResources(terrainMap, playerPositions);
        }
        
        // Generate resource cluster positions
        const clusterPositions = this.generateClusterPositions(terrainMap);
        
        // Place main resource clusters
        for (const position of clusterPositions) {
            const cluster = this.createResourceCluster(
                terrainMap,
                position.x,
                position.y,
                position.type,
                position.size
            );
            
            if (cluster && cluster.length > 0) {
                this.resourceFields.push(cluster);
                this.placedClusters.push({
                    x: position.x,
                    y: position.y,
                    type: position.type,
                    size: cluster.length
                });
            }
        }
        
        // Place expansion resources if enabled
        if (this.options.expansionResources) {
            this.placeExpansionResources(terrainMap);
        }
        
        // Balance resources for multiplayer
        if (playerPositions.length > 1) {
            this.balanceResourcesForPlayers(terrainMap, playerPositions);
        }
        
        // Add small scattered resource patches
        this.addScatteredResources(terrainMap);
        
        return this.resourceFields;
    }

    /**
     * Place mathematically symmetric starting crystal fields for every player
     * plus a contested high-value crystal field at the map center (M04).
     */
    placeSymmetricResources(terrainMap, playerPositions) {
        const centerX = Math.floor(this.width / 2);
        const centerY = Math.floor(this.height / 2);
        const greenTiles = this.resourceTypes.green.tiles;
        const blueTiles = this.resourceTypes.blue.tiles;
        // 25-tile Manhattan-radius-3 diamond (what a seam is worth, and where it lies on average)
        const startingOffsets = [];
        for (let oy = -3; oy <= 3; oy++) {
            const reach = 3 - Math.abs(oy);
            for (let ox = -reach; ox <= reach; ox++) {
                startingOffsets.push([ox, oy]);
            }
        }
        const centerOffsets = [
            [0, 0], [1, 0], [-1, 0], [0, 1], [0, -1],
            [1, 1], [-1, -1], [1, -1], [-1, 1]
        ];

        const minDim = Math.min(this.width, this.height);
        const targetStep = minDim >= 96
            ? STARTER_FIELD_STEP
            : Math.min(STARTER_FIELD_STEP, Math.max(8, Math.floor(minDim * 0.155)));
        const clearRadius = minDim >= 96
            ? START_CRYSTAL_CLEAR_RADIUS
            : Math.min(START_CRYSTAL_CLEAR_RADIUS, Math.max(4, Math.floor(minDim * 0.1)));
        const isInsideClearRing = (tx, ty) => playerPositions.some((pos) => (
            Math.hypot(tx - pos.x, ty - pos.y) < clearRadius
        ));

        const nearCrystal = (tx, ty) => this.resourceFields.some((field) => field.some((tile) => (
            Math.abs(tile.x - tx) <= 2 && Math.abs(tile.y - ty) <= 2
        )));
        const used = new Set();
        /**
         * A field is a seam (M93) worth as much as the plain field of `offsets`
         * round (x, y), and as far from every start.
         */
        const placeField = (wantX, wantY, type, offsets, reach) => {
            const { tiles, regrows } = this.resourceTypes[type];
            const inField = (x, y) => offsets.map(([ox, oy]) => ({ x: x + ox, y: y + oy }))
                .filter((tile) => this.isInBounds(tile.x, tile.y) && !isInsideClearRing(tile.x, tile.y));
            const total = inField(wantX, wantY).length;
            if (total === 0) return;
            const isOwn = (tile, pos) => Math.hypot(tile.x - pos.x, tile.y - pos.y) <= DEFAULT_FAIRNESS_RADIUS;
            const others = playerPositions.filter((pos) => !inField(wantX, wantY).some((tile) => isOwn(tile, pos)));
            const isFree = (tx, ty) => tx > 0 && ty > 0 && tx < this.width - 1 && ty < this.height - 1
                && !isInsideClearRing(tx, ty) && !nearCrystal(tx, ty) && !others.some((pos) => isOwn({ x: tx, y: ty }, pos));
            const kindAt = (tx, ty) => tileKind(terrainMap[ty]?.[tx]);
            // Room for a harvester on every side; where there is none, woods have to go
            const growsOn = (kinds) => (tx, ty) => {
                if (!isFree(tx, ty)) return false;
                if (!kinds) return true;
                for (let ny = ty - 1; ny <= ty + 1; ny++) {
                    for (let nx = tx - 1; nx <= tx + 1; nx++) if (!kinds.has(kindAt(nx, ny))) return false;
                }
                return true;
            };
            let seam = null;
            // The field beside a base keeps its place, whatever grows there, and so does the one that all fight for
            const isFixed = (wantX === centerX && wantY === centerY) || inField(wantX, wantY).some((tile) => playerPositions.some((pos) => isOwn(tile, pos)));
            for (const [kinds, far] of isFixed ? [[OPEN_KINDS, 0], [WOODED_KINDS, 0], [null, 0]] : [[OPEN_KINDS, 4], [WOODED_KINDS, 24]]) {
                const canGrow = growsOn(kinds);
                const place = placeWithRoom({ x: wantX, y: wantY, total, reach, canGrow, starts: playerPositions, far });
                seam = place && growSeam({
                    ...place, seed: this.seed, total, reach, rich: type === 'blue', canGrow, used,
                    starts: playerPositions, before: inField(wantX, wantY)
                });
                if (seam) break;
            }
            // An islet in the sea has no room for cracks; M74 puts such fields on land
            seam ??= inField(wantX, wantY).map((tile) => ({ ...tile, size: 1 }));
            for (const { x: sx, y: sy } of seam) {
                for (let ny = sy - 1; ny <= sy + 1; ny++) {
                    for (let nx = sx - 1; nx <= sx + 1; nx++) if (kindAt(nx, ny) === 'tree') terrainMap[ny][nx] = groundBeside(terrainMap, nx, ny);
                }
            }
            const full = RESOURCE_DEFAULTS[type].amountPerTile;
            const amounts = seamAmounts(seam, total, full);
            const field = seam.map((tile, i) => {
                const ground = kindAt(tile.x, tile.y);
                if (!OPEN_KINDS.has(ground)) terrainMap[tile.y][tile.x] = groundBeside(terrainMap, tile.x, tile.y);
                return createResourceTile(tile.x, tile.y, type, tiles[Math.floor(this.rng() * tiles.length)], amounts[i] / full);
            });
            this.resourceFields.push(field);
            this.placedClusters.push({ x: wantX, y: wantY, type, size: field.length, regrows });
        };

        // 1. One identical 25-tile regrowing crystal field near each player's start (towards center)
        for (const pos of playerPositions) {
            const dx = pos.facing ? -pos.facing.x : centerX - pos.x;
            const dy = pos.facing ? -pos.facing.y : centerY - pos.y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            const vx = (dx / dist) * targetStep;
            const vy = (dy / dist) * targetStep;
            const baseFx = pos.x + Math.sign(vx) * Math.round(Math.abs(vx));
            const baseFy = pos.y + Math.sign(vy) * Math.round(Math.abs(vy));
            let fx = Math.max(4, Math.min(this.width - 5, baseFx));
            let fy = Math.max(4, Math.min(this.height - 5, baseFy));
            let bestErr = Infinity;
            let bestCenterDist = Infinity;
            for (let oy = -1; oy <= 1; oy++) {
                for (let ox = -1; ox <= 1; ox++) {
                    const cx = Math.max(4, Math.min(this.width - 5, baseFx + ox));
                    const cy = Math.max(4, Math.min(this.height - 5, baseFy + oy));
                    const d = Math.hypot(cx - pos.x, cy - pos.y);
                    const err = Math.abs(d - targetStep);
                    const centerDist = Math.hypot(cx - centerX, cy - centerY);
                    if (err < bestErr - 1e-6 || (Math.abs(err - bestErr) <= 1e-6 && centerDist < bestCenterDist)) {
                        bestErr = err;
                        bestCenterDist = centerDist;
                        fx = cx;
                        fy = cy;
                    }
                }
            }
            // Not as far as others, so that the pits beside a base keep their places
            placeField(fx, fy, 'green', startingOffsets, minDim >= 96 ? 6 : 5);
        }

        // 2. Contested rich crystal field at map center (does not regrow, equidistant)
        if (this.options.expansionResources && this.options.centerField) {
            placeField(centerX, centerY, 'blue', centerOffsets, 3);
        }

        // 3. Expansion fields spread over the map (LM01)
        for (const { x, y, type, radius } of this.options.expansionFields) {
            const offsets = [];
            for (let oy = -radius; oy <= radius; oy++) {
                const wide = radius - Math.abs(oy);
                for (let ox = -wide; ox <= wide; ox++) offsets.push([ox, oy]);
            }
            placeField(x, y, type, offsets, type === 'blue' ? radius + 1 : radius * 2 + 2);
        }

        openWaysThroughWoods(terrainMap, this.resourceFields, playerPositions);

        return this.resourceFields;
    }

    /**
     * Generate strategic positions for main resource clusters
     */
    generateClusterPositions(terrainMap) {
        const positions = [];
        const attempts = this.options.clusterCount * 3; // Allow multiple attempts
        
        for (let attempt = 0; attempt < attempts && positions.length < this.options.clusterCount; attempt++) {
            const x = Math.floor(this.rng() * (this.width - 10)) + 5;
            const y = Math.floor(this.rng() * (this.height - 10)) + 5;
            
            // Check if position is valid
            if (!this.isValidResourcePosition(terrainMap, x, y)) {
                continue;
            }
            
            // Check minimum distance from existing clusters
            if (this.isTooCloseToExistingCluster(x, y)) {
                continue;
            }
            
            // Check distance from player positions (not too close, not too far)
            if (!this.isGoodDistanceFromPlayers(x, y)) {
                continue;
            }
            
            // Determine resource type based on frequency
            const resourceType = this.selectResourceType();
            const baseSize = this.resourceTypes[resourceType].clusterSize;
            const clusterSize = Math.floor(
                baseSize.min + this.rng() * (baseSize.max - baseSize.min)
            );
            
            positions.push({
                x,
                y,
                type: resourceType,
                size: clusterSize
            });
        }
        
        return positions;
    }

    /**
     * Create a natural-looking resource cluster
     */
    createResourceCluster(terrainMap, centerX, centerY, resourceType, targetSize) {
        const cluster = [];
        const visited = new Set();
        const resourceTiles = this.resourceTypes[resourceType].tiles;
        
        // Start with center tile
        const queue = [{x: centerX, y: centerY, distance: 0}];
        visited.add(`${centerX},${centerY}`);
        
        while (queue.length > 0 && cluster.length < targetSize) {
            const {x, y, distance} = queue.shift();
            
            // Check if tile is valid for resource placement
            if (!this.isValidResourcePosition(terrainMap, x, y)) {
                continue;
            }
            
            // Calculate density based on distance from center
            const maxDistance = Math.sqrt(targetSize / Math.PI) * 1.5;
            const density = Math.max(0.3, 1.0 - (distance / maxDistance));
            
            // Add organic variation
            const variation = this.rng() * this.options.naturalVariation;
            const finalDensity = Math.min(1.0, density + variation);
            
            // Place resource tile with calculated density, depletion and regrowth data
            const tileId = resourceTiles[Math.floor(this.rng() * resourceTiles.length)];
            cluster.push(createResourceTile(x, y, resourceType, tileId, finalDensity));
            
            // Add neighboring tiles to queue for organic growth
            if (cluster.length < targetSize) {
                this.addNeighborsToQueue(queue, visited, x, y, distance + 1, maxDistance);
            }
        }
        
        return cluster;
    }

    /**
     * Add neighboring positions to the growth queue
     */
    addNeighborsToQueue(queue, visited, x, y, distance, maxDistance) {
        if (distance >= maxDistance) return;
        
        const neighbors = [
            {x: x - 1, y: y}, {x: x + 1, y: y},
            {x: x, y: y - 1}, {x: x, y: y + 1},
            // Diagonal neighbors for more organic shapes
            {x: x - 1, y: y - 1}, {x: x + 1, y: y + 1},
            {x: x - 1, y: y + 1}, {x: x + 1, y: y - 1}
        ];
        
        // Randomize neighbor order for organic growth
        for (let i = neighbors.length - 1; i > 0; i--) {
            const j = Math.floor(this.rng() * (i + 1));
            [neighbors[i], neighbors[j]] = [neighbors[j], neighbors[i]];
        }
        
        for (const neighbor of neighbors) {
            const key = `${neighbor.x},${neighbor.y}`;
            if (!visited.has(key) && this.isInBounds(neighbor.x, neighbor.y)) {
                visited.add(key);
                
                // Probabilistic growth for organic shapes
                const growthProbability = Math.max(0.3, 1.0 - (distance / maxDistance));
                if (this.rng() < growthProbability) {
                    queue.push({
                        x: neighbor.x,
                        y: neighbor.y,
                        distance
                    });
                }
            }
        }
    }

    /**
     * Place expansion resources near map edges
     */
    placeExpansionResources(terrainMap) {
        const expansionZones = [
            {x: 5, y: 5, width: 8, height: 8}, // Northwest
            {x: this.width - 13, y: 5, width: 8, height: 8}, // Northeast
            {x: 5, y: this.height - 13, width: 8, height: 8}, // Southwest
            {x: this.width - 13, y: this.height - 13, width: 8, height: 8} // Southeast
        ];
        
        for (const zone of expansionZones) {
            // Skip if zone conflicts with existing clusters
            if (this.hasNearbyCluster(zone.x + zone.width/2, zone.y + zone.height/2, 10)) {
                continue;
            }
            
            // Place smaller resource patches in expansion zones
            const expansionCount = 1 + Math.floor(this.rng() * 2); // 1-2 patches per zone
            
            for (let i = 0; i < expansionCount; i++) {
                const x = zone.x + Math.floor(this.rng() * zone.width);
                const y = zone.y + Math.floor(this.rng() * zone.height);
                
                if (this.isValidResourcePosition(terrainMap, x, y)) {
                    const resourceType = this.selectResourceType();
                    const cluster = this.createResourceCluster(
                        terrainMap, x, y, resourceType, 4 + Math.floor(this.rng() * 4)
                    );
                    
                    if (cluster && cluster.length > 0) {
                        this.resourceFields.push(cluster);
                    }
                }
            }
        }
    }

    /**
     * Balance resources for multiplayer fairness
     */
    balanceResourcesForPlayers(terrainMap, playerPositions) {
        // Calculate resource value for each player's vicinity
        const playerResources = playerPositions.map(pos => ({
            x: pos.x,
            y: pos.y,
            nearbyValue: this.calculateNearbyResourceValue(pos.x, pos.y),
            needsBalance: false
        }));
        
        // Find resource imbalances
        const avgValue = playerResources.reduce((sum, pr) => sum + pr.nearbyValue, 0) / playerResources.length;
        const tolerance = avgValue * 0.2; // 20% tolerance
        
        for (const playerResource of playerResources) {
            if (playerResource.nearbyValue < avgValue - tolerance) {
                playerResource.needsBalance = true;
            }
        }
        
        // Add balancing resources for disadvantaged players
        for (const playerResource of playerResources) {
            if (playerResource.needsBalance) {
                this.addBalancingResources(
                    terrainMap,
                    playerResource.x,
                    playerResource.y,
                    avgValue - playerResource.nearbyValue
                );
            }
        }
    }

    /**
     * Add balancing resources for a specific player
     */
    addBalancingResources(terrainMap, playerX, playerY, valueDeficit) {
        const searchRadius = this.options.balanceRadius;
        const minDistance = Math.min(this.width, this.height) >= 96 ? START_CRYSTAL_CLEAR_RADIUS + 2 : 6;
        const attempts = 20;
        
        for (let attempt = 0; attempt < attempts && valueDeficit > 0; attempt++) {
            // Find position within balance radius, outside start clearance ring
            const angle = this.rng() * 2 * Math.PI;
            const distance = minDistance + this.rng() * Math.max(1, searchRadius - minDistance);
            const x = Math.round(playerX + Math.cos(angle) * distance);
            const y = Math.round(playerY + Math.sin(angle) * distance);
            
            if (this.isValidResourcePosition(terrainMap, x, y) && 
                !this.hasNearbyCluster(x, y, 3)) {
                
                const resourceType = this.selectResourceType();
                const clusterSize = Math.min(8, Math.ceil(valueDeficit / this.resourceTypes[resourceType].value));
                
                const cluster = this.createResourceCluster(
                    terrainMap, x, y, resourceType, clusterSize
                );
                
                if (cluster && cluster.length > 0) {
                    this.resourceFields.push(cluster);
                    valueDeficit -= cluster.reduce((sum, tile) => sum + tile.value, 0);
                }
            }
        }
    }

    /**
     * Add small scattered resource patches for exploration
     */
    addScatteredResources(terrainMap) {
        const scatterCount = Math.floor(this.width * this.height * 0.001); // Small patches
        
        for (let i = 0; i < scatterCount; i++) {
            const x = Math.floor(this.rng() * this.width);
            const y = Math.floor(this.rng() * this.height);
            
            if (this.isValidResourcePosition(terrainMap, x, y) && 
                !this.hasNearbyCluster(x, y, 4)) {
                
                const resourceType = this.selectResourceType();
                const cluster = this.createResourceCluster(
                    terrainMap, x, y, resourceType, 2 + Math.floor(this.rng() * 3)
                );
                
                if (cluster && cluster.length > 0) {
                    this.resourceFields.push(cluster);
                }
            }
        }
    }

    /**
     * Check if position is valid for resource placement
     */
    isValidResourcePosition(terrainMap, x, y) {
        if (!this.isInBounds(x, y)) return false;
        
        const tile = terrainMap[y][x];
        
        // Resources can't be placed on water, trees, rocks, or shores
        if (tile.startsWith('water-') || tile.startsWith('shore-') || 
            tile.startsWith('tree-') || tile.startsWith('rock-')) {
            return false;
        }
        
        // Resources prefer sand and dirt terrain
        return tile.startsWith('sand-') || tile.startsWith('dirt-');
    }

    /**
     * Check if position is too close to existing clusters
     */
    isTooCloseToExistingCluster(x, y) {
        for (const cluster of this.placedClusters) {
            const distance = Math.sqrt(
                Math.pow(x - cluster.x, 2) + Math.pow(y - cluster.y, 2)
            );
            if (distance < this.options.minimumDistance) {
                return true;
            }
        }
        return false;
    }

    /**
     * Check if position has good distance from players
     */
    isGoodDistanceFromPlayers(x, y) {
        if (this.options.playerPositions.length === 0) return true;
        
        const minDistanceFromPlayer = Math.min(this.width, this.height) >= 96 ? START_CRYSTAL_CLEAR_RADIUS + 2 : 6; // Leave room for base
        const maxDistanceFromPlayer = Math.min(this.width, this.height) * 0.4; // Not too far
        
        for (const player of this.options.playerPositions) {
            const distance = Math.sqrt(
                Math.pow(x - player.x, 2) + Math.pow(y - player.y, 2)
            );
            
            if (distance < minDistanceFromPlayer || distance > maxDistanceFromPlayer) {
                return false;
            }
        }
        
        return true;
    }

    /**
     * Select resource type based on frequency settings
     */
    selectResourceType() {
        const random = this.rng();
        let cumulativeFreq = 0;
        
        for (const [type, config] of Object.entries(this.resourceTypes)) {
            cumulativeFreq += config.frequency;
            if (random <= cumulativeFreq) {
                return type;
            }
        }
        
        // Fallback to first type
        return Object.keys(this.resourceTypes)[0];
    }

    /**
     * Check if there's a nearby cluster within radius
     */
    hasNearbyCluster(x, y, radius) {
        for (const cluster of this.placedClusters) {
            const distance = Math.sqrt(
                Math.pow(x - cluster.x, 2) + Math.pow(y - cluster.y, 2)
            );
            if (distance < radius) {
                return true;
            }
        }
        return false;
    }

    /**
     * Calculate total resource value near a position
     */
    calculateNearbyResourceValue(x, y) {
        let totalValue = 0;
        const checkRadius = this.options.balanceRadius;
        
        for (const field of this.resourceFields) {
            for (const tile of field) {
                const distance = Math.sqrt(
                    Math.pow(x - tile.x, 2) + Math.pow(y - tile.y, 2)
                );
                
                if (distance <= checkRadius) {
                    // Value decreases with distance
                    const distanceMultiplier = Math.max(0.1, 1.0 - (distance / checkRadius));
                    totalValue += tile.value * distanceMultiplier;
                }
            }
        }
        
        return totalValue;
    }

    /**
     * Check if coordinates are within map bounds
     */
    isInBounds(x, y) {
        return x >= 0 && x < this.width && y >= 0 && y < this.height;
    }

    /**
     * Create seeded random number generator
     */
    createSeededRNG(seed) {
        let currentSeed = seed;
        return function() {
            currentSeed = (currentSeed * 9301 + 49297) % 233280;
            return currentSeed / 233280;
        };
    }

    /**
     * Analyze resource distribution for balance checking
     */
    analyzeDistribution() {
        const analysis = {
            totalFields: this.resourceFields.length,
            totalTiles: this.resourceFields.reduce((sum, field) => sum + field.length, 0),
            totalValue: 0,
            resourceTypes: {},
            playerBalance: []
        };
        
        // Calculate totals by type
        for (const field of this.resourceFields) {
            for (const tile of field) {
                analysis.totalValue += tile.value;
                
                if (!analysis.resourceTypes[tile.type]) {
                    analysis.resourceTypes[tile.type] = {
                        tiles: 0,
                        value: 0,
                        fields: 0
                    };
                }
                
                analysis.resourceTypes[tile.type].tiles++;
                analysis.resourceTypes[tile.type].value += tile.value;
            }
        }
        
        // Count fields by type
        for (const field of this.resourceFields) {
            if (field.length > 0) {
                const type = field[0].type;
                if (analysis.resourceTypes[type]) {
                    analysis.resourceTypes[type].fields++;
                }
            }
        }
        
        // Player balance analysis
        for (const player of this.options.playerPositions) {
            analysis.playerBalance.push({
                x: player.x,
                y: player.y,
                nearbyValue: this.calculateNearbyResourceValue(player.x, player.y)
            });
        }
        
        return analysis;
    }

    /**
     * Get placement statistics
     */
    getStats() {
        return {
            seed: this.seed,
            fieldsPlaced: this.resourceFields.length,
            clustersPlaced: this.placedClusters.length,
            totalResourceTiles: this.resourceFields.reduce((sum, field) => sum + field.length, 0),
            distribution: this.analyzeDistribution()
        };
    }
}

export default ResourcePlacer;
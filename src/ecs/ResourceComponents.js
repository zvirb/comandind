import { Component } from "./Component.js";
import { DEFAULT_DROPOFF_RADIUS, DEFAULT_DROPOFF_TYPES, dropoffRank } from "./economy/haulage.js";
import { createCargoProgressState } from "./economy/cargoSteps.js";
import { noTrouble, shiftTrouble } from "./economy/stuckHaulers.js";
import {
    createResourcePool,
    addResource as addPoolResource,
    canAfford as canPoolAfford,
    spendResources as spendPoolResources,
    tradeResources as tradePoolResources,
    requiresMineForResource,
    createFarmState,
    upgradeFarmState,
    calculateFarmFoodYield,
    DEFAULT_TRADE_RATIO
} from "../game/resources.js";

/**
 * Resource Node Component - harvestable resource fields
 */
export class ResourceNodeComponent extends Component {
    constructor(resourceType = "crystal", amount = 1000, harvestRate = 25, options = {}) {
        super();
        this.resourceType = resourceType;
        this.requiresMine = requiresMineForResource(resourceType);
        this.mineEstablished = !this.requiresMine;
        this.variant = options.variant || (resourceType === "crystal" ? "green" : null);
        this.rich = Boolean(options.rich || this.variant === "blue");
        this.regrows = options.regrows !== undefined
            ? Boolean(options.regrows)
            : (resourceType === "crystal" && !this.rich);
        this.maxAmount = amount;
        this.currentAmount = amount;
        this.harvestRate = harvestRate; // Amount per harvest action
        this.harvestTime = 3000; // 3 seconds per harvest
        this.depleted = amount <= 0;
        this.regenerationRate = options.regenerationRate !== undefined
            ? options.regenerationRate
            : (this.regrows ? 2 : 0);
        this.lastRegenTime = 0;
        this.stageCount = options.stageCount || 12;
        this.stage = this.computeStage();
        
        // Spatial optimization
        this.harvestRadius = 32; // Radius for harvester positioning
        this.occupied = false;
        this.reservedBy = null; // Entity ID that reserved this node
    }

    /**
     * Discrete depletion/density stage in [0, stageCount] (0 when depleted).
     */
    computeStage() {
        if (!Number.isFinite(this.currentAmount) || !Number.isFinite(this.maxAmount) || this.maxAmount <= 0 || this.currentAmount <= 0) {
            return 0;
        }
        return Math.min(this.stageCount, Math.max(1, Math.ceil((this.currentAmount / this.maxAmount) * this.stageCount)));
    }

    /** How large this crystal gets, from 0 to 1, next to a full one of its kind. The tiles of a seam differ (M93). */
    get size() {
        return Math.min(1, this.maxAmount / (this.rich ? 300 : 100));
    }

    /**
     * Adjust amount deterministically, updating depleted flag and visual stage.
     */
    addAmount(delta) {
        if (!Number.isFinite(delta) || delta === 0) return this.currentAmount;
        this.currentAmount = Math.max(0, Math.min(this.maxAmount, this.currentAmount + delta));
        if (this.currentAmount <= 0) {
            this.currentAmount = 0;
            this.depleted = true;
            this.occupied = false;
            this.reservedBy = null;
        } else {
            this.depleted = false;
        }
        this.stage = this.computeStage();
        return this.currentAmount;
    }
    
    /**
     * Mark whether an operational Mine is built within range of this deposit
     */
    setMineEstablished(established) {
        this.mineEstablished = Boolean(established);
    }

    /**
     * Harvest resources from this node
     */
    harvest(amount = null) {
        if (!this.canHarvest()) {
            return 0;
        }
        
        const harvestAmount = amount || this.harvestRate;
        const actualHarvest = Math.min(harvestAmount, this.currentAmount);
        
        this.currentAmount -= actualHarvest;
        
        if (this.currentAmount <= 0) {
            this.currentAmount = 0;
            this.depleted = true;
            this.occupied = false;
            this.reservedBy = null;
        }
        this.stage = this.computeStage();
        
        return actualHarvest;
    }
    
    /**
     * Check if node can be harvested
     */
    canHarvest() {
        return !this.depleted && this.currentAmount > 0 && (!this.requiresMine || this.mineEstablished);
    }
    
    /**
     * Reserve this node for a harvester
     */
    reserve(entityId) {
        if (!this.occupied && this.canHarvest()) {
            this.occupied = true;
            this.reservedBy = entityId;
            return true;
        }
        return false;
    }
    
    /**
     * Release reservation
     */
    release(entityId) {
        if (this.reservedBy === entityId) {
            this.occupied = false;
            this.reservedBy = null;
            return true;
        }
        return false;
    }
    
    /**
     * Get resource percentage remaining
     */
    getResourcePercentage() {
        return this.currentAmount / this.maxAmount;
    }
    
    /**
     * Update regeneration (if applicable)
     */
    updateRegeneration(deltaTime, now = this.simNow()) {
        if (this.regenerationRate > 0 && !this.depleted) {
            if (now - this.lastRegenTime >= 5000) { // Regenerate every 5 seconds
                this.currentAmount = Math.min(
                    this.maxAmount, 
                    this.currentAmount + this.regenerationRate
                );
                this.lastRegenTime = now;
                
                if (this.currentAmount > 0) {
                    this.depleted = false;
                }
                this.stage = this.computeStage();
            }
        }
    }
}

/**
 * Harvester Component - Resource gathering units
 */
export class HarvesterComponent extends Component {
    constructor(capacity = 700, harvestSpeed = 3000, options = {}) {
        super();
        this.maxCapacity = capacity; // cargo units per full load
        this.currentLoad = 0;
        this.carriedResourceType = null;
        this.lastDeliveredType = null;
        this.harvestSpeed = harvestSpeed; // ms per harvest action
        this.lastHarvestTime = -harvestSpeed; // ready to harvest on arrival

        // Data-driven resource and drop-off filtering (EC02, reused by HM03 & HM04)
        this.resourceTypes = Array.isArray(options.resourceTypes)
            ? [...options.resourceTypes]
            : (options.resourceType ? [options.resourceType] : ["crystal"]);
        this.dropoffTypes = Array.isArray(options.dropoffTypes)
            ? [...options.dropoffTypes]
            : [...DEFAULT_DROPOFF_TYPES];
        this.creditsPerUnit = options.creditsPerUnit ?? 1;
        this.dropoffRadius = options.dropoffRadius ?? DEFAULT_DROPOFF_RADIUS;

        // AI State
        this.state = "idle"; // idle, seeking, moving_to_resource, harvesting, returning, waiting_for_refinery, queued_for_dock, unloading
        this.targetResourceNode = null;
        this.homeRefineryId = null;
        this.refineryChosen = false; // whether homeRefineryId was picked for this load
        this.lastField = null; // where it gathered last
        this.harvestStartTime = 0;

        // Performance optimization
        this.searchRadius = options.searchRadius ?? 2000;
        this.searchCooldown = options.searchCooldown ?? 1000;
        this.lastSearchTime = -this.searchCooldown; // ready to search immediately

        this.driveOrder = null; // where it was last sent, so it asks for a route only once
        this.leavingDock = null; // lateral dock exit waypoint so departing trucks avoid the waiting line (U45)
        Object.assign(this, noTrouble());
        this.moveToResourceTime = 0;
        this.isAtResource = false;
        this.unloadStartTime = 0;
        this.unloadTime = options.unloadTime ?? 3000; // ms to unload
        this.unloadProgress = 0;
        this.unloadPhase = null;
        this.dockQueueSlot = -1;
        this.cargoState = createCargoProgressState();
    }

    /** The map grew: the last drive order points at the same ground. */
    shiftPosition(shift) {
        this.driveOrder = shift.point(this.driveOrder);
        this.lastField = shift.point(this.lastField);
        if (this.leavingDock) {
            const p = shift.point({ x: this.leavingDock.x, y: this.leavingDock.y });
            const d = shift.point({ x: this.leavingDock.dockX, y: this.leavingDock.dockY });
            this.leavingDock = { ...this.leavingDock, x: p.x, y: p.y, dockX: d.x, dockY: d.y };
        }
        shiftTrouble(this, shift);
    }

    /** True iff this harvester is allowed to gather `resourceType`. */
    acceptsResource(resourceType) {
        return this.resourceTypes.includes(resourceType);
    }

    /** True iff this harvester can unload at `buildingOrType`. */
    acceptsDropoff(buildingOrType) {
        return dropoffRank(buildingOrType, this.dropoffTypes) >= 0;
    }
    
    /**
     * Start harvesting from a resource node
     */
    startHarvesting(resourceNode) {
        if (this.isFull() || !resourceNode || !resourceNode.canHarvest()) {
            return false;
        }
        
        this.state = "harvesting";
        this.targetResourceNode = resourceNode;
        this.harvestStartTime = this.simNow();
        this.isAtResource = true;
        
        // Reserve the resource node
        if (resourceNode.reserve) {
            resourceNode.reserve(this.entity?.id);
        }
        
        return true;
    }
    
    /**
     * Complete harvesting action
     */
    completeHarvest() {
        if (!this.targetResourceNode || this.state !== "harvesting") {
            return 0;
        }
        
        const availableCapacity = this.maxCapacity - this.currentLoad;
        const harvestAmount = Math.min(
            availableCapacity,
            this.targetResourceNode.harvestRate || 25
        );
        
        const actualHarvest = this.targetResourceNode.harvest(harvestAmount);
        if (actualHarvest > 0 && this.targetResourceNode.resourceType) {
            this.carriedResourceType = this.targetResourceNode.resourceType;
        }
        this.currentLoad += actualHarvest;
        this.lastHarvestTime = this.simNow();
        
        // Check if node is depleted or we're full
        if (this.targetResourceNode.depleted || this.isFull()) {
            this.finishHarvesting();
        } else {
            // Continue harvesting - reset timer
            this.harvestStartTime = this.simNow();
        }
        
        return actualHarvest;
    }
    
    /**
     * Finish harvesting and change state
     */
    finishHarvesting() {
        if (this.targetResourceNode && this.targetResourceNode.release) {
            this.targetResourceNode.release(this.entity?.id);
        }
        
        this.targetResourceNode = null;
        this.isAtResource = false;
        
        if (this.isFull()) {
            this.state = "returning";
        } else {
            this.state = "seeking";
        }
    }
    
    /**
     * Start unloading at refinery
     */
    startUnloading() {
        if (this.isEmpty()) {
            return false;
        }
        
        this.state = "unloading";
        this.unloadStartTime = this.simNow();
        return true;
    }
    
    /**
     * Complete unloading and return credits
     */
    completeUnloading() {
        const credits = this.currentLoad;
        this.lastDeliveredType = this.carriedResourceType;
        this.currentLoad = 0;
        this.carriedResourceType = null;
        this.state = "seeking";
        return credits;
    }

    /**
     * Complete unloading and return both the resource type and amount delivered
     */
    completeUnloadingWithType() {
        const amount = this.currentLoad;
        const resourceType = this.carriedResourceType;
        this.lastDeliveredType = resourceType;
        this.currentLoad = 0;
        this.carriedResourceType = null;
        this.state = "seeking";
        return { resourceType, amount };
    }
    
    /**
     * Check if harvester is full
     */
    isFull() {
        return this.currentLoad >= this.maxCapacity;
    }
    
    /**
     * Check if harvester is empty
     */
    isEmpty() {
        return this.currentLoad <= 0;
    }
    
    /**
     * Check if ready to harvest (cooldown)
     */
    canHarvest(now = this.simNow()) {
        return (now - this.lastHarvestTime) >= this.harvestSpeed;
    }
    
    /**
     * Check if ready to search for resources
     */
    canSearch(now = this.simNow()) {
        return (now - this.lastSearchTime) >= this.searchCooldown;
    }
    
    /**
     * Update search timer
     */
    updateSearchTime(now = this.simNow()) {
        this.lastSearchTime = now;
    }
    
    /**
     * Get load percentage
     */
    getLoadPercentage() {
        return this.currentLoad / this.maxCapacity;
    }
    
    /**
     * Reset to idle state
     */
    reset() {
        this.state = "idle";
        this.targetResourceNode = null;
        this.isAtResource = false;
        this.harvestStartTime = 0;
        this.unloadStartTime = 0;
    }
}

/**
 * Economy Component - Manages player resources and income
 */
export class EconomyComponent extends Component {
    constructor(startingCredits = 2000, startingResources = {}) {
        super();
        this.credits = startingCredits;
        this.resources = createResourcePool(startingResources);
        this.creditsPerSecond = 0;
        this.totalEarned = startingCredits;
        this.totalSpent = 0;
        
        // Income tracking
        this.lastIncomeUpdate = 0;
        this.incomeHistory = [];
        this.maxHistoryLength = 60; // Track 60 seconds of income
        
        // Resource storage
        this.refineries = new Set(); // Track refinery buildings
        this.harvesters = new Set(); // Track harvester units
        
        // Performance metrics
        this.harvestEfficiency = 1.0; // Multiplier for harvest rates
        this.lastEconomyUpdate = 0;
    }
    
    /**
     * Add credits to economy
     */
    addCredits(amount) {
        this.credits += amount;
        this.totalEarned += amount;
        
        // Update income tracking
        const now = this.simNow();
        this.incomeHistory.push({
            amount,
            timestamp: now
        });
        
        // Clean old history
        this.cleanIncomeHistory();
        
        return this.credits;
    }
    
    /**
     * Spend credits if available
     */
    spendCredits(amount) {
        if (this.credits >= amount) {
            this.credits -= amount;
            this.totalSpent += amount;
            return true;
        }
        return false;
    }
    
    /**
     * Get current income per second
     */
    getIncomePerSecond(now = this.simNow()) {
        const oneSecondAgo = now - 1000;
        
        let recentIncome = 0;
        for (const income of this.incomeHistory) {
            if (income.timestamp >= oneSecondAgo) {
                recentIncome += income.amount;
            }
        }
        
        return recentIncome;
    }
    
    /**
     * Clean old income history
     */
    cleanIncomeHistory(now = this.simNow()) {
        const maxAge = this.maxHistoryLength * 1000; // Convert to milliseconds
        
        this.incomeHistory = this.incomeHistory.filter(
            income => (now - income.timestamp) < maxAge
        );
    }
    
    /**
     * Register a refinery building
     */
    addRefinery(buildingId) {
        this.refineries.add(buildingId);
    }
    
    /**
     * Remove a refinery building
     */
    removeRefinery(buildingId) {
        this.refineries.delete(buildingId);
    }
    
    /**
     * Register a harvester unit
     */
    addHarvester(unitId) {
        this.harvesters.add(unitId);
    }
    
    /**
     * Remove a harvester unit
     */
    removeHarvester(unitId) {
        this.harvesters.delete(unitId);
    }
    
    /**
     * Add a specific resource to the economy pool
     */
    addResource(resourceType, amount) {
        return addPoolResource(this.resources, resourceType, amount);
    }

    /**
     * Check whether the economy pool can afford a multi-resource cost
     */
    canAfford(cost) {
        return canPoolAfford(this.resources, cost);
    }

    /**
     * Spend a multi-resource cost if available
     */
    spendResources(cost) {
        return spendPoolResources(this.resources, cost);
    }

    /**
     * Catan-style bank trade between resources
     */
    trade(giveType, receiveType, ratio = DEFAULT_TRADE_RATIO) {
        return tradePoolResources(this.resources, giveType, receiveType, ratio);
    }

    /**
     * Get a shallow copy of the current resource pool
     */
    getResources() {
        return { ...this.resources };
    }

    /**
     * Get economy statistics
     */
    getStats() {
        return {
            credits: this.credits,
            resources: this.getResources(),
            incomePerSecond: this.getIncomePerSecond(),
            totalEarned: this.totalEarned,
            totalSpent: this.totalSpent,
            refineryCount: this.refineries.size,
            harvesterCount: this.harvesters.size,
            harvestEfficiency: this.harvestEfficiency
        };
    }
}

/**
 * Mine Component - Tracks the solid strip-mine seam pocket an unpacked mine
 * occupies (EC13 / Q63). Replaces the legacy 3-tile radius linking rule.
 */
export class MineComponent extends Component {
    constructor(options = {}) {
        super();
        this.operational = options.operational !== false;
        this.powerRequired = 0;
        this.stripMineId = options.stripMineId ?? null;
        this.pocketId = options.pocketId ?? null;
        this.seamTileX = options.seamTileX ?? null;
        this.seamTileY = options.seamTileY ?? null;
    }

    /** Bind this mine to a specific solid strip-mine seam pocket tile. */
    bindToSeam({ stripMineId = null, pocketId = null, tx = null, ty = null } = {}) {
        this.stripMineId = stripMineId;
        this.pocketId = pocketId;
        this.seamTileX = tx;
        this.seamTileY = ty;
    }

    /** Release the currently occupied seam pocket tile. */
    unbindFromSeam() {
        this.stripMineId = null;
        this.pocketId = null;
        this.seamTileX = null;
        this.seamTileY = null;
    }

    /** True iff this mine is currently bound to a seam tile. */
    isBoundToSeam() {
        return this.seamTileX !== null && this.seamTileY !== null;
    }
}

/**
 * Farm Component - Manages surrounding grain fields, pasture/cattle upgrades and food yield.
 */
export class FarmComponent extends Component {
    constructor(tileX = 0, tileY = 0, footprintWidth = 3, footprintHeight = 3) {
        super();
        this.state = createFarmState(tileX, tileY, footprintWidth, footprintHeight);
        this.ripe = 0; // share of the harvest that has grown, up to 1
        this.sinceBirth = 0; // seconds
    }

    shiftPosition(shift) {
        this.state.tileX += shift.dx;
        this.state.tileY += shift.dy;
        this.state.fields = this.state.fields.map((field) => shift.tile(field));
    }

    get tier() {
        return this.state.tier;
    }

    get fieldType() {
        return this.state.fieldType;
    }

    get fields() {
        return this.state.fields;
    }

    /** Upgrade Tier 1 (grain) -> Tier 2 (pasture/livestock) -> Tier 3 (cattle ranch). */
    upgrade(pool) {
        return upgradeFarmState(this.state, pool);
    }

    /** Harvest food for one cycle adjusted for global smog/pollution. */
    harvestFood(pollution = 0) {
        return calculateFarmFoodYield(this.state.tier, pollution);
    }
}

/**
 * One animal, wild or on a farm. HerdSystem walks and breeds it; HealthComponent
 * says whether it lives. It belongs to no faction: its farm does.
 */
export class AnimalComponent extends Component {
    /**
     * @param {string} species - see SPECIES in livestock.js
     * @param {object} options
     * @param {string} options.herd - wild animals with the same herd stay together
     * @param {number|null} options.farmId - the farm that feeds it, or null in the wild
     * @param {{x: number, y: number}} options.home - in pixels, where a wild herd grazes
     * @param {number} options.age - in seconds
     * @param {number} options.seed - what it does by chance follows from this
     */
    constructor(species = "deer", { herd = "", farmId = null, home = { x: 0, y: 0 }, age = 0, seed = 0 } = {}) {
        super();
        Object.assign(this, { species, herd, farmId, age, seed });
        this.home = { x: home.x, y: home.y };
        this.path = []; // points still to walk to
        this.fleeing = false;
        this.wait = 0; // seconds until it walks on
        this.rolls = 0;
        this.sinceBirth = 0; // seconds, counted by the first animal of a wild herd
    }

    shiftPosition(shift) {
        this.home = shift.point(this.home);
        this.path = this.path.map((point) => shift.point(point));
    }
}

import { Entity } from "./Entity.js";
import { ComponentPoolRegistry, ObjectPool } from "./ObjectPool.js";
import { DEFAULT_RNG_SEED, createSeededRng, normalizeRngSeed } from "../core/seededRandom.js";
import { log } from "../utils/logger.js";

/**
 * World - ECS World manager that handles entities and systems
 * Coordinates all game logic through the entity-component-system pattern
 */
export class World {
    constructor({ seed = DEFAULT_RNG_SEED } = {}) {
        this.entities = new Set();
        this.entitiesById = new Map();
        this.systems = [];
        this._systemsVersion = 0;
        this.step = null; // being worked out: { deltaTime, next: index of the next system }
        this.isAhead = false; // the newest step was begun before it was due, and everything is still drawn one step back
        this.entitiesToRemove = new Set();
        this.systemsNeedSorting = false;
        this.destroyed = false;
        this.tick = 0;
        this.simTimeMs = 0;
        this.creationTime = 0;
        this._entityVersion = 0;
        this._seed = normalizeRngSeed(seed);
        this.rng = createSeededRng(this._seed);
        this.entityPool = new ObjectPool(() => new Entity(), {
            reset: (entity) => entity.reset(Entity.nextId++),
            maxSize: 1024
        });
        this.componentPools = new ComponentPoolRegistry();
        this.memoryLeakDetection = {
            enabled: true,
            lastCheck: 0,
            checkInterval: 10000, // 10 seconds
            entityLifetimeThreshold: 300000, // 5 minutes
            unusedEntityThreshold: 60000 // 1 minute
        };
    }

    get seed() {
        return this._seed;
    }

    set seed(value) {
        this._seed = normalizeRngSeed(value);
        this.rng = createSeededRng(this._seed);
    }

    nextRandom() {
        return this.rng.next();
    }
    
    /**
     * Create a new entity
     */
    createEntity() {
        const entity = this.entityPool.acquire();
        entity.world = this;
        entity.creationTime = this.simTimeMs;
        entity.lastAccessTime = this.simTimeMs;
        this.entities.add(entity);
        this.entitiesById.set(entity.id, entity);
        this._entityVersion++;
        
        // Notify all systems about the new entity
        for (const system of this.systems) {
            system.addEntity(entity);
        }
        
        return entity;
    }
    
    /**
     * Re-check which systems an entity belongs to after its components
     * changed. Systems only match entities when offered, and createEntity()
     * offers them before any component exists.
     */
    refreshEntity(entity) {
        this._entityVersion++;
        for (const system of this.systems) {
            const has = system.entities.has(entity);
            if (!entity.active) {
                if (has) system.removeEntity(entity);
                continue;
            }
            if (!has) {
                system.addEntity(entity);
            } else if (!system.matchesEntity(entity)) {
                system.removeEntity(entity);
            }
        }
        return entity;
    }
    
    /**
     * Remove an entity from the world
     */
    removeEntity(entity) {
        if (this.entities.has(entity)) {
            // Mark for removal (deferred to avoid issues during iteration)
            this.entitiesToRemove.add(entity);
            this._entityVersion++;
        }
    }
    
    /**
     * Actually remove entities marked for removal
     */
    cleanupEntities() {
        if (this.entitiesToRemove.size > 0) this._entityVersion++;
        for (const entity of this.entitiesToRemove) {
            if (this.entities.has(entity)) {
                try {
                    // Notify systems before cleanup
                    for (const system of this.systems) {
                        if (!system.destroyed) {
                            system.removeEntity(entity);
                        }
                    }
                    
                    // Remove from world
                    this.entities.delete(entity);
                    if (this.entitiesById.get(entity.id) === entity) {
                        this.entitiesById.delete(entity.id);
                    }
                    
                    // Cleanup entity and recycle into pool (E05)
                    entity.destroy();
                    if (typeof entity.reset === "function") {
                        this.entityPool.release(entity);
                    }
                } catch (error) {
                    log.error(`Error cleaning up entity ${entity.id}:`, error);
                    // Force remove even if cleanup failed
                    this.entities.delete(entity);
                    if (this.entitiesById.get(entity.id) === entity) {
                        this.entitiesById.delete(entity.id);
                    }
                }
            }
        }
        this.entitiesToRemove.clear();
    }
    
    /**
     * Add a system to the world
     */
    addSystem(system) {
        this.systems.push(system);
        this.systemsNeedSorting = true;
        this._systemsVersion++;
        
        // Add all existing entities to the new system
        for (const entity of this.entities) {
            system.addEntity(entity);
        }
        
        return system;
    }
    
    /**
     * Remove a system from the world
     */
    removeSystem(system) {
        const index = this.systems.indexOf(system);
        if (index !== -1) {
            this.systems.splice(index, 1);
            this._systemsVersion++;
        }
    }
    
    /**
     * Sort systems by priority
     */
    sortSystems() {
        if (this.systemsNeedSorting) {
            this.systems.sort((a, b) => a.priority - b.priority);
            this.systemsNeedSorting = false;
        }
    }
    
    /** Move everything along after the map grew on its north or west side (LM02). */
    shiftPosition(shift) {
        for (const entity of this.entities) {
            for (const component of entity.getAllComponents()) component.shiftPosition(shift);
        }
        for (const system of this.systems) system.shiftPosition(shift);
    }

    /**
     * Update all systems (fixed timestep)
     */
    update(deltaTime) {
        this.goOn(); // with a step that was begun
        this.beginStep(deltaTime);
        this.goOn();
    }

    /** Begin a step that `goOn` works out, a piece at a time (P12). */
    beginStep(deltaTime) {
        this.tick++;
        this.simTimeMs += Math.round(deltaTime * 1000);
        this.sortSystems();
        this.step = { deltaTime, next: 0 };
    }

    /** Whether `system` already took its part of the step that isn't due yet. Drawing asks this (P12). */
    hasTakenStep(system) {
        if (!this.isAhead) return false;
        if (!this.step) return true;
        const index = this.systems.indexOf(system);
        return index !== -1 && index < this.step.next;
    }

    /**
     * Go on with the step that was begun: one system after the other, in their usual order, until `forMs` is used
     * up. Returns whether the step is finished.
     */
    goOn(forMs = Infinity) {
        const step = this.step;
        if (!step) return true;
        const startedAt = forMs === Infinity ? 0 : performance.now();
        while (step.next < this.systems.length) {
            try {
                this.systems[step.next++].update(step.deltaTime);
            } catch (error) {
                this.step = null; // the rest of a broken step is left out
                throw error;
            }
            if (forMs !== Infinity && step.next < this.systems.length && performance.now() - startedAt >= forMs) return false;
        }
        this.step = null;

        // Remove entities marked for destruction (keep embarked transport passengers alive in world.entities)
        for (const entity of this.entities) {
            if (!entity.active && !entity.components?.get?.("UnitComponent")?.embarkedInId) {
                this.removeEntity(entity);
            }
        }
        
        // Clean up removed entities
        this.cleanupEntities();
        return true;
    }

    /** Alias for running one explicit fixed simulation step (E01). */
    stepFixedTick(dtSeconds) {
        this.update(dtSeconds);
    }
    
    /**
     * Render all systems (with interpolation)
     */
    render(interpolation) {
        if (!this.step) this.sortSystems();
        
        // Render all systems
        for (const system of this.systems) {
            if (system.render) {
                system.render(interpolation);
            }
        }
    }
    
    /**
     * Get entities with specific components
     */
    getEntitiesWith(...ComponentTypes) {
        const matchingEntities = [];
        
        for (const entity of this.entities) {
            if (entity.active && ComponentTypes.every(ComponentType => entity.hasComponent(ComponentType))) {
                matchingEntities.push(entity);
            }
        }
        
        return matchingEntities;
    }
    
    /**
     * Get first entity with specific components
     */
    getFirstEntityWith(...ComponentTypes) {
        for (const entity of this.entities) {
            if (entity.active && ComponentTypes.every(ComponentType => entity.hasComponent(ComponentType))) {
                return entity;
            }
        }
        return null;
    }
    
    /**
     * Get all entities by component type
     */
    getEntitiesByComponent(ComponentType) {
        const matchingEntities = [];
        
        for (const entity of this.entities) {
            if (entity.active && entity.hasComponent(ComponentType)) {
                matchingEntities.push(entity);
            }
        }
        
        return matchingEntities;
    }
    
    /**
     * Get entity by ID
     */
    getEntityById(id) {
        const hit = this.entitiesById.get(id);
        if (hit && hit.id === id && this.entities.has(hit)) {
            return hit;
        }
        for (const entity of this.entities) {
            if (entity.id === id) {
                this.entitiesById.set(id, entity);
                return entity;
            }
        }
        return null;
    }
    
    /**
     * Clear all entities and systems
     */
    clear() {
        if (this.destroyed) return;
        
        // Clean up all systems first
        for (const system of this.systems) {
            try {
                if (system.destroy) {
                    system.destroy();
                }
            } catch (error) {
                log.error(`Error destroying system ${system.constructor.name}:`, error);
            }
        }
        
        // Clean up all entities
        for (const entity of this.entities) {
            try {
                entity.destroy();
            } catch (error) {
                log.error(`Error destroying entity ${entity.id}:`, error);
            }
        }
        
        this.entities.clear();
        this.entitiesById.clear();
        this.entitiesToRemove.clear();
        this.systems = [];
        this._systemsVersion++;
        this.systemsNeedSorting = false;
    }
    
    /**
     * Cleanup method (alias for destroy() for compatibility)
     */
    cleanup() {
        this.destroy();
    }
    
    /**
     * Destroy world and cleanup all resources
     */
    destroy() {
        if (this.destroyed) return;

        // clear() first: it is a no-op once the world is marked destroyed
        this.clear();
        this.entityPool.clear();
        this.componentPools.clear();
        this.destroyed = true;
    }
    
    /**
     * Memory leak detection - identifies potential memory leaks
     */
    detectMemoryLeaks(now = this.simTimeMs) {
        if (!this.memoryLeakDetection.enabled) return null;
        
        if (now - this.memoryLeakDetection.lastCheck < this.memoryLeakDetection.checkInterval) {
            return null;
        }
        
        this.memoryLeakDetection.lastCheck = now;
        
        const leaks = {
            longLivedEntities: [],
            unusedEntities: [],
            orphanedComponents: [],
            systemLeaks: []
        };
        
        // Check for long-lived entities
        for (const entity of this.entities) {
            const age = now - entity.creationTime;
            const timeSinceLastAccess = now - entity.lastAccessTime;
            
            if (age > this.memoryLeakDetection.entityLifetimeThreshold) {
                leaks.longLivedEntities.push({
                    id: entity.id,
                    age,
                    timeSinceLastAccess,
                    componentCount: entity.components.size
                });
            }
            
            if (timeSinceLastAccess > this.memoryLeakDetection.unusedEntityThreshold) {
                leaks.unusedEntities.push({
                    id: entity.id,
                    timeSinceLastAccess,
                    componentCount: entity.components.size
                });
            }
        }
        
        // Check for system memory issues
        for (const system of this.systems) {
            if (system.entities.size > 1000) { // Arbitrary threshold
                leaks.systemLeaks.push({
                    name: system.constructor.name,
                    entityCount: system.entities.size
                });
            }
        }
        
        return leaks;
    }
    
    /**
     * Get world statistics
     */
    getStats() {
        return {
            entityCount: this.entities.size,
            systemCount: this.systems.length,
            pendingRemoval: this.entitiesToRemove.size
        };
    }

    /** Snapshot entity and component object-pool utilization stats (E05). */
    getPoolStats() {
        return {
            entityPool: this.entityPool.getStats(),
            componentPools: this.componentPools.getStats()
        };
    }
    
    /**
     * Debug: Print world state. Called by hand, so it prints at any log level.
     */
    /* eslint-disable no-console */
    debugPrint() {
        console.log("=== ECS World Debug ===");
        console.log(`Entities: ${this.entities.size}`);
        console.log(`Systems: ${this.systems.length}`);
        console.log(`Pending removal: ${this.entitiesToRemove.size}`);
        console.log(`World age: ${this.simTimeMs - this.creationTime}ms`);
        
        // Print system info
        console.log("Systems:");
        for (const system of this.systems) {
            const memInfo = system.getMemoryInfo ? system.getMemoryInfo() : { entityCount: system.entities.size };
            console.log(`  - ${system.constructor.name} (priority: ${system.priority}, entities: ${memInfo.entityCount}, destroyed: ${system.destroyed || false})`);
        }
        
        // Print entity component summary
        const componentCounts = new Map();
        const invalidEntities = [];
        for (const entity of this.entities) {
            if (!entity.isValid()) {
                invalidEntities.push(entity.id);
                continue;
            }
            
            for (const component of entity.getAllComponents()) {
                const name = component.constructor.name;
                componentCounts.set(name, (componentCounts.get(name) || 0) + 1);
            }
        }
        
        console.log("Component usage:");
        for (const [name, count] of componentCounts.entries()) {
            console.log(`  - ${name}: ${count}`);
        }
        
        if (invalidEntities.length > 0) {
            console.warn(`Invalid entities detected: ${invalidEntities.join(", ")}`);
        }
        
        // Print memory leak detection results
        const leaks = this.detectMemoryLeaks();
        if (leaks) {
            console.log("Memory leak detection:");
            if (leaks.longLivedEntities.length > 0) {
                console.warn(`  Long-lived entities: ${leaks.longLivedEntities.length}`);
            }
            if (leaks.unusedEntities.length > 0) {
                console.warn(`  Unused entities: ${leaks.unusedEntities.length}`);
            }
            if (leaks.systemLeaks.length > 0) {
                console.warn(`  System leaks: ${leaks.systemLeaks.length}`);
            }
        }
    }
    /* eslint-enable no-console */
    
    /**
     * Get comprehensive memory usage information
     */
    getMemoryUsage() {
        const entityMemory = [];
        for (const entity of this.entities) {
            entityMemory.push(entity.getMemoryInfo());
        }
        
        const systemMemory = [];
        for (const system of this.systems) {
            if (system.getMemoryInfo) {
                systemMemory.push(system.getMemoryInfo());
            }
        }
        
        return {
            worldStats: this.getStats(),
            entities: entityMemory,
            systems: systemMemory,
            memoryLeaks: this.detectMemoryLeaks()
        };
    }
}
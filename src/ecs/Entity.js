import { log } from "../utils/logger.js";

function componentNameOf(ComponentType) {
    if (typeof ComponentType === "string") return ComponentType;
    let name = ComponentType._cname;
    if (!name) {
        name = ComponentType.name;
        try {
            ComponentType._cname = name;
        } catch {
            // Frozen constructor; fall back to name without caching.
        }
    }
    return name;
}

/**
 * Entity - Unique identifier for game objects
 * Entities are lightweight containers that hold components
 */
export class Entity {
    static nextId = 1;
    static livingEntities = new WeakSet(); // Track living entities for validation
    
    constructor() {
        this.id = Entity.nextId++;
        this.world = null;
        this.components = new Map();
        this.active = true;
        this.destroyed = false;
        this.creationTime = 0;
        this.lastAccessTime = 0;
        
        // Track living entities
        Entity.livingEntities.add(this);
    }

    /** Current deterministic simulation clock in milliseconds (E01). */
    simNow() {
        return this.world ? this.world.simTimeMs : 0;
    }
    
    /**
     * Add a component to this entity
     */
    addComponent(component) {
        if (this.destroyed) {
            log.warn(`Attempting to add component to destroyed entity ${this.id}`);
            return this;
        }
        
        const componentName = componentNameOf(component.constructor);
        
        // Check for duplicate components
        if (this.components.has(componentName)) {
            log.warn(`Duplicate component ${componentName} detected on entity ${this.id}. Replacing existing component.`);
            const existingComponent = this.components.get(componentName);
            if (existingComponent && existingComponent.destroy) {
                existingComponent.destroy();
            }
        }
        
        this.components.set(componentName, component);
        
        // Use weak reference pattern
        Object.defineProperty(component, "entity", {
            value: this,
            writable: true, // Component.destroy() clears it
            enumerable: false,
            configurable: true
        });
        
        this.lastAccessTime = this.simNow();
        if (this.world) this.world._entityVersion = (this.world._entityVersion || 0) + 1;
        return this;
    }
    
    /**
     * Get a component by type
     */
    getComponent(ComponentType) {
        // Handle both class and string inputs
        return this.components.get(componentNameOf(ComponentType)) || null;
    }
    
    /**
     * Check if entity has a component
     */
    hasComponent(ComponentType) {
        // Handle both class and string inputs
        return this.components.has(componentNameOf(ComponentType));
    }
    
    /**
     * Remove a component
     */
    removeComponent(ComponentType) {
        if (this.destroyed) {
            log.warn(`Attempting to remove component from destroyed entity ${this.id}`);
            return this;
        }
        
        // Handle both class and string inputs
        const componentName = componentNameOf(ComponentType);
        const component = this.components.get(componentName);
        if (component) {
            // Properly cleanup component
            if (component.destroy) {
                component.destroy();
            }
            
            // Remove entity reference
            delete component.entity;
            
            this.components.delete(componentName);
            this.lastAccessTime = this.simNow();
            if (this.world) this.world._entityVersion = (this.world._entityVersion || 0) + 1;
        }
        return this;
    }
    
    /**
     * Get all components
     */
    getAllComponents() {
        this.lastAccessTime = this.simNow();
        return Array.from(this.components.values());
    }
    
    /**
     * Validate entity lifecycle - check if entity is in valid state
     */
    isValid() {
        return !this.destroyed && this.active && Entity.livingEntities.has(this);
    }
    
    /**
     * Get entity memory usage information
     */
    getMemoryInfo() {
        return {
            id: this.id,
            componentCount: this.components.size,
            active: this.active,
            destroyed: this.destroyed,
            creationTime: this.creationTime,
            lastAccessTime: this.lastAccessTime,
            age: this.simNow() - this.creationTime,
            timeSinceLastAccess: this.simNow() - this.lastAccessTime
        };
    }
    
    /**
     * Reset a destroyed entity for safe reuse from an ObjectPool (E05).
     */
    reset(newId = Entity.nextId++) {
        this.id = newId;
        this.world = null;
        this.components.clear();
        this.active = true;
        this.destroyed = false;
        this.creationTime = 0;
        this.lastAccessTime = 0;
        delete this.deployed;
        Entity.livingEntities.add(this);
        return this;
    }

    /**
     * Destroy entity and cleanup
     */
    destroy() {
        if (this.destroyed) {
            log.warn(`Entity ${this.id} already destroyed`);
            return;
        }
        
        this.active = false;
        this.destroyed = true;
        
        // Cleanup all components in reverse order of addition
        const componentArray = Array.from(this.components.values());
        for (let i = componentArray.length - 1; i >= 0; i--) {
            const component = componentArray[i];
            if (component.destroy) {
                try {
                    component.destroy();
                } catch (error) {
                    log.error(`Error destroying component ${component.constructor.name} on entity ${this.id}:`, error);
                }
            }
            // Remove entity reference
            delete component.entity;
        }
        this.components.clear();
        
        // Final cleanup
        this.lastAccessTime = this.simNow();
    }
}
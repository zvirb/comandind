/**
 * Bounded object pooling for high-churn ECS objects such as entities,
 * projectiles, and transient effects (E05).
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

export class ObjectPool {
    constructor(factory, { reset = null, maxSize = 1024, initialSize = 0 } = {}) {
        if (typeof factory !== "function") {
            throw new Error("ObjectPool requires a factory function");
        }
        this.factory = factory;
        this.resetFn = typeof reset === "function" ? reset : null;
        this.maxSize = Math.max(0, Math.trunc(maxSize));
        this.free = [];
        this.created = 0;
        this.reused = 0;
        this.released = 0;
        this.inUse = 0;

        for (let i = 0; i < Math.min(initialSize, this.maxSize); i++) {
            this.free.push(this.factory());
            this.created++;
        }
    }

    /** Acquire a fresh or recycled object from the pool. */
    acquire() {
        this.inUse++;
        if (this.free.length > 0) {
            const item = this.free.pop();
            if (this.resetFn) this.resetFn(item);
            this.reused++;
            return item;
        }
        this.created++;
        return this.factory();
    }

    /** Return an object to the pool, dropping excess beyond `maxSize`. */
    release(item) {
        if (item === null || item === undefined) return false;
        this.released++;
        if (this.inUse > 0) this.inUse--;
        if (this.free.length >= this.maxSize) {
            return false;
        }
        this.free.push(item);
        return true;
    }

    /** Empty the pool so all references can be garbage collected. */
    clear() {
        this.free.length = 0;
        this.inUse = 0;
    }

    /** Snapshot pool utilization and reuse metrics. */
    getStats() {
        const totalAcquires = this.created + this.reused;
        return {
            available: this.free.length,
            inUse: this.inUse,
            created: this.created,
            reused: this.reused,
            released: this.released,
            maxSize: this.maxSize,
            reuseRate: totalAcquires > 0 ? this.reused / totalAcquires : 0
        };
    }
}

/**
 * Registry of named object pools (e.g. "projectile", "effect").
 */
export class ComponentPoolRegistry {
    constructor() {
        this.pools = new Map();
    }

    register(key, factory, options = {}) {
        const pool = new ObjectPool(factory, options);
        this.pools.set(key, pool);
        return pool;
    }

    has(key) {
        return this.pools.has(key);
    }

    acquire(key) {
        const pool = this.pools.get(key);
        if (!pool) {
            throw new Error(`No object pool registered for key: ${String(key)}`);
        }
        return pool.acquire();
    }

    release(key, item) {
        const pool = this.pools.get(key);
        if (!pool) return false;
        return pool.release(item);
    }

    clear() {
        for (const pool of this.pools.values()) {
            pool.clear();
        }
    }

    getStats() {
        const stats = {};
        for (const [key, pool] of this.pools.entries()) {
            stats[key] = pool.getStats();
        }
        return stats;
    }
}

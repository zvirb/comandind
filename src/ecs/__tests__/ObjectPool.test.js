/**
 * Gate tests for E05: Entity lifecycle and object pooling.
 * - Spawning and destroying entities reuses pooled objects with fresh IDs and
 *   no stale component/world references.
 * - Bounded pool capacity prevents unbounded free-list growth.
 * - 10-minute headless AI vs AI simulation (9,000 fixed ticks @ 15 Hz) keeps
 *   entity counts, system membership, and pool memory completely flat.
 */

import { DEFAULT_SIM_TICK_HZ } from "../../core/GameLoop.js";
import {
    ComponentPoolRegistry,
    Entity,
    MovementComponent,
    ObjectPool,
    TransformComponent,
    VelocityComponent,
    World
} from "../index.js";
import { System } from "../System.js";

class ProjectileLifetimeSystem extends System {
    constructor(world) {
        super(world);
        this.priority = 10;
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent) && entity.hasComponent(VelocityComponent);
    }

    update() {
        for (const entity of this.entities) {
            const age = this.world.simTimeMs - entity.creationTime;
            if (age >= 400) {
                entity.active = false;
            }
        }
    }
}

describe("ObjectPool and ComponentPoolRegistry (E05)", () => {
    test("recycles released objects and caps free list at maxSize", () => {
        let next = 0;
        const pool = new ObjectPool(() => ({ id: ++next, value: 0 }), {
            reset: (item) => {
                item.value = 0;
            },
            maxSize: 2
        });

        const a = pool.acquire();
        const b = pool.acquire();
        const c = pool.acquire();
        a.value = 42;

        expect(pool.release(a)).toBe(true);
        expect(pool.release(b)).toBe(true);
        expect(pool.release(c)).toBe(false); // capped at maxSize

        const reused = pool.acquire();
        expect(reused).toBe(b); // LIFO pop returns most recently released item
        expect(reused.value).toBe(0);

        const stats = pool.getStats();
        expect(stats.created).toBe(3);
        expect(stats.reused).toBe(1);
        expect(stats.available).toBe(1);
        expect(stats.inUse).toBe(1);

        const reusedA = pool.acquire();
        expect(reusedA).toBe(a);
        expect(reusedA.value).toBe(0);

        pool.clear();
        expect(pool.getStats().available).toBe(0);
    });

    test("ComponentPoolRegistry manages named projectile and effect pools", () => {
        const registry = new ComponentPoolRegistry();
        registry.register("projectile", () => ({ x: 0, y: 0, dmg: 0 }), {
            reset: (p) => {
                p.x = 0;
                p.y = 0;
                p.dmg = 0;
            },
            maxSize: 16
        });

        const p = registry.acquire("projectile");
        p.x = 120;
        p.dmg = 25;
        registry.release("projectile", p);

        const p2 = registry.acquire("projectile");
        expect(p2).toBe(p);
        expect(p2).toEqual({ x: 0, y: 0, dmg: 0 });
        expect(() => registry.acquire("missing")).toThrow("No object pool registered");
    });
});

describe("World entity lifecycle and pooling (E05 gate)", () => {
    test("recycles destroyed entities cleanly with monotonic unique IDs", () => {
        Entity.nextId = 1;
        const world = new World();
        const e1 = world.createEntity();
        const id1 = e1.id;
        e1.addComponent(new TransformComponent(10, 20));
        e1.addComponent(new MovementComponent(5));
        world.refreshEntity(e1);

        world.removeEntity(e1);
        world.cleanupEntities();

        expect(world.entities.size).toBe(0);
        expect(world.getPoolStats().entityPool.available).toBe(1);

        const e2 = world.createEntity();
        expect(e2).toBe(e1); // recycled instance
        expect(e2.id).toBeGreaterThan(id1);
        expect(e2.components.size).toBe(0);
        expect(e2.active).toBe(true);
        expect(e2.destroyed).toBe(false);
        expect(world.getPoolStats().entityPool.created).toBe(1);
        expect(world.getPoolStats().entityPool.reused).toBe(1);

        world.destroy();
        expect(world.getPoolStats().entityPool.available).toBe(0);
    });

    test("a recycled entity keeps no mark of the one before it", () => {
        const world = new World();
        const raider = world.createEntity();
        raider.missionTag = "pursuit"; // a mission once counted the player's own new men as raiders still to beat
        raider.ledBy = "landing";
        world.removeEntity(raider);
        world.update(0);

        const recruit = world.createEntity();
        expect(recruit).toBe(raider);
        expect(Object.keys(recruit).sort()).toEqual(Object.keys(new Entity()).sort());
        world.destroy();
    });

    test("10-minute AI vs AI sim (9,000 ticks) keeps entity counts and pool flat", () => {
        Entity.nextId = 1;
        const world = new World();
        const projSystem = new ProjectileLifetimeSystem(world);
        world.addSystem(projSystem);
        world.componentPools.register("effect", () => ({ kind: "spark", x: 0, y: 0, ttl: 0 }), {
            reset: (fx) => {
                fx.kind = "spark";
                fx.x = 0;
                fx.y = 0;
                fx.ttl = 0;
            },
            maxSize: 64
        });

        // Persistent armies (20 AI units per side)
        for (let i = 0; i < 40; i++) {
            const unit = world.createEntity();
            unit.addComponent(new TransformComponent(i * 10, i < 20 ? 100 : 400));
            world.refreshEntity(unit);
        }

        const dt = 1 / DEFAULT_SIM_TICK_HZ;
        const totalTicks = 600 * DEFAULT_SIM_TICK_HZ; // 10 simulated minutes = 9,000 ticks
        const activeEffects = [];
        let totalSpawned = 0;
        let midActiveCount = 0;

        for (let tick = 0; tick < totalTicks; tick++) {
            // Spawn 2 projectiles + 1 pooled effect every tick (18,000 projectiles + 9,000 effects)
            for (let s = 0; s < 2; s++) {
                const proj = world.createEntity();
                proj.addComponent(new TransformComponent(s * 50, tick % 200));
                proj.addComponent(new VelocityComponent(s === 0 ? 4 : -4, 0));
                world.refreshEntity(proj);
                totalSpawned++;
            }

            const fx = world.componentPools.acquire("effect");
            fx.ttl = 5;
            activeEffects.push(fx);
            for (let i = activeEffects.length - 1; i >= 0; i--) {
                activeEffects[i].ttl--;
                if (activeEffects[i].ttl <= 0) {
                    const [done] = activeEffects.splice(i, 1);
                    world.componentPools.release("effect", done);
                }
            }

            world.update(dt);

            if (tick === Math.floor(totalTicks / 2)) {
                midActiveCount = world.entities.size;
            }
        }

        const stats = world.getPoolStats();
        expect(totalSpawned).toBe(18000);
        // Entity count stays flat from minute 5 to minute 10
        expect(world.entities.size).toBe(midActiveCount);
        expect(world.entities.size).toBeLessThan(60);
        expect(world.entitiesToRemove.size).toBe(0);
        expect(projSystem.entities.size).toBeLessThan(20);

        // Almost every entity and effect came from the pool instead of allocating anew
        expect(stats.entityPool.created).toBeLessThan(60);
        expect(stats.entityPool.reuseRate).toBeGreaterThan(0.99);
        expect(stats.componentPools.effect.created).toBeLessThan(10);
        expect(stats.componentPools.effect.reuseRate).toBeGreaterThan(0.99);

        world.destroy();
    });
});

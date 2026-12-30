/**
 * Versioned per-world entity subset caches so keep-clear zones, parking
 * searches, and blocker scans avoid iterating every entity in the world on
 * each vehicle tick.
 *
 * Leaf module: imports only Component base classes and uses string names for
 * `WreckComponent` and `MobileMineComponent` to prevent circular imports.
 */

import { BuildingComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "./Component.js";

const cacheByWorld = new WeakMap();
const worldByEntitiesSet = new WeakMap();

/**
 * Look up cached entity pools directly from a `world.entities` `Set` reference.
 */
export function getPoolsForEntitiesSet(entities) {
    const world = entities && typeof entities === "object" ? worldByEntitiesSet.get(entities) : null;
    return world ? getWorldEntityPools(world) : null;
}

/**
 * Return cached entity pools `{ zoneOwners, movers, blockerCandidates, resourceNodes, damageableTargets, linePosts }` for
 * `world`, preserving insertion order from `world.entities`.
 */
export function getWorldEntityPools(world) {
    if (!world?.entities) return null;
    worldByEntitiesSet.set(world.entities, world);
    const hasVersion = typeof world._entityVersion === "number";
    const size = typeof world.entities.size === "number" ? world.entities.size : -1;
    if (hasVersion) {
        const hit = cacheByWorld.get(world);
        if (hit && hit.version === world._entityVersion && hit.size === size) {
            return hit.pools;
        }
    }

    const zoneOwners = [];
    const movers = [];
    const blockerCandidates = [];
    const resourceNodes = [];
    const damageableTargets = [];
    const linePosts = [];
    for (const entity of world.entities) {
        if (!entity) continue;
        const hasBuilding = entity.hasComponent(BuildingComponent);
        const hasMine = entity.hasComponent("MobileMineComponent");
        const hasMove = entity.hasComponent(MovementComponent);
        const hasTransform = entity.hasComponent(TransformComponent);
        const hasWreck = entity.hasComponent("WreckComponent");
        const hasUnit = entity.hasComponent(UnitComponent);
        const hasResourceNode = entity.hasComponent("ResourceNodeComponent");
        if (hasBuilding || hasMine) zoneOwners.push(entity);
        if (hasMove && hasTransform) movers.push(entity);
        if (hasMove || hasWreck || hasMine || hasUnit) blockerCandidates.push(entity);
        if (hasResourceNode && hasTransform) resourceNodes.push(entity);
        if (entity.hasComponent(HealthComponent) && hasTransform && (hasUnit || hasBuilding || entity.hasComponent("AnimalComponent"))) {
            damageableTargets.push(entity);
        }
        if (entity.hasComponent("LinePostComponent")) linePosts.push(entity);
    }

    const pools = { zoneOwners, movers, blockerCandidates, resourceNodes, damageableTargets, linePosts };
    if (hasVersion) {
        cacheByWorld.set(world, { version: world._entityVersion, size, pools });
    }
    return pools;
}

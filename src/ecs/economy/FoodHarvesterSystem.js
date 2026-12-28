/**
 * Food harvester system (HM03 / EC03 / EC14).
 *
 * Unit id `food-harvester` (1x wheeled vehicle):
 * - Reaps ripe friendly farm wheat fields (`farm.ripe >= 1`), resetting `farm.ripe = 0`
 *   so fields regrow (HM03 / EC14).
 * - Collects friendly farm livestock and neutral wild herds while always leaving
 *   at least two breeding animals in every herd (preserving a same-species pair
 *   when present, including under concurrent multi-harvester targeting).
 * - Loads animals live (`entity.active = false`, never setting `HealthComponent.isDead`)
 *   so `HerdSystem.onEntityRemoved` does not double-deliver hunted meat and
 *   `FarmLookSystem` does not spawn a shot carcass.
 * - Never targets or gathers crystal nodes, mobile mines, or enemy farm livestock.
 * - Unloads food at the nearest friendly refinery (or headquarters fallback),
 *   sharing `HarvesterAISystem`'s `RefineryDockQueue`.
 * - Respects unit panic (`isUnitPanicking`) and player orders (`isUnderOrders`).
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random().
 */

import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { deliverAt } from "../../game/baseStocks.js";
import { SPECIES, foodOf, grownShare } from "../../game/livestock.js";
import {
    BuildingComponent,
    Component,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { AnimalComponent, FarmComponent } from "../ResourceComponents.js";
import { System } from "../System.js";
import { isUnitPanicking } from "../emotion/panic.js";
import { sideOf } from "../combat/targeting.js";
import { DEFAULT_UNLOAD_ANIMATION_MS } from "./RefineryDockQueue.js";
import { canReach, chooseReachableDropoff, findDock, waitBesideDock } from "./dockAccess.js";
import {
    DEFAULT_DROPOFF_RADIUS,
    DEFAULT_DROPOFF_TYPES,
    createDockQueue,
    distanceToEdge,
    driveTo,
    dropoffRank,
    isUnderOrders
} from "./haulage.js";

export const FOOD_HARVESTER_UNIT_ID = "food-harvester";
export const MIN_HERD_BREEDING_ANIMALS = 2;
export const DEFAULT_FOOD_HARVESTER_CAPACITY = 32;
export const DEFAULT_FOOD_HARVESTER_REAP_MS = 1000;
export const DEFAULT_FOOD_HARVESTER_COLLECT_MS = 800;
export const DEFAULT_FOOD_HARVESTER_UNLOAD_MS = 1500;
export const DEFAULT_FOOD_PICKUP_RADIUS = 72;
export const DEFAULT_UNREACHABLE_COOLDOWN_MS = 30000;
export const DEFAULT_STUCK_TIMEOUT_MS = 8000;
export const DEFAULT_STUCK_PROGRESS_PX = 8;
export { DEFAULT_DROPOFF_RADIUS };

/** Small distance preference so ripe home-farm wheat is reaped promptly over slightly closer herds. */
const WHEAT_PREFERENCE_TILES = 2;

const byId = (a, b) => a.id - b.id;

function isEntityAlive(entity) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const health = entity.getComponent(HealthComponent);
    return !health || (!health.isDead && health.currentHealth > 0);
}

/**
 * Component attached to `food-harvester` vehicles. Uses plain JSON fields so
 * SaveLoad.js serializes and restores harvesters identically.
 */
export class FoodHarvesterComponent extends Component {
    constructor(options = {}) {
        super();
        this.unitType = options.unitType ?? FOOD_HARVESTER_UNIT_ID;
        this.navWidth = 1; // 1x vehicle
        this.maxCapacity = Math.max(1, options.maxCapacity ?? DEFAULT_FOOD_HARVESTER_CAPACITY);
        this.currentLoad = Math.max(0, options.currentLoad ?? 0);
        this.carriedResourceType = options.carriedResourceType ?? (this.currentLoad > 0 ? "food" : null);
        this.reapDurationMs = Math.max(0, options.reapDurationMs ?? DEFAULT_FOOD_HARVESTER_REAP_MS);
        this.collectDurationMs = Math.max(0, options.collectDurationMs ?? DEFAULT_FOOD_HARVESTER_COLLECT_MS);
        this.workStartTime = options.workStartTime ?? 0;
        this.unloadTime = Math.max(0, options.unloadTime ?? DEFAULT_FOOD_HARVESTER_UNLOAD_MS);
        this.unloadStartTime = options.unloadStartTime ?? 0;
        this.unloadProgress = options.unloadProgress ?? 0;
        this.unloadPhase = options.unloadPhase ?? null;
        this.dockQueueSlot = options.dockQueueSlot ?? -1;
        this.pickupRadius = options.pickupRadius ?? DEFAULT_FOOD_PICKUP_RADIUS;
        this.dropoffRadius = options.dropoffRadius ?? DEFAULT_DROPOFF_RADIUS;
        this.targetKind = options.targetKind ?? null;
        this.targetFarmId = options.targetFarmId ?? null;
        this.targetSpot = options.targetSpot ? { x: options.targetSpot.x, y: options.targetSpot.y } : null;
        this.targetAnimalId = options.targetAnimalId ?? null;
        this.targetHerdKey = options.targetHerdKey ?? null;
        this.homeRefineryId = options.homeRefineryId ?? null;
        this.dropoffTypes = Array.isArray(options.dropoffTypes)
            ? [...options.dropoffTypes]
            : [...DEFAULT_DROPOFF_TYPES];
        this.driveOrder = null;
        this.state = options.state ?? "seeking";
    }

    isFull() {
        return this.currentLoad >= this.maxCapacity;
    }

    isEmpty() {
        return this.currentLoad <= 0;
    }

    remainingCapacity() {
        return Math.max(0, this.maxCapacity - this.currentLoad);
    }

    acceptsDropoff(buildingOrType) {
        return dropoffRank(buildingOrType, this.dropoffTypes) >= 0;
    }

    getLoadPercentage() {
        return this.maxCapacity > 0 ? Math.min(1, this.currentLoad / this.maxCapacity) : 0;
    }

    clearTarget() {
        this.targetKind = null;
        this.targetFarmId = null;
        this.targetSpot = null;
        this.targetAnimalId = null;
        this.targetHerdKey = null;
        this.workStartTime = 0;
    }

    shiftPosition(shift) {
        this.driveOrder = shift.point(this.driveOrder);
        this.targetSpot = shift.point(this.targetSpot);
    }
}

/**
 * Herd grouping key for an animal entity: farm herds share `farm:<farmId>`,
 * wild herds share `wild:<herdId>`.
 */
export function herdKeyOfAnimal(animalComp, entityId) {
    if (animalComp.farmId !== null && animalComp.farmId !== undefined) {
        return `farm:${animalComp.farmId}`;
    }
    return `wild:${animalComp.herd || entityId}`;
}

/**
 * Choose one collectable animal from a single herd while protecting at least
 * `MIN_HERD_BREEDING_ANIMALS` (2) animals — preferring a same-species grown pair
 * so the herd keeps reproducing.
 */
export function selectCollectableFromHerd(
    animals,
    harvesterPos,
    { reservedAnimalIds = new Set(), reservedCountForHerd = 0, isReachable = null } = {}
) {
    const alive = [...animals].filter(isEntityAlive).sort(byId);
    if (alive.length - reservedCountForHerd <= MIN_HERD_BREEDING_ANIMALS) {
        return null;
    }

    const bySpecies = new Map();
    for (const entity of alive) {
        const animal = entity.getComponent(AnimalComponent);
        if (!animal) continue;
        if (!bySpecies.has(animal.species)) bySpecies.set(animal.species, []);
        bySpecies.get(animal.species).push(entity);
    }

    const pickBreedingSpecies = (requireGrown) => {
        let chosen = null;
        for (const [species, list] of bySpecies) {
            const pool = requireGrown
                ? list.filter((e) => grownShare(e.getComponent(AnimalComponent).age) >= 1)
                : list;
            if (pool.length < MIN_HERD_BREEDING_ANIMALS) continue;
            const food = SPECIES[species]?.food ?? 0;
            const firstId = list[0].id;
            const better = !chosen
                || food > chosen.food
                || (food === chosen.food && list.length > chosen.count)
                || (food === chosen.food && list.length === chosen.count && firstId < chosen.firstId);
            if (better) {
                chosen = { species, pool, list, food, count: list.length, firstId };
            }
        }
        return chosen;
    };

    const protectedIds = new Set();
    const breeding = pickBreedingSpecies(true) ?? pickBreedingSpecies(false);
    if (breeding) {
        const grown = breeding.list.filter((e) => grownShare(e.getComponent(AnimalComponent).age) >= 1);
        const ordered = [...grown, ...breeding.list.filter((e) => !grown.includes(e))];
        for (const entity of ordered.slice(0, MIN_HERD_BREEDING_ANIMALS)) {
            protectedIds.add(entity.id);
        }
    } else {
        for (const entity of alive.slice(0, MIN_HERD_BREEDING_ANIMALS)) {
            protectedIds.add(entity.id);
        }
    }

    let best = null;
    let bestGrown = false;
    let bestFood = -1;
    let bestDist = Infinity;

    for (const entity of alive) {
        if (protectedIds.has(entity.id) || reservedAnimalIds.has(entity.id)) continue;
        const animal = entity.getComponent(AnimalComponent);
        const tr = entity.getComponent(TransformComponent);
        if (!animal || !tr) continue;
        if (typeof isReachable === "function" && !isReachable(entity, tr)) continue;
        const isGrown = grownShare(animal.age) >= 1;
        const food = foodOf(animal.species, animal.age);
        const dist = Math.hypot(tr.x - harvesterPos.x, tr.y - harvesterPos.y);

        const better = !best
            || (isGrown && !bestGrown)
            || (isGrown === bestGrown && (
                food > bestFood
                || (food === bestFood && (
                    dist < bestDist
                    || (dist === bestDist && entity.id < best.id)
                ))
            ));
        if (better) {
            best = entity;
            bestGrown = isGrown;
            bestFood = food;
            bestDist = dist;
        }
    }

    return best;
}

/**
 * ECS system driving `food-harvester` vehicles between ripe friendly farm wheat,
 * farm/wild herds (> 2 animals), and friendly refineries/headquarters.
 */
export class FoodHarvesterSystem extends System {
    constructor(world, options = {}) {
        super(world);
        this.matchState = options.matchState || null;
        this.harvesterAISystem = options.harvesterAISystem || null;
        this.herds = options.herds || null;
        this.tileMap = options.tileMap || null;
        this.tileSize = options.tileSize ?? options.tileMap?.tileSize ?? DEFAULT_TILE_SIZE;
        this.defaultUnloadDurationMs = options.defaultUnloadDurationMs ?? DEFAULT_UNLOAD_ANIMATION_MS;
        this.disableSelfDeliver = options.disableSelfDeliver !== false;
        this.onEvent = options.onEvent || null;
        this.pathfinding = options.pathfinding || null;
        this.priority = 4.15; // Between HarvesterAISystem (4.0) and MetalTruckSystem (4.2)
        this.dockQueues = new Map();
        this.unreachableTargets = new Map(); // `${harvesterId}:${kind}:${targetId}` -> expiresAtMs
        this.progressWatch = new Map(); // harvesterId -> { key, bestDist, sinceMs }
        this.unreachableCooldownMs = options.unreachableCooldownMs ?? DEFAULT_UNREACHABLE_COOLDOWN_MS;
        this.stuckTimeoutMs = options.stuckTimeoutMs ?? DEFAULT_STUCK_TIMEOUT_MS;
        this.stuckProgressPx = options.stuckProgressPx ?? DEFAULT_STUCK_PROGRESS_PX;
        this.stats = {
            totalDelivered: 0,
            wheatReaped: 0,
            meatCollected: 0,
            animalsCollected: 0,
            tripsCompleted: 0
        };
        if (this.herds && this.disableSelfDeliver) {
            this.herds.selfDeliver = false;
        }
    }

    matchesEntity(entity) {
        return Boolean(
            entity &&
            entity.hasComponent(TransformComponent) &&
            (
                entity.hasComponent(FoodHarvesterComponent) ||
                entity.hasComponent(FarmComponent) ||
                entity.hasComponent(AnimalComponent) ||
                entity.hasComponent(BuildingComponent)
            )
        );
    }

    _getHerds() {
        if (!this.herds && this.world?.systems) {
            this.herds = this.world.systems.find(
                (s) => typeof s?.animalsOf === "function" && s?.farms instanceof Map
            ) || null;
        }
        if (this.herds && this.disableSelfDeliver && this.herds.selfDeliver !== false) {
            this.herds.selfDeliver = false;
        }
        return this.herds;
    }

    _getFaction(entity) {
        const unit = entity?.getComponent(UnitComponent);
        if (unit && (unit.playerId || unit.faction)) return unit.playerId || unit.faction;
        const building = entity?.getComponent(BuildingComponent);
        if (building && (building.playerId || building.faction)) return building.playerId || building.faction;
        return null;
    }

    _isValidRefinery(harvesterEntity, refineryEntity) {
        if (!isEntityAlive(refineryEntity)) return false;
        const harvester = harvesterEntity.getComponent(FoodHarvesterComponent);
        const building = refineryEntity.getComponent(BuildingComponent);
        if (!harvester || !building || building.constructing || building.empty) return false;
        if (!harvester.acceptsDropoff(building)) return false;

        const hFaction = sideOf(harvesterEntity);
        const rFaction = sideOf(refineryEntity);
        if (!hFaction || !rFaction || hFaction !== rFaction) return false;
        return true;
    }

    _getDockQueue(refinery) {
        if (!refinery) return null;
        if (this.harvesterAISystem && typeof this.harvesterAISystem.getDockQueue === "function") {
            const shared = this.harvesterAISystem.getDockQueue(refinery.id);
            if (shared) return shared;
        }
        let queue = this.dockQueues.get(refinery.id);
        if (!queue) {
            queue = createDockQueue(refinery, {
                tileSize: this.tileSize,
                unloadDurationMs: this.defaultUnloadDurationMs
            });
            this.dockQueues.set(refinery.id, queue);
        }
        return queue;
    }

    /** Where the vehicle drives up to a drop-off, or null when buildings or terrain shut it off. */
    _findDock(vehicle, refinery) {
        return findDock(vehicle, refinery, this._getDockQueue(refinery).geometry, this.pathfinding?.nav);
    }

    findNearestRefinery(harvesterEntity) {
        const tr = harvesterEntity.getComponent(TransformComponent);
        if (!tr || !this.world) return null;

        const candidates = [];
        for (const entity of this.entities) {
            if (!this._isValidRefinery(harvesterEntity, entity)) continue;
            const { x, y } = entity.getComponent(TransformComponent);
            const building = entity.getComponent(BuildingComponent);
            candidates.push({
                entity,
                id: entity.id,
                type: building.buildingType,
                isDropoff: building.isDropoff,
                isHeadquarters: building.isHeadquarters,
                x,
                y
            });
        }
        const best = chooseReachableDropoff(
            candidates,
            tr,
            harvesterEntity.getComponent(FoodHarvesterComponent).dropoffTypes,
            (refinery) => this._findDock(harvesterEntity, refinery)
        );
        return best ? best.entity : null;
    }

    _collectReservations(excludeEntityId) {
        const farmIds = new Set();
        const animalIds = new Set();
        const herdCounts = new Map();
        for (const entity of this.entities) {
            if (!entity || entity.id === excludeEntityId || !isEntityAlive(entity)) continue;
            const h = entity.getComponent(FoodHarvesterComponent);
            if (!h) continue;
            if (h.targetKind === "wheat" && h.targetFarmId !== null && h.targetFarmId !== undefined) {
                farmIds.add(h.targetFarmId);
            } else if (h.targetKind === "animal" && h.targetAnimalId !== null && h.targetAnimalId !== undefined) {
                animalIds.add(h.targetAnimalId);
                if (h.targetHerdKey) {
                    herdCounts.set(h.targetHerdKey, (herdCounts.get(h.targetHerdKey) || 0) + 1);
                }
            }
        }
        return { farmIds, animalIds, herdCounts };
    }

    _unreachableKey(harvesterId, kind, targetId) {
        return `${harvesterId}:${kind}:${targetId}`;
    }

    _isTargetCoolingDown(harvesterId, kind, targetId, now) {
        const key = this._unreachableKey(harvesterId, kind, targetId);
        const expiresAt = this.unreachableTargets.get(key);
        if (expiresAt === undefined) return false;
        if (now >= expiresAt) {
            this.unreachableTargets.delete(key);
            return false;
        }
        return true;
    }

    _markTargetUnreachable(harvesterId, kind, targetId, now) {
        this.unreachableTargets.set(
            this._unreachableKey(harvesterId, kind, targetId),
            now + this.unreachableCooldownMs
        );
    }

    _clearProgressWatch(harvesterId) {
        this.progressWatch.delete(harvesterId);
    }

    _isStuckMovingTo(harvesterId, key, dist, now) {
        const watch = this.progressWatch.get(harvesterId);
        if (!watch || watch.key !== key) {
            this.progressWatch.set(harvesterId, { key, bestDist: dist, sinceMs: now });
            return false;
        }
        if (dist <= watch.bestDist - this.stuckProgressPx) {
            watch.bestDist = dist;
            watch.sinceMs = now;
            return false;
        }
        return (now - watch.sinceMs) >= this.stuckTimeoutMs;
    }

    _nearestWheatSpot(farmEntity, farm, harvesterPos, harvesterEntity = null) {
        const tileSize = this.tileSize;
        const herds = this._getHerds();
        const laid = herds?.farms?.get(farmEntity.id);
        let spots = [];
        if (laid?.wheat?.length > 0 && this.tileMap?.width) {
            const { width } = this.tileMap;
            spots = laid.wheat.map((tileIndex) => ({
                x: ((tileIndex % width) + 0.5) * tileSize,
                y: (Math.floor(tileIndex / width) + 0.5) * tileSize
            }));
        } else if (Array.isArray(farm.fields)) {
            spots = farm.fields
                .filter((field) => field.fieldType === "grain-field" && (!this.tileMap || this.tileMap.inBounds(field.x, field.y)))
                .map((field) => ({
                    x: (field.x + 0.5) * tileSize,
                    y: (field.y + 0.5) * tileSize
                }));
        }
        if (spots.length === 0) {
            const ftr = farmEntity.getComponent(TransformComponent);
            return { x: ftr.x, y: ftr.y };
        }
        const nav = harvesterEntity ? this.pathfinding?.nav : null;
        if (nav) {
            const reachableSpots = spots.filter((s) => canReach(harvesterEntity, s.x, s.y, nav));
            if (reachableSpots.length > 0) spots = reachableSpots;
        }
        let best = spots[0];
        let bestDist = Math.hypot(best.x - harvesterPos.x, best.y - harvesterPos.y);
        for (let i = 1; i < spots.length; i++) {
            const spot = spots[i];
            const dist = Math.hypot(spot.x - harvesterPos.x, spot.y - harvesterPos.y);
            if (dist < bestDist) {
                best = spot;
                bestDist = dist;
            }
        }
        return best;
    }

    _groupAnimalsByHerd() {
        const herdsByKey = new Map();
        for (const entity of this.entities) {
            if (!isEntityAlive(entity)) continue;
            const animal = entity.getComponent(AnimalComponent);
            if (!animal) continue;
            const key = herdKeyOfAnimal(animal, entity.id);
            if (!herdsByKey.has(key)) {
                herdsByKey.set(key, { key, farmId: animal.farmId, animals: [] });
            }
            herdsByKey.get(key).animals.push(entity);
        }
        return herdsByKey;
    }

    _farmOwner(farmId) {
        if (farmId === null || farmId === undefined) return null;
        const b = this.world?.getEntityById(farmId)?.getComponent(BuildingComponent);
        return b?.playerId ?? b?.faction ?? null;
    }

    _isRipeFriendlyFarm(farmEntity, faction) {
        if (!isEntityAlive(farmEntity)) return false;
        const building = farmEntity.getComponent(BuildingComponent);
        const farm = farmEntity.getComponent(FarmComponent);
        if (!building || !farm || building.constructing) return false;
        if (building.powered === false) return false;
        const owner = building.playerId ?? building.faction;
        if (faction && owner && owner !== faction) return false;
        return farm.ripe >= 1;
    }

    findBestFoodTarget(harvesterEntity, reservations = null) {
        const harvester = harvesterEntity.getComponent(FoodHarvesterComponent);
        const tr = harvesterEntity.getComponent(TransformComponent);
        if (!harvester || !tr) return null;

        const now = this.world?.simTimeMs ?? 0;
        const nav = this.pathfinding?.nav ?? null;
        const faction = this._getFaction(harvesterEntity);
        const reserved = reservations || this._collectReservations(harvesterEntity.id);
        const pollution = this.matchState?.pollution || 0;
        const wheatPreferencePx = WHEAT_PREFERENCE_TILES * this.tileSize;
        const candidates = [];

        // Candidate type A: ripe friendly farm wheat.
        const entities = Array.from(this.entities).sort(byId);
        for (const entity of entities) {
            if (!this._isRipeFriendlyFarm(entity, faction)) continue;
            if (reserved.farmIds.has(entity.id)) continue;
            if (this._isTargetCoolingDown(harvesterEntity.id, "wheat", entity.id, now)) continue;
            const farm = entity.getComponent(FarmComponent);
            const wheatYield = farm.harvestFood(pollution);
            if (wheatYield <= 0) continue;
            const spot = this._nearestWheatSpot(entity, farm, tr, harvesterEntity);
            if (nav && !canReach(harvesterEntity, spot.x, spot.y, nav)) continue;
            const dist = Math.hypot(spot.x - tr.x, spot.y - tr.y);
            const needsUnloadFirst = !harvester.isEmpty() && harvester.currentLoad + wheatYield > harvester.maxCapacity;
            candidates.push({
                kind: "wheat",
                farmId: entity.id,
                spot,
                yieldAmount: wheatYield,
                dist,
                scoreDist: Math.max(0, dist - wheatPreferencePx),
                id: entity.id,
                needsUnloadFirst
            });
        }

        // Candidate type B: friendly farm livestock and neutral wild herds (> 2 animals).
        const herdsByKey = this._groupAnimalsByHerd();
        const herdKeys = Array.from(herdsByKey.keys()).sort();
        for (const key of herdKeys) {
            const group = herdsByKey.get(key);
            if (group.farmId !== null && group.farmId !== undefined) {
                const owner = this._farmOwner(group.farmId);
                if (owner && faction && owner !== faction) continue;
            }
            const chosen = selectCollectableFromHerd(group.animals, tr, {
                reservedAnimalIds: reserved.animalIds,
                reservedCountForHerd: reserved.herdCounts.get(key) || 0,
                isReachable: (animalEntity, atr) => (
                    !this._isTargetCoolingDown(harvesterEntity.id, "animal", animalEntity.id, now)
                    && (!nav || canReach(harvesterEntity, atr.x, atr.y, nav))
                )
            });
            if (!chosen) continue;
            const animal = chosen.getComponent(AnimalComponent);
            const atr = chosen.getComponent(TransformComponent);
            const meatYield = foodOf(animal.species, animal.age);
            if (meatYield <= 0) continue;
            const dist = Math.hypot(atr.x - tr.x, atr.y - tr.y);
            const needsUnloadFirst = !harvester.isEmpty() && harvester.currentLoad + meatYield > harvester.maxCapacity;
            candidates.push({
                kind: "animal",
                animalId: chosen.id,
                herdKey: key,
                spot: { x: atr.x, y: atr.y },
                yieldAmount: meatYield,
                dist,
                scoreDist: dist,
                id: chosen.id,
                needsUnloadFirst
            });
        }

        const fitting = candidates.filter((c) => !c.needsUnloadFirst);
        if (fitting.length === 0) return null;

        fitting.sort((a, b) => (
            a.scoreDist - b.scoreDist
            || (a.kind === b.kind ? 0 : (a.kind === "wheat" ? -1 : 1))
            || a.id - b.id
        ));
        return fitting[0];
    }

    _releaseHarvesterFromQueues(harvesterId, now) {
        if (this.harvesterAISystem && this.harvesterAISystem.dockQueues) {
            for (const q of this.harvesterAISystem.dockQueues.values()) {
                q.release(harvesterId, now);
            }
        }
        for (const q of this.dockQueues.values()) {
            q.release(harvesterId, now);
        }
    }

    onEntityRemoved(entity) {
        const now = this.world?.simTimeMs ?? 0;
        if (entity.hasComponent(FoodHarvesterComponent)) {
            this._releaseHarvesterFromQueues(entity.id, now);
            this._clearProgressWatch(entity.id);
            const prefix = `${entity.id}:`;
            for (const key of this.unreachableTargets.keys()) {
                if (key.startsWith(prefix)) this.unreachableTargets.delete(key);
            }
        }
        if (this.dockQueues.has(entity.id)) {
            this.dockQueues.get(entity.id).clear();
            this.dockQueues.delete(entity.id);
        }
    }

    _deliverCargo(harvesterEntity, harvester) {
        const faction = this._getFaction(harvesterEntity);
        const amount = harvester.currentLoad;
        if (amount > 0) {
            this.stats.totalDelivered += amount;
            this.stats.tripsCompleted += 1;
            if (this.matchState && faction && "food" in (this.matchState.resources?.[faction] || {})) {
                const { x, y } = harvesterEntity.getComponent(TransformComponent);
                deliverAt(this.matchState, faction, x, y, "food", amount);
            }
            if (typeof this.onEvent === "function") {
                this.onEvent({
                    type: "food-harvester:delivered",
                    entityId: harvesterEntity.id,
                    faction,
                    resourceType: "food",
                    amount
                });
            }
        }
        harvester.currentLoad = 0;
        harvester.carriedResourceType = null;
    }

    _herdCountFor(targetHerdKey, animalComp) {
        const key = targetHerdKey || herdKeyOfAnimal(animalComp, animalComp.entity?.id ?? 0);
        let count = 0;
        for (const entity of this.entities) {
            if (!isEntityAlive(entity)) continue;
            const animal = entity.getComponent(AnimalComponent);
            if (!animal) continue;
            if (herdKeyOfAnimal(animal, entity.id) === key) count += 1;
        }
        return count;
    }

    _isValidTargetAnimal(harvesterEntity, animalEntity, targetHerdKey) {
        if (!isEntityAlive(animalEntity)) return false;
        const animal = animalEntity.getComponent(AnimalComponent);
        if (!animal) return false;
        const faction = this._getFaction(harvesterEntity);
        if (animal.farmId !== null && animal.farmId !== undefined) {
            const owner = this._farmOwner(animal.farmId);
            if (owner && faction && owner !== faction) return false;
        }
        return this._herdCountFor(targetHerdKey, animal) > MIN_HERD_BREEDING_ANIMALS;
    }

    _stepHarvester(entity, now) {
        const harvester = entity.getComponent(FoodHarvesterComponent);
        const tr = entity.getComponent(TransformComponent);
        const move = entity.getComponent(MovementComponent);
        if (!harvester || !tr || !move) return;

        if (isUnitPanicking(entity, now) || isUnderOrders(entity, move)) {
            this._releaseHarvesterFromQueues(entity.id, now);
            harvester.clearTarget();
            harvester.driveOrder = null;
            harvester.dockQueueSlot = -1;
            harvester.unloadProgress = 0;
            harvester.unloadPhase = null;
            harvester.state = harvester.isFull() ? "returning" : "seeking";
            return;
        }

        switch (harvester.state) {
        case "seeking":
        case "waiting_for_food": {
            const target = this.findBestFoodTarget(entity);
            if (target) {
                harvester.targetKind = target.kind;
                harvester.targetSpot = { x: target.spot.x, y: target.spot.y };
                if (target.kind === "wheat") {
                    harvester.targetFarmId = target.farmId;
                    harvester.targetAnimalId = null;
                    harvester.targetHerdKey = null;
                    harvester.state = "moving_to_wheat";
                } else {
                    harvester.targetFarmId = null;
                    harvester.targetAnimalId = target.animalId;
                    harvester.targetHerdKey = target.herdKey;
                    harvester.state = "moving_to_animal";
                }
                driveTo(harvester, move, target.spot.x, target.spot.y, now);
            } else if (!harvester.isEmpty()) {
                harvester.clearTarget();
                harvester.state = "returning";
            } else {
                harvester.clearTarget();
                harvester.state = "waiting_for_food";
                const base = this.findNearestRefinery(entity);
                if (base) {
                    const dock = this._findDock(entity, base) ?? this._getDockQueue(base).geometry;
                    waitBesideDock(entity, harvester, base, dock, this.tileSize, now);
                } else {
                    move.stop();
                }
            }
            break;
        }

        case "moving_to_wheat": {
            const faction = this._getFaction(entity);
            const farmEntity = harvester.targetFarmId !== null ? this.world.getEntityById(harvester.targetFarmId) : null;
            if (!this._isRipeFriendlyFarm(farmEntity, faction)) {
                this._clearProgressWatch(entity.id);
                harvester.clearTarget();
                move.stop();
                harvester.state = !harvester.isEmpty() ? "returning" : "seeking";
                break;
            }
            const spot = harvester.targetSpot || farmEntity.getComponent(TransformComponent);
            const distToSpot = Math.hypot(tr.x - spot.x, tr.y - spot.y);
            const distToFarm = distanceToEdge(tr, farmEntity);
            if (distToSpot <= harvester.pickupRadius || distToFarm <= harvester.pickupRadius) {
                this._clearProgressWatch(entity.id);
                move.stop();
                harvester.workStartTime = now;
                harvester.state = "reaping_wheat";
            } else if (this._isStuckMovingTo(entity.id, `wheat:${farmEntity.id}`, distToSpot, now)) {
                this._markTargetUnreachable(entity.id, "wheat", farmEntity.id, now);
                this._clearProgressWatch(entity.id);
                harvester.clearTarget();
                harvester.driveOrder = null;
                move.stop();
                harvester.state = !harvester.isEmpty() ? "returning" : "seeking";
            } else {
                driveTo(harvester, move, spot.x, spot.y, now);
            }
            break;
        }

        case "reaping_wheat": {
            const faction = this._getFaction(entity);
            const farmEntity = harvester.targetFarmId !== null ? this.world.getEntityById(harvester.targetFarmId) : null;
            if (!this._isRipeFriendlyFarm(farmEntity, faction)) {
                harvester.clearTarget();
                harvester.state = !harvester.isEmpty() ? "returning" : "seeking";
                break;
            }
            if (now - harvester.workStartTime < harvester.reapDurationMs) break;
            const farm = farmEntity.getComponent(FarmComponent);
            const yieldAmount = farm.harvestFood(this.matchState?.pollution || 0);
            if (!harvester.isEmpty() && harvester.currentLoad + yieldAmount > harvester.maxCapacity) {
                harvester.clearTarget();
                harvester.state = "returning";
                break;
            }
            farm.ripe = 0;
            const taken = Math.min(yieldAmount, harvester.remainingCapacity());
            if (taken > 0) {
                harvester.currentLoad += taken;
                harvester.carriedResourceType = "food";
                this.stats.wheatReaped += taken;
                if (typeof this.onEvent === "function") {
                    this.onEvent({
                        type: "food-harvester:reaped",
                        entityId: entity.id,
                        farmId: farmEntity.id,
                        faction,
                        amount: taken
                    });
                }
            }
            harvester.clearTarget();
            harvester.state = harvester.isFull() ? "returning" : "seeking";
            break;
        }

        case "moving_to_animal": {
            const animalEntity = harvester.targetAnimalId !== null ? this.world.getEntityById(harvester.targetAnimalId) : null;
            if (!this._isValidTargetAnimal(entity, animalEntity, harvester.targetHerdKey)) {
                this._clearProgressWatch(entity.id);
                harvester.clearTarget();
                move.stop();
                harvester.state = !harvester.isEmpty() ? "returning" : "seeking";
                break;
            }
            const atr = animalEntity.getComponent(TransformComponent);
            harvester.targetSpot = { x: atr.x, y: atr.y };
            const dist = Math.hypot(tr.x - atr.x, tr.y - atr.y);
            if (dist <= harvester.pickupRadius) {
                this._clearProgressWatch(entity.id);
                move.stop();
                harvester.workStartTime = now;
                harvester.state = "collecting_animal";
            } else if (this._isStuckMovingTo(entity.id, `animal:${animalEntity.id}`, dist, now)) {
                this._markTargetUnreachable(entity.id, "animal", animalEntity.id, now);
                this._clearProgressWatch(entity.id);
                harvester.clearTarget();
                harvester.driveOrder = null;
                move.stop();
                harvester.state = !harvester.isEmpty() ? "returning" : "seeking";
            } else {
                driveTo(harvester, move, atr.x, atr.y, now);
            }
            break;
        }

        case "collecting_animal": {
            const animalEntity = harvester.targetAnimalId !== null ? this.world.getEntityById(harvester.targetAnimalId) : null;
            if (!this._isValidTargetAnimal(entity, animalEntity, harvester.targetHerdKey)) {
                harvester.clearTarget();
                harvester.state = !harvester.isEmpty() ? "returning" : "seeking";
                break;
            }
            if (now - harvester.workStartTime < harvester.collectDurationMs) break;
            const animal = animalEntity.getComponent(AnimalComponent);
            const meat = foodOf(animal.species, animal.age);
            if (!harvester.isEmpty() && harvester.currentLoad + meat > harvester.maxCapacity) {
                harvester.clearTarget();
                harvester.state = "returning";
                break;
            }
            // Live load: keep HealthComponent.isDead false so HerdSystem does not double-deliver
            // hunted meat and FarmLookSystem does not spawn a shot-dead carcass.
            animalEntity.active = false;
            const taken = Math.min(meat, harvester.remainingCapacity());
            if (taken > 0) {
                harvester.currentLoad += taken;
                harvester.carriedResourceType = "food";
                this.stats.animalsCollected += 1;
                this.stats.meatCollected += taken;
                if (typeof this.onEvent === "function") {
                    this.onEvent({
                        type: "food-harvester:collected",
                        entityId: entity.id,
                        animalId: animalEntity.id,
                        species: animal.species,
                        faction: this._getFaction(entity),
                        amount: taken
                    });
                }
            }
            harvester.clearTarget();
            harvester.state = harvester.isFull() ? "returning" : "seeking";
            break;
        }

        case "returning":
        case "waiting_for_refinery": {
            let refinery = harvester.homeRefineryId ? this.world.getEntityById(harvester.homeRefineryId) : null;
            if (!this._isValidRefinery(entity, refinery)
                || refinery.getComponent(BuildingComponent).buildingType !== harvester.dropoffTypes[0]
                || !this._findDock(entity, refinery)) {
                refinery = this.findNearestRefinery(entity);
                harvester.homeRefineryId = refinery ? refinery.id : null;
            }
            if (!refinery) {
                harvester.state = "waiting_for_refinery";
                move.stop();
                break;
            }
            if (distanceToEdge(tr, refinery) <= harvester.dropoffRadius) {
                move.stop();
                if (harvester.isEmpty()) {
                    harvester.state = "seeking";
                    break;
                }
                const queue = this._getDockQueue(refinery);
                const req = queue.requestDock(entity.id, "food", now, {
                    durationMs: harvester.unloadTime
                });
                if (req.status === "docked") {
                    harvester.state = "unloading";
                    harvester.unloadStartTime = queue.active.startTime;
                    harvester.unloadProgress = req.progress;
                    harvester.unloadPhase = req.phase;
                    harvester.dockQueueSlot = -1;
                } else if (req.status === "queued") {
                    harvester.state = "queued_for_dock";
                    harvester.dockQueueSlot = req.slot;
                    harvester.unloadProgress = 0;
                    harvester.unloadPhase = null;
                } else {
                    harvester.state = "waiting_for_refinery";
                }
            } else {
                const { dockPoint } = this._findDock(entity, refinery) ?? this._getDockQueue(refinery).geometry;
                driveTo(harvester, move, dockPoint.x, dockPoint.y, now);
            }
            break;
        }

        case "queued_for_dock": {
            const refinery = harvester.homeRefineryId ? this.world.getEntityById(harvester.homeRefineryId) : null;
            if (!this._isValidRefinery(entity, refinery)) {
                this._releaseHarvesterFromQueues(entity.id, now);
                harvester.homeRefineryId = null;
                harvester.dockQueueSlot = -1;
                harvester.state = "returning";
                move.stop();
                break;
            }
            const queue = this._getDockQueue(refinery);
            const pos = queue.getQueuePosition(entity.id);
            if (pos === -1) {
                move.stop();
                harvester.state = "unloading";
                harvester.unloadStartTime = queue.active?.startTime ?? now;
                harvester.unloadProgress = queue.active?.progress ?? 0;
                harvester.unloadPhase = queue.active?.phase ?? "docking";
                harvester.dockQueueSlot = -1;
            } else if (pos === null) {
                harvester.state = "returning";
            } else {
                harvester.dockQueueSlot = pos;
                const pt = (this._findDock(entity, refinery) ?? queue.geometry).getQueueSlotPoint(pos);
                if (Math.hypot(tr.x - pt.x, tr.y - pt.y) > 4) {
                    driveTo(harvester, move, pt.x, pt.y, now);
                } else {
                    move.stop();
                }
            }
            break;
        }

        case "unloading": {
            const refinery = harvester.homeRefineryId ? this.world.getEntityById(harvester.homeRefineryId) : null;
            if (!this._isValidRefinery(entity, refinery)) {
                this._releaseHarvesterFromQueues(entity.id, now);
                harvester.homeRefineryId = null;
                harvester.dockQueueSlot = -1;
                harvester.unloadProgress = 0;
                harvester.unloadPhase = null;
                harvester.state = "returning";
                break;
            }
            const queue = this._getDockQueue(refinery);
            const status = queue.updateUnload(now);
            if (!status) {
                harvester.state = "returning";
                break;
            }
            harvester.unloadProgress = status.progress;
            harvester.unloadPhase = status.phase;
            if (!status.completed) break;

            this._deliverCargo(entity, harvester);
            queue.release(entity.id, now);
            harvester.unloadProgress = 0;
            harvester.unloadPhase = null;
            harvester.dockQueueSlot = -1;
            harvester.state = "seeking";
            break;
        }

        default:
            harvester.state = harvester.isEmpty() ? "seeking" : "returning";
            break;
        }
    }

    update() {
        if (!this.world) return;
        this._getHerds();
        const now = this.world.simTimeMs ?? 0;
        const harvesters = Array.from(this.entities)
            .filter((e) => isEntityAlive(e) && e.hasComponent(FoodHarvesterComponent))
            .sort(byId);
        for (const entity of harvesters) {
            if (!sideOf(entity) || entity.getComponent(UnitComponent)?.commanderless) {
                this._releaseHarvesterFromQueues(entity.id, now);
                entity.getComponent(MovementComponent)?.stop();
                continue;
            }
            this._stepHarvester(entity, now);
        }
    }

    shiftPosition() {
        this.dockQueues.clear();
    }

    destroy() {
        super.destroy();
        for (const q of this.dockQueues.values()) q.clear();
        this.dockQueues.clear();
        this.unreachableTargets.clear();
        this.progressWatch.clear();
    }
}

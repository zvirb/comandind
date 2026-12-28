/**
 * Metal truck hauling system (HM04 / EC03 / EC13 / Q68).
 *
 * Unit id `mine-truck` (2x size):
 * - Loads solid commodities (`steel`, `concrete`, `copper`) from unpacked
 *   `mobile-mine` units inside strip mines (EC13).
 * - Loads onshore `diesel` (plus co-extracted `helium` once EC17 separators
 *   are active) from unpacked onshore `oil-rig` units (EC16).
 * - Never digs or drills directly; never loads from `offshore-oil-rig` (marine
 *   rigs use amphibious `tanker-barge`).
 * - Multiple trucks can share the same unpacked mine or rig.
 * - Unloads at the nearest friendly refinery (reusing EC03 `RefineryDockQueue`
 *   when present) and returns.
 * - Handles destroyed mines and rigs, and destroyed refineries, without
 *   dropping cargo or stalling.
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random().
 */

import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { deliverAt } from "../../game/baseStocks.js";
import {
    BuildingComponent,
    Component,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../Component.js";
import { System } from "../System.js";
import { sideOf } from "../combat/targeting.js";
import { MobileMineComponent } from "./MobileMineSystem.js";
import { DEFAULT_UNLOAD_ANIMATION_MS } from "./RefineryDockQueue.js";
import { chooseReachableDropoff, findDock, waitBesideDock } from "./dockAccess.js";
import {
    DEFAULT_DROPOFF_RADIUS,
    DEFAULT_DROPOFF_TYPES,
    createDockQueue,
    distanceToEdge,
    driveTo,
    dropoffRank,
    isUnderOrders
} from "./haulage.js";

export const METAL_TRUCK_UNIT_ID = "mine-truck";
export const METAL_TRUCK_SOLID_RESOURCES = Object.freeze(["steel", "concrete", "copper"]);
export const METAL_TRUCK_OIL_RESOURCES = Object.freeze(["diesel", "helium"]);
export const METAL_TRUCK_RESOURCES = Object.freeze([
    ...METAL_TRUCK_SOLID_RESOURCES,
    ...METAL_TRUCK_OIL_RESOURCES
]);
export const DEFAULT_METAL_TRUCK_CAPACITY = 24;
export const DEFAULT_METAL_TRUCK_LOAD_RATE = 12;
export const DEFAULT_METAL_TRUCK_LOAD_INTERVAL_MS = 1000;
export const DEFAULT_METAL_TRUCK_UNLOAD_MS = 2000;
/** Both vehicles are 2x size, about 2.7 tiles long, so the truck loads from beside the mine. */
export const DEFAULT_PICKUP_RADIUS = 132;
export { DEFAULT_DROPOFF_RADIUS };

/**
 * Component attached to `mine-truck` vehicles. Uses plain JSON fields so
 * SaveLoad.js serializes and restores trucks identically.
 */
export class MetalTruckComponent extends Component {
    constructor(options = {}) {
        super();
        this.unitType = options.unitType ?? METAL_TRUCK_UNIT_ID;
        this.navWidth = 2; // 2x vehicle
        this.maxCapacity = Math.max(1, options.maxCapacity ?? DEFAULT_METAL_TRUCK_CAPACITY);
        this.currentLoad = Math.max(0, options.currentLoad ?? 0);
        this.carriedResourceType = options.carriedResourceType ?? null;
        this.bonusHeliumLoad = Math.max(0, options.bonusHeliumLoad ?? 0);
        this.loadRate = Math.max(1, options.loadRate ?? DEFAULT_METAL_TRUCK_LOAD_RATE);
        this.loadIntervalMs = Math.max(0, options.loadIntervalMs ?? DEFAULT_METAL_TRUCK_LOAD_INTERVAL_MS);
        this.lastLoadTime = options.lastLoadTime ?? -this.loadIntervalMs;
        this.unloadTime = Math.max(0, options.unloadTime ?? DEFAULT_METAL_TRUCK_UNLOAD_MS);
        this.explicitTuning = Boolean(
            options.explicitTuning
            || options.maxCapacity !== undefined
            || options.loadRate !== undefined
            || options.loadIntervalMs !== undefined
            || options.unloadTime !== undefined
        );
        this.unloadStartTime = options.unloadStartTime ?? 0;
        this.unloadProgress = options.unloadProgress ?? 0;
        this.unloadPhase = options.unloadPhase ?? null;
        this.dockQueueSlot = options.dockQueueSlot ?? -1;
        this.pickupRadius = options.pickupRadius ?? DEFAULT_PICKUP_RADIUS;
        this.dropoffRadius = options.dropoffRadius ?? DEFAULT_DROPOFF_RADIUS;
        this.targetExtractorId = options.targetExtractorId ?? null;
        this.homeRefineryId = options.homeRefineryId ?? null;
        this.acceptedResources = Array.isArray(options.acceptedResources)
            ? [...options.acceptedResources]
            : [...METAL_TRUCK_RESOURCES];
        this.dropoffTypes = Array.isArray(options.dropoffTypes)
            ? [...options.dropoffTypes]
            : [...DEFAULT_DROPOFF_TYPES];
        this.driveOrder = null; // where it was last sent, so it asks for a route only once
        this.state = options.state ?? "seeking";
    }

    isFull() {
        return this.currentLoad >= this.maxCapacity;
    }

    isEmpty() {
        return this.currentLoad <= 0 && this.bonusHeliumLoad <= 0;
    }

    canLoad(now = this.simNow()) {
        return (now - this.lastLoadTime) >= this.loadIntervalMs;
    }

    acceptsResource(resourceType) {
        return this.acceptedResources.includes(resourceType);
    }

    acceptsDropoff(buildingOrType) {
        return dropoffRank(buildingOrType, this.dropoffTypes) >= 0;
    }

    /** The map grew: the last drive order points at the same ground. */
    shiftPosition(shift) {
        this.driveOrder = shift.point(this.driveOrder);
    }

    getLoadPercentage() {
        return this.maxCapacity > 0 ? Math.min(1, this.currentLoad / this.maxCapacity) : 0;
    }
}

/**
 * Retrieve the extractor component on an entity (`MobileMineComponent` or
 * onshore `oil-rig` component exposing `{ unpacked, resourceType, storedAmount }`).
 * Never matches `offshore-oil-rig`.
 */
export function getLandExtractorInfo(entity) {
    if (!entity || !entity.active || entity.destroyed) return null;
    const health = entity.getComponent(HealthComponent);
    if (health && (health.isDead || health.currentHealth <= 0)) return null;

    const unit = entity.getComponent(UnitComponent);
    const unitType = unit?.unitType || null;
    if (unitType === "offshore-oil-rig") return null;

    const mine = entity.getComponent(MobileMineComponent);
    if (mine) {
        const isOilRig = mine.unitType === "oil-rig" || unitType === "oil-rig";
        const resourceType = mine.resourceType || (isOilRig ? "diesel" : null);
        if (!mine.unpacked || mine.state === "destroyed" || !resourceType) return null;
        if (!METAL_TRUCK_RESOURCES.includes(resourceType)) return null;
        return {
            entity,
            component: mine,
            kind: isOilRig ? "oil-rig" : "mobile-mine",
            resourceType,
            faction: unit?.playerId || unit?.faction || null
        };
    }

    return null;
}

/**
 * Return true iff `truckEntity` is a `mine-truck` allowed to load from
 * `extractorEntity`. Other harvesters never load at mines or oil rigs.
 */
export function canTruckLoadFromExtractor(truckEntity, extractorEntity) {
    if (!truckEntity || !truckEntity.active || truckEntity.destroyed) return false;
    const truck = truckEntity.getComponent(MetalTruckComponent);
    if (!truck) return false;

    const extractor = getLandExtractorInfo(extractorEntity);
    if (!extractor) return false;

    const truckFaction = sideOf(truckEntity);
    const extractorFaction = sideOf(extractorEntity);
    if (!truckFaction || !extractorFaction || truckFaction !== extractorFaction) return false;

    if (!truck.acceptsResource(extractor.resourceType)) return false;

    // If truck already carries a different primary resource, refuse to mix loads
    if (truck.currentLoad > 0 && truck.carriedResourceType && truck.carriedResourceType !== extractor.resourceType) {
        return false;
    }

    return true;
}

/**
 * Strictly conserve material when transferring from an unpacked mine or onshore
 * oil rig into a metal truck. Also transfers co-extracted onshore `helium` if
 * the rig exposes `heliumStored > 0`.
 */
export function transferFromExtractorToTruck(extractorComp, truckComp, now = 0) {
    if (!extractorComp || !truckComp || !extractorComp.unpacked) {
        return { transferred: 0, heliumTransferred: 0 };
    }
    const resourceType = extractorComp.resourceType;
    if (!resourceType || !truckComp.acceptsResource(resourceType)) {
        return { transferred: 0, heliumTransferred: 0 };
    }
    if (truckComp.currentLoad > 0 && truckComp.carriedResourceType && truckComp.carriedResourceType !== resourceType) {
        return { transferred: 0, heliumTransferred: 0 };
    }

    const available = Math.max(0, extractorComp.storedAmount || 0);
    const room = Math.max(0, truckComp.maxCapacity - truckComp.currentLoad);
    const transferred = Math.min(truckComp.loadRate, room, available);
    let heliumTransferred = 0;

    if (transferred > 0) {
        extractorComp.storedAmount -= transferred;
        truckComp.currentLoad += transferred;
        truckComp.carriedResourceType = resourceType;
        truckComp.lastLoadTime = now;
        if (extractorComp.state === "full" && extractorComp.storedAmount < (extractorComp.storeCapacity || Infinity)) {
            extractorComp.state = "unpacked";
            extractorComp.lastDigTime = now;
        }
    }

    // Co-extracted helium on onshore oil rigs (EC17)
    if (
        resourceType === "diesel" &&
        typeof extractorComp.heliumStored === "number" &&
        extractorComp.heliumStored > 0
    ) {
        const takeHelium = Math.min(
            Math.max(1, transferred || truckComp.loadRate),
            extractorComp.heliumStored
        );
        extractorComp.heliumStored -= takeHelium;
        truckComp.bonusHeliumLoad = (truckComp.bonusHeliumLoad || 0) + takeHelium;
        heliumTransferred = takeHelium;
    }

    return { transferred, heliumTransferred };
}

/**
 * ECS system driving `mine-truck` vehicles between unpacked `mobile-mine` /
 * onshore `oil-rig` units and friendly refineries.
 */
export class MetalTruckSystem extends System {
    constructor(world, options = {}) {
        super(world);
        this.matchState = options.matchState || null;
        this.harvesterAISystem = options.harvesterAISystem || null;
        this.tileSize = options.tileSize ?? DEFAULT_TILE_SIZE;
        this.rules = options.rules || null;
        this.defaultUnloadDurationMs = options.defaultUnloadDurationMs ?? options.rules?.truck?.unloadMs ?? DEFAULT_UNLOAD_ANIMATION_MS;
        this.onEvent = options.onEvent || null;
        this.pathfinding = options.pathfinding || null;
        this.priority = 4.2; // After HarvesterAISystem, which owns the shared docks
        this.dockQueues = new Map();
        this.stats = {
            totalDelivered: 0,
            deliveredByType: {},
            tripsCompleted: 0
        };
    }

    applyTruckRules(truck) {
        const cfg = this.rules?.truck;
        if (!cfg || truck.explicitTuning) return;
        if (truck.maxCapacity === DEFAULT_METAL_TRUCK_CAPACITY && Number.isFinite(cfg.capacity) && cfg.capacity > 0) truck.maxCapacity = cfg.capacity;
        if (truck.loadRate === DEFAULT_METAL_TRUCK_LOAD_RATE && Number.isFinite(cfg.loadRate) && cfg.loadRate > 0) truck.loadRate = cfg.loadRate;
        if (truck.loadIntervalMs === DEFAULT_METAL_TRUCK_LOAD_INTERVAL_MS && Number.isFinite(cfg.loadIntervalMs) && cfg.loadIntervalMs >= 0) truck.loadIntervalMs = cfg.loadIntervalMs;
        if (truck.unloadTime === DEFAULT_METAL_TRUCK_UNLOAD_MS && Number.isFinite(cfg.unloadMs) && cfg.unloadMs >= 0) truck.unloadTime = cfg.unloadMs;
    }

    matchesEntity(entity) {
        return Boolean(
            entity &&
            entity.hasComponent(TransformComponent) &&
            (
                entity.hasComponent(MetalTruckComponent) ||
                entity.hasComponent(MobileMineComponent) ||
                entity.hasComponent(BuildingComponent)
            )
        );
    }

    _getFaction(entity) {
        const unit = entity?.getComponent(UnitComponent);
        if (unit && (unit.playerId || unit.faction)) return unit.playerId || unit.faction;
        const building = entity?.getComponent(BuildingComponent);
        if (building && (building.playerId || building.faction)) return building.playerId || building.faction;
        return null;
    }

    _isValidRefinery(truckEntity, refineryEntity) {
        if (!refineryEntity || !refineryEntity.active || refineryEntity.destroyed) return false;
        const truck = refineryEntity.getComponent(BuildingComponent);
        void truck;
        const building = refineryEntity.getComponent(BuildingComponent);
        if (!truckEntity.getComponent(MetalTruckComponent) || !building || building.constructing || building.empty) return false;
        if (!truckEntity.getComponent(MetalTruckComponent).acceptsDropoff(building)) return false;

        const tFaction = sideOf(truckEntity);
        const rFaction = sideOf(refineryEntity);
        if (!tFaction || !rFaction || tFaction !== rFaction) return false;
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

    findNearestRefinery(truckEntity) {
        const tr = truckEntity.getComponent(TransformComponent);
        if (!tr || !this.world) return null;

        const candidates = [];
        for (const entity of this.entities) {
            if (!this._isValidRefinery(truckEntity, entity)) continue;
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
            truckEntity.getComponent(MetalTruckComponent).dropoffTypes,
            (refinery) => this._findDock(truckEntity, refinery)
        );
        return best ? best.entity : null;
    }

    findBestExtractor(truckEntity) {
        const tr = truckEntity.getComponent(TransformComponent);
        if (!tr) return null;

        let best = null;
        let bestHasCargo = false;
        let bestDist = Infinity;

        for (const candidate of this.entities) {
            if (!canTruckLoadFromExtractor(truckEntity, candidate)) continue;
            const info = getLandExtractorInfo(candidate);
            if (info.component.isSpent?.()) continue;
            const hasCargo = (info.component.storedAmount || 0) > 0 || (info.component.heliumStored || 0) > 0;
            const ctr = candidate.getComponent(TransformComponent);
            const dist = Math.hypot(ctr.x - tr.x, ctr.y - tr.y);

            const better =
                (hasCargo && !bestHasCargo) ||
                (hasCargo === bestHasCargo && (
                    dist < bestDist ||
                    (dist === bestDist && (!best || candidate.id < best.id))
                ));

            if (better) {
                best = candidate;
                bestHasCargo = hasCargo;
                bestDist = dist;
            }
        }
        return best;
    }

    _releaseTruckFromQueues(truckId, now) {
        if (this.harvesterAISystem && this.harvesterAISystem.dockQueues) {
            for (const q of this.harvesterAISystem.dockQueues.values()) {
                q.release(truckId, now);
            }
        }
        for (const q of this.dockQueues.values()) {
            q.release(truckId, now);
        }
    }

    onEntityRemoved(entity) {
        const now = this.world?.simTimeMs ?? 0;
        if (entity.hasComponent(MetalTruckComponent)) {
            this._releaseTruckFromQueues(entity.id, now);
        }
        if (this.dockQueues.has(entity.id)) {
            this.dockQueues.get(entity.id).clear();
            this.dockQueues.delete(entity.id);
        }
    }

    _deliverCargo(truckEntity, truck) {
        const faction = this._getFaction(truckEntity);
        const deliveries = [];
        if (truck.currentLoad > 0 && truck.carriedResourceType) {
            deliveries.push({ type: truck.carriedResourceType, amount: truck.currentLoad });
        }
        if (truck.bonusHeliumLoad > 0) {
            deliveries.push({ type: "helium", amount: truck.bonusHeliumLoad });
        }

        for (const { type, amount } of deliveries) {
            this.stats.totalDelivered += amount;
            this.stats.deliveredByType[type] = (this.stats.deliveredByType[type] || 0) + amount;
            if (this.matchState && faction && type in (this.matchState.resources?.[faction] || {})) {
                const { x, y } = truckEntity.getComponent(TransformComponent);
                deliverAt(this.matchState, faction, x, y, type, amount);
            }
            if (typeof this.onEvent === "function") {
                this.onEvent({
                    type: "mine-truck:delivered",
                    entityId: truckEntity.id,
                    faction,
                    resourceType: type,
                    amount
                });
            }
        }

        if (deliveries.length > 0) {
            this.stats.tripsCompleted += 1;
        }
        truck.currentLoad = 0;
        truck.carriedResourceType = null;
        truck.bonusHeliumLoad = 0;
    }

    _stepTruck(entity, now) {
        const truck = entity.getComponent(MetalTruckComponent);
        const tr = entity.getComponent(TransformComponent);
        const move = entity.getComponent(MovementComponent);
        if (!truck || !tr || !move) return;
        if (!sideOf(entity) || entity.getComponent(UnitComponent)?.commanderless) {
            this._releaseTruckFromQueues(entity.id, now);
            truck.targetExtractorId = null;
            truck.driveOrder = null;
            truck.state = "idle";
            move.stop();
            return;
        }
        this.applyTruckRules(truck);
        if (isUnderOrders(entity, move)) {
            // The player drives: pick the work up again from where they leave the truck
            this._releaseTruckFromQueues(entity.id, now);
            truck.targetExtractorId = null;
            truck.driveOrder = null;
            truck.dockQueueSlot = -1;
            truck.unloadProgress = 0;
            truck.unloadPhase = null;
            truck.state = truck.isFull() ? "returning" : "seeking";
            return;
        }

        switch (truck.state) {
        case "seeking":
        case "waiting_for_extractor": {
            const extractor = this.findBestExtractor(entity);
            if (extractor) {
                truck.targetExtractorId = extractor.id;
                truck.state = "moving_to_extractor";
                const etr = extractor.getComponent(TransformComponent);
                driveTo(truck, move, etr.x, etr.y, now);
            } else if (!truck.isEmpty()) {
                truck.state = "returning";
            } else {
                truck.targetExtractorId = null;
                truck.state = "waiting_for_extractor";
                const base = this.findNearestRefinery(entity);
                if (base) {
                    const dock = this._findDock(entity, base) ?? this._getDockQueue(base).geometry;
                    waitBesideDock(entity, truck, base, dock, this.tileSize, now);
                } else {
                    move.stop();
                }
            }
            break;
        }

        case "moving_to_extractor": {
            const extractor = truck.targetExtractorId ? this.world.getEntityById(truck.targetExtractorId) : null;
            if (!canTruckLoadFromExtractor(entity, extractor) || getLandExtractorInfo(extractor).component.isSpent?.()) {
                truck.targetExtractorId = null;
                move.stop();
                truck.state = !truck.isEmpty() ? "returning" : "seeking";
                break;
            }
            const etr = extractor.getComponent(TransformComponent);
            const dist = Math.hypot(tr.x - etr.x, tr.y - etr.y);
            if (dist <= truck.pickupRadius) {
                move.stop();
                truck.state = "loading";
            } else {
                driveTo(truck, move, etr.x, etr.y, now);
            }
            break;
        }

        case "loading": {
            const extractor = truck.targetExtractorId ? this.world.getEntityById(truck.targetExtractorId) : null;
            if (!canTruckLoadFromExtractor(entity, extractor)) {
                truck.targetExtractorId = null;
                truck.state = !truck.isEmpty() ? "returning" : "seeking";
                break;
            }
            if (truck.isFull()) {
                truck.state = "returning";
                break;
            }
            const info = getLandExtractorInfo(extractor);
            const hasMore = (info.component.storedAmount || 0) > 0 || (info.component.heliumStored || 0) > 0;
            if (!hasMore) {
                // The store is empty: haul what was loaded, wait for more, or leave a spent finite mine
                if (!truck.isEmpty()) {
                    truck.state = "returning";
                } else if (info.component.isSpent?.()) {
                    truck.targetExtractorId = null;
                    truck.state = "seeking";
                }
                break;
            }
            if (truck.canLoad(now)) {
                transferFromExtractorToTruck(info.component, truck, now);
                if (truck.isFull()) {
                    truck.state = "returning";
                }
            }
            break;
        }

        case "returning":
        case "waiting_for_refinery": {
            let refinery = truck.homeRefineryId ? this.world.getEntityById(truck.homeRefineryId) : null;
            // A better kind of drop-off, such as the first refinery, takes over from the headquarters
            if (!this._isValidRefinery(entity, refinery)
                || refinery.getComponent(BuildingComponent).buildingType !== truck.dropoffTypes[0]
                || !this._findDock(entity, refinery)) {
                refinery = this.findNearestRefinery(entity);
                truck.homeRefineryId = refinery ? refinery.id : null;
            }
            if (!refinery) {
                truck.state = "waiting_for_refinery";
                move.stop();
                break;
            }
            if (distanceToEdge(tr, refinery) <= truck.dropoffRadius) {
                move.stop();
                if (truck.isEmpty()) {
                    truck.state = "seeking";
                    break;
                }
                const queue = this._getDockQueue(refinery);
                const req = queue.requestDock(entity.id, truck.carriedResourceType || "steel", now, {
                    durationMs: truck.unloadTime
                });
                if (req.status === "docked") {
                    truck.state = "unloading";
                    truck.unloadStartTime = queue.active.startTime;
                    truck.unloadProgress = req.progress;
                    truck.unloadPhase = req.phase;
                    truck.dockQueueSlot = -1;
                } else if (req.status === "queued") {
                    truck.state = "queued_for_dock";
                    truck.dockQueueSlot = req.slot;
                    truck.unloadProgress = 0;
                    truck.unloadPhase = null;
                } else {
                    truck.state = "waiting_for_refinery";
                }
            } else {
                const { dockPoint } = this._findDock(entity, refinery) ?? this._getDockQueue(refinery).geometry;
                driveTo(truck, move, dockPoint.x, dockPoint.y, now);
            }
            break;
        }

        case "queued_for_dock": {
            const refinery = truck.homeRefineryId ? this.world.getEntityById(truck.homeRefineryId) : null;
            if (!this._isValidRefinery(entity, refinery)) {
                this._releaseTruckFromQueues(entity.id, now);
                truck.homeRefineryId = null;
                truck.dockQueueSlot = -1;
                truck.state = "returning";
                move.stop();
                break;
            }
            const queue = this._getDockQueue(refinery);
            const pos = queue.getQueuePosition(entity.id);
            if (pos === -1) {
                move.stop();
                truck.state = "unloading";
                truck.unloadStartTime = queue.active?.startTime ?? now;
                truck.unloadProgress = queue.active?.progress ?? 0;
                truck.unloadPhase = queue.active?.phase ?? "docking";
                truck.dockQueueSlot = -1;
            } else if (pos === null) {
                if (distanceToEdge(tr, refinery) <= truck.dropoffRadius) {
                    const req = queue.requestDock(entity.id, truck.carriedResourceType || "steel", now, {
                        durationMs: truck.unloadTime
                    });
                    if (req.status === "docked") {
                        move.stop();
                        truck.state = "unloading";
                        truck.unloadStartTime = queue.active?.startTime ?? now;
                        truck.unloadProgress = queue.active?.progress ?? 0;
                        truck.unloadPhase = queue.active?.phase ?? "docking";
                        truck.dockQueueSlot = -1;
                        break;
                    }
                    if (req.status === "queued") {
                        truck.dockQueueSlot = req.slot;
                        break;
                    }
                }
                truck.state = "returning";
            } else {
                truck.dockQueueSlot = pos;
                const pt = (this._findDock(entity, refinery) ?? queue.geometry).getQueueSlotPoint(pos);
                if (Math.hypot(tr.x - pt.x, tr.y - pt.y) > 4) {
                    driveTo(truck, move, pt.x, pt.y, now);
                } else {
                    move.stop();
                }
            }
            break;
        }

        case "unloading": {
            const refinery = truck.homeRefineryId ? this.world.getEntityById(truck.homeRefineryId) : null;
            if (!this._isValidRefinery(entity, refinery)) {
                this._releaseTruckFromQueues(entity.id, now);
                truck.homeRefineryId = null;
                truck.dockQueueSlot = -1;
                truck.unloadProgress = 0;
                truck.unloadPhase = null;
                truck.state = "returning";
                break;
            }
            const queue = this._getDockQueue(refinery);
            if (!queue.active || queue.active.entityId !== entity.id) {
                const req = queue.requestDock(
                    entity.id,
                    truck.carriedResourceType || "steel",
                    Number.isFinite(truck.unloadStartTime) ? truck.unloadStartTime : now,
                    { durationMs: truck.unloadTime }
                );
                if (req.status === "queued") {
                    truck.state = "queued_for_dock";
                    truck.dockQueueSlot = req.slot;
                    break;
                }
                if (req.status === "rejected") {
                    truck.state = "waiting_for_refinery";
                    break;
                }
            }
            const status = queue.updateUnload(now);
            if (!status) {
                truck.state = "returning";
                break;
            }
            truck.unloadProgress = status.progress;
            truck.unloadPhase = status.phase;
            if (!status.completed) break;

            this._deliverCargo(entity, truck);
            queue.release(entity.id, now);
            truck.unloadProgress = 0;
            truck.unloadPhase = null;
            truck.dockQueueSlot = -1;
            truck.state = "seeking";
            break;
        }

        default:
            truck.state = truck.isEmpty() ? "seeking" : "returning";
            break;
        }
    }

    update() {
        if (!this.world) return;
        const now = this.world.simTimeMs ?? 0;
        const trucks = Array.from(this.entities)
            .filter((e) => e && e.active && !e.destroyed && e.hasComponent(MetalTruckComponent))
            .sort((a, b) => a.id - b.id);
        for (const entity of trucks) {
            this._stepTruck(entity, now);
        }
    }

    /** The map grew: docks stand on the same ground, and waiting trucks join them again. */
    shiftPosition() {
        this.dockQueues.clear();
    }

    destroy() {
        super.destroy();
        for (const q of this.dockQueues.values()) q.clear();
        this.dockQueues.clear();
    }
}

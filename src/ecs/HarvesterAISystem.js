import { System } from "./System.js";
import {
    TransformComponent,
    MovementComponent,
    BuildingComponent,
    UnitComponent
} from "./Component.js";
import { HarvesterComponent, ResourceNodeComponent } from "./ResourceComponents.js";
import { DEFAULT_UNLOAD_ANIMATION_MS } from "./economy/RefineryDockQueue.js";
import {
    CARGO_STEPS,
    TIP_PHASES,
    canVehicleTip,
    computeBackUpApproachPoint,
    computeFillLevel,
    computePortionRelease,
    computeTipState,
    createCargoProgressState,
    dockProgressToEmptying,
    emitCargoPortion,
    resetUnloadProgress,
    scaleUnloadDurationMs,
    transitionCargoStep
} from "./economy/cargoSteps.js";
import { beginDockExit, canReach, chooseReachableDropoff, findDock, stepDockExit, waitBesideDock } from "./economy/dockAccess.js";
import { createDockQueue, distanceToEdge, driveTo, dropoffRank, isUnderOrders } from "./economy/haulage.js";
import { forgetTrouble, giveUp, isAvoided, watch, withoutAvoided } from "./economy/stuckHaulers.js";
import { addCredits } from "../game/matchState.js";
import { deliverAt } from "../game/baseStocks.js";
import { workLightSpeedMultiplier } from "../game/baseLights.js";
import { DEFAULT_TILE_SIZE, worldBounds } from "../map/TileMap.js";
import { isUnitPanicking } from "./emotion/panic.js";
import { isAutoWorkEnabled } from "./economy/workVehicleRules.js";
import { sideOf } from "./combat/targeting.js";
import { SpatialHashGrid } from "../utils/QuadTree.js";
import { log } from "../utils/logger.js";

/** A crystal it got stuck on the way to: the ones this near, in tiles, are no better. */
const SAME_FIELD = 6;

/** How near its middle has to come to a crystal: a wide harvester works the tiles beside it, where it can't always drive. */
function reachOf(node, { navWidth }) {
    return node.harvestRadius + (navWidth - 1) * DEFAULT_TILE_SIZE;
}

/**
 * Harvester AI System - manages autonomous gathering loops (EC02).
 *
 * Cycle: seeking -> moving_to_resource -> harvesting -> returning -> unloading -> seeking.
 * Each harvester only gathers resource types listed in its `resourceTypes` data
 * and only unloads at same-faction buildings matching `dropoffTypes`, so crystal
 * harvesters (EC02), grain trucks (HM03), and metal trucks (HM04) share this loop.
 * Handles lost/depleted fields and destroyed refineries without stalling or dropping cargo.
 */
/** Past this many tiles the nearest crystal is in another field, and the way on to a refinery counts too (M56). */
export const FIELD_SWITCH_TILES = 10;

/**
 * Of `candidates` ([{ nodeData: { x, y }, dist }]), the node with the shortest
 * way there plus on to the nearest of `refineries` ([{ x, y }]). Ties keep the
 * order given. Pure, for tests.
 */
export function pickFieldByRoundTrip(candidates, refineries) {
    let best = null;
    let bestCost = Infinity;
    for (const { nodeData, dist } of candidates) {
        let back = Infinity;
        for (const r of refineries) back = Math.min(back, Math.hypot(nodeData.x - r.x, nodeData.y - r.y));
        const cost = dist + back;
        if (cost < bestCost) {
            bestCost = cost;
            best = nodeData;
        }
    }
    return best;
}

/** Own harvesters waiting with no crystal in reach: { ids, x, y } or null (M56, EC52). */
export function harvestersWithoutCrystal(entities, side, sideOfEntity) {
    const ids = [];
    let x = 0;
    let y = 0;
    for (const e of entities) {
        if (!e?.active || e.destroyed) continue;
        const h = e.getComponent?.(HarvesterComponent);
        if (!h?.noCrystalInReach || sideOfEntity(e) !== side) continue;
        const t = e.getComponent(TransformComponent);
        ids.push(e.id);
        x += t?.x ?? 0;
        y += t?.y ?? 0;
    }
    return ids.length > 0 ? { ids, x: x / ids.length, y: y / ids.length } : null;
}

export class HarvesterAISystem extends System {
    constructor(world, economyManager = null, tileMap = null, options = {}) {
        super(world);
        this.priority = 4; // Run after pathfinding, before rendering
        this.requiredComponents = [HarvesterComponent, TransformComponent, MovementComponent];

        const { width, height } = worldBounds(tileMap);
        this.resourceSpatialGrid = new SpatialHashGrid(width, height, 128);
        this.refinerySpatialGrid = new SpatialHashGrid(width, height, 256);

        this.resourceNodes = new Map(); // entityId -> nodeData
        this.refineries = new Map(); // entityId -> refineryData
        this.dockQueues = new Map(); // refineryEntityId -> RefineryDockQueue
        this.economyManager = economyManager;
        this.matchState = options.matchState || null;
        this.pathfinding = options.pathfinding || null;
        this.tileSize = options.tileSize ?? tileMap?.tileSize ?? 48;
        this.defaultUnloadDurationMs = options.defaultUnloadDurationMs ?? DEFAULT_UNLOAD_ANIMATION_MS;
        this.cargoEvents = [];
        this.onCargoEvent = typeof options.onCargoEvent === "function" ? options.onCargoEvent : null;

        /** How much of a field makes one crystal in the stock. A field and a load count in hundreds, prices in ones. */
        this.crystalFieldUnits = options.crystalFieldUnits > 0 ? options.crystalFieldUnits : 1;

        this.updateInterval = options.updateInterval ?? 200;
        this.lastUpdate = -this.updateInterval;
        this.maxHarvestersPerFrame = options.maxHarvestersPerFrame ?? 16;
        this.harvesterUpdateQueue = [];

        this.performanceStats = {
            harvestersProcessed: 0,
            pathfindingRequests: 0,
            resourceSearches: 0,
            averageProcessingTime: 0,
            economicEfficiency: 0
        };

        this.economicStats = {
            totalCreditsHarvested: 0,
            totalDelivered: 0,
            deliveredByType: {},
            totalHarvestOperations: 0,
            activeHarvesters: 0,
            idleHarvesters: 0
        };
    }

    /**
     * Accept harvesters, resource nodes, and buildings so `world.refreshEntity`
     * automatically registers and unregisters every participant.
     */
    matchesEntity(entity) {
        if (!entity || !entity.hasComponent(TransformComponent)) return false;
        if (
            entity.hasComponent(HarvesterComponent) &&
            entity.hasComponent(MovementComponent)
        ) {
            return true;
        }
        if (entity.hasComponent(ResourceNodeComponent)) return true;
        if (entity.hasComponent(BuildingComponent)) return true;
        return false;
    }

    onEntityAdded(entity) {
        if (entity.hasComponent(ResourceNodeComponent)) {
            this.registerResourceNode(entity);
        }

        if (entity.hasComponent(BuildingComponent)) {
            this.registerRefinery(entity);
        }

        if (entity.hasComponent(HarvesterComponent)) {
            const harvester = entity.getComponent(HarvesterComponent);
            if (harvester.state === "idle") {
                harvester.state = "seeking";
            }
            if (!harvester.homeRefineryId) {
                this.assignNearestRefinery(entity);
            }
        }
    }

    onEntityRemoved(entity) {
        if (this.resourceNodes.has(entity.id)) {
            this.unregisterResourceNode(entity);
        }

        if (this.refineries.has(entity.id)) {
            this.unregisterRefinery(entity);
        }

        if (entity.hasComponent(HarvesterComponent)) {
            const harvester = entity.getComponent(HarvesterComponent);
            const now = this.world?.simTimeMs ?? 0;
            for (const queue of this.dockQueues.values()) {
                queue.release(entity.id, now);
            }
            harvester.dockQueueSlot = -1;
            harvester.unloadProgress = 0;
            harvester.unloadPhase = null;
            if (harvester.targetResourceNode && harvester.targetResourceNode.release) {
                harvester.targetResourceNode.release(entity.id);
            }
            harvester.targetResourceNode = null;
            harvester.isAtResource = false;
        }
    }

    registerResourceNode(entity) {
        if (this.resourceNodes.has(entity.id)) return;
        const transform = entity.getComponent(TransformComponent);
        const resourceComponent = entity.getComponent(ResourceNodeComponent);
        if (!transform || !resourceComponent) return;

        const nodeData = {
            entity,
            transform,
            resource: resourceComponent,
            x: transform.x,
            y: transform.y,
            bounds: { width: 64, height: 64 }
        };
        this.resourceNodes.set(entity.id, nodeData);
        this.resourceSpatialGrid.insert(nodeData);
        log.debug(`Registered resource node ${entity.id} (${resourceComponent.resourceType})`);
    }

    unregisterResourceNode(entity) {
        const nodeData = this.resourceNodes.get(entity.id);
        if (!nodeData) return;
        this.resourceSpatialGrid.remove(nodeData);
        this.resourceNodes.delete(entity.id);

        // Detach any harvester currently targeting the lost resource node
        for (const other of this.entities) {
            const h = other.getComponent(HarvesterComponent);
            if (h && h.targetResourceNode === nodeData.resource) {
                h.targetResourceNode = null;
                h.isAtResource = false;
                if (h.state === "moving_to_resource" || h.state === "harvesting") {
                    h.state = h.isFull() ? "returning" : "seeking";
                    const m = other.getComponent(MovementComponent);
                    if (m) m.stop();
                }
            }
        }
    }

    registerRefinery(entity) {
        if (this.refineries.has(entity.id)) return;
        const transform = entity.getComponent(TransformComponent);
        const building = entity.getComponent(BuildingComponent);
        if (!transform || !building) return;

        const refineryData = {
            entity,
            transform,
            building,
            x: transform.x,
            y: transform.y,
            bounds: { width: 96, height: 96 }
        };
        this.refineries.set(entity.id, refineryData);
        this.refinerySpatialGrid.insert(refineryData);
        this.dockQueues.set(entity.id, createDockQueue(entity, {
            tileSize: this.tileSize,
            unloadDurationMs: this.defaultUnloadDurationMs
        }));
        log.debug(`Registered drop-off building ${entity.id} (${building.buildingType})`);
    }

    unregisterRefinery(entity) {
        const refineryData = this.refineries.get(entity.id);
        if (!refineryData) return;
        this.refinerySpatialGrid.remove(refineryData);
        this.refineries.delete(entity.id);
        const queue = this.dockQueues.get(entity.id);
        if (queue) {
            queue.clear();
            this.dockQueues.delete(entity.id);
        }

        // Clear references on harvesters whose home refinery was lost
        for (const other of this.entities) {
            const h = other.getComponent(HarvesterComponent);
            if (h && h.homeRefineryId === entity.id) {
                h.homeRefineryId = null;
                if (h.state === "unloading" || h.state === "queued_for_dock") {
                    h.state = "returning";
                    h.unloadProgress = 0;
                    h.unloadPhase = null;
                    h.dockQueueSlot = -1;
                }
            }
        }
    }

    getDockQueue(refineryId) {
        return this.dockQueues.get(refineryId) ?? null;
    }

    /** Where the harvester drives up to a drop-off, or null when buildings or terrain shut it off. */
    findDock(entity, refinery) {
        return findDock(entity, refinery, this.dockQueues.get(refinery.id).geometry, this.pathfinding?.nav);
    }

    _getFaction(entity) {
        const unit = entity.getComponent(UnitComponent);
        if (unit && (unit.playerId || unit.faction)) return unit.playerId || unit.faction;
        const building = entity.getComponent(BuildingComponent);
        if (building && (building.playerId || building.faction)) return building.playerId || building.faction;
        return null;
    }

    _isValidRefineryFor(harvesterEntity, refineryEntity) {
        if (!refineryEntity || !refineryEntity.active || refineryEntity.destroyed) return false;
        if (!this.refineries.has(refineryEntity.id)) return false;

        const harvester = harvesterEntity.getComponent(HarvesterComponent);
        const building = refineryEntity.getComponent(BuildingComponent);
        if (!harvester || !building || building.constructing || building.empty) return false;
        if (!harvester.acceptsDropoff(building)) return false;

        const hFaction = sideOf(harvesterEntity);
        const bFaction = sideOf(refineryEntity);
        if (!hFaction || !bFaction || hFaction !== bFaction) return false;
        return true;
    }

    /**
     * The nearest crystal it can drive to. One of a field it got stuck on the way to comes after all others,
     * and not at all while it has a load to bring home. When it can drive to none, the nearest.
     */
    findNearestResourceNode(entity, maxDistance = null) {
        const transform = entity.getComponent(TransformComponent);
        const harvester = entity.getComponent(HarvesterComponent);
        if (!transform || !harvester) return null;

        const radius = maxDistance ?? harvester.searchRadius ?? 2000;
        const nearbyNodes = this.resourceSpatialGrid.queryRadius(transform.x, transform.y, radius);

        let nearestNode = null;
        let nearestDistance = Infinity;
        let nearestRank = Infinity;
        const now = this.world?.simTimeMs ?? 0;
        const ranked = [];

        for (const nodeData of nearbyNodes) {
            const nodeEntity = nodeData.entity;
            const res = nodeData.resource;
            if (!nodeEntity || !nodeEntity.active || nodeEntity.destroyed) continue;
            if (!harvester.acceptsResource(res.resourceType)) continue;
            if (!res.canHarvest() || (res.occupied && res.reservedBy !== entity.id)) continue;

            const dist = Math.hypot(nodeData.x - transform.x, nodeData.y - transform.y);
            const isCloser = dist < nearestDistance || (dist === nearestDistance && nodeEntity.id < nearestNode.entity.id);
            let rank = isAvoided(harvester, nodeData, now) ? 1 : 0;
            if (rank === 1 && !harvester.isEmpty()) continue;
            if (rank === 0) ranked.push({ nodeData, dist });
            if (rank > nearestRank || (rank === nearestRank && !isCloser)) continue;
            if (!canReach(entity, nodeData.x, nodeData.y, this.pathfinding?.nav)) rank = 2;
            if (rank < nearestRank || (rank === nearestRank && isCloser)) {
                nearestRank = rank;
                nearestDistance = dist;
                nearestNode = nodeData;
            }
        }

        // Its field is bare (M56): of the fields in reach, take the one with the shortest way there and
        // on to a refinery of its own, so it works a field beside a second base rather than drive home
        if (nearestNode && nearestRank === 0 && nearestDistance > FIELD_SWITCH_TILES * this.tileSize) {
            const refineries = this.ownRefineryPositions(entity);
            if (refineries.length > 0) {
                const nav = this.pathfinding?.nav;
                const reachable = ranked.filter(({ nodeData }) => canReach(entity, nodeData.x, nodeData.y, nav));
                const choice = pickFieldByRoundTrip(reachable, refineries);
                if (choice) nearestNode = choice;
            }
        }

        this.performanceStats.resourceSearches++;
        return nearestNode?.entity || null;
    }

    /** Where this harvester's own finished refineries stand: [{ x, y }]. */
    ownRefineryPositions(entity) {
        const out = [];
        for (const data of this.refineries.values()) {
            if (this._isValidRefineryFor(entity, data.entity)) out.push({ x: data.x, y: data.y });
        }
        return out;
    }

    findNearestRefinery(entity, maxDistance = 4000) {
        const transform = entity.getComponent(TransformComponent);
        if (!transform) return null;

        const nearby = this.refinerySpatialGrid.queryRadius(transform.x, transform.y, maxDistance);
        const candidates = nearby
            .filter((refinery) => this._isValidRefineryFor(entity, refinery.entity))
            .map(({ entity: found, building, x, y }) => ({
                entity: found,
                id: found.id,
                type: building.buildingType,
                isDropoff: building.isDropoff,
                isHeadquarters: building.isHeadquarters,
                x,
                y
            }));
        const harvester = entity.getComponent(HarvesterComponent);
        const isReachable = (refinery) => this.findDock(entity, refinery);
        const best = chooseReachableDropoff(
            withoutAvoided(candidates, harvester, this.world?.simTimeMs ?? 0, isReachable),
            transform,
            harvester.dropoffTypes,
            isReachable
        );
        return best ? best.entity : null;
    }

    assignNearestRefinery(entity) {
        const harvester = entity.getComponent(HarvesterComponent);
        const nearest = this.findNearestRefinery(entity);
        if (harvester && nearest) {
            harvester.homeRefineryId = nearest.id;
        }
        return nearest;
    }

    seekResourceBehavior(entity) {
        const harvester = entity.getComponent(HarvesterComponent);
        const movement = entity.getComponent(MovementComponent);
        const now = this.world?.simTimeMs ?? 0;

        if (stepDockExit(entity, harvester, this.tileSize, now)) return;
        if (!harvester.canSearch(now)) return;

        const resourceEntity = this.findNearestResourceNode(entity);
        if (resourceEntity) harvester.noCrystalInReach = false;
        if (resourceEntity) {
            const res = resourceEntity.getComponent(ResourceNodeComponent);
            if (res && res.reserve(entity.id)) {
                harvester.targetResourceNode = res;
                harvester.isAtResource = false;
                harvester.state = "moving_to_resource";
                harvester.cargoState ??= createCargoProgressState();
                transitionCargoStep(this, entity, harvester.cargoState, CARGO_STEPS.ARRIVING, {
                    cargoType: res.resourceType || harvester.resourceTypes[0] || "crystal",
                    fillLevel: computeFillLevel(harvester.currentLoad, harvester.maxCapacity),
                    reversing: false
                });

                const resTransform = resourceEntity.getComponent(TransformComponent);
                driveTo(harvester, movement, resTransform.x, resTransform.y, now);
            }
        } else if (harvester.currentLoad > 0) {
            // No remaining matching fields, but we are carrying cargo — bring it home!
            harvester.state = "returning";
        } else {
            // Nothing within its search range: it waits, and the player is told (M56, EC52)
            harvester.noCrystalInReach = true;
            harvester.progress = null;
            const base = this.findNearestRefinery(entity);
            if (base) {
                const dock = this.findDock(entity, base) ?? this.dockQueues.get(base.id).geometry;
                waitBesideDock(entity, harvester, base, dock, this.tileSize, now, {
                    nav: this.pathfinding?.nav,
                    tileMap: this.pathfinding?.tileMap
                });
            }
        }

        harvester.updateSearchTime(now);
    }

    movingToResourceBehavior(entity) {
        const harvester = entity.getComponent(HarvesterComponent);
        const transform = entity.getComponent(TransformComponent);
        const movement = entity.getComponent(MovementComponent);

        const resourceEntity = this.findEntityByResourceComponent(harvester.targetResourceNode);
        if (!resourceEntity || !resourceEntity.active || !harvester.targetResourceNode?.canHarvest()) {
            if (harvester.targetResourceNode && harvester.targetResourceNode.release) {
                harvester.targetResourceNode.release(entity.id);
            }
            harvester.targetResourceNode = null;
            harvester.isAtResource = false;
            harvester.state = harvester.isFull() ? "returning" : "seeking";
            movement.stop();
            return;
        }

        const resTransform = resourceEntity.getComponent(TransformComponent);
        const distance = Math.hypot(transform.x - resTransform.x, transform.y - resTransform.y);
        const now = this.world?.simTimeMs ?? 0;
        harvester.cargoState ??= createCargoProgressState();
        if (distance <= reachOf(harvester.targetResourceNode, movement)) {
            movement.stop();
            forgetTrouble(harvester, resTransform);
            transitionCargoStep(this, entity, harvester.cargoState, CARGO_STEPS.FILLING, {
                cargoType: harvester.targetResourceNode.resourceType || harvester.resourceTypes[0] || "crystal",
                fillLevel: computeFillLevel(harvester.currentLoad, harvester.maxCapacity),
                reversing: false
            });
            harvester.startHarvesting(harvester.targetResourceNode);
        } else if (watch(entity, harvester, now)) {
            giveUp(entity, harvester, resTransform, now, SAME_FIELD);
            harvester.targetResourceNode.release(entity.id);
            harvester.targetResourceNode = null;
            harvester.state = "seeking";
        } else {
            if (distance <= reachOf(harvester.targetResourceNode, movement) + this.tileSize * 1.2) {
                transitionCargoStep(this, entity, harvester.cargoState, CARGO_STEPS.BACKING_UP, {
                    cargoType: harvester.targetResourceNode.resourceType || harvester.resourceTypes[0] || "crystal",
                    fillLevel: computeFillLevel(harvester.currentLoad, harvester.maxCapacity),
                    reversing: true
                });
            }
            driveTo(harvester, movement, resTransform.x, resTransform.y, now);
        }
    }

    harvestBehavior(entity) {
        const harvester = entity.getComponent(HarvesterComponent);
        const transform = entity.getComponent(TransformComponent);
        const movement = entity.getComponent(MovementComponent);

        const resourceEntity = this.findEntityByResourceComponent(harvester.targetResourceNode);
        if (!resourceEntity || !resourceEntity.active || !harvester.targetResourceNode?.canHarvest()) {
            if (harvester.targetResourceNode && harvester.targetResourceNode.release) {
                harvester.targetResourceNode.release(entity.id);
            }
            harvester.targetResourceNode = null;
            harvester.isAtResource = false;
            movement.stop();
            harvester.state = harvester.isFull()
                ? "returning"
                : (harvester.currentLoad > 0 && !this.findNearestResourceNode(entity) ? "returning" : "seeking");
            return;
        }

        if (!harvester.isAtResource) {
            const resTransform = resourceEntity.getComponent(TransformComponent);
            const distance = Math.hypot(transform.x - resTransform.x, transform.y - resTransform.y);
            if (distance <= reachOf(harvester.targetResourceNode, movement)) {
                movement.stop();
                harvester.startHarvesting(harvester.targetResourceNode);
            } else {
                harvester.state = "moving_to_resource";
                driveTo(harvester, movement, resTransform.x, resTransform.y, this.world?.simTimeMs ?? 0);
                return;
            }
        }

        const now = this.world?.simTimeMs ?? 0;
        harvester.cargoState ??= createCargoProgressState();
        if (harvester.state === "harvesting" && harvester.canHarvest(now)) {
            const gathered = harvester.completeHarvest();
            if (gathered > 0) {
                this.economicStats.totalCreditsHarvested += gathered;
                this.economicStats.totalHarvestOperations++;
            }
            const fill = computeFillLevel(harvester.currentLoad, harvester.maxCapacity);
            harvester.cargoState.fillLevel = fill;
            harvester.cargoState.cargoType = harvester.carriedResourceType || harvester.resourceTypes[0] || "crystal";
            if (harvester.state === "returning") {
                transitionCargoStep(this, entity, harvester.cargoState, CARGO_STEPS.CLOSING, { fillLevel: fill, reversing: false });
                transitionCargoStep(this, entity, harvester.cargoState, CARGO_STEPS.DRIVING_LOADED, { fillLevel: fill, reversing: false });
            }
        }
    }

    /** Stuck on the way to a refinery or in its line: from the next step on it looks for another one, or another way. */
    _isStuck(entity, harvester, refinery) {
        const now = this.world?.simTimeMs ?? 0;
        const queue = this.dockQueues.get(refinery.id) ?? null;
        if (!watch(entity, harvester, now, { building: refinery, queue })) return false;
        giveUp(entity, harvester, refinery.getComponent(TransformComponent), now);
        queue?.release(entity.id, now);
        harvester.homeRefineryId = null;
        harvester.dockQueueSlot = -1;
        harvester.state = "returning";
        return true;
    }

    returnBehavior(entity) {
        const harvester = entity.getComponent(HarvesterComponent);
        const transform = entity.getComponent(TransformComponent);
        const movement = entity.getComponent(MovementComponent);

        let refinery = harvester.homeRefineryId
            ? this.world.getEntityById(harvester.homeRefineryId)
            : null;
        // A better kind of drop-off, such as the first refinery, takes over from the headquarters
        if (!this._isValidRefineryFor(entity, refinery)
            || dropoffRank(refinery.getComponent(BuildingComponent), harvester.dropoffTypes) !== 0
            || !this.findDock(entity, refinery)) {
            refinery = this.findNearestRefinery(entity);
            harvester.homeRefineryId = refinery ? refinery.id : null;
        }

        if (!refinery) {
            // Hold cargo safely until a compatible refinery is built
            harvester.state = "waiting_for_refinery";
            harvester.progress = null;
            movement.stop();
            return;
        }
        if (this._isStuck(entity, harvester, refinery)) return;

        if (distanceToEdge(transform, refinery) <= harvester.dropoffRadius) {
            movement.stop();
            if (harvester.isEmpty()) {
                harvester.unloadProgress = 0;
                harvester.unloadPhase = null;
                harvester.dockQueueSlot = -1;
                harvester.state = "seeking";
                return;
            }
            const queue = this.dockQueues.get(refinery.id);
            const now = this.world?.simTimeMs ?? 0;
            const resourceType = harvester.carriedResourceType || harvester.resourceTypes[0] || "crystal";
            const unloadMult = workLightSpeedMultiplier(this.world, this.matchState, refinery, { tileSize: this.tileSize });
            const unloadDuration = Math.round(scaleUnloadDurationMs(harvester.unloadTime, harvester.currentLoad, harvester.maxCapacity) / unloadMult);
            harvester.cargoState ??= createCargoProgressState();
            const stagePt = queue
                ? computeBackUpApproachPoint(queue.geometry.dockPoint, queue.geometry.approachDir, this.tileSize)
                : null;
            if (stagePt) {
                transitionCargoStep(this, entity, harvester.cargoState, CARGO_STEPS.BACKING_UP, {
                    cargoType: resourceType,
                    fillLevel: computeFillLevel(harvester.currentLoad, harvester.maxCapacity),
                    reversing: true
                });
            }
            if (!queue) {
                harvester.startUnloading();
                harvester.unloadStartTime = now;
                harvester.unloadProgress = 0;
                harvester.unloadPhase = "docking";
                harvester.dockQueueSlot = -1;
                harvester.cargoState.unloadInitialLoad = harvester.currentLoad;
                harvester.cargoState.unloadDelivered = 0;
                harvester.cargoState.unloadPortionsDelivered = 0;
                harvester.cargoState.unloadStockDelivered = 0;
                transitionCargoStep(this, entity, harvester.cargoState, CARGO_STEPS.DOCKING, {
                    cargoType: resourceType,
                    fillLevel: computeFillLevel(harvester.currentLoad, harvester.maxCapacity),
                    reversing: false
                });
                return;
            }
            const request = queue.requestDock(entity.id, resourceType, now, {
                durationMs: unloadDuration
            });
            if (request.status === "docked") {
                harvester.startUnloading();
                harvester.unloadStartTime = queue.active.startTime;
                harvester.unloadProgress = request.progress;
                harvester.unloadPhase = request.phase;
                harvester.dockQueueSlot = -1;
                harvester.cargoState.unloadInitialLoad = harvester.currentLoad;
                harvester.cargoState.unloadDelivered = 0;
                harvester.cargoState.unloadPortionsDelivered = 0;
                harvester.cargoState.unloadStockDelivered = 0;
                transitionCargoStep(this, entity, harvester.cargoState, CARGO_STEPS.DOCKING, {
                    cargoType: resourceType,
                    fillLevel: computeFillLevel(harvester.currentLoad, harvester.maxCapacity),
                    reversing: false
                });
            } else if (request.status === "queued") {
                harvester.state = "queued_for_dock";
                harvester.dockQueueSlot = request.slot;
                harvester.unloadProgress = 0;
                harvester.unloadPhase = null;
            } else {
                harvester.state = "waiting_for_refinery";
                harvester.dockQueueSlot = -1;
                harvester.unloadProgress = 0;
                harvester.unloadPhase = null;
            }
            return;
        }

        harvester.cargoState ??= createCargoProgressState();
        transitionCargoStep(this, entity, harvester.cargoState, CARGO_STEPS.DRIVING_LOADED, {
            cargoType: harvester.carriedResourceType || harvester.resourceTypes[0] || "crystal",
            fillLevel: computeFillLevel(harvester.currentLoad, harvester.maxCapacity),
            reversing: false
        });
        const { dockPoint } = this.findDock(entity, refinery) ?? this.dockQueues.get(refinery.id).geometry;
        driveTo(harvester, movement, dockPoint.x, dockPoint.y, this.world?.simTimeMs ?? 0);
    }

    queuedForDockBehavior(entity) {
        const harvester = entity.getComponent(HarvesterComponent);
        const transform = entity.getComponent(TransformComponent);
        const movement = entity.getComponent(MovementComponent);
        const refinery = harvester.homeRefineryId
            ? this.world.getEntityById(harvester.homeRefineryId)
            : null;
        const queue = refinery ? this.dockQueues.get(refinery.id) : null;
        const now = this.world?.simTimeMs ?? 0;

        if (!this._isValidRefineryFor(entity, refinery) || !queue) {
            if (queue) queue.release(entity.id, now);
            harvester.homeRefineryId = null;
            harvester.dockQueueSlot = -1;
            harvester.unloadProgress = 0;
            harvester.unloadPhase = null;
            harvester.state = "returning";
            movement.stop();
            return;
        }

        if (harvester.isEmpty()) {
            queue.release(entity.id, now);
            harvester.dockQueueSlot = -1;
            harvester.unloadProgress = 0;
            harvester.unloadPhase = null;
            harvester.state = "seeking";
            movement.stop();
            return;
        }

        if (this._isStuck(entity, harvester, refinery)) return;

        const position = queue.getQueuePosition(entity.id);
        if (position === -1) {
            movement.stop();
            harvester.state = "unloading";
            harvester.unloadStartTime = queue.active?.startTime ?? now;
            harvester.unloadProgress = queue.active?.progress ?? 0;
            harvester.unloadPhase = queue.active?.phase ?? "docking";
            harvester.dockQueueSlot = -1;
            return;
        }

        if (position === null) {
            const resourceType = harvester.carriedResourceType || harvester.resourceTypes[0] || "crystal";
            const unloadMult = workLightSpeedMultiplier(this.world, this.matchState, refinery, { tileSize: this.tileSize });
            const request = queue.requestDock(entity.id, resourceType, now, {
                durationMs: Math.round(scaleUnloadDurationMs(harvester.unloadTime, harvester.currentLoad, harvester.maxCapacity) / unloadMult)
            });
            if (request.status === "docked") {
                movement.stop();
                harvester.state = "unloading";
                harvester.unloadStartTime = queue.active?.startTime ?? now;
                harvester.unloadProgress = request.progress;
                harvester.unloadPhase = request.phase;
                harvester.dockQueueSlot = -1;
                return;
            }
            if (request.status === "queued") {
                harvester.dockQueueSlot = request.slot;
            } else {
                harvester.dockQueueSlot = -1;
                harvester.state = "waiting_for_refinery";
                movement.stop();
                return;
            }
        } else {
            harvester.dockQueueSlot = position;
        }

        const slotPoint = (this.findDock(entity, refinery) ?? queue.geometry).getQueueSlotPoint(harvester.dockQueueSlot);
        const dist = Math.hypot(transform.x - slotPoint.x, transform.y - slotPoint.y);
        if (dist > 4) {
            driveTo(harvester, movement, slotPoint.x, slotPoint.y, now);
        } else {
            movement.stop();
        }
    }

    _deliverPortion(entity, harvester, typeKey, amount) {
        if (amount <= 0) return;
        this.economicStats.totalDelivered += amount;
        this.economicStats.deliveredByType[typeKey] =
            (this.economicStats.deliveredByType[typeKey] || 0) + amount;

        const faction = this._getFaction(entity);
        if (this.matchState && faction) {
            if (typeKey in (this.matchState.resources?.[faction] || {})) {
                const { x, y } = entity.getComponent(TransformComponent);
                deliverAt(this.matchState, faction, x, y, typeKey, amount);
            }
            if (harvester.creditsPerUnit > 0 && typeKey === "crystal") {
                addCredits(this.matchState, faction, amount * harvester.creditsPerUnit);
            }
        }
        if (this.economyManager) {
            if (typeof this.economyManager.addResource === "function" && typeKey !== "crystal") {
                this.economyManager.addResource(typeKey, amount);
            }
            if (typeof this.economyManager.addCredits === "function" && typeKey === "crystal") {
                this.economyManager.addCredits(amount * harvester.creditsPerUnit);
            }
        }
    }

    unloadBehavior(entity) {
        const harvester = entity.getComponent(HarvesterComponent);
        const refinery = harvester.homeRefineryId
            ? this.world.getEntityById(harvester.homeRefineryId)
            : null;
        const queue = refinery ? this.dockQueues.get(refinery.id) : null;
        const now = this.world?.simTimeMs ?? 0;
        const cs = (harvester.cargoState ??= createCargoProgressState());
        const typeKey = harvester.carriedResourceType || harvester.resourceTypes[0] || "crystal";
        const unit = entity.getComponent(UnitComponent);
        const tips = canVehicleTip(unit?.unitType || "harvester", typeKey, unit?.faction || "factionA");

        // Refinery destroyed mid-unload: base keeps delivered portions, vehicle keeps the rest
        if (!this._isValidRefineryFor(entity, refinery)) {
            if (queue) queue.release(entity.id, now);
            harvester.homeRefineryId = null;
            harvester.dockQueueSlot = -1;
            harvester.unloadProgress = 0;
            harvester.unloadPhase = null;
            if (tips && cs.tipAngle > 0) {
                cs.tipPhase = TIP_PHASES.LOWERING;
                cs.tipAngle = 0;
            }
            resetUnloadProgress(cs, harvester.currentLoad, harvester.maxCapacity);
            harvester.state = harvester.currentLoad > 0 ? "returning" : "seeking";
            transitionCargoStep(this, entity, cs, harvester.currentLoad > 0 ? CARGO_STEPS.DRIVING_LOADED : CARGO_STEPS.LEAVING, {
                cargoType: harvester.carriedResourceType,
                fillLevel: computeFillLevel(harvester.currentLoad, harvester.maxCapacity),
                reversing: false
            });
            return;
        }

        if (cs.unloadInitialLoad === 0 && harvester.currentLoad > 0) {
            cs.unloadInitialLoad = harvester.currentLoad;
            cs.unloadDelivered = 0;
            cs.unloadPortionsDelivered = 0;
            cs.unloadStockDelivered = 0;
        }

        const unloadMult = workLightSpeedMultiplier(this.world, this.matchState, refinery, { tileSize: this.tileSize });
        const effectiveDuration = Math.round(scaleUnloadDurationMs(
            harvester.unloadTime,
            cs.unloadInitialLoad || harvester.currentLoad,
            harvester.maxCapacity
        ) / unloadMult);

        let progress = 0;
        let completed = false;
        if (queue) {
            if (!queue.active || queue.active.entityId !== entity.id) {
                const req = queue.requestDock(
                    entity.id,
                    typeKey,
                    Number.isFinite(harvester.unloadStartTime) ? harvester.unloadStartTime : now,
                    { durationMs: effectiveDuration }
                );
                if (req.status === "queued") {
                    harvester.state = "queued_for_dock";
                    harvester.dockQueueSlot = req.slot;
                    harvester.unloadProgress = 0;
                    harvester.unloadPhase = null;
                    return;
                }
                if (req.status === "rejected") {
                    harvester.state = "waiting_for_refinery";
                    harvester.dockQueueSlot = -1;
                    harvester.unloadProgress = 0;
                    harvester.unloadPhase = null;
                    return;
                }
            }
            const status = queue.updateUnload(now);
            if (!status) return;
            progress = status.progress;
            completed = status.completed;
            harvester.unloadProgress = status.progress;
            harvester.unloadPhase = status.phase;
        } else {
            const elapsed = Math.max(0, now - harvester.unloadStartTime);
            progress = effectiveDuration > 0 ? Math.min(1, elapsed / effectiveDuration) : 1;
            completed = elapsed >= effectiveDuration;
            harvester.unloadProgress = progress;
        }

        // Update step & tipping bed state
        const emptyFrac = dockProgressToEmptying(progress);
        const tip = computeTipState(emptyFrac, tips);
        cs.tipPhase = tip.tipPhase;
        cs.tipAngle = tip.tipAngle;
        if (progress < 0.20) {
            transitionCargoStep(this, entity, cs, CARGO_STEPS.DOCKING, {
                cargoType: typeKey,
                fillLevel: computeFillLevel(harvester.currentLoad, harvester.maxCapacity),
                reversing: false
            });
        } else if (progress < 0.85 || !completed) {
            transitionCargoStep(this, entity, cs, CARGO_STEPS.EMPTYING, {
                cargoType: typeKey,
                fillLevel: computeFillLevel(harvester.currentLoad, harvester.maxCapacity),
                reversing: false
            });
        }

        // Deliver load in portions while unloading so base stock rises as vehicle load falls
        if (cs.unloadInitialLoad > 0) {
            const step = computePortionRelease({
                initialLoad: cs.unloadInitialLoad,
                deliveredSoFar: cs.unloadDelivered,
                portionsDelivered: cs.unloadPortionsDelivered,
                progress: completed ? 1 : progress
            });
            if (step.releaseAmount > 0) {
                cs.unloadDelivered = step.nextDeliveredSoFar;
                cs.unloadPortionsDelivered = step.nextPortionsDelivered;
                harvester.currentLoad = Math.max(0, cs.unloadInitialLoad - cs.unloadDelivered);
                const fillLevel = computeFillLevel(harvester.currentLoad, harvester.maxCapacity);
                cs.fillLevel = fillLevel;

                let stockAmount = step.releaseAmount;
                if (typeKey === "crystal") {
                    const totalStock = Math.max(1, Math.round(cs.unloadInitialLoad / this.crystalFieldUnits));
                    const targetStock = step.nextPortionsDelivered >= 4
                        ? totalStock
                        : Math.round((totalStock * step.nextPortionsDelivered) / 4);
                    stockAmount = Math.max(0, targetStock - (cs.unloadStockDelivered || 0));
                    cs.unloadStockDelivered = (cs.unloadStockDelivered || 0) + stockAmount;
                }
                this._deliverPortion(entity, harvester, typeKey, stockAmount);
                emitCargoPortion(this, entity, cs, {
                    cargoType: typeKey,
                    amount: stockAmount,
                    remainingLoad: harvester.currentLoad,
                    fillLevel,
                    portionIndex: step.nextPortionsDelivered
                });
            }
        }

        if (!completed) return;

        forgetTrouble(harvester, refinery.getComponent(TransformComponent));
        harvester.lastDeliveredType = typeKey;
        harvester.currentLoad = 0;
        harvester.carriedResourceType = null;
        cs.tipPhase = TIP_PHASES.CLOSED;
        cs.tipAngle = 0;
        resetUnloadProgress(cs, 0, harvester.maxCapacity);
        transitionCargoStep(this, entity, cs, CARGO_STEPS.LEAVING, { cargoType: typeKey, fillLevel: 0, reversing: false });

        if (queue) {
            const nextNode = this.findNearestResourceNode(entity);
            const nextGoal = this.findEntityByResourceComponent(nextNode)?.getComponent(TransformComponent) ?? null;
            beginDockExit(entity, harvester, refinery, queue, this.pathfinding?.nav, this.tileSize, now, nextGoal);
            queue.release(entity.id, now);
        }
        harvester.unloadProgress = 0;
        harvester.unloadPhase = null;
        harvester.dockQueueSlot = -1;
        harvester.state = "seeking";
    }

    /** The player drives: free what the harvester held, and pick the work up again from where they leave it. */
    dropWork(entity, harvester) {
        const cs = harvester.cargoState;
        if (cs) {
            if (cs.tipAngle > 0) {
                cs.tipPhase = TIP_PHASES.LOWERING;
                cs.tipAngle = 0;
            }
            resetUnloadProgress(cs, harvester.currentLoad, harvester.maxCapacity);
        }
        harvester.targetResourceNode?.release(entity.id);
        harvester.targetResourceNode = null;
        harvester.isAtResource = false;
        harvester.driveOrder = null;
        harvester.leavingDock = null;
        harvester.progress = null;
        for (const queue of this.dockQueues.values()) queue.release(entity.id, this.world.simTimeMs);
        harvester.dockQueueSlot = -1;
        harvester.unloadProgress = 0;
        harvester.unloadPhase = null;
        harvester.state = harvester.isFull() ? "returning" : "seeking";
    }

    /** The map grew: file every field and building again, at its new place. */
    shiftPosition(shift) {
        const grid = (cell) => new SpatialHashGrid(shift.width * shift.tileSize, shift.height * shift.tileSize, cell);
        this.resourceSpatialGrid = grid(128);
        this.refinerySpatialGrid = grid(256);
        this.dockQueues.clear();
        const participants = [...this.resourceNodes.values(), ...this.refineries.values()].map(({ entity }) => entity);
        this.resourceNodes.clear();
        this.refineries.clear();
        for (const entity of participants) {
            this.registerResourceNode(entity);
            this.registerRefinery(entity);
        }
    }

    findEntityByResourceComponent(resourceComponent) {
        if (!resourceComponent) return null;
        for (const nodeData of this.resourceNodes.values()) {
            if (nodeData.resource === resourceComponent) {
                return nodeData.entity;
            }
        }
        return null;
    }

    update(deltaTime) {
        const now = this.world?.simTimeMs ?? 0;
        if (now - this.lastUpdate < this.updateInterval) return;

        const startTime = now;
        if (this.harvesterUpdateQueue.length === 0) {
            this.harvesterUpdateQueue = Array.from(this.entities)
                .filter((e) => e.hasComponent(HarvesterComponent) && e.hasComponent(MovementComponent))
                .sort((a, b) => a.id - b.id);
        }

        let processedCount = 0;
        this.economicStats.activeHarvesters = 0;
        this.economicStats.idleHarvesters = 0;

        while (this.harvesterUpdateQueue.length > 0 && processedCount < this.maxHarvestersPerFrame) {
            const entity = this.harvesterUpdateQueue.shift();
            if (!entity || !entity.active || entity.destroyed) continue;

            const harvester = entity.getComponent(HarvesterComponent);
            if (!harvester) continue;

            if (!sideOf(entity) || entity.getComponent(UnitComponent)?.commanderless) {
                if (
                    harvester.targetResourceNode ||
                    harvester.dockQueueSlot >= 0 ||
                    harvester.state === "unloading" ||
                    harvester.state === "queued_for_dock"
                ) {
                    this.dropWork(entity, harvester);
                }
                entity.getComponent(MovementComponent)?.stop();
                continue;
            }

            if (harvester.state === "idle" || harvester.state === "waiting_for_refinery") {
                this.economicStats.idleHarvesters++;
            } else {
                this.economicStats.activeHarvesters++;
            }

            if (isUnitPanicking(entity, now)) {
                if (
                    harvester.targetResourceNode ||
                    harvester.dockQueueSlot >= 0 ||
                    harvester.state === "unloading" ||
                    harvester.state === "queued_for_dock"
                ) {
                    this.dropWork(entity, harvester);
                }
                processedCount++;
                continue;
            }

            if (isUnderOrders(entity, entity.getComponent(MovementComponent)) || !isAutoWorkEnabled(entity, this.matchState)) {
                if (!harvester.parked && !isAutoWorkEnabled(entity, this.matchState)) {
                    const u = entity.getComponent(UnitComponent);
                    if (u) u.waitReason = "auto-off";
                }
                this.dropWork(entity, harvester);
                processedCount++;
                continue;
            }

            switch (harvester.state) {
            case "seeking":
                this.seekResourceBehavior(entity, deltaTime);
                break;

            case "moving_to_resource":
                this.movingToResourceBehavior(entity, deltaTime);
                break;

            case "harvesting":
                this.harvestBehavior(entity, deltaTime);
                break;

            case "returning":
            case "waiting_for_refinery":
                this.returnBehavior(entity, deltaTime);
                break;

            case "queued_for_dock":
                this.queuedForDockBehavior(entity, deltaTime);
                break;

            case "unloading":
                this.unloadBehavior(entity, deltaTime);
                break;

            case "idle":
            default:
                harvester.state = harvester.isFull() ? "returning" : "seeking";
                break;
            }

            processedCount++;
        }

        const processingTime = (this.world?.simTimeMs ?? 0) - startTime;
        this.performanceStats.harvestersProcessed = processedCount;
        this.performanceStats.averageProcessingTime =
            (this.performanceStats.averageProcessingTime * 0.9) + (processingTime * 0.1);

        if (this.economicStats.totalHarvestOperations > 0) {
            this.performanceStats.economicEfficiency =
                this.economicStats.totalCreditsHarvested / this.economicStats.totalHarvestOperations;
        }

        this.lastUpdate = now;
    }

    getPerformanceStats() {
        return {
            ...this.performanceStats,
            economicStats: this.economicStats,
            resourceNodes: this.resourceNodes.size,
            refineries: this.refineries.size,
            spatialGridStats: {
                resourceGrid: this.resourceSpatialGrid.getStats(),
                refineryGrid: this.refinerySpatialGrid.getStats()
            }
        };
    }

    getEconomicStats() {
        const total = this.economicStats.activeHarvesters + this.economicStats.idleHarvesters;
        return {
            ...this.economicStats,
            averageCreditsPerHarvest: this.economicStats.totalHarvestOperations > 0
                ? this.economicStats.totalCreditsHarvested / this.economicStats.totalHarvestOperations
                : 0,
            harvesterUtilization: total > 0 ? this.economicStats.activeHarvesters / total : 0
        };
    }

    resetStats() {
        this.performanceStats.resourceSearches = 0;
        this.performanceStats.pathfindingRequests = 0;
        this.resourceSpatialGrid.resetStats();
        this.refinerySpatialGrid.resetStats();
    }

    toJSON() {
        return {
            lastUpdate: this.lastUpdate,
            queueIds: this.harvesterUpdateQueue.map((e) => e.id)
        };
    }

    restoreFromJSON(snapshot) {
        if (!snapshot || typeof snapshot !== "object") return;
        if (Number.isFinite(snapshot.lastUpdate)) {
            this.lastUpdate = snapshot.lastUpdate;
        }
        if (Array.isArray(snapshot.queueIds) && this.world) {
            this.harvesterUpdateQueue = snapshot.queueIds
                .map((id) => this.world.getEntityById(id))
                .filter((e) => e && e.active && !e.destroyed);
        } else {
            this.harvesterUpdateQueue = [];
        }
    }

    destroy() {
        super.destroy();
        this.resourceSpatialGrid.clear();
        this.refinerySpatialGrid.clear();
        for (const queue of this.dockQueues.values()) {
            queue.clear();
        }
        this.dockQueues.clear();
        this.resourceNodes.clear();
        this.refineries.clear();
        this.harvesterUpdateQueue = [];
    }
}

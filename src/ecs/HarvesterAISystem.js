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
import { createDockQueue, delayBehindOthers, distanceToEdge, driveTo, dropoffRank, isUnderOrders } from "./economy/haulage.js";
import { forgetTrouble, giveUp, isAvoided, watch, withoutAvoided } from "./economy/stuckHaulers.js";
import { addCredits } from "../game/matchState.js";
import { deliverAt } from "../game/baseStocks.js";
import { workLightSpeedMultiplier } from "../game/baseLights.js";
import { DEFAULT_TILE_SIZE, worldBounds } from "../map/TileMap.js";
import { isUnitPanicking } from "./emotion/panic.js";
import { isAutoWorkEnabled } from "./economy/workVehicleRules.js";
import { isTooDangerous, isWorthTheWay } from "./economy/WorkDangerSystem.js";
import { sideOf } from "./combat/targeting.js";
import { roadWays } from "../pathfinding/roadWays.js";
import { SpatialHashGrid } from "../utils/QuadTree.js";
import { log } from "../utils/logger.js";

/** A crystal it got stuck on the way to: the ones this near, in tiles, are no better. */
const SAME_FIELD = 6;

/** What counts against a field when a harvester compares ways, in tiles: a field other than its last one, and one that is nearly empty. */
const OTHER_FIELD = 12;
const POOR_FIELD = 4;
/** With less than a quarter of its hold free it goes home first when the next crystal is farther than this, in tiles. */
const LONG_WAY = 10;
const NEARLY_FULL = 0.75;
/** A crystal that holds next to nothing counts like a full one this many tiles farther on, as each costs one go. */
const POOR_CRYSTAL = 3;
/** Fields are compared in squares of this many tiles. */
const FIELD_SQUARE = 12;
/** So many fields, the nearest as the crow flies, are compared by road first; the rest only when there is no way to any of them. */
const FIELDS_COMPARED = 12;
/** Looking over the whole map takes a few ms: so many harvesters do it in one step, the others have their turn in the next. */
const SEARCHES_PER_STEP = 2;
/** After a search that found nothing it waits this much longer than usual. */
const NOTHING_FOUND_MS = 4000;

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
        this.searchesLeft = SEARCHES_PER_STEP;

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
     * The crystal to gather next: the nearest free one of the field it stands in, or else of the field that is
     * nearest by road, counting the way on to a refinery. Its last field comes before another that is hardly nearer.
     * One that it got stuck on the way to comes after all others, and not at all while it has a load to bring home.
     * @returns {{entity: Entity, way: number}|null} `way` in pixels
     */
    findNextCrystal(entity) {
        this.performanceStats.resourceSearches++;
        const harvester = entity.getComponent(HarvesterComponent);
        const now = this.world?.simTimeMs ?? 0;
        const danger = { nearest: Infinity };
        const found = this._crystalHere(entity, now)
            ?? this._crystalOfBestField(entity, now, false, danger)
            ?? (harvester.isEmpty() && harvester.avoided.length > 0 ? this._crystalOfBestField(entity, now, true, danger) : null);
        if (!found) return null;
        const { x, y } = entity.getComponent(TransformComponent);
        const at = found.entity.getComponent(TransformComponent);
        return isWorthTheWay(Math.hypot(at.x - x, at.y - y), danger.nearest, this.tileSize) ? found : null;
    }

    /** Whether this harvester may gather there now. */
    _isFree(entity, harvester, { entity: found, resource }) {
        return found.active && !found.destroyed
            && harvester.acceptsResource(resource.resourceType)
            && resource.canHarvest()
            && (!resource.occupied || resource.reservedBy === entity.id);
    }

    /** The nearest crystal around it, without a look at the rest of the map. */
    _crystalHere(entity, now) {
        const harvester = entity.getComponent(HarvesterComponent);
        const { x, y } = entity.getComponent(TransformComponent);
        const near = this.resourceSpatialGrid.queryRadius(x, y, SAME_FIELD * this.tileSize)
            .filter((node) => this._isFree(entity, harvester, node))
            .map((node) => {
                const wanted = Math.min(node.resource.harvestRate || 1, harvester.maxCapacity - harvester.currentLoad);
                const poor = POOR_CRYSTAL * this.tileSize * Math.max(0, 1 - node.resource.currentAmount / wanted);
                const way = Math.hypot(node.x - x, node.y - y);
                return { node, way, cost: way + poor };
            })
            .filter(({ way }) => way <= SAME_FIELD * this.tileSize)
            .sort((a, b) => a.cost - b.cost || a.node.entity.id - b.node.entity.id);
        const best = near.find(({ node }) => !isTooDangerous(entity, node, now)
            && !isAvoided(harvester, node, now)
            && canReach(entity, node.x, node.y, this.pathfinding?.nav));
        return best ? { entity: best.node.entity, way: best.way } : null;
    }

    /** The nearest crystal of each field on the ground that its side knows, and of those the best by road. */
    _crystalOfBestField(entity, now, avoided, danger) {
        this.searchesLeft--;
        const harvester = entity.getComponent(HarvesterComponent);
        const { x, y } = entity.getComponent(TransformComponent);
        const { movementClass, navWidth } = entity.getComponent(MovementComponent);
        const side = sideOf(entity);
        const square = FIELD_SQUARE * this.tileSize;
        const isKnown = (node, distance) => distance <= harvester.searchRadius
            || (this.world.hasExploredTile?.(side, Math.floor(node.x / this.tileSize), Math.floor(node.y / this.tileSize)) ?? true);

        const fields = new Map();
        for (const node of this.resourceNodes.values()) {
            if (!this._isFree(entity, harvester, node)) continue;
            const distance = Math.hypot(node.x - x, node.y - y);
            const key = Math.floor(node.y / square) * 65536 + Math.floor(node.x / square);
            let field = fields.get(key);
            if (!field) fields.set(key, field = { node: null, distance: Infinity, amount: 0 });
            field.amount += node.resource.currentAmount;
            if (distance > field.distance || (distance === field.distance && node.entity.id > field.node.entity.id)) continue;
            if (!isKnown(node, distance) || isAvoided(harvester, node, now) !== avoided) continue;
            if (!canReach(entity, node.x, node.y, this.pathfinding?.nav)) continue;
            if (isTooDangerous(entity, node, now)) {
                danger.nearest = Math.min(danger.nearest, distance);
                continue;
            }
            field.node = node;
            field.distance = distance;
        }

        const choices = [...fields.values()].filter(({ node }) => node);
        if (choices.length === 0) return null;
        const homes = [...this.refineries.values()].filter((refinery) => this._isValidRefineryFor(entity, refinery.entity));
        const wanted = harvester.maxCapacity - harvester.currentLoad;
        const last = harvester.lastField;
        const extra = choices.map(({ node, amount }) => {
            const wayHome = Math.min(...homes.map((home) => Math.hypot(home.x - node.x, home.y - node.y)));
            const isLast = last && Math.hypot(last.x - node.x, last.y - node.y) <= square;
            return (Number.isFinite(wayHome) ? wayHome : 0)
                + (isLast ? 0 : OTHER_FIELD * this.tileSize)
                + POOR_FIELD * this.tileSize * Math.max(0, 1 - amount / wanted);
        });
        const order = choices.map(({ node, distance }, i) => ({ node, extra: extra[i], guess: distance + extra[i] }))
            .sort((a, b) => a.guess - b.guess || a.node.entity.id - b.node.entity.id);
        for (const group of [order.slice(0, FIELDS_COMPARED), order.slice(FIELDS_COMPARED)]) {
            const ways = roadWays({ x, y, movementClass, navWidth }, group.map(({ node }) => node), this.pathfinding?.nav,
                group.map((choice) => choice.extra));
            let best = -1;
            for (let i = 0; i < group.length; i++) {
                if (ways[i] === Infinity) continue;
                if (best < 0 || ways[i] + group[i].extra < ways[best] + group[best].extra) best = i;
            }
            if (best >= 0) return { entity: group[best].node.entity, way: ways[best] };
        }
        return null;
    }

    _dropoffsFor(entity) {
        const candidates = [...this.refineries.values()]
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
        return withoutAvoided(candidates, entity.getComponent(HarvesterComponent), this.world?.simTimeMs ?? 0,
            (refinery) => this.findDock(entity, refinery));
    }

    findNearestRefinery(entity, wayTo = undefined) {
        const transform = entity.getComponent(TransformComponent);
        if (!transform) return null;
        const best = chooseReachableDropoff(
            this._dropoffsFor(entity),
            transform,
            entity.getComponent(HarvesterComponent).dropoffTypes,
            (refinery) => this.findDock(entity, refinery),
            undefined,
            wayTo
        );
        return best ? best.entity : null;
    }

    /** Where this load is unloaded soonest: the way by road plus the wait behind those who are there first. */
    findBestRefinery(entity) {
        const candidates = this._dropoffsFor(entity);
        if (candidates.length < 2) return this.findNearestRefinery(entity);
        const now = this.world?.simTimeMs ?? 0;
        const side = sideOf(entity);
        const { x, y } = entity.getComponent(TransformComponent);
        const { movementClass, navWidth, speed } = entity.getComponent(MovementComponent);
        const docks = candidates.map((candidate) => this.findDock(entity, candidate.entity)?.dockPoint ?? candidate);
        const ways = roadWays({ x, y, movementClass, navWidth }, docks, this.pathfinding?.nav);
        const onTheirWay = [];
        for (const other of this.entities) {
            if (other === entity || !other.active || other.destroyed || sideOf(other) !== side) continue;
            const { state, refineryChosen, homeRefineryId, unloadTime } = other.getComponent(HarvesterComponent) ?? {};
            if (refineryChosen && (state === "returning" || state === "waiting_for_refinery")) onTheirWay.push({ entity: other, refineryId: homeRefineryId, unloadTime });
        }
        const total = new Map(candidates.map((candidate, i) => [candidate.id, ways[i] + delayBehindOthers({
            queue: this.dockQueues.get(candidate.id),
            refinery: candidate,
            at: { x, y },
            speed,
            others: onTheirWay,
            now
        })]));
        return this.findNearestRefinery(entity, ({ id }) => total.get(id));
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

        if (this.searchesLeft <= 0) return;
        const next = this.findNextCrystal(entity);
        const isFarForLittle = next && harvester.currentLoad > NEARLY_FULL * harvester.maxCapacity && next.way > LONG_WAY * this.tileSize;
        if (next && !isFarForLittle) {
            const resourceEntity = next.entity;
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
            // Nothing left to gather, or too far for what still fits in: bring the load home
            harvester.state = "returning";
        } else {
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

        harvester.updateSearchTime(next ? now : now + NOTHING_FOUND_MS);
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
            harvester.lastField = { x: resTransform.x, y: resTransform.y };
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
            harvester.state = harvester.isFull() ? "returning" : "seeking";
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
        harvester.refineryChosen = false;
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
        // Chosen once for each load. A better kind of drop-off, such as the first refinery, takes over from the headquarters
        if (!harvester.refineryChosen
            || !this._isValidRefineryFor(entity, refinery)
            || dropoffRank(refinery.getComponent(BuildingComponent), harvester.dropoffTypes) !== 0
            || !this.findDock(entity, refinery)) {
            refinery = this.findBestRefinery(entity);
            harvester.homeRefineryId = refinery ? refinery.id : null;
            harvester.refineryChosen = refinery !== null;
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
            beginDockExit(entity, harvester, refinery, queue, this.pathfinding?.nav, this.tileSize, now, harvester.lastField);
            queue.release(entity.id, now);
        }
        harvester.unloadProgress = 0;
        harvester.unloadPhase = null;
        harvester.dockQueueSlot = -1;
        harvester.refineryChosen = false;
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
        harvester.refineryChosen = false;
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
        this.searchesLeft = SEARCHES_PER_STEP;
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

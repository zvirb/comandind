/**
 * Trucks that haul from mines and oil rigs to the refinery (HM04, EC51).
 *
 * Two kinds with the same component and the same rounds (both 2x size):
 * - `mine-truck`, the metal truck, loads `steel`, `concrete` and `copper` from
 *   unpacked `mobile-mine` units.
 * - `oil-tanker` loads `diesel` (plus co-extracted `helium` once EC17 separators
 *   are active) from unpacked `oil-rig` units on land.
 * - Neither digs or drills; neither loads from `offshore-oil-rig` (marine
 *   rigs use the amphibious `tanker-barge`).
 * - Multiple trucks can share the same unpacked mine or rig.
 * - Unloads at the nearest friendly refinery (reusing EC03 `RefineryDockQueue`
 *   when present) and returns.
 * - Handles destroyed mines and rigs, and destroyed refineries, without
 *   dropping cargo or stalling.
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random().
 */

import { DEFAULT_TILE_SIZE, TILE_FLAGS } from "../../map/TileMap.js";
import { baseAt, baseOfDepot, deliverAt } from "../../game/baseStocks.js";
import { workLightSpeedMultiplier } from "../../game/baseLights.js";
import { canTruckCarryMaterial } from "../../game/materialTransport.js";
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
import { ContainerQuayComponent, isContainerQuay, quayTotalsByMaterial } from "../building/containerQuay.js";
import { DEFAULT_UNLOAD_ANIMATION_MS } from "./RefineryDockQueue.js";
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
} from "./cargoSteps.js";
import { beginDockExit, canReach, chooseReachableDropoff, findDock, stepDockExit, waitBesideDock } from "./dockAccess.js";
import {
    DEFAULT_DROPOFF_RADIUS,
    DEFAULT_DROPOFF_TYPES,
    createDockQueue, delayBehindOthers,
    distanceToEdge,
    driveTo,
    dropoffRank,
    isUnderOrders
} from "./haulage.js";
import { forgetTrouble, giveUp, isAvoided, noTrouble, shiftTrouble, watch, withoutAvoided } from "./stuckHaulers.js";
import { isAutoWorkEnabled } from "./workVehicleRules.js";
import { isTooDangerous, isWorthTheWay } from "./WorkDangerSystem.js";

export const METAL_TRUCK_UNIT_ID = "mine-truck";
export const OIL_TANKER_UNIT_ID = "oil-tanker";
export const METAL_TRUCK_SOLID_RESOURCES = Object.freeze(["steel", "concrete", "copper"]);
export const OIL_TANKER_RESOURCES = Object.freeze(["diesel", "helium"]);
export const DEFAULT_METAL_TRUCK_CAPACITY = 24;
export const DEFAULT_METAL_TRUCK_LOAD_RATE = 12;
export const DEFAULT_METAL_TRUCK_LOAD_INTERVAL_MS = 1000;
export const DEFAULT_METAL_TRUCK_UNLOAD_MS = 2000;
/** Both vehicles are 2x size, about 2.7 tiles long, so the truck loads from beside the mine. */
export const DEFAULT_PICKUP_RADIUS = 132;
export { DEFAULT_DROPOFF_RADIUS };
/** A mine is worth the way when this share of a load lies there on arrival, and a truck waits there for as much. */
const WORTHWHILE_SHARE = 0.5;
const LONGEST_WAIT_MS = 30000;
/** A way this many tiles longer counts as much as having one unit more of a material in stock. */
const TILES_PER_UNIT = 4;

/**
 * Component attached to `mine-truck` and `oil-tanker` vehicles. Uses plain JSON fields so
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
        this.waitingSince = null; // when the store of the mine it loads at ran empty
        this.homeRefineryId = options.homeRefineryId ?? null;
        this.refineryChosen = false; // whether homeRefineryId was picked for this load
        this.dropoffTypes = Array.isArray(options.dropoffTypes)
            ? [...options.dropoffTypes]
            : [...DEFAULT_DROPOFF_TYPES];
        this.driveOrder = null; // where it was last sent, so it asks for a route only once
        this.leavingDock = null;
        Object.assign(this, noTrouble());
        this.state = options.state ?? "seeking";
        this.cargoState = createCargoProgressState();
    }

    isFull() {
        return this.currentLoad >= this.maxCapacity;
    }

    isEmpty() {
        return this.currentLoad <= 0 && this.bonusHeliumLoad <= 0;
    }

    canLoad(now = this.simNow(), intervalMs = this.loadIntervalMs) {
        return (now - this.lastLoadTime) >= intervalMs;
    }

    acceptsResource(resourceType) {
        return canTruckCarryMaterial(this.unitType, resourceType);
    }

    acceptsDropoff(buildingOrType) {
        return dropoffRank(buildingOrType, this.dropoffTypes) >= 0;
    }

    /** The map grew: the last drive order points at the same ground. */
    shiftPosition(shift) {
        this.driveOrder = shift.point(this.driveOrder);
        if (this.leavingDock) {
            const p = shift.point({ x: this.leavingDock.x, y: this.leavingDock.y });
            const d = shift.point({ x: this.leavingDock.dockX, y: this.leavingDock.dockY });
            this.leavingDock = { ...this.leavingDock, x: p.x, y: p.y, dockX: d.x, dockY: d.y };
        }
        shiftTrouble(this, shift);
    }

    getLoadPercentage() {
        return this.maxCapacity > 0 ? Math.min(1, this.currentLoad / this.maxCapacity) : 0;
    }
}

/** Landward perimeter pickup point just outside a container quay's footprint (NV17). */
export function getQuayPickupPoint(quayEntity, tileSize = DEFAULT_TILE_SIZE) {
    const pos = quayEntity?.getComponent?.(TransformComponent);
    const b = quayEntity?.getComponent?.(BuildingComponent);
    if (!pos || !b) return null;
    const halfW = (b.footprintWidth || 8 * tileSize) / 2;
    const halfH = (b.footprintHeight || 5 * tileSize) / 2;
    const facing = Number.isInteger(b.coastalFacing) ? b.coastalFacing : 2;
    const pad = tileSize * 0.75;
    if (facing === 0) return { x: pos.x, y: pos.y + halfH + pad };
    if (facing === 1) return { x: pos.x - halfW - pad, y: pos.y };
    if (facing === 3) return { x: pos.x + halfW + pad, y: pos.y };
    return { x: pos.x, y: pos.y - halfH - pad };
}

/** Pick a stacked material on an out-of-base container quay that `truck` can carry. */
export function pickQuayMaterialForTruck(quayEntity, truck, rules = null) {
    if (!isContainerQuay(quayEntity) || !truck) return null;
    const quay = quayEntity.getComponent?.(ContainerQuayComponent);
    if (!quay || quay.inBaseReach) return null;
    const totals = quayTotalsByMaterial(quay);
    const wanted = truck.currentLoad > 0 && truck.carriedResourceType
        ? [truck.carriedResourceType]
        : Object.keys(totals).sort();
    for (const mat of wanted) {
        const amount = totals[mat] || 0;
        if (amount <= 0) continue;
        if (!truck.acceptsResource(mat) && !canTruckCarryMaterial(truck.unitType, mat, rules)) continue;
        return { material: mat, amount };
    }
    return null;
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

/** Where trucks load at a mine or rig, in px: at the mine itself, or where the belt of a deep pit ends (EC46). */
export function loadingPointOf(entity, world) {
    const at = entity.getComponent(TransformComponent);
    const depths = world?.mineDepthSystem;
    const mine = entity.getComponent(MobileMineComponent);
    const rim = depths && mine ? depths.loadingTileOf(mine) : null;
    return rim ? { x: (rim.x + 0.5) * depths.tileMap.tileSize, y: (rim.y + 0.5) * depths.tileMap.tileSize } : at;
}

/**
 * Return true iff `truckEntity` is a truck or tanker that takes what
 * `extractorEntity` gives. A rig with a pipe needs no tanker. Other harvesters never load at mines or oil rigs.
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

    if (extractor.component.piped) return false;
    const type = extractorLoadType(extractor.component, truck);
    if (!type || !truck.acceptsResource(type)) return false;

    // If truck already carries a resource this extractor does not give, refuse to mix loads
    if (truck.currentLoad > 0 && truck.carriedResourceType && truck.carriedResourceType !== type) {
        return false;
    }

    return true;
}

/** The side heaps of a mine (M53): its by-product and its stone, as `{ type, storedKey }`. */
function extractorHeaps(extractorComp) {
    const heaps = [];
    if (extractorComp?.byproductType) heaps.push({ type: extractorComp.byproductType, storedKey: "byproductStored" });
    if (extractorComp?.stoneType) heaps.push({ type: extractorComp.stoneType, storedKey: "stoneStored" });
    return heaps;
}

/**
 * What a truck takes from a mine next (M53): what it already carries, else a
 * side heap (by-product, then stone) when no main material waits or that heap
 * is full, else the main material.
 */
export function extractorLoadType(extractorComp, truckComp = null) {
    if (!extractorComp) return null;
    const main = extractorComp.resourceType || null;
    const heaps = extractorHeaps(extractorComp);
    const carried = truckComp && truckComp.currentLoad > 0 ? truckComp.carriedResourceType : null;
    if (carried) return carried === main || heaps.some((h) => h.type === carried) ? carried : main;
    const mainWaits = extractorComp.storedAmount > 0;
    for (const heap of heaps) {
        const stored = extractorComp[heap.storedKey] || 0;
        if (!(stored > 0)) continue;
        if (truckComp && !truckComp.acceptsResource?.(heap.type)) continue;
        // Never at the cost of the main material: only when none of it waits, or the heap is full
        if (!mainWaits || stored >= (extractorComp.storeCapacity || Infinity)) return heap.type;
    }
    return main;
}

/** How much of `type` an extractor holds ready to load (its side heaps together when they hold the same). */
export function extractorStoreOf(extractorComp, type) {
    if (!extractorComp || !type) return 0;
    if (type === extractorComp.resourceType) return Math.max(0, extractorComp.storedAmount || 0);
    return extractorHeaps(extractorComp)
        .filter((h) => h.type === type)
        .reduce((sum, h) => sum + Math.max(0, extractorComp[h.storedKey] || 0), 0);
}

/**
 * Strictly conserve material when transferring from an unpacked mine or onshore
 * oil rig into a truck or tanker. Also transfers co-extracted onshore `helium` if
 * the rig exposes `heliumStored > 0`.
 */
export function transferFromExtractorToTruck(extractorComp, truckComp, now = 0) {
    if (!extractorComp || !truckComp || !extractorComp.unpacked) {
        return { transferred: 0, heliumTransferred: 0 };
    }
    const resourceType = extractorLoadType(extractorComp, truckComp);
    if (!resourceType || !truckComp.acceptsResource(resourceType)) {
        return { transferred: 0, heliumTransferred: 0 };
    }
    if (truckComp.currentLoad > 0 && truckComp.carriedResourceType && truckComp.carriedResourceType !== resourceType) {
        return { transferred: 0, heliumTransferred: 0 };
    }
    const fromByproduct = resourceType !== extractorComp.resourceType;

    const available = extractorStoreOf(extractorComp, resourceType);
    const room = Math.max(0, truckComp.maxCapacity - truckComp.currentLoad);
    const transferred = Math.min(truckComp.loadRate, room, available);
    let heliumTransferred = 0;

    if (transferred > 0 && fromByproduct) {
        let left = transferred;
        for (const heap of extractorHeaps(extractorComp)) {
            if (heap.type !== resourceType || left <= 0) continue;
            const take = Math.min(left, Math.max(0, extractorComp[heap.storedKey] || 0));
            extractorComp[heap.storedKey] -= take;
            left -= take;
        }
        truckComp.currentLoad += transferred;
        truckComp.carriedResourceType = resourceType;
        truckComp.lastLoadTime = now;
    } else if (transferred > 0) {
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
 * ECS system driving metal trucks between unpacked mines and friendly
 * refineries, and oil tankers between unpacked oil rigs and those.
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
        this.cargoEvents = [];
        this.onCargoEvent = typeof options.onCargoEvent === "function" ? options.onCargoEvent : null;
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

    _dropoffsFor(truckEntity) {
        const candidates = [];
        for (const entity of this.entities) {
            if (!this._isValidRefinery(truckEntity, entity)) continue;
            const { x, y } = entity.getComponent(TransformComponent);
            const { buildingType: type, isDropoff, isHeadquarters } = entity.getComponent(BuildingComponent);
            candidates.push({ entity, id: entity.id, type, isDropoff, isHeadquarters, x, y });
        }
        return withoutAvoided(candidates, truckEntity.getComponent(MetalTruckComponent), this.world.simTimeMs ?? 0,
            (refinery) => this._findDock(truckEntity, refinery));
    }

    findNearestRefinery(truckEntity, delayAt = undefined, candidates = this._dropoffsFor(truckEntity)) {
        const best = chooseReachableDropoff(
            candidates,
            truckEntity.getComponent(TransformComponent),
            truckEntity.getComponent(MetalTruckComponent).dropoffTypes,
            (refinery) => this._findDock(truckEntity, refinery),
            delayAt
        );
        return best ? best.entity : null;
    }

    /**
     * Where this load is unloaded soonest: the way there plus the wait behind those who stand at the
     * dock or get there first. A base that the mine belongs to gets its own load, while it can take it.
     */
    findBestRefinery(truckEntity, now) {
        const side = this._getFaction(truckEntity);
        const at = truckEntity.getComponent(TransformComponent);
        const speed = truckEntity.getComponent(MovementComponent).speed || 1;
        const others = this._trucksOf(side)
            .filter(({ entity, truck }) => entity !== truckEntity
                && truck.refineryChosen && (truck.state === "returning" || truck.state === "waiting_for_refinery"))
            .map(({ entity, truck }) => ({ entity, refineryId: truck.homeRefineryId, unloadTime: truck.unloadTime }));
        const delayAt = (candidate) => delayBehindOthers({
            queue: this._getDockQueue(candidate.entity),
            refinery: candidate,
            at,
            speed,
            others,
            now
        });
        const candidates = this._dropoffsFor(truckEntity);
        const mine = this.world.getEntityById(truckEntity.getComponent(MetalTruckComponent).targetExtractorId);
        const base = mine && this._baseNear(side, mine);
        const own = base ? candidates.filter(({ id }) => baseOfDepot(this.matchState, side, id) === base) : [];
        if (own.some(({ entity }) => this._findDock(truckEntity, entity))) return this.findNearestRefinery(truckEntity, delayAt, own);
        return this.findNearestRefinery(truckEntity, delayAt, candidates);
    }

    /** The base that what is dug at `entity` belongs to, or null while the side has none. */
    _baseNear(side, entity) {
        const { x, y } = entity.getComponent(TransformComponent);
        return this.matchState && side ? baseAt(this.matchState, side, x, y) : null;
    }

    _trucksOf(side) {
        const trucks = [];
        for (const entity of this.entities) {
            const truck = entity.active && !entity.destroyed && entity.getComponent(MetalTruckComponent);
            if (truck && this._getFaction(entity) === side) trucks.push({ entity, truck });
        }
        return trucks;
    }

    /**
     * The mine or rig to fetch the next load from (Markus, 28 Dec 2026: "ballance their travel between
     * multiple mines, looking for whichever resource is lowest and mine is available"). Of those that can
     * be reached and will have at least half a load that no other truck comes for, the one whose
     * material its base has least of, counting what is on its way; a long way counts against it a little.
     * When none has that much, the one where most is left. One it got stuck on the way to comes last,
     * and not at all while the truck has something to bring home.
     */
    findBestExtractor(truckEntity) {
        const at = truckEntity.getComponent(TransformComponent);
        if (!at) return null;
        const truck = truckEntity.getComponent(MetalTruckComponent);
        const side = this._getFaction(truckEntity);
        const speed = truckEntity.getComponent(MovementComponent)?.speed || 1;

        // What other trucks still take from each mine, and bring to each base
        const claimed = new Map();
        const coming = [];
        for (const { entity, truck: other } of this._trucksOf(side)) {
            if (entity === truckEntity) continue;
            const target = this.world.getEntityById(other.targetExtractorId);
            const fetching = target && (other.state === "moving_to_extractor" || other.state === "loading");
            const room = fetching ? other.maxCapacity - other.currentLoad : 0;
            if (room > 0) claimed.set(target.id, (claimed.get(target.id) ?? 0) + room);
            const type = other.carriedResourceType ?? (fetching ? getLandExtractorInfo(target)?.resourceType : null);
            if (type) coming.push({ type, amount: other.currentLoad + room, base: this._baseNear(side, target ?? entity) });
        }

        let best = null;
        let dangerousWay = Infinity;
        for (const candidate of this.entities) {
            if (isContainerQuay(candidate)) {
                if (sideOf(candidate) !== side) continue;
                const pick = pickQuayMaterialForTruck(candidate, truck, this.rules);
                if (!pick) continue;
                const approach = getQuayPickupPoint(candidate, this.tileSize);
                if (!approach) continue;
                const way = Math.hypot(approach.x - at.x, approach.y - at.y);
                const left = pick.amount - (claimed.get(candidate.id) ?? 0);
                if (left <= 0) continue;
                const ready = left >= (truck.maxCapacity - truck.currentLoad) * WORTHWHILE_SHARE;
                const cost = (ready ? 0 : -left) + way / this.tileSize / TILES_PER_UNIT - 1;
                const avoided = isAvoided(truck, approach, this.world.simTimeMs ?? 0);
                if (avoided && !truck.isEmpty()) continue;
                const better = !best || (avoided !== best.avoided ? best.avoided : ready !== best.ready ? ready
                    : cost < best.cost || (cost === best.cost && candidate.id < best.candidate.id));
                if (better && canReach(truckEntity, approach.x, approach.y, this.pathfinding?.nav)) {
                    best = { candidate, avoided, ready, cost };
                }
                continue;
            }
            if (!canTruckLoadFromExtractor(truckEntity, candidate)) continue;
            const { component: mine, resourceType } = getLandExtractorInfo(candidate);
            if (mine.isSpent?.()) continue;
            const { x, y } = loadingPointOf(candidate, this.world);
            const way = Math.hypot(x - at.x, y - at.y);
            if (isTooDangerous(truckEntity, { x, y }, this.world.simTimeMs ?? 0)) {
                dangerousWay = Math.min(dangerousWay, way);
                continue;
            }
            const dug = (mine.storedAmount || 0) + (mine.yieldPerMinute || 0) * way / speed / 60;
            const left = Math.min(dug, mine.storeCapacity || Infinity) + (mine.heliumStored || 0) - (claimed.get(candidate.id) ?? 0);
            const ready = left >= (truck.maxCapacity - truck.currentLoad) * WORTHWHILE_SHARE;

            const base = this._baseNear(side, candidate);
            let stock = (base?.goods ?? this.matchState?.resources?.[side])?.[resourceType] ?? 0;
            for (const load of coming) if (load.type === resourceType && load.base === base) stock += load.amount;
            const cost = (ready ? stock : -left) + way / this.tileSize / TILES_PER_UNIT;
            const avoided = isAvoided(truck, { x, y }, this.world.simTimeMs ?? 0);
            if (avoided && !truck.isEmpty()) continue;

            const better = !best || (avoided !== best.avoided ? best.avoided : ready !== best.ready ? ready
                : cost < best.cost || (cost === best.cost && candidate.id < best.candidate.id));
            if (better && canReach(truckEntity, x, y, this.pathfinding?.nav)) best = { candidate, avoided, ready, cost, way };
        }
        return best && isWorthTheWay(best.way ?? 0, dangerousWay, this.tileSize) ? best.candidate : null;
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

    _deliverPortion(truckEntity, faction, type, amount) {
        if (amount <= 0 || !type) return;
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

    /** Stuck on the way to a refinery or in its line: from the next step on it looks for another one, or another way. */
    _isStuck(entity, truck, refinery, now) {
        if (!watch(entity, truck, now, { building: refinery, queue: this._getDockQueue(refinery) }, { ignoreEntityId: truck.targetExtractorId })) return false;
        giveUp(entity, truck, refinery.getComponent(TransformComponent), now);
        this._releaseTruckFromQueues(entity.id, now);
        truck.homeRefineryId = null;
        truck.refineryChosen = false;
        truck.dockQueueSlot = -1;
        truck.state = "returning";
        return true;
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
            truck.progress = null;
            truck.state = "idle";
            move.stop();
            return;
        }
        this.applyTruckRules(truck);
        if (isUnderOrders(entity, move) || !isAutoWorkEnabled(entity, this.matchState)) {
            if (!truck.parked && !isAutoWorkEnabled(entity, this.matchState)) {
                const u = entity.getComponent(UnitComponent);
                if (u) u.waitReason = "auto-off";
            }
            // The player drives or paused auto-work: keep parked or pick up again later
            this._releaseTruckFromQueues(entity.id, now);
            truck.targetExtractorId = null;
            truck.driveOrder = null;
            truck.leavingDock = null;
            truck.dockQueueSlot = -1;
            truck.unloadProgress = 0;
            truck.unloadPhase = null;
            truck.waitingSince = null;
            truck.refineryChosen = false;
            truck.progress = null;
            truck.state = (truck.parked || !isAutoWorkEnabled(entity, this.matchState)) ? "idle" : (truck.isFull() ? "returning" : "seeking");
            return;
        }

        switch (truck.state) {
        case "seeking":
        case "waiting_for_extractor": {
            if (stepDockExit(entity, truck, this.tileSize, now)) break;
            const extractor = this.findBestExtractor(entity);
            if (extractor) {
                truck.targetExtractorId = extractor.id;
                truck.state = "moving_to_extractor";
                const goal = isContainerQuay(extractor)
                    ? getQuayPickupPoint(extractor, this.tileSize)
                    : extractor.getComponent(TransformComponent);
                driveTo(truck, move, goal.x, goal.y, now);
            } else if (!truck.isEmpty()) {
                truck.state = "returning";
            } else {
                truck.targetExtractorId = null;
                truck.progress = null;
                truck.state = "waiting_for_extractor";
                const base = this.findNearestRefinery(entity);
                if (base) {
                    const dock = this._findDock(entity, base) ?? this._getDockQueue(base).geometry;
                    waitBesideDock(entity, truck, base, dock, this.tileSize, now, {
                        nav: this.pathfinding?.nav,
                        tileMap: this.pathfinding?.tileMap
                    });
                } else {
                    move.stop();
                }
            }
            break;
        }

        case "moving_to_extractor": {
            const extractor = truck.targetExtractorId ? this.world.getEntityById(truck.targetExtractorId) : null;
            const isQuay = isContainerQuay(extractor);
            const quayPick = isQuay && sideOf(extractor) === sideOf(entity)
                ? pickQuayMaterialForTruck(extractor, truck, this.rules)
                : null;
            if (isQuay ? !quayPick : (!canTruckLoadFromExtractor(entity, extractor) || getLandExtractorInfo(extractor).component.isSpent?.())) {
                truck.targetExtractorId = null;
                move.stop();
                truck.state = !truck.isEmpty() ? "returning" : "seeking";
                break;
            }
            const etr = isQuay ? getQuayPickupPoint(extractor, this.tileSize) : loadingPointOf(extractor, this.world);
            const dist = isQuay ? distanceToEdge(tr, extractor) : Math.hypot(tr.x - etr.x, tr.y - etr.y);
            const cs = (truck.cargoState ??= createCargoProgressState());
            const resType = isQuay
                ? (quayPick.material || truck.carriedResourceType || "steel")
                : (getLandExtractorInfo(extractor)?.resourceType || truck.carriedResourceType || "steel");
            const tileMap = this.pathfinding?.tileMap;
            let sameLevel = true;
            if (!isQuay && tileMap && typeof tileMap.getHeight === "function") {
                const ttx = Math.floor(tr.x / this.tileSize);
                const tty = Math.floor(tr.y / this.tileSize);
                const etx = Math.floor(etr.x / this.tileSize);
                const ety = Math.floor(etr.y / this.tileSize);
                const th = tileMap.getHeight(ttx, tty);
                const eh = tileMap.getHeight(etx, ety);
                sameLevel = th === eh || (
                    Math.abs(th - eh) <= 1 && (
                        tileMap.hasFlag(ttx, tty, TILE_FLAGS.RAMP)
                        || tileMap.hasFlag(etx, ety, TILE_FLAGS.RAMP)
                    )
                );
            }
            if (dist <= truck.pickupRadius && sameLevel) {
                move.stop();
                forgetTrouble(truck, etr);
                truck.waitingSince = null;
                truck.state = "loading";
                transitionCargoStep(this, entity, cs, CARGO_STEPS.FILLING, {
                    cargoType: resType,
                    fillLevel: computeFillLevel(truck.currentLoad, truck.maxCapacity),
                    reversing: false
                });
            } else if (watch(entity, truck, now, null, { ignoreEntityId: truck.targetExtractorId })) {
                giveUp(entity, truck, etr, now);
                truck.targetExtractorId = null;
                truck.state = "seeking";
            } else {
                const nextStep = dist <= truck.pickupRadius + this.tileSize * 1.2
                    ? CARGO_STEPS.BACKING_UP
                    : CARGO_STEPS.ARRIVING;
                transitionCargoStep(this, entity, cs, nextStep, {
                    cargoType: resType,
                    fillLevel: computeFillLevel(truck.currentLoad, truck.maxCapacity),
                    reversing: nextStep === CARGO_STEPS.BACKING_UP
                });
                driveTo(truck, move, etr.x, etr.y, now);
            }
            break;
        }

        case "loading": {
            const extractor = truck.targetExtractorId ? this.world.getEntityById(truck.targetExtractorId) : null;
            const cs = (truck.cargoState ??= createCargoProgressState());
            if (isContainerQuay(extractor)) {
                const quayPick = sideOf(extractor) === sideOf(entity)
                    ? pickQuayMaterialForTruck(extractor, truck, this.rules)
                    : null;
                if (!quayPick || truck.isFull() || !this.world?.containerQuaySystem) {
                    if (!quayPick) truck.targetExtractorId = null;
                    move.stop();
                    truck.state = !truck.isEmpty() ? "returning" : "seeking";
                    if (truck.state === "returning") {
                        const fill = computeFillLevel(truck.currentLoad, truck.maxCapacity);
                        transitionCargoStep(this, entity, cs, CARGO_STEPS.CLOSING, { fillLevel: fill, reversing: false });
                        transitionCargoStep(this, entity, cs, CARGO_STEPS.DRIVING_LOADED, { fillLevel: fill, reversing: false });
                    }
                    break;
                }
                if (truck.canLoad(now)) {
                    const take = Math.min(truck.loadRate, truck.maxCapacity - truck.currentLoad, quayPick.amount);
                    const taken = this.world.containerQuaySystem.takeFromStacks(extractor, quayPick.material, take);
                    if (taken > 0) {
                        truck.currentLoad += taken;
                        truck.carriedResourceType = quayPick.material;
                        truck.lastLoadTime = now;
                    }
                    const fill = computeFillLevel(truck.currentLoad, truck.maxCapacity);
                    cs.fillLevel = fill;
                    cs.cargoType = truck.carriedResourceType || quayPick.material;
                    if (truck.isFull() || !pickQuayMaterialForTruck(extractor, truck, this.rules)) {
                        transitionCargoStep(this, entity, cs, CARGO_STEPS.CLOSING, { cargoType: cs.cargoType, fillLevel: fill, reversing: false });
                        transitionCargoStep(this, entity, cs, CARGO_STEPS.DRIVING_LOADED, { cargoType: cs.cargoType, fillLevel: fill, reversing: false });
                        truck.state = "returning";
                    }
                }
                break;
            }
            if (!canTruckLoadFromExtractor(entity, extractor)) {
                truck.targetExtractorId = null;
                move.stop();
                truck.state = !truck.isEmpty() ? "returning" : "seeking";
                if (truck.state === "returning") {
                    transitionCargoStep(this, entity, cs, CARGO_STEPS.CLOSING, { fillLevel: computeFillLevel(truck.currentLoad, truck.maxCapacity), reversing: false });
                    transitionCargoStep(this, entity, cs, CARGO_STEPS.DRIVING_LOADED, { fillLevel: computeFillLevel(truck.currentLoad, truck.maxCapacity), reversing: false });
                }
                break;
            }
            if (truck.isFull()) {
                transitionCargoStep(this, entity, cs, CARGO_STEPS.CLOSING, { fillLevel: 4, reversing: false });
                transitionCargoStep(this, entity, cs, CARGO_STEPS.DRIVING_LOADED, { fillLevel: 4, reversing: false });
                truck.state = "returning";
                break;
            }
            const info = getLandExtractorInfo(extractor);
            const loadType = extractorLoadType(info.component, truck);
            const hasMore = extractorStoreOf(info.component, loadType) > 0 || (info.component.heliumStored || 0) > 0;
            if (!hasMore) {
                // The store is empty: wait for a worthwhile load, but not forever
                truck.waitingSince ??= now;
                const givesUp = info.component.isSpent?.() || now - truck.waitingSince >= LONGEST_WAIT_MS;
                if (!truck.isEmpty()) {
                    if (givesUp || truck.currentLoad >= truck.maxCapacity * WORTHWHILE_SHARE) {
                        transitionCargoStep(this, entity, cs, CARGO_STEPS.CLOSING, { fillLevel: computeFillLevel(truck.currentLoad, truck.maxCapacity), reversing: false });
                        transitionCargoStep(this, entity, cs, CARGO_STEPS.DRIVING_LOADED, { fillLevel: computeFillLevel(truck.currentLoad, truck.maxCapacity), reversing: false });
                        truck.state = "returning";
                    }
                } else if (givesUp) {
                    truck.targetExtractorId = null;
                    truck.state = "seeking";
                }
                break;
            }
            const loadMult = workLightSpeedMultiplier(this.world, this.matchState, extractor, { tileSize: this.tileSize });
            if (truck.canLoad(now, Math.round(truck.loadIntervalMs / loadMult))) {
                transferFromExtractorToTruck(info.component, truck, now);
                const fill = computeFillLevel(truck.currentLoad, truck.maxCapacity);
                cs.fillLevel = fill;
                cs.cargoType = truck.carriedResourceType || info.resourceType;
                if (truck.isFull()) {
                    transitionCargoStep(this, entity, cs, CARGO_STEPS.CLOSING, { cargoType: cs.cargoType, fillLevel: fill, reversing: false });
                    transitionCargoStep(this, entity, cs, CARGO_STEPS.DRIVING_LOADED, { cargoType: cs.cargoType, fillLevel: fill, reversing: false });
                    truck.state = "returning";
                }
            }
            break;
        }

        case "returning":
        case "waiting_for_refinery": {
            let refinery = truck.homeRefineryId ? this.world.getEntityById(truck.homeRefineryId) : null;
            // A better kind of drop-off, such as the first refinery, takes over from the headquarters
            if (!truck.refineryChosen
                || !this._isValidRefinery(entity, refinery)
                || dropoffRank(refinery.getComponent(BuildingComponent), truck.dropoffTypes) !== 0
                || !this._findDock(entity, refinery)) {
                refinery = this.findBestRefinery(entity, now);
                truck.homeRefineryId = refinery ? refinery.id : null;
                truck.refineryChosen = refinery !== null;
            }
            if (!refinery) {
                truck.state = "waiting_for_refinery";
                truck.progress = null;
                move.stop();
                break;
            }
            if (this._isStuck(entity, truck, refinery, now)) break;
            if (distanceToEdge(tr, refinery) <= truck.dropoffRadius) {
                move.stop();
                if (truck.isEmpty()) {
                    truck.state = "seeking";
                    break;
                }
                const cs = (truck.cargoState ??= createCargoProgressState());
                const queue = this._getDockQueue(refinery);
                const cargoType = truck.carriedResourceType || "steel";
                const stagePt = computeBackUpApproachPoint(queue.geometry.dockPoint, queue.geometry.approachDir, this.tileSize);
                if (stagePt) {
                    transitionCargoStep(this, entity, cs, CARGO_STEPS.BACKING_UP, {
                        cargoType,
                        fillLevel: computeFillLevel(truck.currentLoad, truck.maxCapacity),
                        reversing: true
                    });
                }
                const unloadMult = workLightSpeedMultiplier(this.world, this.matchState, refinery, { tileSize: this.tileSize });
                const unloadDuration = Math.round(scaleUnloadDurationMs(truck.unloadTime, truck.currentLoad, truck.maxCapacity) / unloadMult);
                const req = queue.requestDock(entity.id, cargoType, now, {
                    durationMs: unloadDuration
                });
                if (req.status === "docked") {
                    truck.state = "unloading";
                    truck.unloadStartTime = queue.active.startTime;
                    truck.unloadProgress = req.progress;
                    truck.unloadPhase = req.phase;
                    truck.dockQueueSlot = -1;
                    cs.unloadInitialLoad = truck.currentLoad;
                    cs.unloadDelivered = 0;
                    cs.unloadPortionsDelivered = 0;
                    cs.unloadBonusHeliumInitial = truck.bonusHeliumLoad || 0;
                    cs.unloadBonusHeliumDelivered = 0;
                    transitionCargoStep(this, entity, cs, CARGO_STEPS.DOCKING, {
                        cargoType,
                        fillLevel: computeFillLevel(truck.currentLoad, truck.maxCapacity),
                        reversing: false
                    });
                } else if (req.status === "queued") {
                    truck.state = "queued_for_dock";
                    truck.dockQueueSlot = req.slot;
                    truck.unloadProgress = 0;
                    truck.unloadPhase = null;
                } else {
                    truck.state = "waiting_for_refinery";
                }
            } else {
                const cs = (truck.cargoState ??= createCargoProgressState());
                transitionCargoStep(this, entity, cs, CARGO_STEPS.DRIVING_LOADED, {
                    cargoType: truck.carriedResourceType || "steel",
                    fillLevel: computeFillLevel(truck.currentLoad, truck.maxCapacity),
                    reversing: false
                });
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
            if (this._isStuck(entity, truck, refinery, now)) break;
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
                    const unloadMult = workLightSpeedMultiplier(this.world, this.matchState, refinery, { tileSize: this.tileSize });
                    const req = queue.requestDock(entity.id, truck.carriedResourceType || "steel", now, {
                        durationMs: Math.round(scaleUnloadDurationMs(truck.unloadTime, truck.currentLoad, truck.maxCapacity) / unloadMult)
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
            const cs = (truck.cargoState ??= createCargoProgressState());
            const cargoType = truck.carriedResourceType || "steel";
            const unit = entity.getComponent(UnitComponent);
            const tips = canVehicleTip(truck.unitType || METAL_TRUCK_UNIT_ID, cargoType, unit?.faction || "factionA");

            if (!this._isValidRefinery(entity, refinery)) {
                this._releaseTruckFromQueues(entity.id, now);
                truck.homeRefineryId = null;
                truck.dockQueueSlot = -1;
                truck.unloadProgress = 0;
                truck.unloadPhase = null;
                if (tips && cs.tipAngle > 0) {
                    cs.tipPhase = TIP_PHASES.LOWERING;
                    cs.tipAngle = 0;
                }
                resetUnloadProgress(cs, truck.currentLoad, truck.maxCapacity);
                truck.state = truck.isEmpty() ? "seeking" : "returning";
                transitionCargoStep(this, entity, cs, truck.isEmpty() ? CARGO_STEPS.LEAVING : CARGO_STEPS.DRIVING_LOADED, {
                    cargoType: truck.carriedResourceType,
                    fillLevel: computeFillLevel(truck.currentLoad, truck.maxCapacity),
                    reversing: false
                });
                break;
            }
            if (cs.unloadInitialLoad === 0 && truck.currentLoad > 0) {
                cs.unloadInitialLoad = truck.currentLoad;
                cs.unloadDelivered = 0;
                cs.unloadPortionsDelivered = 0;
            }
            if (cs.unloadBonusHeliumInitial === 0 && truck.bonusHeliumLoad > 0) {
                cs.unloadBonusHeliumInitial = truck.bonusHeliumLoad;
                cs.unloadBonusHeliumDelivered = 0;
            }

            const unloadMult = workLightSpeedMultiplier(this.world, this.matchState, refinery, { tileSize: this.tileSize });
            const effectiveDuration = Math.round(scaleUnloadDurationMs(
                truck.unloadTime,
                cs.unloadInitialLoad || truck.currentLoad,
                truck.maxCapacity
            ) / unloadMult);
            const queue = this._getDockQueue(refinery);
            if (!queue.active || queue.active.entityId !== entity.id) {
                const req = queue.requestDock(
                    entity.id,
                    cargoType,
                    Number.isFinite(truck.unloadStartTime) ? truck.unloadStartTime : now,
                    { durationMs: effectiveDuration }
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

            const emptyFrac = dockProgressToEmptying(status.progress);
            const tip = computeTipState(emptyFrac, tips);
            cs.tipPhase = tip.tipPhase;
            cs.tipAngle = tip.tipAngle;
            if (status.progress < 0.20) {
                transitionCargoStep(this, entity, cs, CARGO_STEPS.DOCKING, {
                    cargoType,
                    fillLevel: computeFillLevel(truck.currentLoad, truck.maxCapacity),
                    reversing: false
                });
            } else if (status.progress < 0.85 || !status.completed) {
                transitionCargoStep(this, entity, cs, CARGO_STEPS.EMPTYING, {
                    cargoType,
                    fillLevel: computeFillLevel(truck.currentLoad, truck.maxCapacity),
                    reversing: false
                });
            }

            const faction = this._getFaction(entity);
            if (cs.unloadInitialLoad > 0) {
                const step = computePortionRelease({
                    initialLoad: cs.unloadInitialLoad,
                    deliveredSoFar: cs.unloadDelivered,
                    portionsDelivered: cs.unloadPortionsDelivered,
                    progress: status.completed ? 1 : status.progress
                });
                if (step.releaseAmount > 0) {
                    cs.unloadDelivered = step.nextDeliveredSoFar;
                    cs.unloadPortionsDelivered = step.nextPortionsDelivered;
                    truck.currentLoad = Math.max(0, cs.unloadInitialLoad - cs.unloadDelivered);
                    const fillLevel = computeFillLevel(truck.currentLoad, truck.maxCapacity);
                    cs.fillLevel = fillLevel;
                    this._deliverPortion(entity, faction, cargoType, step.releaseAmount);
                    emitCargoPortion(this, entity, cs, {
                        cargoType,
                        amount: step.releaseAmount,
                        remainingLoad: truck.currentLoad,
                        fillLevel,
                        portionIndex: step.nextPortionsDelivered
                    });
                }
            }
            if (cs.unloadBonusHeliumInitial > 0) {
                const hStep = computePortionRelease({
                    initialLoad: cs.unloadBonusHeliumInitial,
                    deliveredSoFar: cs.unloadBonusHeliumDelivered,
                    portionsDelivered: cs.unloadBonusHeliumPortions || 0,
                    progress: status.completed ? 1 : status.progress
                });
                if (hStep.releaseAmount > 0) {
                    cs.unloadBonusHeliumDelivered = hStep.nextDeliveredSoFar;
                    cs.unloadBonusHeliumPortions = hStep.nextPortionsDelivered;
                    truck.bonusHeliumLoad = Math.max(0, cs.unloadBonusHeliumInitial - cs.unloadBonusHeliumDelivered);
                    this._deliverPortion(entity, faction, "helium", hStep.releaseAmount);
                }
            }

            if (!status.completed) break;

            if (cs.unloadInitialLoad > 0 || cs.unloadBonusHeliumInitial > 0) {
                this.stats.tripsCompleted += 1;
            }
            truck.currentLoad = 0;
            truck.carriedResourceType = null;
            truck.bonusHeliumLoad = 0;
            cs.tipPhase = TIP_PHASES.CLOSED;
            cs.tipAngle = 0;
            resetUnloadProgress(cs, 0, truck.maxCapacity);
            transitionCargoStep(this, entity, cs, CARGO_STEPS.LEAVING, { cargoType, fillLevel: 0, reversing: false });

            forgetTrouble(truck, refinery.getComponent(TransformComponent));
            const nextExt = this.findBestExtractor(entity);
            const nextGoal = nextExt?.getComponent(TransformComponent) ?? null;
            beginDockExit(entity, truck, refinery, queue, this.pathfinding?.nav, this.tileSize, now, nextGoal);
            queue.release(entity.id, now);
            truck.unloadProgress = 0;
            truck.unloadPhase = null;
            truck.dockQueueSlot = -1;
            truck.refineryChosen = false;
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

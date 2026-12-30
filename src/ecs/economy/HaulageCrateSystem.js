/**
 * Convoy raiding & recoverable haulage crates (EC28, Storyboard I Panel 2.2).
 *
 * When a loaded ground hauler, harvester, metal truck, oil tanker, food
 * harvester, supply truck, transport, or train is destroyed, spawns 1-3 timed
 * physical haulage crates holding a configurable `crateDropShare` of its load
 * (`rules.json -> convoyRaiding`; UNCC Armoured Harvester drops 25% vs NALF
 * Fast Harvester & unarmoured trucks dropping 75%).
 *
 * Any side's ground vehicle driving over a crate collects it:
 * - Fuel crates refuel the collector's `FuelComponent`, fill compatible fuel
 *   haulers (`oil-tanker` / `supply-truck`), and store excess in `raidedCargo`.
 * - Commodity crates load into compatible haulers (`HarvesterComponent`,
 *   `MetalTruckComponent`, `FoodHarvesterComponent`), or into `unit.raidedCargo`
 *   on combat/scout raiders to be credited when returning within `EC22`
 *   (`BASE_REACH_TILES`) of a friendly base/depot.
 *
 * Pure deterministic module: zero DOM, PIXI, Date.now(), or Math.random().
 */

import { toFixed } from "../../core/fixedPoint.js";
import { BASE_REACH_TILES, baseAt, deliverAt, deliverToBase } from "../../game/baseStocks.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { sideOf } from "../combat/targeting.js";
import { RESTART_FUEL } from "../supply/fuel.js";

export const DEFAULT_CONVOY_RAIDING_RULES = Object.freeze({
    defaultCrateDropShare: 0.7,
    harvesterDropShareByFaction: Object.freeze({
        factionA: 0.25,
        factionB: 0.75,
        factionC: 0.45
    }),
    unitDropShares: Object.freeze({
        "armoured-harvester": 0.25,
        "fast-harvester": 0.75,
        "sealed-drum-harvester": 0.45,
        "mine-truck": 0.75,
        "oil-tanker": 0.75,
        "food-harvester": 0.7,
        "supply-truck": 0.75,
        "cargo-truck": 0.75,
        "scrap-truck": 0.75,
        train: 0.65,
        "train-car": 0.65
    }),
    minCrates: 1,
    maxCrates: 3,
    unitsPerCrate: 8,
    crateLifetimeMs: 45000,
    pickupRadiusTiles: 1.15,
    scatterRadiusTiles: 0.65,
    sameSidePickupGraceMs: 800,
    maxRaiderCarryUnits: 24,
    maxActiveCrates: 64
});

function lookupDef(defs, id) {
    if (!defs || !id) return null;
    if (defs instanceof Map) return defs.get(id) || null;
    return defs[id] || null;
}

function isGroundVehicleEntity(entity, unitDefs = null) {
    if (!entity || !entity.active || entity.destroyed) return false;
    const unit = entity.getComponent?.(UnitComponent);
    if (!unit || unit.embarkedInId != null) return false;
    const hp = entity.getComponent?.(HealthComponent);
    if (hp?.isDead) return false;
    const def = lookupDef(unitDefs, unit.unitType);
    if (def?.class === "infantry" || def?.class === "air") return false;
    if (def?.movementClass === "air" || def?.movementClass === "naval") return false;
    if (entity.getComponent?.("AircraftComponent")) return false;
    if (entity.getComponent?.("MobileMineComponent")?.unpacked) return false;
    if (!def && (unit.unitType === "rifle" || unit.unitType === "rocket" || unit.unitType === "engineer")) {
        return false;
    }
    return true;
}

function currentRaidedTotal(unit) {
    if (!unit?.raidedCargo || typeof unit.raidedCargo !== "object") return 0;
    let total = 0;
    for (const val of Object.values(unit.raidedCargo)) {
        const n = Number(val);
        if (Number.isFinite(n) && n > 0) total += n;
    }
    return total;
}

function addRaidedCargo(unit, resourceType, amount) {
    if (!unit || !resourceType || !(amount > 0)) return 0;
    if (!unit.raidedCargo || typeof unit.raidedCargo !== "object") {
        unit.raidedCargo = {};
    }
    unit.raidedCargo[resourceType] = (Number(unit.raidedCargo[resourceType]) || 0) + amount;
    return amount;
}

function mergeLoads(rawLoads) {
    const byKey = new Map();
    for (const item of rawLoads) {
        if (!item || !item.resourceType) continue;
        const amt = Number(item.amount) || 0;
        if (amt <= 0) continue;
        const kind = item.kind === "fuel" || item.resourceType === "diesel" ? "fuel" : "commodity";
        const key = `${kind}:${item.resourceType}`;
        const prev = byKey.get(key);
        if (prev) prev.amount += amt;
        else byKey.set(key, { kind, resourceType: item.resourceType, amount: amt });
    }
    return [...byKey.values()];
}

/** Extract carried commodities and fuel loads from a destroyed vehicle or train entity. */
export function extractDestroyableLoads(entity) {
    if (!entity || typeof entity.getComponent !== "function") return [];
    const loads = [];

    const harv = entity.getComponent("HarvesterComponent");
    if (harv && Number(harv.currentLoad) > 0) {
        const res = harv.carriedResourceType || harv.resourceTypes?.[0] || "crystal";
        loads.push({ kind: "commodity", resourceType: res, amount: Number(harv.currentLoad) });
    }

    const truck = entity.getComponent("MetalTruckComponent");
    if (truck) {
        if (Number(truck.currentLoad) > 0) {
            const res = truck.carriedResourceType || (truck.unitType === "oil-tanker" ? "diesel" : "steel");
            loads.push({ kind: res === "diesel" ? "fuel" : "commodity", resourceType: res, amount: Number(truck.currentLoad) });
        }
        if (Number(truck.bonusHeliumLoad) > 0) {
            loads.push({ kind: "commodity", resourceType: "helium", amount: Number(truck.bonusHeliumLoad) });
        }
    }

    const foodHarv = entity.getComponent("FoodHarvesterComponent");
    if (foodHarv && Number(foodHarv.currentLoad) > 0) {
        loads.push({ kind: "commodity", resourceType: foodHarv.carriedResourceType || "food", amount: Number(foodHarv.currentLoad) });
    }

    const supply = entity.getComponent("SupplySourceComponent");
    if (supply && !supply.fromStockpile && Number(supply.stock) > 0) {
        loads.push({ kind: "fuel", resourceType: "diesel", amount: Number(supply.stock) });
    }

    const train = entity.getComponent("TrainComponent");
    if (train) {
        if (Array.isArray(train.wagonLoads) && train.wagonLoads.length > 0) {
            for (const wl of train.wagonLoads) {
                if (wl?.resourceType && Number(wl.amount) > 0) {
                    loads.push({ kind: wl.resourceType === "diesel" ? "fuel" : "commodity", resourceType: wl.resourceType, amount: Number(wl.amount) });
                }
            }
        } else if (train.cargo && typeof train.cargo === "object") {
            for (const [res, amt] of Object.entries(train.cargo)) {
                if (Number(amt) > 0) {
                    loads.push({ kind: res === "diesel" ? "fuel" : "commodity", resourceType: res, amount: Number(amt) });
                }
            }
        }
    }

    const car = entity.getComponent("TrainCarComponent");
    if (car && car.cargoType && Number(car.cargoAmount) > 0) {
        loads.push({ kind: car.cargoType === "diesel" ? "fuel" : "commodity", resourceType: car.cargoType, amount: Number(car.cargoAmount) });
    }

    const transport = entity.getComponent("TransportComponent");
    if (transport?.cargo && typeof transport.cargo === "object") {
        for (const [res, amt] of Object.entries(transport.cargo)) {
            if (Number(amt) > 0) {
                loads.push({ kind: res === "diesel" ? "fuel" : "commodity", resourceType: res, amount: Number(amt) });
            }
        }
    }

    const unit = entity.getComponent(UnitComponent);
    if (unit?.convoyCargo && unit.convoyCargo.resourceType && Number(unit.convoyCargo.amount) > 0) {
        const res = unit.convoyCargo.resourceType;
        loads.push({ kind: res === "diesel" ? "fuel" : "commodity", resourceType: res, amount: Number(unit.convoyCargo.amount) });
    }
    if (unit?.raidedCargo && typeof unit.raidedCargo === "object") {
        for (const [res, amt] of Object.entries(unit.raidedCargo)) {
            if (Number(amt) > 0) {
                loads.push({ kind: res === "diesel" ? "fuel" : "commodity", resourceType: res, amount: Number(amt) });
            }
        }
    }

    return mergeLoads(loads);
}

/** Resolve the fraction of carried load spilled into salvage crates on destruction. */
export function resolveCrateDropShare(entity, unit, rules = DEFAULT_CONVOY_RAIDING_RULES) {
    const unitType = unit?.unitType || "";
    const unitShares = rules?.unitDropShares || DEFAULT_CONVOY_RAIDING_RULES.unitDropShares;
    if (Object.hasOwn(unitShares, unitType)) {
        return Math.min(1, Math.max(0, Number(unitShares[unitType])));
    }
    const isHarvester = Boolean(entity?.getComponent?.("HarvesterComponent")) || unitType === "harvester";
    if (isHarvester) {
        const factionShares = rules?.harvesterDropShareByFaction || DEFAULT_CONVOY_RAIDING_RULES.harvesterDropShareByFaction;
        if (unit?.faction && Object.hasOwn(factionShares, unit.faction)) {
            return Math.min(1, Math.max(0, Number(factionShares[unit.faction])));
        }
    }
    const fallback = Number(rules?.defaultCrateDropShare ?? DEFAULT_CONVOY_RAIDING_RULES.defaultCrateDropShare);
    return Math.min(1, Math.max(0, Number.isFinite(fallback) ? fallback : 0.7));
}

function normalizeRules(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
        ...DEFAULT_CONVOY_RAIDING_RULES,
        ...src,
        harvesterDropShareByFaction: {
            ...DEFAULT_CONVOY_RAIDING_RULES.harvesterDropShareByFaction,
            ...(src.harvesterDropShareByFaction || {})
        },
        unitDropShares: {
            ...DEFAULT_CONVOY_RAIDING_RULES.unitDropShares,
            ...(src.unitDropShares || {})
        }
    };
}

/**
 * Deterministic ECS system spawning timed commodity and fuel haulage crates on
 * vehicle destruction, resolving pickups (refuel / cargo load / raider carry),
 * and crediting raided cargo when a vehicle returns within `BASE_REACH_TILES`.
 */
export class HaulageCrateSystem extends System {
    constructor(world, {
        match = null,
        tileMap = null,
        tileSize = tileMap?.tileSize ?? DEFAULT_TILE_SIZE,
        unitDefs = null,
        rules = null,
        onCrateDropped = null,
        onCrateCollected = null,
        onCrateDelivered = null,
        onConvoyCrateRaided = null
    } = {}) {
        super(world);
        this.priority = 3.7;
        this.requiredComponents = [UnitComponent, TransformComponent];
        this.match = match;
        this.tileMap = tileMap;
        this.tileSize = tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
        this.unitDefs = unitDefs;
        this.rules = normalizeRules(rules);
        this.onCrateDropped = typeof onCrateDropped === "function" ? onCrateDropped : null;
        this.onCrateCollected = typeof onCrateCollected === "function" ? onCrateCollected : null;
        this.onCrateDelivered = typeof onCrateDelivered === "function" ? onCrateDelivered : null;
        this.onConvoyCrateRaided = typeof onConvoyCrateRaided === "function" ? onConvoyCrateRaided : null;

        this.crates = [];
        this.nextCrateId = 1;

        if (world) {
            world.haulageCrateSystem = this;
        }
    }

    destroy() {
        if (this.world?.haulageCrateSystem === this) {
            this.world.haulageCrateSystem = null;
        }
        super.destroy();
    }

    hasActiveState() {
        return this.crates.length > 0;
    }

    /** Shift active crate positions when a campaign map grows. */
    shiftPosition(shift) {
        if (!shift) return;
        for (const crate of this.crates) {
            const moved = shift.point ? shift.point({ x: crate.x, y: crate.y }) : { x: crate.x + (shift.dx || 0) * this.tileSize, y: crate.y + (shift.dy || 0) * this.tileSize };
            crate.x = moved.x;
            crate.y = moved.y;
        }
    }

    /** Hook invoked by `UnitDeathSystem` when a ground vehicle is destroyed. */
    onVehicleDestroyed(entity, { x = 0, y = 0, unit = null, unitDef = null, nowMs = this.world?.simTimeMs ?? 0 } = {}) {
        const u = unit ?? entity?.getComponent?.(UnitComponent);
        if (!u) return [];
        const def = unitDef ?? lookupDef(this.unitDefs, u.unitType);
        if (def?.class === "infantry" || def?.class === "air" || def?.movementClass === "naval" || def?.movementClass === "air") {
            return [];
        }
        const loads = extractDestroyableLoads(entity);
        if (loads.length === 0) return [];

        const share = resolveCrateDropShare(entity, u, this.rules);
        if (share <= 0) return [];

        const entries = [];
        for (const load of loads) {
            const rawDropped = load.amount * share;
            const dropped = rawDropped >= 0.5 ? Math.min(Math.ceil(load.amount), Math.max(1, Math.round(rawDropped))) : 0;
            if (dropped > 0) {
                entries.push({ ...load, amount: dropped });
            }
        }
        if (entries.length === 0) return [];

        const minCrates = Math.max(1, Math.trunc(Number(this.rules.minCrates) || 1));
        const maxCrates = Math.max(minCrates, Math.trunc(Number(this.rules.maxCrates) || 3));
        const unitsPerCrate = Math.max(1, Math.trunc(Number(this.rules.unitsPerCrate) || 8));

        // Build 1..maxCrates total physical crates across all spilled cargo loads.
        const planned = [];
        let budget = maxCrates;
        for (let i = 0; i < entries.length && budget > 0; i++) {
            const entry = entries[i];
            const remainingLoads = entries.length - i - 1;
            const maxForEntry = Math.max(1, budget - remainingLoads);
            const desired = Math.max(minCrates, Math.min(entry.amount, Math.ceil(entry.amount / unitsPerCrate)));
            const count = Math.min(maxForEntry, desired);
            const base = Math.floor(entry.amount / count);
            const rem = entry.amount % count;
            for (let k = 0; k < count; k++) {
                const amt = base + (k < rem ? 1 : 0);
                if (amt > 0) {
                    planned.push({ kind: entry.kind, resourceType: entry.resourceType, amount: amt });
                }
            }
            budget -= count;
        }

        const total = planned.length;
        const spawned = [];
        const baseRadius = total === 1
            ? this.tileSize * 0.2
            : this.tileSize * Math.max(0, Number(this.rules.scatterRadiusTiles) || 0.65);

        for (let i = 0; i < total; i++) {
            const p = planned[i];
            const angleDeg = (((entity.id * 137) + i * Math.round(360 / Math.max(1, total))) % 360);
            const angle = angleDeg * (Math.PI / 180);
            let cx = x + Math.cos(angle) * baseRadius;
            let cy = y + Math.sin(angle) * baseRadius;
            if (this.tileMap?.worldToTile && this.tileMap?.inBounds && this.tileMap?.isPassable) {
                const tile = this.tileMap.worldToTile(cx, cy);
                if (!this.tileMap.inBounds(tile.tx, tile.ty) || !this.tileMap.isPassable(tile.tx, tile.ty, "wheeled")) {
                    cx = x;
                    cy = y;
                }
            }
            const crate = {
                id: this.nextCrateId++,
                kind: p.kind,
                resourceType: p.resourceType,
                amount: p.amount,
                initialAmount: p.amount,
                x: cx,
                y: cy,
                ownerSide: u.playerId ?? u.faction ?? null,
                convoyId: entity.convoyId ?? u.convoyId ?? null,
                createdAtMs: Math.trunc(nowMs),
                expiresAtMs: Math.trunc(nowMs + Math.max(1000, Number(this.rules.crateLifetimeMs) || 45000)),
                variant: Math.abs((entity.id || 0) + i) % 4
            };
            this.crates.push(crate);
            spawned.push(crate);
        }

        const maxActive = Math.max(1, Math.trunc(Number(this.rules.maxActiveCrates) || 64));
        if (this.crates.length > maxActive) {
            this.crates.splice(0, this.crates.length - maxActive);
        }
        if (spawned.length > 0) {
            this.onCrateDropped?.(spawned, entity);
        }
        return spawned;
    }

    _hasFriendlyDepotNear(side, x, y, reachPx) {
        if (!side || !this.world?.entities) return false;
        for (const entity of this.world.entities) {
            if (!entity?.active || entity.destroyed) continue;
            const b = entity.getComponent?.(BuildingComponent);
            if (!b || b.constructing) continue;
            if (!b.isHeadquarters && !b.isDropoff && b.buildingType !== "supply-dump") continue;
            const owner = sideOf(entity);
            if (owner !== side) continue;
            const hp = entity.getComponent?.(HealthComponent);
            if (hp?.isDead) continue;
            const pos = entity.getComponent?.(TransformComponent);
            if (pos && Math.hypot(pos.x - x, pos.y - y) <= reachPx) {
                return true;
            }
        }
        return false;
    }

    _collectCrateIntoVehicle(crate, entity, unit) {
        const res = crate.resourceType;
        let taken = 0;

        if (crate.kind === "fuel") {
            let remaining = crate.amount;
            const fuel = entity.getComponent?.("FuelComponent");
            if (fuel && fuel.amount < fuel.capacity) {
                const tankUnits = Math.max(1, Number(fuel.tank) || 1);
                const neededUnits = ((fuel.capacity - fuel.amount) / Math.max(1, fuel.capacity)) * tankUnits;
                const usedUnits = Math.min(remaining, neededUnits);
                if (usedUnits > 0) {
                    fuel.amount = Math.min(fuel.capacity, fuel.amount + (usedUnits / tankUnits) * fuel.capacity);
                    if (typeof fuel.level === "function" ? fuel.level() >= RESTART_FUEL : (fuel.amount / fuel.capacity) >= RESTART_FUEL) {
                        fuel.stranded = false;
                    }
                    fuel.supplied = true;
                    remaining -= usedUnits;
                    taken += usedUnits;
                }
            }
            if (remaining > 0) {
                const truck = entity.getComponent?.("MetalTruckComponent");
                if (truck && truck.acceptsResource?.("diesel") && (!truck.carriedResourceType || truck.carriedResourceType === "diesel") && truck.currentLoad < truck.maxCapacity) {
                    const take = Math.min(remaining, truck.maxCapacity - truck.currentLoad);
                    if (take > 0) {
                        truck.currentLoad += take;
                        truck.carriedResourceType = "diesel";
                        remaining -= take;
                        taken += take;
                    }
                }
            }
            if (remaining > 0) {
                const supply = entity.getComponent?.("SupplySourceComponent");
                if (supply && !supply.fromStockpile && supply.stock < supply.capacity) {
                    const take = Math.min(remaining, supply.capacity - supply.stock);
                    if (take > 0) {
                        supply.stock += take;
                        remaining -= take;
                        taken += take;
                    }
                }
            }
            if (remaining >= 1) {
                const maxCarry = Math.max(1, Math.trunc(Number(this.rules.maxRaiderCarryUnits) || 24));
                const room = Math.max(0, maxCarry - currentRaidedTotal(unit));
                const take = Math.min(Math.floor(remaining), room);
                if (take > 0) {
                    addRaidedCargo(unit, "diesel", take);
                    remaining -= take;
                    taken += take;
                }
            }
            crate.amount = Math.max(0, remaining);
            if (crate.amount < 0.25) crate.amount = 0;
            return taken;
        }

        // Commodity crate pickup: compatible hauler first, else raider carry for EC22 base return.
        const harv = entity.getComponent?.("HarvesterComponent");
        if (harv && harv.acceptsResource?.(res) && (!harv.carriedResourceType || harv.carriedResourceType === res) && harv.currentLoad < harv.maxCapacity) {
            const take = Math.min(crate.amount, harv.maxCapacity - harv.currentLoad);
            harv.currentLoad += take;
            harv.carriedResourceType = res;
            crate.amount -= take;
            return take;
        }
        const truck = entity.getComponent?.("MetalTruckComponent");
        if (truck && truck.acceptsResource?.(res) && (!truck.carriedResourceType || truck.carriedResourceType === res) && truck.currentLoad < truck.maxCapacity) {
            const take = Math.min(crate.amount, truck.maxCapacity - truck.currentLoad);
            truck.currentLoad += take;
            truck.carriedResourceType = res;
            crate.amount -= take;
            return take;
        }
        const foodHarv = entity.getComponent?.("FoodHarvesterComponent");
        if (foodHarv && res === "food" && foodHarv.currentLoad < foodHarv.maxCapacity) {
            const take = Math.min(crate.amount, foodHarv.maxCapacity - foodHarv.currentLoad);
            foodHarv.currentLoad += take;
            foodHarv.carriedResourceType = "food";
            crate.amount -= take;
            return take;
        }

        const maxCarry = Math.max(1, Math.trunc(Number(this.rules.maxRaiderCarryUnits) || 24));
        const room = Math.max(0, maxCarry - currentRaidedTotal(unit));
        const take = Math.min(crate.amount, room);
        if (take > 0) {
            addRaidedCargo(unit, res, take);
            crate.amount -= take;
            return take;
        }
        return 0;
    }

    update() {
        if (this.destroyed || !this.world) return;
        const nowMs = this.world.simTimeMs ?? 0;

        // 1. Expire timed-out or emptied crates.
        if (this.crates.length > 0) {
            this.crates = this.crates.filter((c) => c && c.amount > 0 && nowMs < c.expiresAtMs);
        }

        const vehicles = Array.from(this.entities)
            .filter((e) => isGroundVehicleEntity(e, this.unitDefs))
            .sort((a, b) => a.id - b.id);

        // 2. Check pickups for remaining active crates.
        if (this.crates.length > 0 && vehicles.length > 0) {
            const pickupPx = Math.max(0.25, Number(this.rules.pickupRadiusTiles) || 1.15) * this.tileSize;
            const graceMs = Math.max(0, Number(this.rules.sameSidePickupGraceMs) || 800);
            const surviving = [];

            for (const crate of this.crates) {
                let emptied = false;
                for (const vehicle of vehicles) {
                    const unit = vehicle.getComponent(UnitComponent);
                    const tr = vehicle.getComponent(TransformComponent);
                    if (!unit || !tr) continue;
                    const side = sideOf(vehicle);
                    if (side && side === crate.ownerSide && (nowMs - crate.createdAtMs) < graceMs) continue;
                    if (Math.hypot(tr.x - crate.x, tr.y - crate.y) > pickupPx) continue;

                    const taken = this._collectCrateIntoVehicle(crate, vehicle, unit);
                    if (taken > 0) {
                        this.onCrateCollected?.({ crate, vehicle, side, taken });
                        if (crate.convoyId && side && side !== crate.ownerSide) {
                            this.onConvoyCrateRaided?.(crate.convoyId, 1);
                        }
                        if (crate.amount <= 0) {
                            emptied = true;
                            break;
                        }
                    }
                }
                if (!emptied && crate.amount > 0) surviving.push(crate);
            }
            this.crates = surviving;
        }

        // 3. Credit raided cargo once a vehicle returns within EC22 base stock radius.
        if (this.match && vehicles.length > 0) {
            const reachPx = BASE_REACH_TILES * this.tileSize;
            for (const vehicle of vehicles) {
                const unit = vehicle.getComponent(UnitComponent);
                if (!unit?.raidedCargo || typeof unit.raidedCargo !== "object") continue;
                const keys = Object.keys(unit.raidedCargo).filter((k) => Number(unit.raidedCargo[k]) > 0);
                if (keys.length === 0) {
                    unit.raidedCargo = null;
                    continue;
                }
                const side = sideOf(vehicle);
                if (!side) continue;
                const tr = vehicle.getComponent(TransformComponent);
                if (!tr) continue;
                const base = baseAt(this.match, side, tr.x, tr.y, reachPx);
                const hasDepot = Boolean(base) || this._hasFriendlyDepotNear(side, tr.x, tr.y, reachPx);
                if (!hasDepot) continue;

                const cargoToDeliver = {};
                for (const k of keys) cargoToDeliver[k] = Number(unit.raidedCargo[k]);
                if (base) {
                    const { delivered, overflow } = deliverToBase(this.match, side, base, cargoToDeliver);
                    const leftoverKeys = Object.keys(overflow).filter((k) => Number(overflow[k]) > 0);
                    unit.raidedCargo = leftoverKeys.length > 0 ? overflow : null;
                    if (Object.keys(delivered).length > 0) {
                        this.onCrateDelivered?.({ vehicle, side, baseId: base.id, delivered });
                    }
                } else {
                    const delivered = {};
                    for (const [res, amt] of Object.entries(cargoToDeliver)) {
                        deliverAt(this.match, side, tr.x, tr.y, res, amt);
                        delivered[res] = amt;
                    }
                    unit.raidedCargo = null;
                    this.onCrateDelivered?.({ vehicle, side, baseId: null, delivered });
                }
            }
        }
    }

    /** Export active crates deterministically for SaveLoad persistence. */
    toJSON() {
        return {
            nextCrateId: Math.trunc(this.nextCrateId),
            crates: this.crates.map((c) => ({ ...c }))
        };
    }

    /** Restore active crates from SaveLoad persistence. */
    loadFromJSON(saved) {
        if (!saved || typeof saved !== "object") {
            this.crates = [];
            this.nextCrateId = 1;
            return;
        }
        const rawCrates = Array.isArray(saved.crates) ? saved.crates : [];
        this.crates = rawCrates.map((c) => ({ ...c }));
        const maxId = this.crates.reduce((m, c) => Math.max(m, Number(c.id) || 0), 0);
        this.nextCrateId = Math.max(Math.trunc(Number(saved.nextCrateId) || 1), maxId + 1);
    }

    /** Deterministic 32-bit hex digest mixed into `hashSimState`. */
    hash() {
        let h = 0x811c9dc5;
        const mix = (str) => {
            for (let i = 0; i < str.length; i++) {
                h ^= str.charCodeAt(i);
                h = Math.imul(h, 0x01000193) >>> 0;
            }
        };
        mix(`n:${Math.trunc(this.nextCrateId)};`);
        const ordered = [...this.crates].sort((a, b) => a.id - b.id);
        for (const c of ordered) {
            mix(`${c.id},${c.kind},${c.resourceType},${Math.round(c.amount * 100)},${toFixed(c.x)},${toFixed(c.y)},${Math.trunc(c.createdAtMs)},${Math.trunc(c.expiresAtMs)};`);
        }
        return (h >>> 0).toString(16).padStart(8, "0");
    }
}

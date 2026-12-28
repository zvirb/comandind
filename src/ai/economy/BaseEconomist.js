/**
 * What a computer player orders at its base in a real match (AI18): the steps of
 * its opening, mines and trucks to pay for them, then an army.
 *
 * It reads the base through `BaseBuildingSystem`, exactly what the build panel
 * shows a player, and answers with the same `BUILD` orders. Pure deterministic
 * module: no DOM, PIXI, clock or Math.random.
 */

import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { HarvesterComponent } from "../../ecs/ResourceComponents.js";
import { MetalTruckComponent } from "../../ecs/economy/MetalTruckSystem.js";
import { FoodHarvesterComponent } from "../../ecs/economy/FoodHarvesterSystem.js";
import { MobileMineComponent, isOilRigEntity, isSeamPocketOccupied, isSeepOccupied } from "../../ecs/economy/MobileMineSystem.js";
import { linesOf } from "../../ecs/economy/NetworkLines.js";
import { getPocketYieldPerMinute, isFiniteStripMineSite } from "../../map/stripMines.js";
import { getOilSeepYieldPerMinute } from "../../map/mapFeatures.js";
import { sideOf } from "../../ecs/combat/targeting.js";
import { isPlantRunning } from "../../ecs/economy/PowerGrid.js";
import { getFactionTradeRatio } from "../../ecs/economy/trade.js";
import { FuelComponent } from "../../ecs/supply/fuel.js";
import { canEndLine, hasBuildingCapability, producerCapabilityForUnit, resolveForFaction } from "../../data/capabilities.js";
import { atBase, baseAt, basesOf } from "../../game/baseStocks.js";
import { getFactionResources } from "../../game/matchState.js";
import { chooseNextCounterUnit } from "../army/ArmyComposer.js";

/** A step that can't be paid for this long is left out until it can. */
export const SKIP_AFTER_MS = 60000;
/** How much of each a base likes to have, one against the other: what it has least of for this is dug first. */
const LIKED_STOCK = Object.freeze({ steel: 3, concrete: 1, copper: 0.6 });
/** How many tiles further a mine drives for something the base needs one rank more. */
const TILES_PER_RANK = 60;
/** Oil further than this from the drop-off is left alone: the tankers would drive all day, and nobody guards them. */
const SEEP_REACH_TILES = 60;
/** With less diesel than this in stock while the first rig pumps, a second one is wanted. */
const DIESEL_SHORT = 8;
/** One rig fills more tankers than one can carry off. */
const TANKERS_PER_RIG = 2;
/** After a try to lay a pipe from a rig, the next one waits this long: looking for a way is slow. */
const PIPE_RETRY_MS = 20000;
const FOOD_TO_FARM = 14;
/** What a base should always have. Less than this is traded for, from goods it has more than twice this of. */
const TRADE_LEVEL = Object.freeze({ "dirty-energy": 8, food: 8, steel: 12, concrete: 10 });
const DIESEL_TO_BURN = 2;
/** Dirty coal burns from half of the liked energy until there is twice as much: the smoke is not worth more. */
const COAL_UNTIL = 2;
/** The share of its energy level below which a base is stuck. */
const NO_ENERGY = 0.5;

/**
 * What a computer player looks after at once, per Q25 difficulty level. No level has a largest army (Q18: no unit cap).
 * The easier two only add to theirs more slowly: `armyStart` units, and `armyPerMinute` more each minute.
 */
export const ECONOMY_BY_DIFFICULTY = Object.freeze({
    easy: Object.freeze({ maxMines: 1, maxTrucks: 2, wantedHarvesters: 0, maxFactories: 1, laysPipes: false, armyStart: 4, armyPerMinute: 0.5, unitsInLine: 1, allowTechTrade: false, proactiveTechTrade: false }),
    normal: Object.freeze({ maxMines: 2, maxTrucks: 3, wantedHarvesters: 1, maxFactories: 1, laysPipes: true, armyStart: 14, armyPerMinute: 1.5, unitsInLine: 1, allowTechTrade: true, proactiveTechTrade: false }),
    hard: Object.freeze({ maxMines: 3, maxTrucks: 6, wantedHarvesters: 1, maxFactories: 2, laysPipes: true, unitsInLine: 2, allowTechTrade: true, proactiveTechTrade: true }),
    brutal: Object.freeze({ maxMines: 3, maxTrucks: 6, wantedHarvesters: 2, maxFactories: 2, laysPipes: true, unitsInLine: 3, allowTechTrade: true, proactiveTechTrade: true })
});
const TECH_TRADE_LEVEL = Object.freeze({ diesel: 4, copper: 3 });
const SURPLUS_GOODS = Object.freeze(["food", "steel", "concrete", "copper", "crystal"]);

const add = (counts, id, n = 1) => { counts[id] = (counts[id] || 0) + n; };
const isAlive = (entity) => entity.active && !entity.destroyed && !entity.getComponent(HealthComponent)?.isDead;

/** Everything the faction has, is putting up and has ordered. */
export function takeCensus(world, baseSystem, side) {
    const census = { owned: {}, queued: {}, completed: new Set(), mines: [], rigs: 0, pumping: 0, trucks: 0, tankers: 0, harvesters: 0, foodHarvesters: 0, combatVehicles: 0, needsFuel: false };
    for (const entity of world.entities) {
        if (!isAlive(entity)) continue;
        const building = entity.getComponent(BuildingComponent);
        if (building && (building.playerId ?? building.faction) === side) {
            add(census.owned, building.buildingType); // also while it goes up, or it would be ordered again
            if (!building.constructing) census.completed.add(building.buildingType);
        }
        const unit = entity.getComponent(UnitComponent);
        if (!unit || (unit.playerId ?? unit.faction) !== side) continue;
        add(census.owned, unit.unitType);
        const mine = entity.getComponent(MobileMineComponent);
        if (mine?.unitType === "oil-rig") {
            census.rigs++;
            if (mine.unpacked) census.pumping++;
        } else if (mine) census.mines.push(mine);
        const truck = entity.getComponent(MetalTruckComponent);
        if (truck) census[truck.unitType === "oil-tanker" ? "tankers" : "trucks"]++;
        if (entity.hasComponent(HarvesterComponent)) census.harvesters++;
        if (entity.hasComponent(FoodHarvesterComponent)) census.foodHarvesters++;
        const def = baseSystem.unitDefs?.get(unit.unitType);
        if (def?.weapon && def?.fuel) census.combatVehicles++;
        const fuel = entity.getComponent(FuelComponent);
        if (fuel && !mine?.unpacked && (fuel.stranded || fuel.level() < 0.5)) census.needsFuel = true;
    }
    const yard = baseSystem.yardOf(side);
    for (const id of yard.ready) add(census.queued, id);
    for (const queue of [yard.queue, ...Object.values(yard.unitQueues || {})]) {
        for (const { itemId } of queue.items || []) add(census.queued, itemId);
    }
    return census;
}

function nearestDropoffTile(world, side, fallbackTx, fallbackTy, tileSize) {
    if (!world || !side) return { tx: fallbackTx, ty: fallbackTy };
    let bestRefinery = null;
    let bestRefDist = Infinity;
    let bestHq = null;
    let bestHqDist = Infinity;
    for (const entity of world.entities || []) {
        if (!isAlive(entity)) continue;
        const b = entity.getComponent(BuildingComponent);
        if (!b || b.constructing || (b.playerId ?? b.faction) !== side) continue;
        const t = entity.getComponent(TransformComponent);
        if (!t) continue;
        const tx = t.x / tileSize;
        const ty = t.y / tileSize;
        const d = Math.hypot(tx - fallbackTx, ty - fallbackTy);
        if (b.buildingType === "refinery" && d < bestRefDist) {
            bestRefDist = d;
            bestRefinery = { tx, ty };
        } else if (b.buildingType === "hq" && d < bestHqDist) {
            bestHqDist = d;
            bestHq = { tx, ty };
        }
    }
    return bestRefinery ?? bestHq ?? { tx: fallbackTx, ty: fallbackTy };
}

function haulWayTiles(site, seam, dropoff, tileMap) {
    let best = Math.hypot(seam.x - dropoff.tx, seam.y - dropoff.ty);
    if (Array.isArray(site?.ramps) && site.ramps.length > 0) {
        best = Infinity;
        for (const ramp of site.ramps) {
            const exit = ramp?.tiles?.[0];
            if (!exit) continue;
            let len = Math.hypot(seam.x - exit.x, seam.y - exit.y) + Math.hypot(exit.x - dropoff.tx, exit.y - dropoff.ty);
            if (tileMap && typeof tileMap.isPassable === "function") {
                const steps = Math.max(1, Math.ceil(Math.hypot(dropoff.tx - exit.x, dropoff.ty - exit.y)));
                let blocked = 0;
                for (let s = 1; s < steps; s++) {
                    const sx = Math.floor(exit.x + ((dropoff.tx - exit.x) * s) / steps);
                    const sy = Math.floor(exit.y + ((dropoff.ty - exit.y) * s) / steps);
                    if (!tileMap.isPassable(sx, sy, "wheeled")) blocked++;
                }
                len += blocked * 2;
            }
            if (len < best) best = len;
        }
    }
    return Math.max(1, Number.isFinite(best) ? best : 1);
}

/**
 * The free patch of seam this base should dig next, judged by yield per minute
 * and haul way to the refinery (EC23), while favouring what the base is shortest of.
 * `taken` holds patches that other mines drive to.
 */
export function chooseSeam(world, stripMines, stock, fromX, fromY, tileSize, taken = new Set(), options = {}) {
    const dropoff = options.dropoff
        ? { tx: options.dropoff.x / tileSize, ty: options.dropoff.y / tileSize }
        : nearestDropoffTile(world, options.side, fromX / tileSize, fromY / tileSize, tileSize);
    const bestPerType = new Map();
    for (const site of stripMines || []) {
        for (const seam of site?.seamTiles || []) {
            const finite = isFiniteStripMineSite(site, seam);
            if (finite && (seam.depleted || seam.amount <= 0)) continue;
            const type = seam.resourceType ?? site.resourceType;
            if (!(type in LIKED_STOCK)) continue;
            const pocketId = seam.pocketId ?? site.pocketId ?? `${site.id}:${seam.x},${seam.y}`;
            if (taken.has(pocketId) || isSeamPocketOccupied(world, site.id, pocketId)) continue;
            const x = (seam.x + 0.5) * tileSize;
            const y = (seam.y + 0.5) * tileSize;
            const distance = Math.hypot(x - fromX, y - fromY);
            const wayTiles = haulWayTiles(site, seam, dropoff, options.tileMap);
            const yieldPerMinute = getPocketYieldPerMinute(site, pocketId, options.miningRules);
            const timeCost = (wayTiles + 0.25 * (distance / tileSize)) / (yieldPerMinute / 90);
            const prev = bestPerType.get(type);
            if (prev && timeCost >= prev.timeCost) continue;
            bestPerType.set(type, { x, y, tx: seam.x, ty: seam.y, type, pocketId, siteId: site.id, seam, distance, wayTiles, yieldPerMinute, timeCost });
        }
    }
    const byNeed = [...bestPerType.values()].sort((a, b) => (
        (stock[a.type] || 0) / LIKED_STOCK[a.type] - (stock[b.type] || 0) / LIKED_STOCK[b.type] || (a.type < b.type ? -1 : 1)
    ));
    let best = null;
    byNeed.forEach((seam, rank) => {
        const cost = seam.timeCost + rank * TILES_PER_RANK;
        if (!best || cost < best.cost) best = { ...seam, cost };
    });
    return best;
}

/**
 * The free oil seep in reach whose oil gets home fastest, or null. `taken`
 * holds seeps that other rigs of this side drive to.
 */
export function chooseSeep(world, dieselSeeps, fromX, fromY, tileSize, { side, taken = new Set(), rules } = {}) {
    const dropoff = nearestDropoffTile(world, side, fromX / tileSize, fromY / tileSize, tileSize);
    let best = null;
    for (const seep of dieselSeeps || []) {
        if (taken.has(seep.id) || (seep.finite && seep.amount <= 0) || isSeepOccupied(world, seep.id)) continue;
        const { x: tx, y: ty } = seep.seepTile ?? seep;
        const wayTiles = Math.hypot(tx - dropoff.tx, ty - dropoff.ty);
        if (wayTiles > SEEP_REACH_TILES) continue;
        const cost = wayTiles / getOilSeepYieldPerMinute(seep, rules);
        if (best && cost >= best.cost) continue;
        best = { x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize, tx, ty, type: "diesel", pocketId: seep.id, siteId: seep.id, seam: seep, cost };
    }
    return best;
}

export class BaseEconomist {
    constructor({ world, match, baseSystem, powerSystem = null, faction, playerId = faction, executor, difficulty = null }) {
        Object.assign(this, { world, match, baseSystem, powerSystem, faction, playerId: playerId ?? faction, executor });
        this.profile = ECONOMY_BY_DIFFICULTY[difficulty?.id] || ECONOMY_BY_DIFFICULTY.normal;
        this.pipeRetryMs = new Map(); // rig id -> when to try for a pipe again
        this.waiting = null; // { itemId, sinceMs }: the step that can't be paid for
    }

    /** What the base of the headquarters `yard` still has once everything ordered there is paid for. */
    stockOf(yard) {
        const { x, y } = yard.getComponent(TransformComponent);
        const base = baseAt(this.match, this.playerId, x, y) || basesOf(this.match, this.playerId)[0];
        const stock = atBase(this.match, this.playerId, base, (at) => ({ ...getFactionResources(at, this.playerId) }));
        for (const [type, amount] of Object.entries(this.baseSystem.needOf(this.playerId, base))) stock[type] = (stock[type] || 0) - amount;
        return stock;
    }

    unitId(role) {
        return resolveForFaction(role, "units", this.faction, this.baseSystem.unitDefs);
    }

    /** The unit's `BUILD` order, or null while it is locked, too dear or the lines are full. `keep` stays in the stock. */
    unitOrder(itemId, stock, keep = {}) {
        const def = this.baseSystem.unitDefs.get(itemId);
        if (!def || !this.unlocked.has(itemId) || !this.canPay(stock, def.costs, keep)) return null;
        const capability = producerCapabilityForUnit(def);
        const room = this.baseSystem.producersOf(this.playerId, capability).length * this.profile.unitsInLine;
        if (this.baseSystem.unitQueueOf(this.playerId, capability).length >= room) return null;
        return { itemId, category: "unit" };
    }

    canPay(stock, costs, keep = {}) {
        return Object.entries(costs || {}).every(([type, amount]) => amount <= 0 || (stock[type] || 0) >= amount + (keep[type] || 0));
    }

    hasStandingVehicleFactory() {
        for (const entity of this.world.entities) {
            if (!isAlive(entity)) continue;
            const b = entity.getComponent(BuildingComponent);
            if (
                b
                && (b.playerId ?? b.faction) === this.playerId
                && !b.constructing
                && hasBuildingCapability(b.buildingType, "build-vehicles", this.baseSystem.buildingDefs)
            ) {
                return true;
            }
        }
        return false;
    }

    /**
     * The next command `{ type, payload }` of this base, or null: something to make, or a trade for what it lacks.
     * @param {{seen: object|null, hasSeam: boolean, hasSeep: boolean}} knows - enemies seen lately, and whether a
     *   free seam and a free oil seep are left
     */
    nextCommand(yard, simTimeMs, knows = {}) {
        const stock = this.stockOf(yard);
        const coal = this.coalOrder(stock);
        if (coal) return coal;
        const pipe = this.pipeOrder(stock, simTimeMs);
        if (pipe) return pipe;
        const canProduceVehicles = this.baseSystem.producersOf(this.playerId, "build-vehicles").length > 0
            && this.hasStandingVehicleFactory()
            && this.baseSystem.unitQueueOf(this.playerId, "build-vehicles").length === 0;
        if (canProduceVehicles && ((stock.diesel || 0) < 3 || (stock.copper || 0) < 2)) {
            let needsFirstHarvesterTrade = false;
            if (this.profile.allowTechTrade && this.profile.wantedHarvesters > 0 && ((stock.diesel || 0) < 3 || (stock.copper || 0) < 1)) {
                const census = takeCensus(this.world, this.baseSystem, this.playerId);
                const harvesterId = this.unitId("harvester");
                const hasDropoff = [...census.completed].some((id) => (
                    hasBuildingCapability(id, "dropoff", this.baseSystem.buildingDefs)
                    && !hasBuildingCapability(id, "headquarters", this.baseSystem.buildingDefs)
                ));
                const haveHarvesters = census.harvesters + (harvesterId ? (census.queued[harvesterId] || 0) : 0);
                needsFirstHarvesterTrade = Boolean(harvesterId && hasDropoff && haveHarvesters === 0);
            }
            if (this.profile.proactiveTechTrade || needsFirstHarvesterTrade) {
                const techTrade = this.trade(yard, stock);
                if (techTrade) return techTrade;
            }
        }
        const order = this.nextOrder(stock, simTimeMs, knows);
        if (!order) return this.trade(yard, stock);
        return { type: COMMAND_TYPES.BUILD, payload: order.category === "building" ? { ...order, buildingId: yard.id } : order };
    }

    /** Burn dirty coal in every plant that can while energy is short, and stop once there is plenty. */
    coalOrder(stock) {
        const share = (stock["dirty-energy"] || 0) / TRADE_LEVEL["dirty-energy"];
        const enabled = share < NO_ENERGY;
        if (!enabled && share < COAL_UNTIL) return null;
        let plant = null;
        for (const entity of this.world.entities) {
            const building = entity.getComponent(BuildingComponent);
            if (!building || (building.playerId ?? building.faction) !== this.playerId || !isPlantRunning(entity)) continue;
            if (!this.baseSystem.buildingDefs.get(building.buildingType)?.dirtyCoal || building.burnsDirtyCoal === enabled) continue;
            if (!plant || entity.id < plant.id) plant = entity;
        }
        return plant && { type: COMMAND_TYPES.BURN_COAL, payload: { entityId: plant.id, enabled } };
    }

    /** One trade for what is shortest, vehicle inputs (diesel/copper) once a factory stands, or diesel burnt for energy. */
    trade(yard, stock) {
        const share = (type) => (stock[type] || 0) / (TRADE_LEVEL[type] ?? 6);
        const ratio = getFactionTradeRatio(this.world, this.playerId, { buildingDefs: this.baseSystem.buildingDefs });
        let [short] = Object.keys(TRADE_LEVEL).filter((type) => (stock[type] || 0) / TRADE_LEVEL[type] < 1).sort((a, b) => share(a) - share(b));
        let receiveType = short;
        if (
            !short
            && this.profile.allowTechTrade
            && this.baseSystem.producersOf(this.playerId, "build-vehicles").length > 0
            && this.hasStandingVehicleFactory()
        ) {
            const techShort = Object.keys(TECH_TRADE_LEVEL)
                .filter((type) => (stock[type] || 0) < TECH_TRADE_LEVEL[type])
                .sort((a, b) => (stock[a] || 0) / TECH_TRADE_LEVEL[a] - (stock[b] || 0) / TECH_TRADE_LEVEL[b]);
            if (techShort.length > 0) {
                receiveType = techShort[0];
                short = receiveType;
            }
        }
        if (!short) return null;
        const energy = short === "dirty-energy";
        if (energy && (stock.diesel || 0) >= DIESEL_TO_BURN) return { type: COMMAND_TYPES.CONVERT_ENERGY, payload: { mode: "dirty", baseId: yard.id } };
        // Without energy no mine can be made and nothing more comes in: then it gives what it would rather keep
        const spare = energy && share(short) < NO_ENERGY ? 1 : 2;
        const floorFor = (type) => TRADE_LEVEL[type] ?? 6;
        const [giveType] = SURPLUS_GOODS.filter((type) => type !== short)
            .filter((type) => (stock[type] || 0) - ratio >= spare * floorFor(type))
            .sort((a, b) => (stock[b] || 0) / floorFor(b) - (stock[a] || 0) / floorFor(a));
        if (!giveType) return null;
        return { type: COMMAND_TYPES.TRADE_RESOURCES, payload: { giveType, receiveType: energy ? "diesel" : receiveType, baseId: yard.id } };
    }

    nextOrder(stock, simTimeMs, { seen = null, hasSeam = false, hasSeep = false }) {
        const { baseSystem, playerId } = this;
        const census = takeCensus(this.world, baseSystem, playerId);
        this.unlocked = new Set(baseSystem.unitOptionsOf(playerId).filter(({ unlocked }) => unlocked).map(({ id }) => id));
        const mineId = this.unitId("mobile-mine");
        const truckId = this.unitId("mine-truck");
        const coming = census.queued[mineId] || 0;
        const working = census.mines.filter((mine) => !mine.isSpent?.()).length + coming;
        const trucks = census.trucks + (census.queued[truckId] || 0);

        // Without a mine and a truck nothing comes in: they go before everything a factory could make
        if (hasSeam && working === 0) {
            const order = this.unitOrder(mineId, stock);
            if (order) return order;
        }
        if (trucks === 0) {
            const order = this.unitOrder(truckId, stock);
            if (order) return order;
        }

        const step = this.openingStep(census, stock, simTimeMs);
        if (step.order || step.wait) return step.order;

        const oil = this.oilOrder(census, stock, hasSeep);
        if (oil) return oil;

        const keep = hasSeam ? baseSystem.unitDefs.get(mineId)?.costs : {};
        const mineCap = census.combatVehicles >= 5 ? this.profile.maxMines : Math.min(2, this.profile.maxMines);
        if (hasSeam && working < mineCap) {
            const order = this.unitOrder(mineId, stock);
            if (order) return order;
        }
        if (trucks < Math.min(this.profile.maxTrucks, Math.max(working + 1, working * 2))) {
            const order = this.unitOrder(truckId, stock, keep);
            if (order) return order;
        }
        return this.buildingOrder(census, stock, keep)
            ?? this.foodHarvesterOrder(census, stock, keep)
            ?? this.supplyOrder(census, stock, keep)
            ?? this.harvesterOrder(census, stock, keep)
            ?? this.armyOrder(census, stock, keep, seen, simTimeMs);
    }

    /** The side's rigs that pump and have no pipe, torn ones left out: those are mended (LineNetworkController). */
    rigsWithoutPipe() {
        const ends = new Set(linesOf(this.world, this.playerId).flatMap(({ from, to }) => [from, to]));
        return [...this.world.entities].filter((entity) => isAlive(entity) && isOilRigEntity(entity) && sideOf(entity) === this.playerId
            && entity.getComponent(MobileMineComponent).unpacked && !ends.has(entity.id));
    }

    /** A pipe from a rig to the nearest building that takes its oil. */
    pipeOrder(stock, simTimeMs) {
        const { baseSystem, playerId, faction } = this;
        if (!this.profile.laysPipes) return null;
        const rig = this.rigsWithoutPipe().find(({ id }) => (this.pipeRetryMs.get(id) ?? 0) <= simTimeMs);
        const rule = baseSystem.rules?.lines?.pipeline;
        if (!rig || !rule || baseSystem.missingForLine(playerId, "pipeline").length > 0) return null;
        this.pipeRetryMs.set(rig.id, simTimeMs + PIPE_RETRY_MS);
        const at = rig.getComponent(TransformComponent);
        let end = null;
        for (const entity of this.world.entities) {
            const building = isAlive(entity) && entity.getComponent(BuildingComponent);
            if (!building || building.constructing || sideOf(entity) !== playerId || !canEndLine(building, rule.ends, baseSystem.buildingDefs, faction)) continue;
            const { x, y } = entity.getComponent(TransformComponent);
            const way = Math.hypot(x - at.x, y - at.y);
            if (!end || way < end.way) end = { id: entity.id, way };
        }
        if (!end) return null;
        const payload = { kind: "pipeline", fromId: rig.id, toId: end.id, via: [], manual: false };
        const plan = baseSystem.planLine(playerId, payload);
        return plan.ok && this.canPay(stock, plan.costs) ? { type: COMMAND_TYPES.BUILD_LINE, payload } : null;
    }

    /** An oil rig as soon as tier 2 allows it, tankers where no pipe runs, and a second rig while diesel still runs short (EC51). */
    oilOrder({ rigs, pumping, tankers, queued }, stock, hasSeep) {
        const rigId = this.unitId("oil-rig");
        const tankerId = this.unitId("oil-tanker");
        if (!rigId || !tankerId) return null;
        const wantedTankers = tankers + (queued[tankerId] || 0);
        const allRigs = rigs + (queued[rigId] || 0);
        if (allRigs === 0) return hasSeep ? this.unitOrder(rigId, stock) : null;
        // Who lays pipes waits for the rig to stand: only one that no pipe reaches needs tankers
        const served = this.profile.laysPipes ? this.rigsWithoutPipe().length : allRigs;
        if (served > 0 && wantedTankers === 0) return this.unitOrder(tankerId, stock);
        if ((stock.diesel || 0) >= DIESEL_SHORT) return null;
        if (wantedTankers < served * TANKERS_PER_RIG) return this.unitOrder(tankerId, stock);
        return hasSeep && allRigs < 2 && pumping === allRigs ? this.unitOrder(rigId, stock) : null;
    }

    /** `{ order }` to give, `{ wait }` while it saves up for a step, or neither once the opening is through. */
    openingStep(census, stock, simTimeMs) {
        const { owned, queued, completed } = census;
        const step = this.executor.getNextStep({ ownedCounts: owned, queuedCounts: queued, completedBuildings: completed });
        if (!step) return { wait: !this.executor.isComplete(owned) }; // something it needs is still going up
        const isUnit = step.category === "unit";
        if (!isUnit && this.baseSystem.yardOf(this.playerId).queue.length > 0) return { wait: true };
        const costs = (isUnit ? this.baseSystem.unitDefs : this.baseSystem.buildingDefs).get(step.itemId)?.costs;
        if (this.canPay(stock, costs)) {
            this.waiting = null;
            return { order: isUnit ? this.unitOrder(step.itemId, stock) : { itemId: step.itemId, category: "building" }, wait: true };
        }
        if (this.waiting?.itemId !== step.itemId) this.waiting = { itemId: step.itemId, sinceMs: simTimeMs };
        return { wait: simTimeMs - this.waiting.sinceMs < SKIP_AFTER_MS };
    }

    /** Power when it runs short, a farm before the food is gone, and barracks/extra factories for stronger difficulties. */
    buildingOrder({ owned, queued, combatVehicles }, stock, keep) {
        const { baseSystem, faction, playerId } = this;
        const yard = baseSystem.yardOf(playerId);
        if (yard.queue.length + yard.ready.length > 0) return null;
        const wanted = [];
        const power = this.powerSystem?.powerOf(playerId)?.total;
        if (power && power.totalConsumed > power.totalProduced) wanted.push("power");
        if ((stock.food || 0) < FOOD_TO_FARM) wanted.push("farm");
        if (this.profile.maxFactories > 1 && combatVehicles >= 5) {
            wanted.push("barracks");
            if ((stock.steel || 0) >= 22 && (stock.concrete || 0) >= 18) wanted.push("factory");
        }
        for (const role of wanted) {
            const itemId = resolveForFaction(role, "buildings", faction, baseSystem.buildingDefs);
            const def = baseSystem.buildingDefs.get(itemId);
            if (!def || (queued[itemId] || 0) > 0) continue;
            if (role === "farm" && (owned[itemId] || 0) >= 2) continue;
            if (role === "barracks" && (owned[itemId] || 0) >= 1) continue;
            if (role === "factory" && (owned[itemId] || 0) >= this.profile.maxFactories) continue;
            if (!baseSystem.optionsOf(playerId).some(({ id, unlocked }) => id === itemId && unlocked)) continue;
            if (this.canPay(stock, def.costs, keep)) return { itemId, category: "building" };
        }
        return null;
    }

    /** Train one food-harvester once a completed farm and vehicle factory stand (HM03). */
    foodHarvesterOrder({ queued, completed, foodHarvesters }, stock, keep) {
        const foodHarvesterId = this.unitId("food-harvester");
        if (!foodHarvesterId || this.baseSystem.producersOf(this.playerId, "build-vehicles").length === 0) return null;
        const hasFarm = [...completed].some((id) => hasBuildingCapability(id, "farm", this.baseSystem.buildingDefs));
        if (!hasFarm) return null;
        const have = foodHarvesters + (queued[foodHarvesterId] || 0);
        return have < 1 ? this.unitOrder(foodHarvesterId, stock, keep) : null;
    }

    /** Keep a supply truck behind the army (and a second for larger forces), replacing lost ones (AI30). */
    supplyOrder({ owned, queued, combatVehicles, needsFuel }, stock, keep) {
        const supplyId = this.unitId("supply-truck");
        if (!supplyId || this.baseSystem.producersOf(this.playerId, "build-vehicles").length === 0) return null;
        const wanted = combatVehicles >= 8 ? 2 : (combatVehicles >= 2 || needsFuel ? 1 : 0);
        const have = (owned[supplyId] || 0) + (queued[supplyId] || 0);
        return have < wanted ? this.unitOrder(supplyId, stock, keep) : null;
    }

    /** Train crystal harvesters once a dropoff refinery and vehicle factory stand (scaled by Q25 difficulty). */
    harvesterOrder({ queued, completed, harvesters, combatVehicles }, stock, keep) {
        if (this.profile.wantedHarvesters <= 0) return null;
        const harvesterId = this.unitId("harvester");
        if (!harvesterId || this.baseSystem.producersOf(this.playerId, "build-vehicles").length === 0) return null;
        const hasDropoff = [...completed].some((id) => (
            hasBuildingCapability(id, "dropoff", this.baseSystem.buildingDefs)
            && !hasBuildingCapability(id, "headquarters", this.baseSystem.buildingDefs)
        ));
        if (!hasDropoff) return null;
        const have = harvesters + (queued[harvesterId] || 0);
        if (have >= 1 && combatVehicles < 3) return null;
        return have < this.profile.wantedHarvesters ? this.unitOrder(harvesterId, stock, keep) : null;
    }

    armyOrder({ owned, queued, completed }, stock, keep, seen, simTimeMs = 0) {
        const { baseSystem, faction } = this;
        const { armyStart = Infinity, armyPerMinute = 0 } = this.profile;
        const { unitDefs, buildingDefs, rules } = baseSystem;
        let army = 0;
        for (const counts of [owned, queued]) {
            for (const [id, count] of Object.entries(counts)) if (unitDefs.get(id)?.weapon) army += count;
        }
        if (army >= armyStart + (armyPerMinute * simTimeMs) / 60000) return null;
        const choice = chooseNextCounterUnit({
            faction, seenEnemies: seen, ownedUnits: owned, queuedUnits: queued, completedBuildings: completed,
            unitDefs, buildingDefs, techTiers: rules?.techTiers,
            canAffordUnit: (id) => this.unitOrder(id, stock, keep) !== null
        });
        return choice ? this.unitOrder(choice.itemId, stock, keep) : null;
    }
}

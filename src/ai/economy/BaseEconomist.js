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
import { HarvesterComponent, FarmComponent } from "../../ecs/ResourceComponents.js";
import { MetalTruckComponent } from "../../ecs/economy/MetalTruckSystem.js";
import { FoodHarvesterComponent } from "../../ecs/economy/FoodHarvesterSystem.js";
import { MobileMineComponent, isOilRigEntity } from "../../ecs/economy/MobileMineSystem.js";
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
import { FARM_TIERS } from "../../game/resources.js";
import { MAX_SCOUTS, chooseNextCounterUnit } from "../army/ArmyComposer.js";
import { arePrerequisitesMet } from "../buildOrders/buildOrders.js";

/** A step that can't be paid for this long is left out until it can. */
export const SKIP_AFTER_MS = 60000;
/** How much of each a base likes to have, one against the other: what it has least of for this is dug first. */
const LIKED_STOCK = Object.freeze({ steel: 3.0, concrete: 1.8, copper: 1.4 });
/** How many tiles further a mine drives for something the base needs one rank more. */
const TILES_PER_RANK = 60;
/** Oil further than this from the drop-off is left alone: the tankers would drive all day, and nobody guards them. */
const SEEP_REACH_TILES = 60;
/** With less diesel than this in stock while the first rig pumps, a second one is wanted. */
const DIESEL_SHORT = 16;
/** One rig fills more tankers than one can carry off. */
const TANKERS_PER_RIG = 2;
/** After a try to lay a pipe from a rig, the next one waits this long: looking for a way is slow. */
const PIPE_RETRY_MS = 20000;
/** With two trucks for any army, both were empty at once far from home, and vehicles stood dry for minutes. */
const VEHICLES_PER_SUPPLY_TRUCK = 7;
const FOOD_TO_FARM = 28;
/** What a base should always have. Less than this is traded for, from goods it has more than twice this of. */
const TRADE_LEVEL = Object.freeze({ "dirty-energy": 8, food: 8, steel: 12, concrete: 10 });
const DIESEL_TO_BURN = 2;
/** Dirty coal burns from half of the liked energy until there is twice as much: the smoke is not worth more. */
const COAL_UNTIL = 2;
/** The share of its energy level below which a base is stuck. */
const NO_ENERGY = 0.5;
/** Clean energy reserve kept before letting spare clean energy cover dirty-energy costs. */
const CLEAN_RESERVE = 1;
/** High-water marks (~3-4 minutes of stock) above which surplus is rebalanced into the scarcest active material. */
const HIGH_WATER = Object.freeze({ steel: 92, concrete: 55, diesel: 65, copper: 48, food: 36, crystal: 12 });
const REBALANCE_TARGET = Object.freeze({ food: 24, concrete: 32, steel: 48, diesel: 36, copper: 28, crystal: 8 });
const REBALANCE_GOODS = Object.freeze(["food", "steel", "concrete", "diesel", "copper", "crystal"]);

/**
 * What a computer player looks after at once, per Q25 difficulty level. No level has a largest army (Q18: no unit cap).
 * The easier two only add to theirs more slowly: `armyStart` units, and `armyPerMinute` more each minute.
 */
export const ECONOMY_BY_DIFFICULTY = Object.freeze({
    easy: Object.freeze({ maxMines: 1, maxTrucks: 2, wantedHarvesters: 0, maxFactories: 1, laysPipes: false, armyStart: 4, armyPerMinute: 0.5, unitsInLine: 1, allowTechTrade: false, proactiveTechTrade: false }),
    normal: Object.freeze({ maxMines: 2, maxTrucks: 3, wantedHarvesters: 1, maxFactories: 1, laysPipes: true, armyStart: 14, armyPerMinute: 1.5, unitsInLine: 1, allowTechTrade: true, proactiveTechTrade: false }),
    hard: Object.freeze({ maxMines: 3, maxTrucks: 6, wantedHarvesters: 2, maxFactories: 2, laysPipes: true, unitsInLine: 2, allowTechTrade: true, proactiveTechTrade: true }),
    brutal: Object.freeze({ maxMines: 3, maxTrucks: 6, wantedHarvesters: 2, maxFactories: 2, laysPipes: true, unitsInLine: 3, allowTechTrade: true, proactiveTechTrade: true })
});
const TECH_TRADE_LEVEL = Object.freeze({ diesel: 4, copper: 3 });
const SURPLUS_GOODS = Object.freeze(["food", "steel", "concrete", "diesel", "copper", "crystal"]);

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
    for (const { itemId } of yard.sites ?? []) add(census.queued, itemId); // put down, units still leave the ground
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
        if (b.isDropoff && !b.isHeadquarters && d < bestRefDist) {
            bestRefDist = d;
            bestRefinery = { tx, ty };
        } else if ((b.isHeadquarters || b.buildingType === "hq") && d < bestHqDist) {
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
    const unpackedMines = [];
    for (const entity of world?.entities || []) {
        if (!entity || !entity.active || entity.destroyed) continue;
        const mine = entity.getComponent(MobileMineComponent);
        if (mine && mine.unpacked) unpackedMines.push(mine);
    }
    const bestPerType = new Map();
    for (const site of stripMines || []) {
        for (const seam of site?.seamTiles || []) {
            const finite = isFiniteStripMineSite(site, seam);
            if (finite && (seam.depleted || seam.amount <= 0)) continue;
            const type = seam.resourceType ?? site.resourceType;
            if (!(type in LIKED_STOCK)) continue;
            const pocketId = seam.pocketId ?? site.pocketId ?? `${site.id}:${seam.x},${seam.y}`;
            if (taken.has(pocketId) || unpackedMines.some((m) => m.stripMineId === site.id && m.pocketId === pocketId)) continue;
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
    const activeTypes = options.activeTypes instanceof Set ? options.activeTypes : null;
    const hasTier1Pair = Boolean(activeTypes && activeTypes.has("steel") && activeTypes.has("concrete"));
    if (Number.isFinite(options.maxTier) && options.maxTier < 2 && !hasTier1Pair && (bestPerType.has("steel") || bestPerType.has("concrete"))) {
        bestPerType.delete("copper");
    }
    const byNeed = [...bestPerType.values()].sort((a, b) => {
        if (activeTypes && activeTypes.size > 0) {
            const aCovered = activeTypes.has(a.type) ? 1 : 0;
            const bCovered = activeTypes.has(b.type) ? 1 : 0;
            if (aCovered !== bCovered) return aCovered - bCovered;
        }
        // Prefer Tier 1 solid materials (steel and concrete) before copper until both are covered.
        if (!hasTier1Pair) {
            const aT1 = a.type === "copper" ? 1 : 0;
            const bT1 = b.type === "copper" ? 1 : 0;
            if (aT1 !== bT1) return aT1 - bT1;
        }
        return (
            (stock[a.type] || 0) / LIKED_STOCK[a.type] - (stock[b.type] || 0) / LIKED_STOCK[b.type]
            || (a.type < b.type ? -1 : 1)
        );
    });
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
    const unpackedRigs = [];
    for (const entity of world?.entities || []) {
        if (!entity || !entity.active || entity.destroyed) continue;
        const mine = entity.getComponent(MobileMineComponent);
        if (mine && mine.unpacked && mine.pocketId === null) unpackedRigs.push(mine);
    }
    let best = null;
    for (const seep of dieselSeeps || []) {
        if (taken.has(seep.id) || (seep.finite && seep.amount <= 0) || unpackedRigs.some((m) => m.stripMineId === seep.id)) continue;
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
        this.unplaceableUntilMs = new Map(); // building id -> retry after ms
        this.waiting = null; // { itemId, sinceMs }: the step that can't be paid for
        this.openingDone = false;
        this.lastWantedUnitCosts = null;
        this.lastPreTradeMs = -Infinity;
    }

    /** Back off a building that finished with no valid placement site so the AI doesn't re-queue and deadlock. */
    noteUnplaceableBuilding(itemId, simTimeMs) {
        if (itemId) this.unplaceableUntilMs.set(itemId, (Number(simTimeMs) || 0) + 60000);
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
        const cleanHave = stock["clean-energy"] || 0;
        const dirtyHave = stock["dirty-energy"] || 0;
        const cleanNeed = (costs?.["clean-energy"] || 0) + (keep?.["clean-energy"] || 0);
        const dirtyNeed = (costs?.["dirty-energy"] || 0) + (keep?.["dirty-energy"] || 0);
        if (cleanHave < cleanNeed) return false;
        const spareClean = Math.max(0, cleanHave - Math.max(CLEAN_RESERVE, cleanNeed));
        if (dirtyHave + spareClean < dirtyNeed) return false;
        return Object.entries(costs || {}).every(([type, amount]) => (
            amount <= 0
            || type === "clean-energy"
            || type === "dirty-energy"
            || (stock[type] || 0) >= amount + (keep[type] || 0)
        ));
    }

    effectiveDirtyEnergy(stock) {
        return (stock["dirty-energy"] || 0) + Math.max(0, (stock["clean-energy"] || 0) - CLEAN_RESERVE);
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

    currentTier() {
        return this.baseSystem.currentTierOf?.(this.playerId) ?? 1;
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
        const activeResearch = this.baseSystem.researchOf?.(this.playerId);
        if (activeResearch?.paused && activeResearch.missingResource) {
            const helpResearch = this.tradeForResearch(yard, stock, activeResearch.missingResource);
            if (helpResearch) return helpResearch;
        }
        const research = this.researchOrder(yard, stock, simTimeMs);
        if (research) return research;
        if (this.currentTier() >= 2 && (simTimeMs === 0 || simTimeMs - this.lastPreTradeMs >= 4500)) {
            const ratio = getFactionTradeRatio(this.world, this.playerId, { buildingDefs: this.baseSystem.buildingDefs });
            const capFor = (type) => 2 * HIGH_WATER[type];
            const [giveType] = REBALANCE_GOODS
                .filter((type) => (stock[type] || 0) - ratio >= capFor(type))
                .sort((a, b) => (stock[b] || 0) / capFor(b) - (stock[a] || 0) / capFor(a));
            if (giveType) {
                if (giveType === "diesel" && this.effectiveDirtyEnergy(stock) < TRADE_LEVEL["dirty-energy"]) {
                    if (simTimeMs > 0) this.lastPreTradeMs = simTimeMs;
                    return { type: COMMAND_TYPES.CONVERT_ENERGY, payload: { mode: "dirty", baseId: yard.id } };
                }
                let candidates = ["food", "concrete", "steel", "diesel", "copper"]
                    .filter((type) => type !== giveType && (stock[type] || 0) < HIGH_WATER[type] * 1.25);
                if (candidates.length === 0 && (stock[giveType] || 0) >= capFor(giveType) * 1.25) {
                    candidates = ["food", "concrete", "steel", "diesel", "copper"]
                        .filter((type) => type !== giveType && (stock[type] || 0) < capFor(type));
                }
                const [receiveType] = candidates
                    .sort((a, b) => (stock[a] || 0) / (REBALANCE_TARGET[a] ?? 32) - (stock[b] || 0) / (REBALANCE_TARGET[b] ?? 32));
                if (receiveType) {
                    if (simTimeMs > 0) this.lastPreTradeMs = simTimeMs;
                    const count = Math.min(6, Math.max(1, Math.floor(((stock[giveType] || 0) - capFor(giveType) + ratio) / ratio)));
                    return {
                        type: COMMAND_TYPES.TRADE_RESOURCES,
                        payload: { giveType, receiveType, baseId: yard.id, ...(count > 1 ? { count } : {}) }
                    };
                }
            }
        }
        const canProduceVehicles = this.currentTier() >= 2
            && this.baseSystem.producersOf(this.playerId, "build-vehicles").length > 0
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
        const farmUpgrade = this.farmUpgradeOrder(stock, simTimeMs);
        if (farmUpgrade) return farmUpgrade;
        this.lastWantedUnitCosts = null;
        const order = this.nextOrder(stock, simTimeMs, knows);
        if (!order) {
            const unitTrade = this.lastWantedUnitCosts
                ? this.tradeForUnit(yard, stock, this.lastWantedUnitCosts)
                : null;
            return unitTrade ?? this.trade(yard, stock);
        }
        return { type: COMMAND_TYPES.BUILD, payload: order.category !== "unit" ? { ...order, buildingId: yard.id } : order };
    }

    /** Start the next tier's research at the HQ once the opening, economy baseline, power, and early squad are ready (B10). */
    researchOrder(yard, stock, simTimeMs = 0) {
        if (this.baseSystem.researchOf?.(this.playerId)) return null;
        const next = this.baseSystem.nextResearchOf?.(this.playerId);
        if (!next || !next.canStart) return null;
        const census = takeCensus(this.world, this.baseSystem, this.playerId);
        if (!this.openingDone && !this.executor.isComplete(census.owned)) return null;
        const workingMines = census.mines.filter((m) => !m.isSpent?.()).length;
        if (workingMines < 1 || census.trucks < 1) return null;
        const powerId = resolveForFaction("power", "buildings", this.faction, this.baseSystem.buildingDefs);
        const powerAdvId = resolveForFaction("power-adv", "buildings", this.faction, this.baseSystem.buildingDefs);
        const plantCount = (powerId ? (census.owned[powerId] || 0) : 0) + (powerAdvId ? (census.owned[powerAdvId] || 0) : 0);
        const power = this.powerSystem?.powerOf(this.playerId)?.total;
        if (power && power.totalConsumed > power.totalProduced && plantCount < 2) return null;
        if ((stock.food || 0) < 8 || (stock.concrete || 0) < 12 || (stock.steel || 0) < 16) return null;
        if (next.tier >= 3 && (census.rigs < 1 || (stock.diesel || 0) < 10 || (stock.copper || 0) < 10 || (stock["clean-energy"] || 0) < 2)) {
            return null;
        }
        let army = 0;
        for (const counts of [census.owned, census.queued]) {
            for (const [id, count] of Object.entries(counts)) {
                if (this.baseSystem.unitDefs?.get(id)?.weapon) army += count;
            }
        }
        const minArmy = this.profile.maxMines <= 1 ? 2 : 3;
        if (army < minArmy) return null;
        if (this.profile.maxMines <= 1 && simTimeMs < 8 * 60000) return null;
        return { type: COMMAND_TYPES.RESEARCH_TIER, payload: { tier: next.tier, buildingId: yard.id } };
    }

    /** Trade surplus stock or burn diesel when active tier research pauses waiting for a resource. */
    tradeForResearch(yard, stock, missingResource) {
        if (!missingResource || missingResource === "clean-energy") return null;
        let wantCommodity = missingResource;
        if (missingResource === "dirty-energy") {
            if ((stock.diesel || 0) >= DIESEL_TO_BURN) {
                return { type: COMMAND_TYPES.CONVERT_ENERGY, payload: { mode: "dirty", baseId: yard.id } };
            }
            wantCommodity = "diesel";
        }
        const ratio = getFactionTradeRatio(this.world, this.playerId, { buildingDefs: this.baseSystem.buildingDefs });
        const floorFor = (type) => TRADE_LEVEL[type] ?? (type === "diesel" ? 16 : 6);
        const [giveType] = SURPLUS_GOODS
            .filter((type) => type !== wantCommodity)
            .filter((type) => (stock[type] || 0) - ratio >= floorFor(type))
            .filter((type) => type !== "diesel" || (stock.diesel || 0) - ratio >= 24)
            .sort((a, b) => (stock[b] || 0) / floorFor(b) - (stock[a] || 0) / floorFor(a));
        if (!giveType) return null;
        return { type: COMMAND_TYPES.TRADE_RESOURCES, payload: { giveType, receiveType: wantCommodity, baseId: yard.id } };
    }

    /** Trade abundant surplus stock into the missing input needed for a saved-up tank/combat unit (AI42). */
    tradeForUnit(yard, stock, costs) {
        if (!costs || !this.profile.allowTechTrade) return null;
        const ratio = getFactionTradeRatio(this.world, this.playerId, { buildingDefs: this.baseSystem.buildingDefs });
        const needed = SURPLUS_GOODS
            .filter((type) => (costs[type] || 0) > (stock[type] || 0))
            .sort((a, b) => ((costs[b] || 0) - (stock[b] || 0)) - ((costs[a] || 0) - (stock[a] || 0)));
        if (needed.length === 0) return null;
        const receiveType = needed[0];
        const floorFor = (type) => {
            if (type === "crystal") return 10;
            if (type === "diesel") return 24;
            return Math.max(TRADE_LEVEL[type] ?? 8, 12);
        };
        const [giveType] = SURPLUS_GOODS
            .filter((type) => type !== receiveType)
            .filter((type) => (stock[type] || 0) - ratio >= Math.max(floorFor(type) * 1.5, (costs[type] || 0) + ratio))
            .sort((a, b) => (stock[b] || 0) / floorFor(b) - (stock[a] || 0) / floorFor(a));
        if (!giveType) return null;
        return { type: COMMAND_TYPES.TRADE_RESOURCES, payload: { giveType, receiveType, baseId: yard.id } };
    }

    /** Upgrade completed farms to T2/T3 when spare clean energy and materials are available. */
    farmUpgradeOrder(stock, simTimeMs = 0) {
        const cleanHave = stock["clean-energy"] || 0;
        if (cleanHave <= 0) return null;
        const radarId = resolveForFaction("radar", "buildings", this.faction, this.baseSystem.buildingDefs);
        const techId = resolveForFaction("tech", "buildings", this.faction, this.baseSystem.buildingDefs);
        let hasRadar = false;
        let hasTech = false;
        for (const entity of this.world.entities) {
            if (!isAlive(entity)) continue;
            const b = entity.getComponent(BuildingComponent);
            if (!b || (b.playerId ?? b.faction) !== this.playerId) continue;
            if (b.buildingType === radarId) hasRadar = true;
            if (b.buildingType === techId) hasTech = true;
        }
        if (!hasTech && simTimeMs < 16 * 60000) return null;
        if (hasRadar && !hasTech) return null;
        for (const entity of this.world.entities) {
            if (!isAlive(entity)) continue;
            const b = entity.getComponent(BuildingComponent);
            const farm = entity.getComponent(FarmComponent);
            if (!b || !farm || b.constructing || (b.playerId ?? b.faction) !== this.playerId) continue;
            const tier = farm.state?.tier ?? 1;
            if (tier >= 3) continue;
            const nextCost = FARM_TIERS[tier + 1]?.upgradeCost;
            if (!nextCost) continue;
            const researchUsesClean = (this.baseSystem.researchOf?.(this.playerId)?.build?.cost?.["clean-energy"] || 0) > 0;
            if (cleanHave < (nextCost["clean-energy"] || 0) + (researchUsesClean ? 2 : 1)) continue;
            if (this.canPay(stock, nextCost)) {
                return { type: COMMAND_TYPES.UPGRADE_BUILDING, payload: { entityId: entity.id } };
            }
        }
        return null;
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
        let [short] = Object.keys(TRADE_LEVEL)
            .filter((type) => (stock[type] || 0) / TRADE_LEVEL[type] < 1)
            .sort((a, b) => share(a) - share(b));
        let receiveType = short;
        if (
            !short
            && this.profile.allowTechTrade
            && this.baseSystem.producersOf(this.playerId, "build-vehicles").length > 0
            && this.hasStandingVehicleFactory()
        ) {
            const tier = this.currentTier();
            const allowedTech = tier >= 2
                ? Object.keys(TECH_TRADE_LEVEL)
                : (takeCensus(this.world, this.baseSystem, this.playerId).needsFuel ? ["diesel"] : []);
            const techShort = allowedTech
                .filter((type) => (stock[type] || 0) < TECH_TRADE_LEVEL[type])
                .sort((a, b) => (stock[a] || 0) / TECH_TRADE_LEVEL[a] - (stock[b] || 0) / TECH_TRADE_LEVEL[b]);
            if (techShort.length > 0) {
                receiveType = techShort[0];
                short = receiveType;
            }
        }
        if (!short) {
            return this.rebalanceSurplus(yard, stock, ratio);
        }
        const energy = short === "dirty-energy";
        if (energy && (stock["dirty-energy"] || 0) >= 6) return this.rebalanceSurplus(yard, stock, ratio);
        if (energy && (stock.diesel || 0) >= DIESEL_TO_BURN) {
            return { type: COMMAND_TYPES.CONVERT_ENERGY, payload: { mode: "dirty", baseId: yard.id } };
        }
        // Without energy no mine can be made and nothing more comes in: then it gives what it would rather keep
        const spare = energy && share(short) < NO_ENERGY ? 1 : 2;
        const floorFor = (type) => TRADE_LEVEL[type] ?? (type === "diesel" ? 16 : 6);
        const [giveType] = SURPLUS_GOODS.filter((type) => type !== short)
            .filter((type) => (stock[type] || 0) - ratio >= spare * floorFor(type))
            .filter((type) => type !== "diesel" || (stock.diesel || 0) - ratio >= 24)
            .sort((a, b) => (stock[b] || 0) / floorFor(b) - (stock[a] || 0) / floorFor(a));
        if (!giveType) return null;
        return { type: COMMAND_TYPES.TRADE_RESOURCES, payload: { giveType, receiveType: energy ? "diesel" : receiveType, baseId: yard.id } };
    }

    /** Once floors are met, trade overflowing stock (~3-4m income) into the scarcest active material. */
    rebalanceSurplus(yard, stock, ratio) {
        const overflow = REBALANCE_GOODS
            .filter((type) => (stock[type] || 0) - ratio > HIGH_WATER[type])
            .sort((a, b) => (stock[b] || 0) / HIGH_WATER[b] - (stock[a] || 0) / HIGH_WATER[a]);
        if (overflow.length === 0) return null;
        const giveType = overflow[0];
        if (giveType === "diesel" && this.effectiveDirtyEnergy(stock) < TRADE_LEVEL["dirty-energy"]) {
            return { type: COMMAND_TYPES.CONVERT_ENERGY, payload: { mode: "dirty", baseId: yard.id } };
        }
        const hasFactory = this.baseSystem.producersOf(this.playerId, "build-vehicles").length > 0
            && this.hasStandingVehicleFactory();
        const activePool = (hasFactory && this.currentTier() >= 2)
            ? ["food", "concrete", "steel", "diesel", "copper", "crystal"]
            : ["food", "concrete", "steel"];
        let targets = activePool.filter((type) => type !== giveType && (stock[type] || 0) < (REBALANCE_TARGET[type] ?? 40));
        if (targets.length > 0) {
            targets.sort((a, b) => (stock[a] || 0) / REBALANCE_TARGET[a] - (stock[b] || 0) / REBALANCE_TARGET[b]);
        } else {
            // All target floors are met: rebalance into the lowest non-overflow active material (never pawn into crystal >= 12).
            targets = activePool
                .filter((type) => type !== giveType && (type !== "crystal" || (stock.crystal || 0) < 12) && (stock[type] || 0) < HIGH_WATER[type] * 0.85)
                .sort((a, b) => (stock[a] || 0) / HIGH_WATER[a] - (stock[b] || 0) / HIGH_WATER[b]);
        }
        if (targets.length === 0 && (stock[giveType] || 0) > HIGH_WATER[giveType] * 1.4) {
            targets = activePool
                .filter((type) => type !== giveType && (type !== "crystal" || (stock.crystal || 0) < HIGH_WATER.crystal))
                .sort((a, b) => (stock[a] || 0) / HIGH_WATER[a] - (stock[b] || 0) / HIGH_WATER[b]);
        }
        if (targets.length === 0) return null;
        const count = Math.min(6, Math.max(1, Math.floor(((stock[giveType] || 0) - HIGH_WATER[giveType]) / ratio)));
        return {
            type: COMMAND_TYPES.TRADE_RESOURCES,
            payload: { giveType, receiveType: targets[0], baseId: yard.id, ...(count > 1 ? { count } : {}) }
        };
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

        // Prioritize a second/third mine for concrete before draining concrete into oil-rig if concrete is scarce.
        const hasCopperMine = census.mines.some((mine) => !mine.isSpent?.() && mine.resourceType === "copper");
        const tier2MineCap = (this.currentTier() >= 2 && this.profile.allowTechTrade && !hasCopperMine)
            ? Math.min(3, this.profile.maxMines + 1)
            : this.profile.maxMines;
        const mineCap = (this.currentTier() >= 2 && (census.combatVehicles >= 5 || !hasCopperMine || simTimeMs >= 16 * 60000))
            ? tier2MineCap
            : Math.min(2, this.profile.maxMines);
        const rigId = this.unitId("oil-rig");
        const needMine = hasSeam && working < mineCap;
        const needFirstRig = hasSeep && Boolean(rigId && this.unlocked.has(rigId) && (census.rigs + (census.queued[rigId] || 0)) === 0);
        const keep = needMine
            ? (baseSystem.unitDefs.get(mineId)?.costs || {})
            : (needFirstRig ? (baseSystem.unitDefs.get(rigId)?.costs || {}) : {});
        if (hasSeam && working < mineCap && (stock.concrete || 0) < 12) {
            const order = this.unitOrder(mineId, stock);
            if (order) return order;
        }

        const oil = this.oilOrder(census, stock, hasSeep);
        if (oil) return oil;

        if (hasSeam && working < mineCap) {
            const order = this.unitOrder(mineId, stock);
            if (order) return order;
        }
        if (trucks < Math.min(this.profile.maxTrucks, working + 1)) {
            const order = this.unitOrder(truckId, stock, keep);
            if (order) return order;
        }
        return this.buildingOrder(census, stock, keep, simTimeMs)
            ?? this.foodHarvesterOrder(census, stock, keep, simTimeMs)
            ?? this.supplyOrder(census, stock, keep)
            ?? this.harvesterOrder(census, stock, keep, simTimeMs)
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
        if (wantedTankers < Math.min(3, served * TANKERS_PER_RIG)) return this.unitOrder(tankerId, stock);
        return hasSeep && allRigs < 2 && pumping === allRigs ? this.unitOrder(rigId, stock) : null;
    }

    /** `{ order }` to give, `{ wait }` while it saves up for a step, or neither once the opening is through. */
    openingStep(census, stock, simTimeMs) {
        if (this.openingDone) return { wait: false };
        const { owned, queued, completed } = census;
        if (this.executor.isComplete(owned) || (simTimeMs >= 180000 && this.executor.hasReachedTier2(completed))) {
            this.openingDone = true;
            return { wait: false };
        }
        const step = this.executor.getNextStep({ ownedCounts: owned, queuedCounts: queued, completedBuildings: completed });
        if (!step) return { wait: !this.executor.isComplete(owned) }; // something it needs is still going up
        const isUnit = step.category === "unit";
        if (!isUnit && (this.unplaceableUntilMs.get(step.itemId) ?? 0) > simTimeMs) return { wait: false };
        if (!isUnit && this.baseSystem.yardOf(this.playerId).queue.length > 0) return { wait: true };
        const costs = (isUnit ? this.baseSystem.unitDefs : this.baseSystem.buildingDefs).get(step.itemId)?.costs;
        if (this.canPay(stock, costs)) {
            this.waiting = null;
            return { order: isUnit ? this.unitOrder(step.itemId, stock) : { itemId: step.itemId, category: "building" }, wait: true };
        }
        if (this.waiting?.itemId !== step.itemId) this.waiting = { itemId: step.itemId, sinceMs: simTimeMs };
        return { wait: simTimeMs - this.waiting.sinceMs < SKIP_AFTER_MS };
    }

    /** Power when it runs short, farms before food runs low, tech climb, and extra factories for stronger difficulties. */
    buildingOrder({ owned, queued, completed, combatVehicles }, stock, keep, simTimeMs = 0) {
        const { baseSystem, faction, playerId } = this;
        const yard = baseSystem.yardOf(playerId);
        if (yard.queue.length + yard.ready.length + (yard.sites?.length ?? 0) > 0) return null;
        const wanted = [];
        const power = this.powerSystem?.powerOf(playerId)?.total;
        const lowPower = Boolean(power && power.totalConsumed > power.totalProduced);
        const powerAdvId = resolveForFaction("power-adv", "buildings", faction, baseSystem.buildingDefs);
        const hasFactory = [...completed].some((id) => hasBuildingCapability(id, "build-vehicles", baseSystem.buildingDefs));
        const techReady = combatVehicles >= 4 || simTimeMs >= 16 * 60000;
        const canBuildAdvPower = hasFactory && this.currentTier() >= 2;
        if (lowPower) wanted.push(canBuildAdvPower && (owned[powerAdvId] || 0) < 2 ? "power-adv" : "power");
        if ((stock.food || 0) < FOOD_TO_FARM) wanted.push("farm");
        const barracksId = resolveForFaction("barracks", "buildings", faction, baseSystem.buildingDefs);
        const hasBarracks = [...completed].some((id) => hasBuildingCapability(id, "build-infantry", baseSystem.buildingDefs))
            || Boolean(barracksId && (owned[barracksId] || 0) > 0);
        if (hasFactory && barracksId && !hasBarracks) wanted.push("barracks");
        if (hasFactory && techReady) {
            wanted.push("power-adv");
            wanted.push("radar");
            wanted.push("repair");
            wanted.push("airfield");
            wanted.push("tech");
            const techId = resolveForFaction("tech", "buildings", faction, baseSystem.buildingDefs);
            if (completed.has("tech") || (techId && completed.has(techId))) wanted.push("superweapon");
        }
        if (this.profile.maxFactories > 1 && combatVehicles >= 5) {
            wanted.push("barracks");
            if ((stock.steel || 0) >= 60 && (stock.concrete || 0) >= 40) wanted.push("factory");
        }
        const farmCap = this.profile.maxMines >= 3 && (stock.food || 0) < 12 ? 3 : 2;
        const radarId = resolveForFaction("radar", "buildings", faction, baseSystem.buildingDefs);
        const hasRadar = (owned[radarId] || 0) >= 1;
        for (const role of wanted) {
            const itemId = resolveForFaction(role, "buildings", faction, baseSystem.buildingDefs);
            const def = baseSystem.buildingDefs.get(itemId);
            if (!def || (queued[itemId] || 0) > 0 || (this.unplaceableUntilMs.get(itemId) ?? 0) > simTimeMs) continue;
            if (role === "power" && (owned[itemId] || 0) >= 2 && !lowPower) continue;
            if (role === "farm" && (owned[itemId] || 0) >= farmCap) continue;
            if (role === "power-adv" && (owned[itemId] || 0) >= (lowPower ? 2 : 1)) continue;
            if ((role === "radar" || role === "repair" || role === "airfield" || role === "tech" || role === "superweapon") && (owned[itemId] || 0) >= 1) continue;
            if (role === "barracks" && ((owned[itemId] || 0) >= 1 || hasBarracks)) continue;
            if (role === "factory" && (owned[itemId] || 0) >= this.profile.maxFactories) continue;
            if (!baseSystem.optionsOf(playerId).some(({ id, unlocked }) => id === itemId && unlocked)) continue;
            const roleKeep = (role === "farm" || role === "power-adv") && (owned[itemId] || 0) === 0 ? {} : keep;
            const buildKeep = hasRadar && (def.costs?.["clean-energy"] || 0) > 0
                ? { ...roleKeep, "clean-energy": Math.max(roleKeep?.["clean-energy"] || 0, 1) }
                : roleKeep;
            if (this.canPay(stock, def.costs, buildKeep)) return { itemId, category: "building" };
        }
        if (techReady) {
            const upgradeOpts = baseSystem.upgradeOptionsOf?.(playerId) || [];
            for (const opt of upgradeOpts) {
                if (!opt.unlocked || (queued[opt.id] || 0) > 0) continue;
                const upKeep = hasRadar && (opt.costs?.["clean-energy"] || 0) > 0
                    ? { ...keep, "clean-energy": Math.max(keep?.["clean-energy"] || 0, 1) }
                    : keep;
                if (this.canPay(stock, opt.costs, upKeep)) return { itemId: opt.id, category: "upgrade" };
            }
        }
        return null;
    }

    /** Train one food-harvester per farm (up to 2) once a completed farm and vehicle factory stand (HM03). */
    foodHarvesterOrder({ owned, queued, completed, foodHarvesters, combatVehicles }, stock, keep, simTimeMs = 0) {
        const foodHarvesterId = this.unitId("food-harvester");
        if (!foodHarvesterId || this.baseSystem.producersOf(this.playerId, "build-vehicles").length === 0) return null;
        const farmId = resolveForFaction("farm", "buildings", this.faction, this.baseSystem.buildingDefs);
        const farmCount = [...completed].some((id) => hasBuildingCapability(id, "farm", this.baseSystem.buildingDefs))
            ? Math.max(1, owned[farmId] || 0)
            : 0;
        if (farmCount === 0) return null;
        const maxWanted = (combatVehicles >= 4 || simTimeMs >= 16 * 60000) ? 2 : 1;
        const wanted = Math.min(maxWanted, farmCount);
        const have = foodHarvesters + (queued[foodHarvesterId] || 0);
        return have < wanted ? this.unitOrder(foodHarvesterId, stock, have === 0 ? {} : keep) : null;
    }

    /** Keep a supply truck behind the army (and more for larger forces), replacing lost ones (AI30). */
    supplyOrder({ owned, queued, combatVehicles, needsFuel }, stock, keep) {
        const supplyId = this.unitId("supply-truck");
        if (!supplyId || this.baseSystem.producersOf(this.playerId, "build-vehicles").length === 0) return null;
        const wanted = combatVehicles >= 8 ? Math.max(2, Math.ceil(combatVehicles / VEHICLES_PER_SUPPLY_TRUCK)) : (combatVehicles >= 2 || needsFuel ? 1 : 0);
        const have = (owned[supplyId] || 0) + (queued[supplyId] || 0);
        return have < wanted ? this.unitOrder(supplyId, stock, keep) : null;
    }

    /** Train crystal harvesters once a dropoff refinery and vehicle factory stand (scaled by Q25 difficulty). */
    harvesterOrder({ queued, completed, harvesters, combatVehicles }, stock, keep, simTimeMs = 0) {
        if (this.profile.wantedHarvesters <= 0) return null;
        const harvesterId = this.unitId("harvester");
        if (!harvesterId || this.baseSystem.producersOf(this.playerId, "build-vehicles").length === 0) return null;
        const hasDropoff = [...completed].some((id) => (
            hasBuildingCapability(id, "dropoff", this.baseSystem.buildingDefs)
            && !hasBuildingCapability(id, "headquarters", this.baseSystem.buildingDefs)
        ));
        if (!hasDropoff) return null;
        const have = harvesters + (queued[harvesterId] || 0);
        if (have >= 1 && combatVehicles < 5 && simTimeMs < 16 * 60000) return null;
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
        const baseKeep = army >= 3
            ? {
                ...keep,
                food: Math.max(keep?.food || 0, 4),
                steel: Math.max(keep?.steel || 0, 6),
                concrete: Math.max(keep?.concrete || 0, 4),
                "dirty-energy": Math.max(keep?.["dirty-energy"] || 0, 2)
            }
            : keep;
        const armyKeep = { ...baseKeep, "clean-energy": Math.max(baseKeep?.["clean-energy"] || 0, 1) };
        const keepFor = (id) => ((unitDefs.get(id)?.costs?.["clean-energy"] || 0) > 0 ? armyKeep : baseKeep);
        const superweaponId = resolveForFaction("superweapon", "buildings", faction, buildingDefs);
        const hasSuperweapon = completed.has(superweaponId);
        const researchedTiers = baseSystem.researchedTiersOf?.(this.playerId) ?? [1];
        const cleanCeiling = hasSuperweapon ? 3 : 4;
        // When clean energy piles up, steer production toward an affordable clean-energy combat unit,
        // and save steel instead of dumping it into rifles/scouts while waiting for that unit.
        if ((stock["clean-energy"] || 0) >= cleanCeiling) {
            const cleanChoice = chooseNextCounterUnit({
                faction, seenEnemies: seen, ownedUnits: owned, queuedUnits: queued, completedBuildings: completed,
                unitDefs, buildingDefs, techTiers: rules?.techTiers, researchedTiers,
                canAffordUnit: (id) => (unitDefs.get(id)?.costs?.["clean-energy"] || 0) > 0 && this.unitOrder(id, stock, keepFor(id)) !== null
            });
            if (cleanChoice) return this.unitOrder(cleanChoice.itemId, stock, keepFor(cleanChoice.itemId));
            for (const role of ["bomber", "heavy-tank", "air", "special-1", "special-2", "artillery", "apc"]) {
                const candidate = this.unitId(role);
                if (!candidate || (unitDefs.get(candidate)?.costs?.["clean-energy"] || 0) <= 0) continue;
                const cleanFallback = this.unitOrder(candidate, stock, keepFor(candidate));
                if (cleanFallback) return cleanFallback;
            }
            const hasCleanUnitUnlocked = ["bomber", "heavy-tank", "air", "special-1", "special-2", "artillery", "apc"]
                .some((role) => {
                    const candidate = this.unitId(role);
                    return candidate && this.unlocked.has(candidate) && (unitDefs.get(candidate)?.costs?.["clean-energy"] || 0) > 0;
                });
            const hasVehicleSlot = this.baseSystem.producersOf(this.playerId, "build-vehicles").length > 0
                && this.baseSystem.unitQueueOf(this.playerId, "build-vehicles").length < this.baseSystem.producersOf(this.playerId, "build-vehicles").length * this.profile.unitsInLine;
            if (hasCleanUnitUnlocked && hasVehicleSlot && army >= 3 && (stock.steel || 0) < 22) return null;
        }
        // Pick the desired composition unit first so the AI saves up for tanks/tech instead of dumping steel into rifles.
        const scoutId = this.unitId("scout");
        const scouts = (owned[scoutId] || 0) + (queued[scoutId] || 0);
        const hasTanks = ["light-tank", "main-tank"]
            .map((role) => this.unitId(role))
            .some((id) => id && arePrerequisitesMet(id, completed, buildingDefs, unitDefs, rules?.techTiers, faction, researchedTiers));
        const capScouts = hasTanks && scouts >= MAX_SCOUTS && army >= 3;
        const wanted = chooseNextCounterUnit({
            faction, seenEnemies: seen, ownedUnits: owned, queuedUnits: queued, completedBuildings: completed,
            unitDefs, buildingDefs, techTiers: rules?.techTiers, researchedTiers
        });
        if (wanted) {
            const wKeep = keepFor(wanted.itemId);
            const direct = this.unitOrder(wanted.itemId, stock, wKeep);
            if (direct) return direct;
            // Only wait to save when the producer actually has a free slot, clean energy isn't the bottleneck, AND no resource is nearing overflow.
            const wantedDef = unitDefs.get(wanted.itemId);
            const cap = wantedDef ? producerCapabilityForUnit(wantedDef) : null;
            const hasFreeSlot = cap
                && this.baseSystem.unitQueueOf(this.playerId, cap).length < this.baseSystem.producersOf(this.playerId, cap).length * this.profile.unitsInLine;
            const cleanShort = (wantedDef?.costs?.["clean-energy"] || 0) > 0
                && (stock["clean-energy"] || 0) < (wantedDef.costs["clean-energy"] || 0) + (wKeep["clean-energy"] || 0);
            const nearOverflow = !capScouts && Object.entries(HIGH_WATER).some(([r, hw]) => (stock[r] || 0) >= hw * 0.7);
            const underPressure = Boolean(seen && Object.keys(seen).length > 0 && army < 6);
            if (!underPressure && army >= 3 && hasFreeSlot && !cleanShort && !this.canPay(stock, wantedDef?.costs, wKeep) && !nearOverflow) {
                this.lastWantedUnitCosts = wantedDef?.costs || null;
                return null;
            }
        }
        const choice = chooseNextCounterUnit({
            faction, seenEnemies: seen, ownedUnits: owned, queuedUnits: queued, completedBuildings: completed,
            unitDefs, buildingDefs, techTiers: rules?.techTiers, researchedTiers,
            canAffordUnit: (id) => (!capScouts || id !== scoutId) && this.unitOrder(id, stock, keepFor(id)) !== null
        });
        return choice ? this.unitOrder(choice.itemId, stock, keepFor(choice.itemId)) : null;
    }
}

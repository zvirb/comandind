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
import { MetalTruckComponent } from "../../ecs/economy/MetalTruckSystem.js";
import { MobileMineComponent, isSeamPocketOccupied } from "../../ecs/economy/MobileMineSystem.js";
import { getFactionTradeRatio } from "../../ecs/economy/trade.js";
import { FuelComponent } from "../../ecs/supply/fuel.js";
import { producerCapabilityForUnit, resolveForFaction } from "../../data/capabilities.js";
import { atBase, baseAt, basesOf } from "../../game/baseStocks.js";
import { getFactionResources } from "../../game/matchState.js";
import { chooseNextCounterUnit } from "../army/ArmyComposer.js";

/** A step that can't be paid for this long is left out until it can. */
export const SKIP_AFTER_MS = 60000;
/** How much of each a base likes to have, one against the other: what it has least of for this is dug first. */
const LIKED_STOCK = Object.freeze({ steel: 3, concrete: 1, copper: 0.6 });
/** How many tiles further a mine drives for something the base needs one rank more. */
const TILES_PER_RANK = 60;
const MAX_MINES = 2;
const MAX_TRUCKS = 3;
const MAX_ARMY = 30;
/** Units waiting in each barracks or factory, the one being made included. */
const UNITS_IN_LINE = 2;
const FOOD_TO_FARM = 14;
/** What a base should always have. Less than this is traded for, from goods it has more than twice this of. */
const TRADE_LEVEL = Object.freeze({ "dirty-energy": 8, food: 8, steel: 12, concrete: 10 });
const DIESEL_TO_BURN = 2;
/** The share of its energy level below which a base is stuck. */
const NO_ENERGY = 0.5;

const add = (counts, id, n = 1) => { counts[id] = (counts[id] || 0) + n; };
const isAlive = (entity) => entity.active && !entity.destroyed && !entity.getComponent(HealthComponent)?.isDead;

/** Everything the faction has, is putting up and has ordered. */
export function takeCensus(world, baseSystem, faction) {
    const census = { owned: {}, queued: {}, completed: new Set(), mines: [], trucks: 0, combatVehicles: 0, needsFuel: false };
    for (const entity of world.entities) {
        if (!isAlive(entity)) continue;
        const building = entity.getComponent(BuildingComponent);
        if (building?.faction === faction) {
            add(census.owned, building.buildingType); // also while it goes up, or it would be ordered again
            if (!building.constructing) census.completed.add(building.buildingType);
        }
        const unit = entity.getComponent(UnitComponent);
        if (unit?.faction !== faction) continue;
        add(census.owned, unit.unitType);
        const mine = entity.getComponent(MobileMineComponent);
        if (mine) census.mines.push(mine);
        if (entity.hasComponent(MetalTruckComponent)) census.trucks++;
        const def = baseSystem.unitDefs?.get(unit.unitType);
        if (def?.weapon && def?.fuel) census.combatVehicles++;
        const fuel = entity.getComponent(FuelComponent);
        if (fuel && !mine?.unpacked && (fuel.stranded || fuel.level() < 0.5)) census.needsFuel = true;
    }
    const yard = baseSystem.yardOf(faction);
    for (const id of yard.ready) add(census.queued, id);
    for (const queue of [yard.queue, ...Object.values(yard.unitQueues || {})]) {
        for (const { itemId } of queue.items || []) add(census.queued, itemId);
    }
    return census;
}

/** The free patch of seam this base should dig next: what it is shortest of, unless that lies much further away. `taken` holds patches that other mines drive to. */
export function chooseSeam(world, stripMines, stock, fromX, fromY, tileSize, taken = new Set()) {
    const nearest = new Map();
    for (const site of stripMines || []) {
        for (const seam of site?.seamTiles || []) {
            if (seam.depleted || seam.amount <= 0) continue;
            const type = seam.resourceType ?? site.resourceType;
            if (!(type in LIKED_STOCK)) continue;
            const x = (seam.x + 0.5) * tileSize;
            const y = (seam.y + 0.5) * tileSize;
            const distance = Math.hypot(x - fromX, y - fromY);
            if (distance >= (nearest.get(type)?.distance ?? Infinity)) continue;
            const pocketId = seam.pocketId ?? site.pocketId ?? `${site.id}:${seam.x},${seam.y}`;
            if (taken.has(pocketId) || isSeamPocketOccupied(world, site.id, pocketId)) continue;
            nearest.set(type, { x, y, tx: seam.x, ty: seam.y, type, pocketId, siteId: site.id, seam, distance });
        }
    }
    const byNeed = [...nearest.values()].sort((a, b) => (
        (stock[a.type] || 0) / LIKED_STOCK[a.type] - (stock[b.type] || 0) / LIKED_STOCK[b.type] || (a.type < b.type ? -1 : 1)
    ));
    let best = null;
    byNeed.forEach((seam, rank) => {
        const cost = seam.distance / tileSize + rank * TILES_PER_RANK;
        if (!best || cost < best.cost) best = { ...seam, cost };
    });
    return best;
}

export class BaseEconomist {
    constructor({ world, match, baseSystem, powerSystem = null, faction, executor }) {
        Object.assign(this, { world, match, baseSystem, powerSystem, faction, executor });
        this.waiting = null; // { itemId, sinceMs }: the step that can't be paid for
    }

    /** What the base of the headquarters `yard` still has once everything ordered there is paid for. */
    stockOf(yard) {
        const { x, y } = yard.getComponent(TransformComponent);
        const base = baseAt(this.match, this.faction, x, y) || basesOf(this.match, this.faction)[0];
        const stock = atBase(this.match, this.faction, base, (at) => ({ ...getFactionResources(at, this.faction) }));
        for (const [type, amount] of Object.entries(this.baseSystem.needOf(this.faction, base))) stock[type] = (stock[type] || 0) - amount;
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
        const room = this.baseSystem.producersOf(this.faction, capability).length * UNITS_IN_LINE;
        if (this.baseSystem.unitQueueOf(this.faction, capability).length >= room) return null;
        return { itemId, category: "unit" };
    }

    canPay(stock, costs, keep = {}) {
        return Object.entries(costs || {}).every(([type, amount]) => amount <= 0 || (stock[type] || 0) >= amount + (keep[type] || 0));
    }

    /**
     * The next command `{ type, payload }` of this base, or null: something to make, or a trade for what it lacks.
     * @param {{seen: object|null, hasSeam: boolean}} knows - enemies seen lately, and whether a free seam is left
     */
    nextCommand(yard, simTimeMs, knows = {}) {
        const stock = this.stockOf(yard);
        const order = this.nextOrder(stock, simTimeMs, knows);
        if (!order) return this.trade(yard, stock);
        return { type: COMMAND_TYPES.BUILD, payload: order.category === "building" ? { ...order, buildingId: yard.id } : order };
    }

    /** One trade for what is shortest, or diesel burnt for energy, since energy itself isn't sold. */
    trade(yard, stock) {
        const share = (type) => (stock[type] || 0) / TRADE_LEVEL[type];
        const [short] = Object.keys(TRADE_LEVEL).filter((type) => share(type) < 1).sort((a, b) => share(a) - share(b));
        if (!short) return null;
        const energy = short === "dirty-energy";
        if (energy && (stock.diesel || 0) >= DIESEL_TO_BURN) return { type: COMMAND_TYPES.CONVERT_ENERGY, payload: { mode: "dirty", baseId: yard.id } };
        const ratio = getFactionTradeRatio(this.world, this.faction, { buildingDefs: this.baseSystem.buildingDefs });
        // Without energy no mine can be made and nothing more comes in: then it gives what it would rather keep
        const spare = energy && share(short) < NO_ENERGY ? 1 : 2;
        const [giveType] = Object.keys(TRADE_LEVEL).filter((type) => type !== "dirty-energy" && type !== short)
            .filter((type) => stock[type] - ratio >= spare * TRADE_LEVEL[type]).sort((a, b) => share(b) - share(a));
        if (!giveType) return null;
        return { type: COMMAND_TYPES.TRADE_RESOURCES, payload: { giveType, receiveType: energy ? "diesel" : short, baseId: yard.id } };
    }

    nextOrder(stock, simTimeMs, { seen = null, hasSeam = false }) {
        const { baseSystem, faction } = this;
        const census = takeCensus(this.world, baseSystem, faction);
        this.unlocked = new Set(baseSystem.unitOptionsOf(faction).filter(({ unlocked }) => unlocked).map(({ id }) => id));
        const mineId = this.unitId("mobile-mine");
        const truckId = this.unitId("mine-truck");
        const coming = census.queued[mineId] || 0;
        const working = census.mines.filter((mine) => mine.state !== "seam_depleted").length + coming;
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

        const keep = hasSeam ? baseSystem.unitDefs.get(mineId)?.costs : {};
        if (hasSeam && working < MAX_MINES) {
            const order = this.unitOrder(mineId, stock);
            if (order) return order;
        }
        if (trucks < Math.min(MAX_TRUCKS, working + 1)) {
            const order = this.unitOrder(truckId, stock, keep);
            if (order) return order;
        }
        return this.buildingOrder(census, stock, keep)
            ?? this.supplyOrder(census, stock, keep)
            ?? this.armyOrder(census, stock, keep, seen);
    }

    /** `{ order }` to give, `{ wait }` while it saves up for a step, or neither once the opening is through. */
    openingStep(census, stock, simTimeMs) {
        const { owned, queued, completed } = census;
        const step = this.executor.getNextStep({ ownedCounts: owned, queuedCounts: queued, completedBuildings: completed });
        if (!step) return { wait: !this.executor.isComplete(owned) }; // something it needs is still going up
        const isUnit = step.category === "unit";
        if (!isUnit && this.baseSystem.yardOf(this.faction).queue.length > 0) return { wait: true };
        const costs = (isUnit ? this.baseSystem.unitDefs : this.baseSystem.buildingDefs).get(step.itemId)?.costs;
        if (this.canPay(stock, costs)) {
            this.waiting = null;
            return { order: isUnit ? this.unitOrder(step.itemId, stock) : { itemId: step.itemId, category: "building" }, wait: true };
        }
        if (this.waiting?.itemId !== step.itemId) this.waiting = { itemId: step.itemId, sinceMs: simTimeMs };
        return { wait: simTimeMs - this.waiting.sinceMs < SKIP_AFTER_MS };
    }

    /** Power when it runs short, and a farm before the food is gone. */
    buildingOrder({ owned, queued }, stock, keep) {
        const { baseSystem, faction } = this;
        const yard = baseSystem.yardOf(faction);
        if (yard.queue.length + yard.ready.length > 0) return null;
        const wanted = [];
        const power = this.powerSystem?.powerOf(faction)?.total;
        if (power && power.totalConsumed > power.totalProduced) wanted.push("power");
        if ((stock.food || 0) < FOOD_TO_FARM) wanted.push("farm");
        for (const role of wanted) {
            const itemId = resolveForFaction(role, "buildings", faction, baseSystem.buildingDefs);
            const def = baseSystem.buildingDefs.get(itemId);
            if (!def || (queued[itemId] || 0) > 0 || (role === "farm" && (owned[itemId] || 0) >= 2)) continue;
            if (!baseSystem.optionsOf(faction).some(({ id, unlocked }) => id === itemId && unlocked)) continue;
            if (this.canPay(stock, def.costs, keep)) return { itemId, category: "building" };
        }
        return null;
    }

    /** Keep a supply truck behind the army (and a second for larger forces), replacing lost ones (AI30). */
    supplyOrder({ owned, queued, combatVehicles, needsFuel }, stock, keep) {
        const supplyId = this.unitId("supply-truck");
        if (!supplyId || this.baseSystem.producersOf(this.faction, "build-vehicles").length === 0) return null;
        const wanted = combatVehicles >= 8 ? 2 : (combatVehicles >= 2 || needsFuel ? 1 : 0);
        const have = (owned[supplyId] || 0) + (queued[supplyId] || 0);
        return have < wanted ? this.unitOrder(supplyId, stock, keep) : null;
    }

    armyOrder({ owned, queued, completed }, stock, keep, seen) {
        const { baseSystem, faction } = this;
        const { unitDefs, buildingDefs, rules } = baseSystem;
        let army = 0;
        for (const counts of [owned, queued]) {
            for (const [id, count] of Object.entries(counts)) if (unitDefs.get(id)?.weapon) army += count;
        }
        if (army >= MAX_ARMY) return null;
        const choice = chooseNextCounterUnit({
            faction, seenEnemies: seen, ownedUnits: owned, queuedUnits: queued, completedBuildings: completed,
            unitDefs, buildingDefs, techTiers: rules?.techTiers,
            canAffordUnit: (id) => this.unitOrder(id, stock, keep) !== null
        });
        return choice ? this.unitOrder(choice.itemId, stock, keep) : null;
    }
}

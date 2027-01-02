/**
 * Vehicles burn fuel, stand still when it is gone, and get more at the base,
 * from supply trucks and from air drops (docs/gameplay/fuel-and-supply.md).
 *
 * Anything with a SupplySourceComponent and a place on the map refuels the
 * vehicles of its side near it. Trains have one too; TransportSystem fills it.
 *
 * Deterministic: no DOM, PIXI, wall-clock timers or Math.random().
 */

import { atBase, baseAt, baseOfDepot, basesOf } from "../../game/baseStocks.js";
import { spendFactionResources, canFactionAfford } from "../../game/matchState.js";
import { factionOfSide, resolveSideId } from "../../game/players.js";
import { upgradeEffects } from "../../game/upgrades.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../Component.js";
import { HarvesterComponent } from "../ResourceComponents.js";
import { System } from "../System.js";
import { AIR_STATES, AircraftComponent, AirUnitSystem } from "../air/AirUnits.js";
import { AircraftFuel } from "../air/AircraftFuel.js";
import { distanceToEdge, halfSize, sideOf } from "../combat/targeting.js";
import { MetalTruckComponent } from "../economy/MetalTruckSystem.js";
import { FoodHarvesterComponent } from "../economy/FoodHarvesterSystem.js";
import { MobileMineComponent } from "../economy/MobileMineSystem.js";
import { driveTo } from "../economy/haulage.js";
import { FuelComponent, LOW_FUEL, REFUEL_COMMAND, RESTART_FUEL, SupplySourceComponent } from "./fuel.js";
import { canShipRefuelAt, isShip, limitShipSpeeds } from "./navalFuel.js";
import { isFleeing, isTooDangerous } from "../economy/WorkDangerSystem.js";

/** A supply truck stays this far outside the reach of known guns. */
const WAIT_OUTSIDE_TILES = 2;

/** The order a supply truck gives itself: drive to one vehicle and fill it up. */
const SERVE_COMMAND = "supply";
/** Orders that a vehicle goes on with once it has fuel again. */
const DRIVE_COMMANDS = ["move", "attack", "patrol", "guard"];
/** How often a vehicle looks at its tank and a supply truck looks for work. */
const CHECK_MS = 1000;
/** A supply truck drives this far, in tiles, to a vehicle that is low, and to one that is empty. */
const SERVE_LOW_TILES = 12;
const SERVE_EMPTY_TILES = 40;
/** Max distance a stranded vehicle auto-calls a supply truck so distant rescues can use air drops. */
const CALL_EMPTY_TILES = 50;
/** It serves vehicles below the first share of a tank until they reach the second. */
const SERVE_BELOW = 0.5;
const SERVE_UNTIL = 0.95;
/** With less than this share of its load left, a supply truck goes to the base for more. */
const RELOAD_BELOW = 0.1;
/** Routes are longer than the straight line that the trip home is judged by. */
const DETOUR = 1.5;
/** A supply that drives is followed once it is this far, in tiles, from where the vehicle is heading. */
const FOLLOW_TILES = 2;
const FULL = 0.99;

export const AIR_DROP_REASONS = Object.freeze({
    NO_BASE: "no_base",
    NOT_READY: "not_ready",
    TOO_EXPENSIVE: "too_expensive",
    SANDSTORM: "sandstorm",
    BAD_GROUND: "bad_ground"
});

/**
 * Take fuel for a vehicle out of the stock of the base that `building` belongs
 * to. A base with none can't give what lies in another one.
 */
export function takeBaseFuel(match, faction, resource, amount, building) {
    if (!match?.resources?.[faction]) return false;
    const at = building.getComponent(TransformComponent);
    const base = baseOfDepot(match, faction, building.id) ?? baseAt(match, faction, at.x, at.y);
    return atBase(match, faction, base, (stock) => spendFactionResources(stock, faction, { [resource]: amount }));
}

export class SupplySystem extends System {
    /**
     * @param {object} options
     * @param {object} options.match - match state: stockpiles, and when each side's next air drop is ready
     * @param {object} options.rules - `supply` of rules.json
     * @param {object|null} [options.tileMap]
     * @param {number} [options.tileSize]
     * @param {(event: object) => void} [options.onEvent]
     * @param {Map} [options.buildingDefs] - runways and places of airfields, for aircraft
     * @param {Map} [options.unitDefs]
     */
    constructor(world, {
        match = null, rules, upgrades = null, tileMap = null, tileSize = tileMap?.tileSize ?? 48, onEvent = null, buildingDefs = null, unitDefs = null
    }) {
        super(world);
        this.priority = 3.5; // after units got their speed and fired, before trucks and AI plan
        this.match = match;
        this.rules = rules;
        this.upgrades = upgrades ?? {};
        this.tileMap = tileMap;
        this.tileSize = tileSize;
        this.onEvent = onEvent;
        this.sources = [];
        this.aircraftFuel = world.aircraftFuel = new AircraftFuel(this, { buildingDefs, unitDefs });
        this.air = new AirUnitSystem(world, {
            onPayloadDrop: ({ aircraft, x, y }) => this.landCrate(aircraft.faction, x, y),
            onPassComplete: ({ entity }) => { entity.active = false; }
        });
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent) && (entity.hasComponent(FuelComponent)
            || entity.hasComponent(SupplySourceComponent) || entity.hasComponent(AircraftComponent));
    }

    update(deltaTime) {
        const now = this.world.simTimeMs;
        const inOrder = [...this.entities].filter((entity) => entity.active).sort((a, b) => a.id - b.id);
        this.findSources(inOrder, now);

        const weatherBurn = this.world.getWeather?.().effects.burn;
        const vehicles = [];
        for (const entity of inOrder) {
            const fuel = entity.getComponent(FuelComponent);
            // An unpacked mine never drives again, and runs off the grid (Q63)
            if (!fuel || entity.getComponent(MobileMineComponent)?.unpacked) continue;
            fuel.burnScale = this.burnMultiplierFor(sideOf(entity) ?? entity.getComponent(AircraftComponent)?.faction) * (weatherBurn?.[entity.getComponent(MovementComponent)?.movementClass] ?? 1);
            if (fuel.flight) {
                this.aircraftFuel.step(entity, fuel, deltaTime, now);
                continue;
            }
            const { fx, fy, prevFx, prevFy, x, y, prevX, prevY } = entity.getComponent(TransformComponent);
            if (fx !== prevFx || fy !== prevFy) fuel.burn(Math.hypot(x - prevX, y - prevY) / this.tileSize);
            this.refuel(entity, fuel, deltaTime);
            this.standOrGo(entity, fuel);
            vehicles.push([entity, fuel]);
        }
        limitShipSpeeds(vehicles.filter(([entity]) => isShip(entity)), this.tileSize);
        this.fillSupplyTrucks(deltaTime);
        for (const [entity, fuel] of vehicles) this.steer(entity, fuel, now);

        const planes = inOrder.filter((entity) => entity.getComponent(AircraftComponent)?.state === AIR_STATES.OFF_MAP_PASS);
        if (planes.length > 0) {
            for (const plane of planes) plane.getComponent(TransformComponent).storePrevious();
            this.air.update(deltaTime);
        }
    }

    // ------------------------------------------------------------ who gives fuel
    findSources(entities, now) {
        this.sources.length = 0;
        for (const entity of entities) {
            const supply = entity.getComponent(SupplySourceComponent);
            const building = entity.getComponent(BuildingComponent);
            // Without power a building stands there switched off (see PowerSystem)
            if (!supply || building?.constructing || building?.powered === false) continue;
            const isCrate = supply.expiresAt !== null;
            if (isCrate && (now >= supply.expiresAt || supply.stock <= 0)) {
                entity.active = false;
                continue;
            }
            if (!supply.hasFuel()) continue;
            const { x, y } = entity.getComponent(TransformComponent);
            this.sources.push({
                entity, supply, x, y, ...halfSize(entity), faction: sideOf(entity) ?? supply.faction,
                reach: supply.radius * this.tileSize
            });
        }
        // The base first: what trucks and crates carry is worth more out in the field
        this.sources.sort((a, b) => b.supply.fromStockpile - a.supply.fromStockpile || a.entity.id - b.entity.id);
    }

    /** The nearest supply of a side that `accept` allows, with its distance in pixels, or null. */
    nearestSource(entity, accept = () => true) {
        const { x, y } = entity.getComponent(TransformComponent);
        const side = sideOf(entity);
        let best = null;
        let distance = Infinity;
        for (const source of this.sources) {
            if (source.faction !== side || source.entity === entity || !accept(source)) continue;
            const away = Math.max(0, distanceToEdge(x, y, source) - source.reach);
            if (away < distance) {
                best = source;
                distance = away;
            }
        }
        return best && { source: best, distance };
    }

    resourceFor(faction) {
        const realFaction = factionOfSide(this.match, faction);
        return this.rules.fuel[realFaction] ?? "diesel";
    }

    /** Active fuel burn multiplier for a side (< 1 means longer range per tank). */
    burnMultiplierFor(faction) {
        const side = resolveSideId(this.match, faction);
        const realFaction = factionOfSide(this.match, side);
        const efficiency = this.rules.fuelEfficiency?.[realFaction] ?? 1;
        const rangeBoost = upgradeEffects(this.match, side, { upgrades: this.upgrades }).fuelRange;
        return 1 / Math.max(0.1, efficiency * rangeBoost);
    }

    /** Whether a side's bases may fall back to clean-energy when its primary fuel is empty. */
    hasCleanFuelFallback(faction) {
        const side = resolveSideId(this.match, faction);
        return upgradeEffects(this.match, side, { upgrades: this.upgrades }).cleanFuelFallback;
    }

    /** Active crystal-fuel additive config for a side, or null when unresearched or switched off. */
    crystalAdditiveFor(faction) {
        const side = resolveSideId(this.match, faction);
        const effects = upgradeEffects(this.match, side, { upgrades: this.upgrades });
        if (effects.crystalPerFuel > 0 && effects.crystalFuelRange > 1) {
            return { crystalPerFuel: effects.crystalPerFuel, rangeMultiplier: effects.crystalFuelRange };
        }
        return null;
    }

    /**
     * Give out `amount` of fuel, mixing in Cherenkovite crystal when enabled
     * and available for diesel-burning sides (EC30).
     *
     * @returns {{ given: number, doped: number, rangeMultiplier: number }}
     */
    giveBatch({ supply, faction, entity }, amount) {
        if (!supply.fromStockpile) {
            supply.dopedStock = Math.min(Math.max(0, Number(supply.dopedStock) || 0), Math.max(0, supply.stock));
            const given = Math.min(amount, supply.stock);
            const doped = Math.min(given, supply.dopedStock);
            supply.stock -= given;
            supply.dopedStock = Math.max(0, supply.dopedStock - doped);
            if (supply.dopedStock <= 1e-9) supply.dopedStock = 0;
            const rangeMultiplier = doped > 0
                ? Math.max(1, Number(supply.dopedRangeMultiplier) || this.crystalAdditiveFor(faction)?.rangeMultiplier || 1)
                : 1;
            return { given, doped, rangeMultiplier };
        }
        const primary = this.resourceFor(faction);
        const allowCleanFallback = primary !== "clean-energy" && this.hasCleanFuelFallback(faction);
        while (supply.buffer < amount - 1e-9) { // rounding must not cost a whole unit
            const paid = takeBaseFuel(this.match, faction, primary, 1, entity)
                || (allowCleanFallback && takeBaseFuel(this.match, faction, "clean-energy", 1, entity));
            if (!paid) {
                // Standalone supply dumps have no free emergency trickle (EC73):
                // what is missing can't be used.
                if (entity.getComponent(BuildingComponent)?.buildingType === "supply-dump") {
                    return { given: 0, doped: 0, rangeMultiplier: 1 };
                }
                return { given: amount * this.rules.emergencyShare, doped: 0, rangeMultiplier: 1 };
            }
            supply.buffer += 1;
        }
        supply.buffer = Math.max(0, supply.buffer - amount);

        if (primary === "diesel") {
            const additive = this.crystalAdditiveFor(faction);
            if (!additive) return { given: amount, doped: 0, rangeMultiplier: 1 };
            supply.crystalBuffer = Math.max(0, Number(supply.crystalBuffer) || 0);
            const crystalNeeded = amount * additive.crystalPerFuel;
            while (supply.crystalBuffer < crystalNeeded - 1e-9) {
                if (!takeBaseFuel(this.match, faction, "crystal", 1, entity)) break;
                supply.crystalBuffer += 1;
            }
            const crystalUsed = Math.min(supply.crystalBuffer, crystalNeeded);
            supply.crystalBuffer = Math.max(0, supply.crystalBuffer - crystalUsed);
            if (supply.crystalBuffer <= 1e-9) supply.crystalBuffer = 0;
            const doped = Math.min(amount, crystalUsed / additive.crystalPerFuel);
            return { given: amount, doped, rangeMultiplier: doped > 0 ? additive.rangeMultiplier : 1 };
        }
        return { given: amount, doped: 0, rangeMultiplier: 1 };
    }

    /**
     * Give out `amount` of the resource. A base whose stockpile has none still
     * helps, slowly and for free: otherwise a side without oil could never move again.
     *
     * @returns {number} how much of `amount` there was
     */
    give(source, amount) {
        return this.giveBatch(source, amount).given;
    }

    /** Take on fuel from the first supply in reach; a supply truck also drives on its own load. */
    refuel(entity, fuel, deltaTime) {
        fuel.supplied = false;
        const missing = fuel.capacity - fuel.amount;
        if (missing <= 0) return;
        const { x, y } = entity.getComponent(TransformComponent);
        const side = sideOf(entity);
        const source = this.sources.find((s) => s.faction === side && s.entity !== entity && s.supply.hasFuel()
                && distanceToEdge(x, y, s) <= s.reach)
            ?? this.sources.find((s) => s.entity === entity && s.supply.hasFuel());
        if (source) this.fillFrom(entity, fuel, source, deltaTime);
    }

    fillFrom(entity, fuel, source, deltaTime) {
        const missing = fuel.capacity - fuel.amount;
        fuel.dopedAmount = Math.min(Math.max(0, Number(fuel.dopedAmount) || 0), Math.max(0, fuel.amount));
        const tiles = Math.min(missing, (fuel.capacity * deltaTime) / source.supply.fillSeconds);
        const perTile = fuel.tank / fuel.capacity;
        const { given, doped, rangeMultiplier } = this.giveBatch(source, tiles * perTile);
        const addedTiles = given / perTile;
        const before = fuel.amount;
        fuel.amount = Math.min(fuel.capacity, fuel.amount + addedTiles);
        const actualAdded = fuel.amount - before;
        if (actualAdded > 0 && doped > 0 && given > 0) {
            const dopedShare = Math.min(1, doped / given);
            fuel.dopedAmount = Math.min(fuel.amount, fuel.dopedAmount + actualAdded * dopedShare);
            fuel.dopedRangeMultiplier = Math.max(1, rangeMultiplier);
        }
        fuel.supplied = true;
    }

    /** Supply trucks at the base load up what they give to others. */
    fillSupplyTrucks(deltaTime) {
        const bases = this.sources.filter(({ supply }) => supply.fromStockpile);
        for (const entity of this.entities) {
            const load = entity.getComponent(SupplySourceComponent);
            if (!load || load.stock >= load.capacity || !entity.active || !entity.hasComponent(FuelComponent)) continue;
            const { x, y } = entity.getComponent(TransformComponent);
            const side = sideOf(entity);
            const base = bases.find((s) => s.faction === side && distanceToEdge(x, y, s) <= s.reach);
            if (!base) continue;
            load.dopedStock = Math.min(Math.max(0, Number(load.dopedStock) || 0), Math.max(0, load.stock));
            const amount = Math.min(load.capacity - load.stock, (load.capacity * deltaTime) / this.rules.loadSeconds);
            const { given, doped, rangeMultiplier } = this.giveBatch(base, amount);
            const before = load.stock;
            load.stock = Math.min(load.capacity, load.stock + given);
            const actualAdded = load.stock - before;
            if (actualAdded > 0 && doped > 0 && given > 0) {
                const dopedShare = Math.min(1, doped / given);
                load.dopedStock = Math.min(load.stock, load.dopedStock + actualAdded * dopedShare);
                load.dopedRangeMultiplier = Math.max(1, rangeMultiplier);
            }
        }
    }

    // ------------------------------------------------------------ running empty
    standOrGo(entity, fuel) {
        const movement = entity.getComponent(MovementComponent);
        const unit = entity.getComponent(UnitComponent);
        if (fuel.onCrystalBattery) {
            if (fuel.stranded) {
                fuel.stranded = false;
                if (unit) unit.canMove = true;
            }
            return;
        }
        if (isShip(entity)) {
            this.driftOrSail(entity, fuel, unit);
            return;
        }
        if (!fuel.stranded && fuel.amount <= 0) {
            fuel.stranded = fuel.warned = true; // no "low" after "empty", while it fills up again
            unit.canMove = false; // others drive round it instead of asking it aside (Crowd)
            this.report("fuel:empty", entity);
            this.callSupplyTruck(entity);
        } else if (fuel.stranded && fuel.amount > 0 && (!fuel.supplied || fuel.level() >= RESTART_FUEL)) {
            fuel.stranded = false;
            unit.canMove = true;
            const { heldTarget } = fuel;
            fuel.heldTarget = null;
            const command = entity.getComponent(CommandComponent)?.currentCommand;
            if (heldTarget && !movement.isMoving && DRIVE_COMMANDS.includes(command)) movement.setTarget(heldTarget.x, heldTarget.y);
        }
        if (!fuel.stranded) return;
        if (movement.isMoving) {
            fuel.heldTarget = { x: movement.targetX, y: movement.targetY };
            movement.stop();
        }
        const velocity = entity.getComponent(VelocityComponent);
        velocity.vx = velocity.vy = 0;
    }

    /** An empty ship drifts and can still shoot; see navalFuel.js for how fast. */
    driftOrSail(entity, fuel, unit) {
        if (fuel.stranded) { // from a save before 2 Jan 2027
            fuel.stranded = false;
            unit.canMove = true;
        }
        if (!fuel.drifting && fuel.amount <= 0) {
            fuel.drifting = fuel.warned = true;
            this.report("fuel:empty", entity);
        } else if (fuel.drifting && fuel.amount > 0 && (!fuel.supplied || fuel.level() >= RESTART_FUEL)) {
            fuel.drifting = false;
        }
    }

    /**
     * Dispatch the nearest idle friendly supply truck with fuel and stock to a stranded vehicle
     * within CALL_EMPTY_TILES (U45). Returns the assigned (or already-dispatched) truck, or null.
     */
    callSupplyTruck(strandedEntity) {
        if (!strandedEntity || !strandedEntity.active || strandedEntity.destroyed) return null;
        const fuel = strandedEntity.getComponent(FuelComponent);
        const at = strandedEntity.getComponent(TransformComponent);
        if (!fuel?.stranded || !at || fuel.supplied) return null;
        const side = sideOf(strandedEntity);
        if (side === null) return null;

        for (const other of this.entities) {
            if (!other || !other.active || other.destroyed) continue;
            const orders = other.getComponent(CommandComponent);
            if (orders?.currentCommand === SERVE_COMMAND && orders.commandTarget?.targetId === strandedEntity.id) {
                return other;
            }
        }

        const maxCallDistPx = CALL_EMPTY_TILES * this.tileSize;
        const maxCallDistSq = maxCallDistPx * maxCallDistPx;
        let best = null;
        let bestDistSq = Infinity;
        for (const truck of this.entities) {
            if (!truck || truck === strandedEntity || !truck.active || truck.destroyed) continue;
            if (sideOf(truck) !== side) continue;
            const load = truck.getComponent(SupplySourceComponent);
            const truckFuel = truck.getComponent(FuelComponent);
            const orders = truck.getComponent(CommandComponent);
            if (!load || load.fromStockpile || load.stock < load.capacity * RELOAD_BELOW || !truckFuel || truckFuel.stranded || !orders) continue;
            if (orders.currentCommand === SERVE_COMMAND || orders.currentCommand === REFUEL_COMMAND) continue;
            if (orders.currentCommand !== null) continue;
            if (truckFuel.level() < 0.25 || load.stock < load.capacity * 0.15) continue;
            const tt = truck.getComponent(TransformComponent);
            if (!tt) continue;
            const dx = tt.x - at.x;
            const dy = tt.y - at.y;
            const distSq = dx * dx + dy * dy;
            if (distSq > maxCallDistSq) continue;
            const distTiles = Math.sqrt(distSq) / this.tileSize;
            const remainingTiles = truckFuel.amount / Math.max(0.1, truckFuel.burnScale || 1);
            if (remainingTiles < distTiles * DETOUR + LOW_FUEL * 0.5 * truckFuel.capacity) continue;
            if (distSq < bestDistSq || (distSq === bestDistSq && truck.id < best.id)) {
                best = truck;
                bestDistSq = distSq;
            }
        }
        if (!best) return null;
        const bestLoad = best.getComponent(SupplySourceComponent);
        const bestFuel = best.getComponent(FuelComponent);
        const bestOrders = best.getComponent(CommandComponent);
        bestLoad.post ??= this.placeOf(best);
        bestFuel.driveOrder = null;
        bestOrders.issueCommand(SERVE_COMMAND, { targetId: strandedEntity.id });
        return best;
    }

    report(type, entity) {
        this.onEvent?.({
            type, entityId: entity.id, faction: sideOf(entity) ?? entity.getComponent(AircraftComponent)?.faction ?? null,
            unitType: entity.getComponent(UnitComponent)?.unitType ?? entity.getComponent(AircraftComponent)?.aircraftId
        });
    }

    // ------------------------------------------------------------ trips for fuel
    steer(entity, fuel, now) {
        const orders = entity.getComponent(CommandComponent);
        if (!orders || fuel.stranded || isFleeing(entity)) return;
        if (orders.currentCommand === REFUEL_COMMAND) {
            this.continueTrip(entity, fuel, orders, now);
            return;
        }
        const load = entity.getComponent(SupplySourceComponent);
        if (load && orders.currentCommand === SERVE_COMMAND) {
            this.serve(entity, fuel, load, orders, now);
            return;
        }
        if (now < fuel.nextCheck) return;
        fuel.nextCheck = now + CHECK_MS;

        if (fuel.level() >= SERVE_BELOW) fuel.warned = false;
        else if (fuel.level() < LOW_FUEL && !fuel.warned && !fuel.supplied) {
            fuel.warned = true;
            this.report("fuel:low", entity);
        }
        if (load) {
            this.findWork(entity, load, fuel, orders);
            return;
        }
        // Harvesters, food harvesters, and mining trucks work without orders, and always keep enough for the way home
        const works = entity.hasComponent(HarvesterComponent)
            || entity.hasComponent(MetalTruckComponent)
            || entity.hasComponent(FoodHarvesterComponent);
        const mayGo = works ? !orders.currentCommand : this.isIdle(entity, orders) && fuel.level() < LOW_FUEL;
        if (!mayGo || orders.commandQueue.length > 0) return;
        const sails = isShip(entity);
        const supply = this.nearestSource(entity, ({ entity: other }) => !other.hasComponent(UnitComponent) && (!sails || canShipRefuelAt(other)));
        if (!supply || supply.distance === 0) return;
        if (works && fuel.amount > (supply.distance / this.tileSize) * DETOUR + LOW_FUEL * 0.5 * fuel.capacity) return;
        this.startTrip(entity, fuel, orders, works ? null : this.placeOf(entity));
    }

    placeOf(entity) {
        const { x, y } = entity.getComponent(TransformComponent);
        return { x, y };
    }

    /** Standing around: a finished move order stays on a unit, so it does not count as something to do. */
    isIdle(entity, orders) {
        return !entity.getComponent(MovementComponent).isMoving && !entity.getComponent(CombatComponent)?.target
            && [null, "move", "stop"].includes(orders.currentCommand);
    }

    startTrip(entity, fuel, orders, returnTo) {
        orders.issueCommand(REFUEL_COMMAND);
        fuel.returnTo = returnTo;
        fuel.driveOrder = null;
    }

    continueTrip(entity, fuel, orders, now) {
        const movement = entity.getComponent(MovementComponent);
        const load = entity.getComponent(SupplySourceComponent);
        const loaded = !load || load.stock >= load.capacity * FULL;
        if (loaded && fuel.level() >= FULL) {
            orders.clearCommands();
            movement.stop();
            if (fuel.returnTo) movement.setTarget(fuel.returnTo.x, fuel.returnTo.y);
            fuel.returnTo = fuel.driveOrder = null;
            return;
        }
        const sails = isShip(entity);
        const supply = this.nearestSource(entity, ({ entity: other, supply: { fromStockpile } }) => (!load || fromStockpile) && (!sails || canShipRefuelAt(other)));
        if (!supply) {
            orders.clearCommands();
            movement.stop();
            fuel.returnTo = fuel.driveOrder = null;
            this.report("fuel:no_supply", entity);
            return;
        }
        this.approach(fuel, movement, supply.source, supply.distance === 0, now);
    }

    /** Drive to something that may itself be driving, and stop as soon as it is in reach. */
    approach(fuel, movement, { x, y }, inReach, now) {
        if (inReach) {
            if (movement.isMoving) movement.stop();
            return;
        }
        const last = fuel.driveOrder;
        const same = last && Math.hypot(last.x - x, last.y - y) < FOLLOW_TILES * this.tileSize;
        driveTo(fuel, movement, same ? last.x : x, same ? last.y : y, now);
    }

    // ------------------------------------------------------------ supply trucks
    /** A supply truck with nothing to do: fetch more, help someone, or go back to its post. */
    findWork(entity, load, fuel, orders) {
        const movement = entity.getComponent(MovementComponent);
        if (movement.isMoving && orders.currentCommand) load.post = null; // sent somewhere else
        const returning = movement.isMoving && !orders.currentCommand;
        if (!returning && !this.isIdle(entity, orders)) return;

        if (load.stock < load.capacity * RELOAD_BELOW) {
            const base = this.nearestSource(entity, ({ supply }) => supply.fromStockpile);
            if (base) {
                this.startTrip(entity, fuel, orders, load.post ?? this.placeOf(entity));
                load.post = null;
                return;
            }
        }
        const customer = load.stock > 0 && this.findCustomer(entity);
        if (customer) {
            load.post ??= this.placeOf(entity);
            fuel.driveOrder = null;
            orders.issueCommand(SERVE_COMMAND, { targetId: customer.id });
        } else if (load.post && !movement.isMoving) {
            movement.setTarget(load.post.x, load.post.y);
            load.post = null;
        }
    }

    /** Who needs fuel most: empty vehicles first, then the nearest. Nobody gets two trucks. */
    findCustomer(truck) {
        const side = sideOf(truck);
        const { x, y } = truck.getComponent(TransformComponent);
        const taken = new Set();
        for (const other of this.entities) {
            const orders = other !== truck && other.getComponent(CommandComponent);
            if (orders && orders.currentCommand === SERVE_COMMAND) taken.add(orders.commandTarget.targetId);
        }
        let best = null;
        let bestCost = Infinity;
        for (const entity of this.entities) {
            const fuel = entity.getComponent(FuelComponent);
            if (!fuel || entity === truck || !entity.active || taken.has(entity.id) || fuel.level() >= SERVE_BELOW) continue;
            if (sideOf(entity) !== side || fuel.supplied || entity.hasComponent(SupplySourceComponent) && !fuel.stranded) continue;
            if (entity.getComponent(MobileMineComponent)?.unpacked || (isShip(entity) && !isShip(truck))) continue;
            if (entity.getComponent(CommandComponent)?.currentCommand === REFUEL_COMMAND && !fuel.stranded) continue;
            const at = entity.getComponent(TransformComponent);
            const tiles = Math.hypot(at.x - x, at.y - y) / this.tileSize;
            if (tiles > (fuel.stranded ? SERVE_EMPTY_TILES : SERVE_LOW_TILES)) continue;
            const cost = tiles - (fuel.stranded ? SERVE_EMPTY_TILES : 0);
            if (cost < bestCost || (cost === bestCost && entity.id < best.id)) {
                best = entity;
                bestCost = cost;
            }
        }
        return best;
    }

    serve(entity, fuel, load, orders, now) {
        const customer = this.world.getEntityById(orders.commandTarget.targetId);
        const tank = customer?.active && customer.getComponent(FuelComponent);
        const movement = entity.getComponent(MovementComponent);
        if (!tank || tank.level() >= SERVE_UNTIL || load.stock <= 0) {
            orders.clearCommands();
            movement.stop();
            fuel.nextCheck = now; // the next one may be waiting
            return;
        }
        const { x, y } = entity.getComponent(TransformComponent);
        const at = customer.getComponent(TransformComponent);
        const inReach = Math.hypot(at.x - x, at.y - y) <= (load.radius - 0.5) * this.tileSize;
        // Under fire, or with guns near it: the truck waits at a safe distance until it is quiet
        const danger = inReach ? null : this.dangerAround(entity, at, now);
        const isNearEnough = danger !== null && Math.hypot(at.x - x, at.y - y) <= danger;
        this.approach(fuel, movement, at, inReach || isNearEnough, now);
    }

    /** How far to stay from a place with known guns, in pixels, or null where it is quiet. */
    dangerAround(truck, place, now) {
        const guns = this.world.workDangerSystem?.gunsAt(truck, place) ?? [];
        if (guns.length === 0 && !isTooDangerous(truck, place, now)) return null;
        return Math.max(0, ...guns.map(({ x, y, r }) => Math.hypot(x - place.x, y - place.y) + r)) + WAIT_OUTSIDE_TILES * this.tileSize;
    }

    // ------------------------------------------------------------ air drops
    /** What an air drop needs right now: `{ base, waitMs, cost }`. */
    airDropStatus(faction) {
        const side = resolveSideId(this.match, faction);
        const { from, cost, waitSeconds } = this.rules.airDrop;
        const owned = new Set();
        for (const entity of this.world.entities) {
            const building = entity.active && entity.getComponent(BuildingComponent);
            if (!building || (building.playerId ?? building.faction) !== side || building.constructing || building.powered === false) continue;
            owned.add(building.buildingType);
            if (building.isHeadquarters) owned.add("hq");
            if (building.isAirDrop) owned.add("airfield");
        }
        const waits = from.filter((id) => owned.has(id)).map((id) => waitSeconds[id]);
        const readyAt = this.match?.airDropReadyAt?.[side] ?? 0;
        return {
            base: waits.length > 0,
            nextWaitSeconds: waits.length > 0 ? Math.min(...waits) : 0,
            waitMs: Math.max(0, readyAt - this.world.simTimeMs),
            cost
        };
    }

    /** Send a plane that drops a crate of fuel at (x, y). */
    requestAirDrop(faction, x, y) {
        const side = resolveSideId(this.match, faction);
        const { base, waitMs, cost, nextWaitSeconds } = this.airDropStatus(side);
        const refuse = (reason) => {
            this.onEvent?.({ type: "air_drop:refused", faction: side, reason });
            return { ok: false, reason };
        };
        if (!base) return refuse(AIR_DROP_REASONS.NO_BASE);
        if (this.world.getWeather?.().effects.grounded) return refuse(AIR_DROP_REASONS.SANDSTORM);
        if (waitMs > 0) return refuse(AIR_DROP_REASONS.NOT_READY);
        const tile = this.tileMap?.worldToTile(x, y);
        if (tile && !(this.tileMap.inBounds(tile.tx, tile.ty) && this.tileMap.isPassable(tile.tx, tile.ty, "wheeled"))) {
            return refuse(AIR_DROP_REASONS.BAD_GROUND);
        }
        // One base pays for all of it: the oldest that can. Before the first base stands, the total does
        const bases = basesOf(this.match, side);
        const paid = (bases.length > 0 ? bases : [null]).some((payer) => atBase(this.match, side, payer,
            (stock) => canFactionAfford(stock, side, cost) && spendFactionResources(stock, side, cost)));
        if (!paid) return refuse(AIR_DROP_REASONS.TOO_EXPENSIVE);
        this.match.airDropReadyAt = { ...this.match.airDropReadyAt, [side]: this.world.simTimeMs + nextWaitSeconds * 1000 };

        // In from the nearer side of the map, and out on the other
        const width = (this.tileMap?.width ?? 0) * this.tileSize;
        const fromLeft = x <= width / 2;
        const margin = 4 * this.tileSize;
        const plane = this.air.launchSupportPass({
            aircraftId: "c17-cargo",
            faction: side,
            entryX: fromLeft ? -margin : width + margin,
            entryY: y,
            targetX: x,
            targetY: y,
            exitX: fromLeft ? width + margin : -margin,
            exitY: y,
            payload: "fuel"
        });
        this.world.refreshEntity(plane);
        this.onEvent?.({ type: "air_drop:sent", faction: side, x, y });
        return { ok: true, plane };
    }

    landCrate(faction, x, y, { stock = this.rules.airDrop.stock } = {}) {
        const { radius, fillSeconds, lastsSeconds } = this.rules.airDrop;
        const crate = this.world.createEntity();
        crate.addComponent(new TransformComponent(x, y));
        crate.addComponent(new SupplySourceComponent({
            stock, radius, fillSeconds, faction, expiresAt: this.world.simTimeMs + lastsSeconds * 1000
        }));
        this.world.refreshEntity(crate);
        this.onEvent?.({ type: "air_drop:landed", faction, x, y });
    }
}

/**
 * Unit & ECS simulation tests for AI30:
 * - Supply truck escorts active attack waves and is replaced when lost.
 * - Combat vehicles return to base/supply before running dry and stay out of combat orders.
 * - Stranded empty vehicles are rescued by truck or air drop once no armed enemy is nearby.
 */

import { COMMAND_TYPES } from "../../../core/CommandSystem.js";
import {
    BuildingComponent,
    CommandComponent,
    Entity,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    World
} from "../../../ecs/index.js";
import { FuelComponent, REFUEL_COMMAND, SupplySourceComponent } from "../../../ecs/supply/fuel.js";
import { createMatchState } from "../../../game/matchState.js";
import { TileMap } from "../../../map/TileMap.js";
import { BaseEconomist } from "../../economy/BaseEconomist.js";
import { WAVE_STATES } from "../../tactics/AttackWavePlanner.js";
import { FuelSupplyController } from "../FuelSupplyController.js";

const TILE = 48;

function makeBaseBuilding(world, faction, tx, ty, type = "hq") {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(1000));
    const b = new BuildingComponent(type, faction, 1000);
    b.isHeadquarters = type === "hq";
    b.footprintWidth = 3 * TILE;
    b.footprintHeight = 3 * TILE;
    e.addComponent(b);
    e.addComponent(new SupplySourceComponent({ fromStockpile: true, radius: 5, fillSeconds: 8 }));
    return world.refreshEntity(e);
}

function makeVehicle(world, faction, unitType, tx, ty, { range = 200, amount = range, supply = null } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(300));
    e.addComponent(new UnitComponent(unitType, faction, 500));
    e.addComponent(new MovementComponent(72));
    e.addComponent(new CommandComponent());
    const fuel = new FuelComponent({ range, tank: 1 });
    fuel.amount = amount;
    if (amount <= 0) fuel.stranded = true;
    e.addComponent(fuel);
    if (supply) {
        e.addComponent(new SupplySourceComponent({ stock: supply.stock ?? supply.capacity, capacity: supply.capacity, radius: 3, fillSeconds: 10 }));
    }
    return world.refreshEntity(e);
}

describe("FuelSupplyController (AI30)", () => {
    beforeEach(() => {
        Entity.nextId = 1;
    });

    test("escorts active attack wave ~7 tiles behind centroid and leaves truck alone when a needy customer is in range", () => {
        const world = new World();
        const match = createMatchState({ startingResources: { steel: 20, diesel: 20 } });
        const tileMap = new TileMap({ width: 120, height: 120, tileSize: TILE });
        const ctrl = new FuelSupplyController({ faction: "factionA" });

        makeBaseBuilding(world, "factionA", 10, 10);
        const truck = makeVehicle(world, "factionA", "supply-truck", 14, 10, { range: 500, supply: { capacity: 12, stock: 12 } });
        const tank1 = makeVehicle(world, "factionA", "main-tank", 50, 10, { range: 200, amount: 180 });
        const tank2 = makeVehicle(world, "factionA", "main-tank", 54, 10, { range: 200, amount: 180 });
        const rallyPoint = { x: 16.5 * TILE, y: 10.5 * TILE };

        const res = ctrl.update({
            world,
            match,
            tileMap,
            simTimeMs: 5000,
            rallyPoint,
            waveState: WAVE_STATES.ATTACKING,
            waveIds: new Set([tank1.id, tank2.id])
        });

        expect(res.commands).toHaveLength(1);
        expect(res.commands[0].type).toBe(COMMAND_TYPES.MOVE);
        expect(res.commands[0].payload.entityIds).toEqual([truck.id]);
        // Centroid is tx=52 -> ~7 tiles toward rallyPoint (tx=16) puts escort near tx=45.
        expect(res.commands[0].payload.x / TILE).toBeCloseTo(45.5, 0);

        // Once the truck arrives near a low-fuel tank (< 12 tiles), do not move it away so SupplySystem serves it.
        truck.getComponent(TransformComponent).x = 46.5 * TILE;
        truck.getComponent(MovementComponent).stop();
        tank1.getComponent(FuelComponent).amount = 80;
        const holdRes = ctrl.update({
            world,
            match,
            tileMap,
            simTimeMs: 10000,
            rallyPoint,
            waveState: WAVE_STATES.ATTACKING,
            waveIds: new Set([tank1.id, tank2.id])
        });
        expect(holdRes.commands.filter((c) => c.payload?.entityIds?.includes(truck.id))).toHaveLength(0);
    });

    test("an attacking wave fights on with a half full tank where the same vehicle would drive home (AI42)", () => {
        const world = new World();
        const match = createMatchState({ startingResources: { steel: 20, diesel: 20 } });
        const tileMap = new TileMap({ width: 200, height: 40, tileSize: TILE });
        makeBaseBuilding(world, "factionA", 10, 10);
        const tank = makeVehicle(world, "factionA", "main-tank", 130, 10, { range: 240, amount: 150 });
        const leaves = (waveState, amount = 150) => {
            tank.getComponent(FuelComponent).amount = amount;
            return new FuelSupplyController({ faction: "factionA" }).update({
                world, match, tileMap, simTimeMs: 5000, rallyPoint: { x: 16 * TILE, y: 10 * TILE }, waveState, waveIds: new Set([tank.id])
            }).unavailableUnitIds.has(tank.id);
        };
        expect(leaves(WAVE_STATES.GATHERING)).toBe(true);
        expect(leaves(WAVE_STATES.ATTACKING)).toBe(false);

        // With its truck near it turns to it later as well
        makeVehicle(world, "factionA", "supply-truck", 118, 10, { range: 500, supply: { capacity: 12, stock: 12 } });
        expect(leaves(WAVE_STATES.GATHERING, 80)).toBe(true);
        expect(leaves(WAVE_STATES.ATTACKING, 80)).toBe(false);
        expect(leaves(WAVE_STATES.ATTACKING, 34)).toBe(true);
    });

    test("BaseEconomist queues a supply truck for combat vehicles and replaces it when lost", () => {
        const world = new World();
        const match = createMatchState({ startingResources: { food: 20, concrete: 20, steel: 30, "dirty-energy": 20 } });
        const unitDefs = new Map([
            ["supply-truck", { id: "supply-truck", class: "vehicle", capabilities: ["supply"], costs: { food: 1, concrete: 1, steel: 3, "dirty-energy": 2 }, fuel: { range: 500, tank: 1 } }],
            ["main-tank", { id: "main-tank", class: "vehicle", weapon: "main-cannon", costs: { food: 2, concrete: 1, steel: 6, "dirty-energy": 2 }, fuel: { range: 200, tank: 2 } }]
        ]);
        const buildingDefs = new Map([
            ["hq", { id: "hq", capabilities: ["headquarters", "dropoff"] }],
            ["factory", { id: "factory", capabilities: ["build-vehicles"] }]
        ]);
        const yard = makeBaseBuilding(world, "factionA", 10, 10, "hq");
        const factory = makeBaseBuilding(world, "factionA", 15, 10, "factory");
        makeVehicle(world, "factionA", "main-tank", 18, 10);
        makeVehicle(world, "factionA", "main-tank", 20, 10);

        const baseSystem = {
            unitDefs,
            buildingDefs,
            rules: { techTiers: {} },
            yardOf: () => ({ queue: { items: [], length: 0 }, ready: [], unitQueues: {} }),
            needOf: () => ({}),
            producersOf: () => [factory],
            unitQueueOf: () => ({ items: [], length: 0 }),
            unitOptionsOf: () => [
                { id: "supply-truck", unlocked: true },
                { id: "main-tank", unlocked: true }
            ],
            optionsOf: () => []
        };
        const economist = new BaseEconomist({
            world,
            match,
            baseSystem,
            faction: "factionA",
            executor: { getNextStep: () => null, isComplete: () => true }
        });

        const order1 = economist.nextCommand(yard, 1000, { seen: null, hasSeam: false });
        expect(order1).toEqual({
            type: COMMAND_TYPES.BUILD,
            payload: { itemId: "supply-truck", category: "unit" }
        });

        // Once owned, it builds tanks instead; if the truck is destroyed, it queues a replacement.
        const truck = makeVehicle(world, "factionA", "supply-truck", 16, 12, { range: 500, supply: { capacity: 12, stock: 12 } });
        const order2 = economist.nextCommand(yard, 2000, { seen: null, hasSeam: false });
        expect(order2.payload.itemId).not.toBe("supply-truck");

        truck.active = false;
        const order3 = economist.nextCommand(yard, 3000, { seen: null, hasSeam: false });
        expect(order3).toEqual({
            type: COMMAND_TYPES.BUILD,
            payload: { itemId: "supply-truck", category: "unit" }
        });

        // Two trucks are enough for 14 vehicles, and not for 15
        for (let i = 0; i < 2; i++) makeVehicle(world, "factionA", "supply-truck", 16, 14 + i, { range: 500, supply: { capacity: 12, stock: 12 } });
        for (let i = 0; i < 12; i++) makeVehicle(world, "factionA", "main-tank", 20 + i, 14);
        expect(economist.nextCommand(yard, 4000, { seen: null, hasSeam: false }).payload.itemId).not.toBe("supply-truck");
        makeVehicle(world, "factionA", "main-tank", 32, 14);
        expect(economist.nextCommand(yard, 5000, { seen: null, hasSeam: false }).payload.itemId).toBe("supply-truck");
    });

    test("returns low-fuel combat vehicle to headquarters before running empty and marks it unavailable", () => {
        const world = new World();
        const match = createMatchState({ startingResources: { diesel: 20 } });
        const tileMap = new TileMap({ width: 140, height: 140, tileSize: TILE });
        const ctrl = new FuelSupplyController({ faction: "factionA" });

        makeBaseBuilding(world, "factionA", 10, 10);
        // 80 tiles from HQ edge, tank range 200, remaining 110 (55%): must return now while it can still reach HQ.
        const tank = makeVehicle(world, "factionA", "main-tank", 96, 10, { range: 200, amount: 110 });

        const res = ctrl.update({
            world,
            match,
            tileMap,
            simTimeMs: 4000,
            rallyPoint: { x: 16 * TILE, y: 10 * TILE }
        });

        expect(res.unavailableUnitIds.has(tank.id)).toBe(true);
        expect(res.commands).toEqual([
            { type: COMMAND_TYPES.REFUEL, payload: { entityIds: [tank.id] } }
        ]);

        // While executing REFUEL_COMMAND, it remains excluded from combat orders.
        tank.getComponent(CommandComponent).issueCommand(REFUEL_COMMAND);
        const res2 = ctrl.update({
            world,
            match,
            tileMap,
            simTimeMs: 6000,
            rallyPoint: { x: 16 * TILE, y: 10 * TILE }
        });
        expect(res2.unavailableUnitIds.has(tank.id)).toBe(true);
        expect(res2.commands).toHaveLength(0);
    });

    test("rescues stranded vehicles only when no armed enemy is nearby (by truck or air drop)", () => {
        const world = new World();
        const match = createMatchState({ startingResources: { steel: 20, diesel: 20 } });
        const tileMap = new TileMap({ width: 160, height: 160, tileSize: TILE });
        const ctrl = new FuelSupplyController({ faction: "factionA" });

        makeBaseBuilding(world, "factionA", 10, 10);
        const stranded = makeVehicle(world, "factionA", "main-tank", 90, 10, { range: 200, amount: 0 });
        const truck = makeVehicle(world, "factionA", "supply-truck", 65, 10, { range: 500, supply: { capacity: 12, stock: 12 } });
        const supplySystem = {
            airDropStatus: () => ({ base: true, waitMs: 0, cost: { steel: 5 } })
        };

        // Enemy tank camping 5 tiles away -> hold rescue.
        const blocked = ctrl.update({
            world,
            match,
            supplySystem,
            tileMap,
            simTimeMs: 5000,
            enemyUnits: [{ id: 999, x: 95.5 * TILE, y: 10.5 * TILE, damage: 25, range: 6 * TILE, canAttack: true }]
        });
        expect(blocked.unavailableUnitIds.has(stranded.id)).toBe(true);
        expect(blocked.commands).toHaveLength(0);

        // Enemy gone, nearby truck (25 tiles away) -> send supply truck.
        const byTruck = ctrl.update({
            world,
            match,
            supplySystem,
            tileMap,
            simTimeMs: 8000,
            enemyUnits: []
        });
        expect(byTruck.commands).toHaveLength(1);
        expect(byTruck.commands[0].type).toBe(COMMAND_TYPES.MOVE);
        expect(byTruck.commands[0].payload.entityIds).toEqual([truck.id]);

        // Truck far away (80 tiles) and air drop ready -> call air drop instead.
        truck.getComponent(TransformComponent).x = 10.5 * TILE;
        const ctrl2 = new FuelSupplyController({ faction: "factionA" });
        const byAir = ctrl2.update({
            world,
            match,
            supplySystem,
            tileMap,
            simTimeMs: 12000,
            enemyUnits: []
        });
        expect(byAir.commands).toHaveLength(1);
        expect(byAir.commands[0].type).toBe(COMMAND_TYPES.AIR_DROP);
        expect(byAir.commands[0].payload.x).toBeCloseTo(90.5 * TILE, 1);
    });

    test("assigns the closest available supply truck to the nearest stranded vehicle regardless of entity id order", () => {
        const world = new World();
        const match = createMatchState({ startingResources: { steel: 20, diesel: 20 } });
        const tileMap = new TileMap({ width: 280, height: 80, tileSize: TILE });
        const ctrl = new FuelSupplyController({ faction: "factionA" });

        makeBaseBuilding(world, "factionA", 10, 40);
        // Lower-id scout is stranded 24 tiles from the field truck; higher-id scout is only 6 tiles away.
        const farLowerId = makeVehicle(world, "factionA", "scout", 220, 40, { range: 320, amount: 0 });
        const nearHigherId = makeVehicle(world, "factionA", "scout", 250, 40, { range: 320, amount: 0 });
        expect(farLowerId.id).toBeLessThan(nearHigherId.id);

        const fieldTruck = makeVehicle(world, "factionA", "supply-truck", 244, 40, { range: 500, supply: { capacity: 12, stock: 2 } });
        const baseTruck = makeVehicle(world, "factionA", "supply-truck", 80, 40, { range: 500, supply: { capacity: 12, stock: 12 } });

        const res = ctrl.update({
            world,
            match,
            tileMap,
            simTimeMs: 5000,
            enemyUnits: []
        });

        const moveByTruck = new Map(
            res.commands
                .filter((c) => c.type === COMMAND_TYPES.MOVE)
                .map((c) => [c.payload.entityIds[0], Math.round(c.payload.x / TILE)])
        );
        expect(moveByTruck.get(fieldTruck.id)).toBe(251);
        expect(moveByTruck.get(baseTruck.id)).toBe(221);
    });
});

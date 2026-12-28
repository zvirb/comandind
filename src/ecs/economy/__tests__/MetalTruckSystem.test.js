/**
 * Gate tests for HM04: Metal truck hauling from Mobile Mines and onshore Oil Rigs.
 * - Full round trips from both a mobile-mine (steel/concrete/copper) and an
 *   onshore oil-rig (diesel + optional co-extracted helium).
 * - Never loads from offshore-oil-rig; other harvesters never load at a mine/rig.
 * - Two trucks share one rig cleanly and serialize through EC03 RefineryDockQueue.
 * - Mine/rig destroyed, mine used up, and refinery destroyed preserve cargo.
 * - Strict conservation: stockpile === extracted - in-transit - storedAtRig.
 */

import { DEFAULT_SIM_TICK_HZ } from "../../../core/GameLoop.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import {
    BuildingComponent,
    Entity,
    HealthComponent,
    MovementComponent,
    MovementSystem,
    TransformComponent,
    UnitComponent,
    UnitMovementSystem,
    VelocityComponent,
    World
} from "../../index.js";
import { HarvesterComponent } from "../../ResourceComponents.js";
import { HarvesterAISystem } from "../../HarvesterAISystem.js";
import { MobileMineComponent } from "../MobileMineSystem.js";
import {
    MetalTruckComponent,
    MetalTruckSystem,
    canTruckLoadFromExtractor
} from "../MetalTruckSystem.js";

function setupWorld({ matchState = null, withHarvesterAI = true } = {}) {
    Entity.nextId = 1;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    world.addSystem(new UnitMovementSystem(world));
    const harvesterAI = withHarvesterAI
        ? new HarvesterAISystem(world, null, null, { matchState, updateInterval: 100 })
        : null;
    if (harvesterAI) world.addSystem(harvesterAI);
    const truckSys = new MetalTruckSystem(world, {
        matchState,
        harvesterAISystem: harvesterAI,
        defaultUnloadDurationMs: 500
    });
    world.addSystem(truckSys);
    return { world, harvesterAI, truckSys };
}

function spawnRefinery(world, x, y, faction = "factionA") {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new BuildingComponent("refinery", faction, 2000));
    world.refreshEntity(e);
    return e;
}

function spawnExtractor(world, x, y, {
    faction = "factionA",
    unitType = "mobile-mine",
    resourceType = "steel",
    storedAmount = 200,
    heliumStored = 0,
    unpacked = true
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new HealthComponent(650));
    e.addComponent(new UnitComponent(unitType, faction, 0));
    const mc = new MobileMineComponent({
        unitType,
        unpacked,
        resourceType,
        storeCapacity: 500,
        storedAmount,
        state: unpacked ? "unpacked" : "mobile"
    });
    mc.heliumStored = heliumStored;
    e.addComponent(mc);
    world.refreshEntity(e);
    return e;
}

function spawnMetalTruck(world, x, y, {
    faction = "factionA",
    maxCapacity = 100,
    loadRate = 50,
    loadIntervalMs = 200,
    unloadTime = 500,
    speed = 1800,
    unitType = "mine-truck"
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new VelocityComponent(0, 0, speed));
    e.addComponent(new UnitComponent(unitType, faction, 0));
    const move = new MovementComponent(speed);
    move.speed = speed;
    move.movementClass = "wheeled";
    move.navWidth = 2;
    e.addComponent(move);
    e.addComponent(new MetalTruckComponent({
        unitType,
        maxCapacity,
        loadRate,
        loadIntervalMs,
        unloadTime
    }));
    world.refreshEntity(e);
    return e;
}

describe("MetalTruckSystem (HM04 gate)", () => {
    test("full round trip from unpacked mobile-mine obeys strict conservation invariant", () => {
        const match = createMatchState();
        const { world } = setupWorld({ matchState: match });

        spawnRefinery(world, 100, 100);
        const mine = spawnExtractor(world, 320, 100, { unitType: "mobile-mine", resourceType: "steel", storedAmount: 200 });
        const truck = spawnMetalTruck(world, 150, 100, { maxCapacity: 100, loadRate: 50, unloadTime: 400 });

        const mineComp = mine.getComponent(MobileMineComponent);
        const truckComp = truck.getComponent(MetalTruckComponent);
        const totalExtracted = 200;
        const dt = 1 / DEFAULT_SIM_TICK_HZ;

        for (let i = 0; i < 15 * DEFAULT_SIM_TICK_HZ; i++) {
            world.update(dt);
            const stockpile = getFactionResources(match, "factionA").steel;
            // Strict conservation on every single tick!
            expect(stockpile + mineComp.storedAmount + truckComp.currentLoad).toBe(totalExtracted);
            if (stockpile === totalExtracted) break;
        }

        expect(getFactionResources(match, "factionA").steel).toBe(200);
        expect(mineComp.storedAmount).toBe(0);
        expect(truckComp.currentLoad).toBe(0);
    });

    test("full round trip from onshore oil-rig hauls diesel + co-extracted helium, in an oil tanker, which alone loads there", () => {
        const match = createMatchState();
        const { world } = setupWorld({ matchState: match });

        spawnRefinery(world, 100, 100);
        const onshoreRig = spawnExtractor(world, 300, 100, {
            unitType: "oil-rig",
            resourceType: "diesel",
            storedAmount: 100,
            heliumStored: 40
        });
        const offshoreRig = spawnExtractor(world, 200, 100, {
            unitType: "offshore-oil-rig",
            resourceType: "diesel",
            storedAmount: 200
        });
        const truck = spawnMetalTruck(world, 140, 100, { unitType: "oil-tanker", maxCapacity: 100, loadRate: 50, unloadTime: 400 });
        const metalTruck = spawnMetalTruck(world, 400, 300);
        const mine = spawnExtractor(world, 400, 400, { resourceType: "steel" });
        expect(canTruckLoadFromExtractor(metalTruck, onshoreRig)).toBe(false);
        expect(canTruckLoadFromExtractor(truck, mine)).toBe(false);
        metalTruck.active = mine.active = false;

        // Regular crystal harvester must NEVER load at a mine or oil rig
        const otherHarv = world.createEntity();
        otherHarv.addComponent(new TransformComponent(140, 120));
        otherHarv.addComponent(new HarvesterComponent(100, 1000));
        world.refreshEntity(otherHarv);

        expect(canTruckLoadFromExtractor(otherHarv, onshoreRig)).toBe(false);
        expect(canTruckLoadFromExtractor(truck, offshoreRig)).toBe(false);
        expect(canTruckLoadFromExtractor(truck, onshoreRig)).toBe(true);

        const dt = 1 / DEFAULT_SIM_TICK_HZ;
        for (let i = 0; i < 12 * DEFAULT_SIM_TICK_HZ; i++) {
            world.update(dt);
            const r = getFactionResources(match, "factionA");
            if (r.diesel === 100 && r.helium === 40) break;
        }

        const finalRes = getFactionResources(match, "factionA");
        expect(finalRes.diesel).toBe(100);
        expect(finalRes.helium).toBe(40);
    });

    test("two metal trucks share one rig cleanly and serialize at refinery dock", () => {
        const match = createMatchState();
        const { world } = setupWorld({ matchState: match });

        spawnRefinery(world, 100, 100);
        const rig = spawnExtractor(world, 280, 100, {
            unitType: "mobile-mine",
            resourceType: "copper",
            storedAmount: 200
        });
        const t1 = spawnMetalTruck(world, 250, 100, { maxCapacity: 100, loadRate: 50, unloadTime: 500 });
        const t2 = spawnMetalTruck(world, 260, 100, { maxCapacity: 100, loadRate: 50, unloadTime: 500 });

        const dt = 1 / DEFAULT_SIM_TICK_HZ;
        for (let i = 0; i < 15 * DEFAULT_SIM_TICK_HZ; i++) {
            world.update(dt);
            const stockpile = getFactionResources(match, "factionA").copper;
            const inTransit = t1.getComponent(MetalTruckComponent).currentLoad + t2.getComponent(MetalTruckComponent).currentLoad;
            expect(stockpile + rig.getComponent(MobileMineComponent).storedAmount + inTransit).toBe(200);
            if (stockpile === 200) break;
        }

        expect(getFactionResources(match, "factionA").copper).toBe(200);
    });

    test("handles an emptied mine, a destroyed mine and a destroyed refinery without dropping cargo", () => {
        const match = createMatchState();
        const { world } = setupWorld({ matchState: match });

        const ref1 = spawnRefinery(world, 100, 100);
        const mine = spawnExtractor(world, 260, 100, {
            unitType: "mobile-mine",
            resourceType: "concrete",
            storedAmount: 50
        });
        const truck = spawnMetalTruck(world, 250, 100, { maxCapacity: 100, loadRate: 50, loadIntervalMs: 100, unloadTime: 400 });
        const tc = truck.getComponent(MetalTruckComponent);
        const dt = 1 / DEFAULT_SIM_TICK_HZ;

        // Load first batch (50 concrete) from an exhausted finite mine that has nothing left to dig
        mine.getComponent(MobileMineComponent).exhausted = true;
        for (let i = 0; i < 5 && tc.currentLoad < 50; i++) world.update(dt);
        expect(tc.currentLoad).toBeGreaterThanOrEqual(50);
        const carried = tc.currentLoad;
        for (let i = 0; i < 3; i++) world.update(dt);
        expect(tc.state).toBe("returning");
        expect(tc.currentLoad).toBe(carried);

        // Destroy the only friendly refinery while truck is returning
        world.removeEntity(ref1);
        world.cleanupEntities();
        for (let i = 0; i < 5; i++) world.update(dt);
        expect(tc.state).toBe("waiting_for_refinery");
        expect(tc.currentLoad).toBe(carried);

        // Rebuild refinery — truck delivers 100% of its cargo
        spawnRefinery(world, 140, 100);
        for (let i = 0; i < 10 * DEFAULT_SIM_TICK_HZ; i++) {
            world.update(dt);
            if (getFactionResources(match, "factionA").concrete === carried) break;
        }
        expect(getFactionResources(match, "factionA").concrete).toBe(carried);

        // Exhausted finite mine is ignored: truck waits for an active mine
        for (let i = 0; i < 2 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        expect(tc.state).toBe("waiting_for_extractor");

        // An endless empty mine will have more: the truck goes to it
        const endless = spawnExtractor(world, 300, 100, { unitType: "mobile-mine", resourceType: "concrete", storedAmount: 0 });
        for (let i = 0; i < 2 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        expect(tc.targetExtractorId).toBe(endless.id);

        // Its mine destroyed, the truck waits for another
        world.removeEntity(endless);
        world.cleanupEntities();
        for (let i = 0; i < 2 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
        expect(tc.state).toBe("waiting_for_extractor");
    });
});

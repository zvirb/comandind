/**
 * Gate tests for EC02: Harvester behaviour loop.
 * - Full 3-minute (180s, 2,700 fixed ticks @ 15 Hz) autonomous crystal
 *   harvester loop delivers income inside the expected range.
 * - Each kind of harvester takes only its own resource and unloads only at
 *   matching drop-off buildings (reusable by HM03 grain truck and HM04 metal truck).
 * - Handles lost/depleted fields and destroyed refineries without stalling or
 *   dropping cargo.
 * - Never unloads at an enemy faction's refinery.
 */

import { DEFAULT_SIM_TICK_HZ } from "../../../core/GameLoop.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import {
    BuildingComponent,
    Entity,
    MovementComponent,
    MovementSystem,
    TransformComponent,
    UnitComponent,
    UnitMovementSystem,
    VelocityComponent,
    World
} from "../../index.js";
import { HarvesterComponent, ResourceNodeComponent } from "../../ResourceComponents.js";
import { HarvesterAISystem } from "../../HarvesterAISystem.js";

function setupWorld({ matchState = null } = {}) {
    Entity.nextId = 1;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    world.addSystem(new UnitMovementSystem(world));
    const harvesterAI = new HarvesterAISystem(world, null, null, { matchState, updateInterval: 100 });
    world.addSystem(harvesterAI);
    return { world, harvesterAI };
}

function spawnRefinery(world, x, y, { faction = "factionA", buildingType = "refinery" } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new BuildingComponent(buildingType, faction, 2000));
    world.refreshEntity(e);
    return e;
}

function spawnResourceNode(world, x, y, { resourceType = "crystal", amount = 5000, harvestRate = 100 } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    const node = new ResourceNodeComponent(resourceType, amount, harvestRate, { regrows: resourceType === "crystal" });
    node.setMineEstablished(true);
    e.addComponent(node);
    world.refreshEntity(e);
    return e;
}

function spawnHarvester(world, x, y, {
    faction = "factionA",
    capacity = 400,
    harvestSpeed = 1000,
    speed = 1800,
    unloadTime = 1000,
    resourceTypes = ["crystal"],
    dropoffTypes = ["refinery", "construction_yard"]
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new VelocityComponent(0, 0, speed));
    e.addComponent(new UnitComponent("harvester", faction, 1000));
    const move = new MovementComponent(speed);
    move.speed = speed;
    e.addComponent(move);
    e.addComponent(new HarvesterComponent(capacity, harvestSpeed, {
        unloadTime,
        resourceTypes,
        dropoffTypes
    }));
    world.refreshEntity(e);
    return e;
}

describe("HarvesterAISystem behaviour loop (EC02 gate)", () => {
    test("3-minute autonomous crystal sim delivers expected income range", () => {
        const match = createMatchState({ startingCredits: 0 });
        const { world, harvesterAI } = setupWorld({ matchState: match });
        spawnRefinery(world, 100, 100, { faction: "factionA", buildingType: "refinery" });
        spawnResourceNode(world, 340, 100, { resourceType: "crystal", amount: 20000, harvestRate: 100 });
        spawnHarvester(world, 140, 100, {
            faction: "factionA",
            capacity: 400,
            harvestSpeed: 1000,
            speed: 1800,
            unloadTime: 1000
        });

        const dt = 1 / DEFAULT_SIM_TICK_HZ;
        const totalTicks = 180 * DEFAULT_SIM_TICK_HZ; // 3 minutes = 2,700 ticks
        for (let i = 0; i < totalTicks; i++) {
            world.update(dt);
        }

        const delivered = getFactionResources(match, "factionA").crystal;
        // One trip: ~2s travel out + ~4s harvest + ~2s return + ~1s unload ≈ 9–11s/load (~400 crystal/load)
        // Over 180s -> roughly 15..22 loads = 6,000..8,800 crystal delivered.
        expect(delivered).toBeGreaterThanOrEqual(4800);
        expect(delivered).toBeLessThanOrEqual(10000);
        expect(match.credits.factionA).toBe(delivered);
        expect(harvesterAI.getEconomicStats().deliveredByType.crystal).toBe(delivered);
    });

    test("a full harvester brings the stock a load that fits the prices, and food stays as it is", () => {
        const unload = (resourceType, load) => {
            const match = createMatchState();
            const { world, harvesterAI } = setupWorld({ matchState: match });
            harvesterAI.crystalFieldUnits = 50;
            spawnRefinery(world, 100, 100);
            const harvester = spawnHarvester(world, 140, 100, { capacity: 700, resourceTypes: [resourceType] }).getComponent(HarvesterComponent);
            Object.assign(harvester, { currentLoad: load, carriedResourceType: resourceType, state: "returning" });
            const before = getFactionResources(match, "factionA")[resourceType];
            for (let i = 0; i < 20 * DEFAULT_SIM_TICK_HZ; i++) world.update(1 / DEFAULT_SIM_TICK_HZ);
            return getFactionResources(match, "factionA")[resourceType] - before;
        };
        expect(unload("crystal", 700)).toBe(14);
        expect(unload("crystal", 10)).toBe(1);
        expect(unload("food", 16)).toBe(16);
    });

    test("each harvester gathers only its own resource and unloads only at matching drop-offs (HM03/HM04 reuse)", () => {
        const match = createMatchState();
        const { world } = setupWorld({ matchState: match });

        spawnRefinery(world, 100, 100, { faction: "factionA", buildingType: "refinery" });
        spawnRefinery(world, 100, 260, { faction: "factionA", buildingType: "foundry" });
        spawnRefinery(world, 100, 420, { faction: "factionA", buildingType: "silo" });

        // Wrong resource sits closer to each specialist harvester!
        spawnResourceNode(world, 200, 100, { resourceType: "steel", amount: 5000, harvestRate: 100 });
        spawnResourceNode(world, 200, 260, { resourceType: "food", amount: 5000, harvestRate: 100 });
        spawnResourceNode(world, 200, 420, { resourceType: "crystal", amount: 5000, harvestRate: 100 });

        spawnHarvester(world, 120, 100, {
            faction: "factionA",
            capacity: 200,
            harvestSpeed: 500,
            unloadTime: 500,
            resourceTypes: ["crystal"],
            dropoffTypes: ["refinery"]
        });
        spawnHarvester(world, 120, 260, {
            faction: "factionA",
            capacity: 200,
            harvestSpeed: 500,
            unloadTime: 500,
            resourceTypes: ["steel"],
            dropoffTypes: ["foundry"]
        });
        spawnHarvester(world, 120, 420, {
            faction: "factionA",
            capacity: 200,
            harvestSpeed: 500,
            unloadTime: 500,
            resourceTypes: ["food"],
            dropoffTypes: ["silo"]
        });

        const dt = 1 / DEFAULT_SIM_TICK_HZ;
        for (let i = 0; i < 60 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);

        const pool = getFactionResources(match, "factionA");
        expect(pool.crystal).toBeGreaterThan(0);
        expect(pool.steel).toBeGreaterThan(0);
        expect(pool.food).toBeGreaterThan(0);
    });

    test("handles lost crystal field and lost/replaced refinery without dropping cargo", () => {
        const match = createMatchState();
        const { world } = setupWorld({ matchState: match });

        const ref1 = spawnRefinery(world, 100, 100, { faction: "factionA", buildingType: "refinery" });
        // Enemy refinery sits right next to the harvester — must be ignored!
        spawnRefinery(world, 120, 120, { faction: "factionB", buildingType: "refinery" });

        const field1 = spawnResourceNode(world, 220, 100, { resourceType: "crystal", amount: 500, harvestRate: 100 });
        spawnResourceNode(world, 280, 100, { resourceType: "crystal", amount: 5000, harvestRate: 100 });

        const harv = spawnHarvester(world, 140, 100, {
            faction: "factionA",
            capacity: 200,
            harvestSpeed: 500,
            unloadTime: 500
        });
        const hc = harv.getComponent(HarvesterComponent);
        const dt = 1 / DEFAULT_SIM_TICK_HZ;

        // Let harvester start moving toward field1, then remove field1
        for (let i = 0; i < 10; i++) world.update(dt);
        world.removeEntity(field1);
        world.cleanupEntities();

        // Advance until harvester loads cargo and starts returning to ref1
        for (let i = 0; i < 120 && hc.state !== "returning"; i++) world.update(dt);
        expect(hc.currentLoad).toBe(200);

        // Destroy the only friendly refinery — harvester must hold cargo in waiting_for_refinery
        world.removeEntity(ref1);
        world.cleanupEntities();
        for (let i = 0; i < 30; i++) world.update(dt);
        expect(hc.state).toBe("waiting_for_refinery");
        expect(hc.currentLoad).toBe(200);
        expect(getFactionResources(match, "factionB").crystal).toBe(0);

        // Rebuild a friendly refinery — harvester resumes and delivers full load!
        spawnRefinery(world, 160, 100, { faction: "factionA", buildingType: "refinery" });
        for (let i = 0; i < 150 && getFactionResources(match, "factionA").crystal < 200; i++) {
            world.update(dt);
        }
        expect(getFactionResources(match, "factionA").crystal).toBe(200);
        expect(getFactionResources(match, "factionB").crystal).toBe(0);
    });
});

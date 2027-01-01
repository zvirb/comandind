/**
 * Gate tests for EC03: Refinery docking and unload queue.
 * - Dock bay and waiting queue fit a vehicle 3 tiles long across all 4 approach directions.
 * - Crystal harvesters, food harvesters, and metal trucks queue in strict FIFO order
 *   at a shared refinery and each unloads only its own resource.
 * - Unload animation progresses deterministically through docking -> tipping -> clearing -> completed.
 * - Removing/destroying a docked or queued vehicle or the refinery never stalls or drops cargo.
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
import {
    DEFAULT_UNLOAD_ANIMATION_MS,
    MAX_DOCK_VEHICLE_LENGTH_TILES,
    UNLOAD_PHASES,
    computeDockGeometry,
    computeUnloadPhase,
    RefineryDockQueue
} from "../RefineryDockQueue.js";

function setupWorld({ matchState = null, tileSize = 48 } = {}) {
    Entity.nextId = 1;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    world.addSystem(new UnitMovementSystem(world));
    const harvesterAI = new HarvesterAISystem(world, null, null, {
        matchState,
        updateInterval: 100,
        tileSize
    });
    world.addSystem(harvesterAI);
    return { world, harvesterAI };
}

function spawnRefinery(world, x, y, { faction = "factionA", buildingType = "refinery", approachDir = "south" } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    const building = new BuildingComponent(buildingType, faction, 2000);
    building.dockApproachDir = approachDir;
    e.addComponent(building);
    world.refreshEntity(e);
    return e;
}

function spawnLoadedVehicle(world, x, y, {
    faction = "factionA",
    resourceType = "crystal",
    amount = 200,
    capacity = 200,
    unloadTime = DEFAULT_UNLOAD_ANIMATION_MS,
    dropoffTypes = ["refinery"],
    speed = 1800
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new VelocityComponent(0, 0, speed));
    e.addComponent(new UnitComponent(`${resourceType}_harvester`, faction, 1000));
    const move = new MovementComponent(speed);
    move.speed = speed;
    e.addComponent(move);
    const hc = new HarvesterComponent(capacity, 1000, {
        unloadTime,
        resourceTypes: [resourceType],
        dropoffTypes
    });
    hc.currentLoad = amount;
    hc.carriedResourceType = resourceType;
    hc.state = "returning";
    e.addComponent(hc);
    world.refreshEntity(e);
    return e;
}

describe("RefineryDockQueue unit tests (EC03)", () => {
    test("dock geometry fits 3-tile-long vehicles across all 4 approach directions", () => {
        const tileSize = 48;
        const directions = ["north", "south", "east", "west"];

        for (const approachDir of directions) {
            const geom = computeDockGeometry({ x: 500, y: 500, tileSize, approachDir });
            expect(geom.bayLengthTiles).toBeGreaterThanOrEqual(MAX_DOCK_VEHICLE_LENGTH_TILES);
            expect(geom.bayLengthPx).toBeGreaterThanOrEqual(3 * tileSize);
            expect(geom.dockRect.lengthPx).toBeGreaterThanOrEqual(3 * tileSize);
            expect(geom.queueSlotSpacingTiles).toBeGreaterThanOrEqual(MAX_DOCK_VEHICLE_LENGTH_TILES);
            expect(geom.slotSpacingPx).toBeGreaterThanOrEqual(3 * tileSize);

            const slot0 = geom.getQueueSlotPoint(0);
            const slot1 = geom.getQueueSlotPoint(1);
            const dockToSlot0 = Math.hypot(slot0.x - geom.dockPoint.x, slot0.y - geom.dockPoint.y);
            const slot0ToSlot1 = Math.hypot(slot1.x - slot0.x, slot1.y - slot0.y);
            expect(dockToSlot0).toBeGreaterThanOrEqual(3 * tileSize);
            expect(slot0ToSlot1).toBeGreaterThanOrEqual(3 * tileSize);
        }
    });

    test("strict FIFO queueing, staged unload animation phases, and clean mid-queue release", () => {
        const queue = new RefineryDockQueue(1, { x: 100, y: 100, tileSize: 48, unloadDurationMs: 2500 });

        expect(computeUnloadPhase(0)).toBe(UNLOAD_PHASES.DOCKING);
        expect(computeUnloadPhase(0.19)).toBe(UNLOAD_PHASES.DOCKING);
        expect(computeUnloadPhase(0.2)).toBe(UNLOAD_PHASES.TIPPING);
        expect(computeUnloadPhase(0.84)).toBe(UNLOAD_PHASES.TIPPING);
        expect(computeUnloadPhase(0.85)).toBe(UNLOAD_PHASES.CLEARING);
        expect(computeUnloadPhase(1)).toBe(UNLOAD_PHASES.CLEARING);

        const r1 = queue.requestDock(10, "crystal", 1000);
        const r2 = queue.requestDock(20, "food", 1000);
        const r3 = queue.requestDock(30, "steel", 1000);
        expect(r1.status).toBe("docked");
        expect(r2).toMatchObject({ status: "queued", slot: 0 });
        expect(r3).toMatchObject({ status: "queued", slot: 1 });
        expect(queue.getQueuePosition(10)).toBe(-1);
        expect(queue.getQueuePosition(20)).toBe(0);
        expect(queue.getQueuePosition(30)).toBe(1);

        // Unsupported resource rejected without polluting queue
        const bad = queue.requestDock(99, "plutonium", 1000);
        expect(bad).toMatchObject({ status: "rejected", reason: "unsupported_resource" });

        // Animation progresses deterministically through docking -> tipping -> clearing -> completed
        expect(queue.updateUnload(1250)).toMatchObject({ phase: UNLOAD_PHASES.DOCKING, completed: false });
        expect(queue.updateUnload(2000)).toMatchObject({ phase: UNLOAD_PHASES.TIPPING, completed: false });
        expect(queue.updateUnload(3200)).toMatchObject({ phase: UNLOAD_PHASES.CLEARING, completed: false });
        expect(queue.updateUnload(3500)).toMatchObject({ phase: UNLOAD_PHASES.CLEARING, completed: true, progress: 1 });

        // Releasing active vehicle promotes food harvester immediately
        const rel1 = queue.release(10, 3500);
        expect(rel1.wasActive).toBe(true);
        expect(rel1.promoted.entityId).toBe(20);
        expect(rel1.promoted.resourceType).toBe("food");
        expect(queue.getQueuePosition(30)).toBe(0);

        // Releasing queued vehicle while waiting does not stall active vehicle
        const relQueued = queue.release(30, 3600);
        expect(relQueued).toMatchObject({ released: true, wasActive: false, promoted: null });
        expect(queue.getSnapshot().queueLength).toBe(0);
        expect(queue.active.entityId).toBe(20);
    });
});

describe("HarvesterAISystem shared refinery dock queue (EC03 gate)", () => {
    test("crystal, food, and steel vehicles queue serially at one refinery and deliver their own resources", () => {
        const match = createMatchState({ startingCredits: 0 });
        const { world, harvesterAI } = setupWorld({ matchState: match, tileSize: 48 });

        const ref = spawnRefinery(world, 200, 200, { faction: "factionA", buildingType: "refinery" });
        // Prevent seeking from picking up stray fields after unloading
        const crystalVeh = spawnLoadedVehicle(world, 200, 200, {
            resourceType: "crystal",
            amount: 300,
            capacity: 300,
            unloadTime: 1500
        });
        const foodVeh = spawnLoadedVehicle(world, 200, 200, {
            resourceType: "food",
            amount: 250,
            capacity: 250,
            unloadTime: 1500
        });
        const steelVeh = spawnLoadedVehicle(world, 200, 200, {
            resourceType: "steel",
            amount: 400,
            capacity: 400,
            unloadTime: 1500
        });

        const dt = 1 / DEFAULT_SIM_TICK_HZ;
        const queue = harvesterAI.getDockQueue(ref.id);
        expect(queue).not.toBeNull();

        // Advance past first updateInterval so all 3 request docking simultaneously
        for (let i = 0; i < 4; i++) world.update(dt);

        const cH = crystalVeh.getComponent(HarvesterComponent);
        const fH = foodVeh.getComponent(HarvesterComponent);
        const sH = steelVeh.getComponent(HarvesterComponent);

        expect(cH.state).toBe("unloading");
        expect(fH.state).toBe("queued_for_dock");
        expect(fH.dockQueueSlot).toBe(0);
        expect(sH.state).toBe("queued_for_dock");
        expect(sH.dockQueueSlot).toBe(1);

        // Verify slot target spacing >= 3 tiles
        const fSlot = queue.geometry.getQueueSlotPoint(0);
        const sSlot = queue.geometry.getQueueSlotPoint(1);
        expect(Math.hypot(sSlot.x - fSlot.x, sSlot.y - fSlot.y)).toBeGreaterThanOrEqual(3 * 48);

        // Observe unload animation phases on active crystal harvester
        const seenPhases = new Set();
        const unloadOrder = [];
        let lastDelivered = { crystal: 0, food: 0, steel: 0 };

        for (let i = 0; i < 15 * DEFAULT_SIM_TICK_HZ; i++) {
            world.update(dt);
            if (cH.state === "unloading" && cH.unloadPhase) seenPhases.add(cH.unloadPhase);

            const res = getFactionResources(match, "factionA");
            for (const key of ["crystal", "food", "steel"]) {
                if (res[key] > lastDelivered[key]) {
                    if (unloadOrder[unloadOrder.length - 1] !== key) unloadOrder.push(key);
                    lastDelivered[key] = res[key];
                }
            }
            if (res.crystal === 300 && res.food === 250 && res.steel === 400 && queue.active === null) break;
        }

        expect(seenPhases.has(UNLOAD_PHASES.DOCKING)).toBe(true);
        expect(seenPhases.has(UNLOAD_PHASES.TIPPING)).toBe(true);
        expect(seenPhases.has(UNLOAD_PHASES.CLEARING)).toBe(true);
        expect(unloadOrder).toEqual(["crystal", "food", "steel"]);

        const finalRes = getFactionResources(match, "factionA");
        expect(finalRes.crystal).toBe(300);
        expect(finalRes.food).toBe(250);
        expect(finalRes.steel).toBe(400);
        expect(match.credits.factionA).toBe(300); // credits only for crystal
        expect(queue.active).toBeNull();
        expect(queue.waiting.length).toBe(0);
    });

    test("refinery destruction mid-queue preserves cargo and reroutes all vehicles to backup refinery", () => {
        const match = createMatchState({ startingCredits: 0 });
        const { world, harvesterAI } = setupWorld({ matchState: match, tileSize: 48 });

        const ref1 = spawnRefinery(world, 200, 200, { faction: "factionA", buildingType: "refinery" });
        const ref2 = spawnRefinery(world, 500, 200, { faction: "factionA", buildingType: "refinery" });

        // Prevent harvesters from picking up nodes once unloaded
        const v1 = spawnLoadedVehicle(world, 200, 200, { resourceType: "crystal", amount: 150, capacity: 150, unloadTime: 2500 });
        const v2 = spawnLoadedVehicle(world, 200, 200, { resourceType: "food", amount: 180, capacity: 180, unloadTime: 1000 });
        // Both go to the same refinery: on their own one of them would choose the free one
        for (const vehicle of [v1, v2]) Object.assign(vehicle.getComponent(HarvesterComponent), { homeRefineryId: ref1.id, refineryChosen: true });
        // Extra crystal node far away ensures no interference
        const farNode = world.createEntity();
        farNode.addComponent(new TransformComponent(2000, 2000));
        farNode.addComponent(new ResourceNodeComponent("diesel", 100, 10));
        world.refreshEntity(farNode);

        const dt = 1 / DEFAULT_SIM_TICK_HZ;
        for (let i = 0; i < 4; i++) world.update(dt);

        expect(v1.getComponent(HarvesterComponent).state).toBe("unloading");
        expect(v2.getComponent(HarvesterComponent).state).toBe("queued_for_dock");

        // Destroy primary refinery mid-unload/queue
        world.removeEntity(ref1);
        world.cleanupEntities();

        expect(harvesterAI.getDockQueue(ref1.id)).toBeNull();
        expect(v1.getComponent(HarvesterComponent).currentLoad).toBe(150);
        expect(v2.getComponent(HarvesterComponent).currentLoad).toBe(180);
        expect(v1.getComponent(HarvesterComponent).state).toBe("returning");
        expect(v2.getComponent(HarvesterComponent).state).toBe("returning");

        // Advance until both unload at backup refinery ref2
        for (let i = 0; i < 15 * DEFAULT_SIM_TICK_HZ; i++) {
            world.update(dt);
            const r = getFactionResources(match, "factionA");
            if (r.crystal === 150 && r.food === 180 && harvesterAI.getDockQueue(ref2.id).active === null) break;
        }

        const finalRes = getFactionResources(match, "factionA");
        expect(finalRes.crystal).toBe(150);
        expect(finalRes.food).toBe(180);
        expect(harvesterAI.getDockQueue(ref2.id).active).toBeNull();
    });

    test("removing a docked vehicle promotes the next queued vehicle without stalling", () => {
        const match = createMatchState({ startingCredits: 0 });
        const { world } = setupWorld({ matchState: match, tileSize: 48 });

        spawnRefinery(world, 200, 200, { faction: "factionA", buildingType: "refinery" });
        const v1 = spawnLoadedVehicle(world, 200, 200, { resourceType: "crystal", amount: 100, capacity: 100, unloadTime: 2500 });
        const v2 = spawnLoadedVehicle(world, 200, 200, { resourceType: "steel", amount: 220, capacity: 220, unloadTime: 1000 });

        const dt = 1 / DEFAULT_SIM_TICK_HZ;
        for (let i = 0; i < 4; i++) world.update(dt);
        expect(v1.getComponent(HarvesterComponent).state).toBe("unloading");
        expect(v2.getComponent(HarvesterComponent).state).toBe("queued_for_dock");

        // Destroy docked harvester v1 — steel truck v2 must immediately advance and deliver
        world.removeEntity(v1);
        world.cleanupEntities();

        for (let i = 0; i < 10 * DEFAULT_SIM_TICK_HZ; i++) {
            world.update(dt);
            if (getFactionResources(match, "factionA").steel === 220) break;
        }
        expect(getFactionResources(match, "factionA").steel).toBe(220);
        expect(getFactionResources(match, "factionA").crystal).toBe(0);
    });
});

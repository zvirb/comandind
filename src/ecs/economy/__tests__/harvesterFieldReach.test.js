/** @jest-environment node */
/**
 * M56: when its field is bare, a harvester takes the field with a refinery of
 * its own nearer to it; with no crystal within its 2,000-pixel search it waits
 * and is flagged for the "No crystal in reach" alert, instead of crossing the map.
 */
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
import { HarvesterAISystem, harvestersWithoutCrystal, pickFieldByRoundTrip } from "../../HarvesterAISystem.js";
import { sideOf } from "../../combat/targeting.js";

function setupWorld() {
    Entity.nextId = 1;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    world.addSystem(new UnitMovementSystem(world));
    const harvesterAI = new HarvesterAISystem(world, null, null, { updateInterval: 100 });
    world.addSystem(harvesterAI);
    return { world, harvesterAI };
}

function spawnRefinery(world, x, y, faction = "factionA") {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new BuildingComponent("refinery", faction, 2000));
    world.refreshEntity(e);
    return e;
}

function spawnNode(world, x, y) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    const node = new ResourceNodeComponent("crystal", 5000, 100, { regrows: true });
    node.setMineEstablished(true);
    e.addComponent(node);
    world.refreshEntity(e);
    return e;
}

function spawnHarvester(world, x, y, faction = "factionA") {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new VelocityComponent(0, 0, 100));
    e.addComponent(new UnitComponent("harvester", faction, 1000));
    e.addComponent(new MovementComponent(100));
    e.addComponent(new HarvesterComponent(400, 1000, { resourceTypes: ["crystal"], dropoffTypes: ["refinery"] }));
    world.refreshEntity(e);
    return e;
}

describe("pickFieldByRoundTrip", () => {
    test("prefers the field with a refinery beside it over a slightly nearer one far from any", () => {
        const near = { nodeData: { x: 700, y: 0 }, dist: 700 };
        const byRefinery = { nodeData: { x: 0, y: 800 }, dist: 800 };
        expect(pickFieldByRoundTrip([near, byRefinery], [{ x: 0, y: 0 }, { x: 0, y: 900 }])).toBe(byRefinery.nodeData);
    });

    test("without refineries nothing is chosen", () => {
        expect(pickFieldByRoundTrip([{ nodeData: { x: 1, y: 1 }, dist: 1 }], [])).toBeNull();
    });
});

describe("a harvester whose field is bare", () => {
    test("goes to the field by its second base rather than the nearest", () => {
        const { world, harvesterAI } = setupWorld();
        spawnRefinery(world, 0, 0);
        spawnRefinery(world, 0, 1300);
        const nearest = spawnNode(world, 900, 0); // far from both refineries
        const bySecondBase = spawnNode(world, 0, 1000); // beside the second refinery
        const harvester = spawnHarvester(world, 0, 0);
        const found = harvesterAI.findNearestResourceNode(harvester);
        expect(found).toBe(bySecondBase);
        expect(found).not.toBe(nearest);
    });

    test("in its own field it still takes the nearest crystal", () => {
        const { world, harvesterAI } = setupWorld();
        spawnRefinery(world, 0, 0);
        spawnRefinery(world, 0, 1300);
        const close = spawnNode(world, 200, 0);
        spawnNode(world, 0, 1100);
        const harvester = spawnHarvester(world, 0, 0);
        expect(harvesterAI.findNearestResourceNode(harvester)).toBe(close);
    });

    test("with no crystal within 2,000 pixels it waits and is flagged, and the flag clears when crystal is found", () => {
        const { world, harvesterAI } = setupWorld();
        spawnRefinery(world, 0, 0);
        spawnNode(world, 2600, 0); // across the map, out of reach
        const harvester = spawnHarvester(world, 0, 0);
        const h = harvester.getComponent(HarvesterComponent);
        h.state = "seeking";
        harvesterAI.seekResourceBehavior(harvester);
        expect(h.noCrystalInReach).toBe(true);
        expect(h.targetResourceNode ?? null).toBeNull();

        const alert = harvestersWithoutCrystal([harvester], sideOf(harvester), sideOf);
        expect(alert.ids).toEqual([harvester.id]);
        expect(harvestersWithoutCrystal([harvester], "someone-else", sideOf)).toBeNull();

        spawnNode(world, 400, 0);
        h.lastSearchTime = -Infinity;
        h.state = "seeking";
        harvesterAI.seekResourceBehavior(harvester);
        expect(h.noCrystalInReach).toBe(false);
    });
});

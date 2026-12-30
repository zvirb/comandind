/**
 * Trucks, tankers and harvesters that are stuck for 30 seconds look for another way, or for another
 * mine, field or refinery (U45).
 * @jest-environment node
 */
import fs from "node:fs";
import { DEFAULT_SIM_TICK_HZ } from "../../../core/GameLoop.js";
import { createMatchState } from "../../../game/matchState.js";
import { GROW_SECONDS } from "../../../game/livestock.js";
import { MapShift } from "../../../map/MapShift.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { EntityFactory } from "../../EntityFactory.js";
import { HarvesterAISystem } from "../../HarvesterAISystem.js";
import {
    BuildingComponent, CommandComponent, Entity, HealthComponent, MovementComponent, MovementSystem,
    TransformComponent, UnitComponent, UnitMovementSystem, VelocityComponent, World
} from "../../index.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { HarvesterComponent, ResourceNodeComponent } from "../../ResourceComponents.js";
import { FoodHarvesterComponent, FoodHarvesterSystem } from "../FoodHarvesterSystem.js";
import { HerdSystem } from "../HerdSystem.js";
import { MetalTruckComponent, MetalTruckSystem } from "../MetalTruckSystem.js";
import { MobileMineComponent } from "../MobileMineSystem.js";
import { STUCK_MS, giveUp, isAvoided, watch } from "../stuckHaulers.js";

const T = 48;
let gameData;

beforeAll(async () => {
    const fetchFn = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
    gameData = await new GameDataLoader({ fetchFn }).loadGameData();
});

const open = (width, height) => Array.from({ length: height }, () => ".".repeat(width));
/** Open ground, with a wall of water between the columns x0 and x1 that only the rows 9 and 10 cross, and those from `low` on. */
const lane = (width, height, x0, x1, low = height) => open(width, height).map((row, y) => (
    y === 9 || y === 10 || y >= low ? row : [...row].map((c, x) => (x >= x0 && x <= x1 ? "#" : c)).join("")));

function setup(rows) {
    Entity.nextId = 1;
    const map = new TileMap({ width: rows[0].length, height: rows.length });
    rows.forEach((row, y) => [...row].forEach((c, x) => { if (c === "#") map.setTerrain(x, y, TERRAIN.WATER); }));
    const world = new World();
    const match = createMatchState();
    const factory = new EntityFactory(world, gameData, null, { headless: true });
    const pathfinding = new PathfindingSystem(world, map);
    const harvesterAISystem = new HarvesterAISystem(world, null, map, { matchState: match, pathfinding });
    const herds = new HerdSystem(world, { match, tileMap: map, entityFactory: factory, selfDeliver: false });
    const shared = { matchState: match, harvesterAISystem, pathfinding, herds, tileMap: map, tileSize: T };
    for (const system of [
        new MovementSystem(world), pathfinding, new UnitMovementSystem(world), harvesterAISystem,
        new FoodHarvesterSystem(world, shared), new MetalTruckSystem(world, shared), herds
    ]) world.addSystem(system);

    const put = (x, y, ...components) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(x * T, y * T));
        for (const component of components) entity.addComponent(component);
        return world.refreshEntity(entity) ?? entity;
    };
    const vehicle = (type, x, y, ...components) => {
        const movement = Object.assign(new MovementComponent(), {
            speed: 70, navWidth: 2, movementClass: "wheeled", turnRate: 120, accelTime: 0.8, brakeTime: 0.5
        });
        return put(x, y, new VelocityComponent(0, 0, 70), new HealthComponent(500), new UnitComponent(type, "factionA", 0),
            new CommandComponent(), movement, ...components);
    };
    return {
        world, match, pathfinding, vehicle,
        refinery: (x, y) => put(x, y, Object.assign(new BuildingComponent("refinery", "factionA", 1000),
            { footprintWidth: 4 * T, footprintHeight: 4 * T })),
        mine: (x, y, resourceType = "steel") => Object.assign(vehicle("mobile-mine", x, y, new MobileMineComponent({
            unpacked: true, state: "unpacked", resourceType, storeCapacity: 1e6, storedAmount: 1e5
        })), { deployed: true }),
        /** Stands in the way for good. */
        blocker: (x, y) => Object.assign(vehicle("builder", x, y), { deployed: true }),
        crystal: (x, y) => put(x, y, new ResourceNodeComponent("crystal", 5000)),
        herd: (x, y) => Array.from({ length: 6 }, (_, i) => factory.createAnimal("deer", (x + (i % 3) * 0.5) * T,
            (y + Math.floor(i / 3) * 0.5) * T, { herd: `herd-${x}`, home: { x: x * T, y: y * T }, age: GROW_SECONDS, seed: i + 1 })),
        truck: (x, y, options) => vehicle("mine-truck", x, y, new MetalTruckComponent(options)),
        harvester: (x, y) => vehicle("harvester", x, y, new HarvesterComponent()),
        foodHarvester: (x, y) => vehicle("food-harvester", x, y, new FoodHarvesterComponent()),
        /**
         * Let the match run. Returns for each of `haulers` how often it brought something home, and the
         * longest time in seconds that it stayed within three tiles.
         */
        run(seconds, haulers = []) {
            const log = haulers.map(() => ({ trips: 0, load: 0, still: 0, longest: 0, x: -1e9, y: 0 }));
            for (let i = 0; i < seconds * DEFAULT_SIM_TICK_HZ; i++) {
                world.update(1 / DEFAULT_SIM_TICK_HZ);
                haulers.forEach((entity, n) => {
                    const { currentLoad } = work(entity);
                    const at = entity.getComponent(TransformComponent);
                    const own = log[n];
                    if (own.load > 0 && currentLoad === 0) own.trips++;
                    own.load = currentLoad;
                    if (Math.hypot(at.x - own.x, at.y - own.y) > 3 * T) Object.assign(own, { x: at.x, y: at.y, still: 0 });
                    own.longest = Math.max(own.longest, ++own.still / DEFAULT_SIM_TICK_HZ);
                });
            }
            return log;
        }
    };
}
const work = (entity) => entity.getComponent(MetalTruckComponent) ?? entity.getComponent(HarvesterComponent)
    ?? entity.getComponent(FoodHarvesterComponent);
const LOADED = { currentLoad: 24, carriedResourceType: "steel", state: "returning" };

describe("when the way is blocked for good", () => {
    test("a truck goes to another mine", () => {
        const sim = setup(lane(60, 30, 15, 45));
        sim.refinery(6, 10);
        sim.mine(54, 10);
        const other = sim.mine(6, 26, "copper");
        sim.blocker(30, 10);
        sim.match.resources.factionA.copper = 5000; // it would rather bring steel
        const truck = sim.truck(12, 10);
        const [{ trips, longest }] = sim.run(140, [truck]);
        expect(work(truck).targetExtractorId).toBe(other.id);
        expect(trips).toBeGreaterThan(2);
        expect(longest).toBeLessThan(45);
    });

    test("a truck with only one mine takes the long way round", () => {
        const sim = setup(lane(60, 50, 15, 45, 45));
        sim.refinery(6, 10);
        sim.mine(54, 10);
        sim.blocker(30, 10);
        const [{ trips, longest }] = sim.run(300, [sim.truck(12, 10)]);
        expect(trips).toBeGreaterThan(0);
        expect(longest).toBeLessThan(45);
    });

    test("a loaded truck goes to another refinery", () => {
        const sim = setup(lane(110, 30, 15, 30));
        sim.refinery(6, 10);
        const far = sim.refinery(104, 26);
        sim.blocker(22, 10);
        const truck = sim.truck(34, 13, LOADED);
        const [{ trips, longest }] = sim.run(100, [truck]);
        expect(trips).toBe(1);
        expect(work(truck).homeRefineryId).toBe(far.id);
        expect(longest).toBeLessThan(45);
    });

    test("a crystal harvester goes to another field, not to the next crystal of the same one", () => {
        const sim = setup(lane(60, 50, 15, 25));
        sim.refinery(6, 10);
        for (const x of [28, 29, 30]) sim.crystal(x, 9.5);
        const other = sim.crystal(6, 46).getComponent(ResourceNodeComponent);
        sim.blocker(20, 10);
        sim.harvester(13, 10);
        sim.run(35);
        expect(other.currentAmount).toBe(5000);
        sim.run(50);
        expect(other.currentAmount).toBeLessThan(5000);
    });

    test("a food harvester goes to another herd", () => {
        const sim = setup(lane(90, 40, 15, 25));
        sim.refinery(6, 10);
        sim.herd(30, 10);
        sim.herd(6, 36);
        sim.blocker(20, 10);
        const harvester = sim.foodHarvester(13, 10);
        sim.run(40);
        expect(work(harvester).avoided).toHaveLength(1);
        const [{ trips }] = sim.run(80, [harvester]);
        expect(trips).toBeGreaterThan(0);
    });
});

describe("what is not being stuck", () => {
    test("ten trucks in line at a refinery that unloads", () => {
        const sim = setup(open(60, 40));
        sim.refinery(10, 10);
        sim.mine(40, 10);
        const trucks = Array.from({ length: 10 }, (_, i) => sim.truck(18 + (i % 5) * 3, 14 + 3 * Math.floor(i / 5)));
        const avoided = new Set();
        for (let i = 0; i < 20; i++) {
            sim.run(10);
            for (const truck of trucks) if (work(truck).avoided.length > 0) avoided.add(truck.id);
        }
        expect(avoided.size).toBe(0);
    });

    test("loading, unloading, and no work at all", () => {
        const sim = setup(open(40, 30));
        sim.refinery(6, 10);
        const truck = sim.truck(20, 10);
        sim.run(60);
        expect(work(truck).avoided).toEqual([]);
        expect(work(truck).progress).toBeNull();
    });

    const jammed = () => {
        const sim = setup(open(20, 20));
        const truck = sim.truck(10, 10);
        const step = (now) => watch(truck, work(truck), now);
        step(0);
        return { truck, step };
    };

    test("30 seconds count from the last real move", () => {
        const { truck, step } = jammed();
        expect(step(STUCK_MS - 1)).toBe(false);
        truck.getComponent(TransformComponent).x += T; // edging to and fro
        expect(step(STUCK_MS)).toBe(true);
        truck.getComponent(TransformComponent).x += 3 * T;
        expect(step(STUCK_MS + 1)).toBe(false);
        expect(step(2 * STUCK_MS)).toBe(false);
        expect(step(2 * STUCK_MS + 1)).toBe(true);
    });

    test("a load that changes counts as getting on", () => {
        const { truck, step } = jammed();
        work(truck).currentLoad += 1;
        expect(step(STUCK_MS)).toBe(false);
    });

    test("close to a working refinery it waits its turn, but not for ever", () => {
        const { truck } = jammed();
        const building = { getComponent: (type) => (type === TransformComponent ? { x: 14 * T, y: 10 * T }
            : { footprintWidth: 4 * T, footprintHeight: 4 * T }) };
        const line = { building, queue: { active: { id: 99 }, getQueuePosition: () => 3 } };
        const stuckAt = [];
        for (let now = 0; now <= 100000; now += 1000) if (watch(truck, work(truck), now, line)) stuckAt.push(now);
        expect(stuckAt[0]).toBe(90000);
    });
});

describe("what it remembers", () => {
    const target = { x: 15 * T, y: 10 * T };
    const stuck = () => {
        const sim = setup(open(20, 20));
        const truck = sim.truck(10, 10);
        return { truck, vehicle: work(truck), movement: truck.getComponent(MovementComponent) };
    };

    test("keeps away for two minutes, and longer each time", () => {
        const { truck, vehicle, movement } = stuck();
        giveUp(truck, vehicle, target, 0);
        expect(isAvoided(vehicle, target, 119999)).toBe(true);
        expect(isAvoided(vehicle, target, 120000)).toBe(false);
        expect(isAvoided(vehicle, { x: 5 * T, y: 10 * T }, 0)).toBe(false);
        expect(movement.avoid).toHaveLength(1);
        expect(movement.avoid[0].x).toBeGreaterThan(10 * T); // the ground ahead, not where it stands
        giveUp(truck, vehicle, target, 130000);
        expect(vehicle.avoided).toHaveLength(1);
        expect(isAvoided(vehicle, target, 130000 + 239999)).toBe(true);
        for (let i = 0; i < 5; i++) giveUp(truck, vehicle, target, 400000);
        expect(isAvoided(vehicle, target, 400000 + 480000)).toBe(false);
    });

    test("survives a save, and moves along when the map grows", () => {
        const { truck, vehicle, movement } = stuck();
        giveUp(truck, vehicle, target, 0);
        watch(truck, vehicle, 1000);
        const { progress, avoided } = vehicle;
        expect(JSON.parse(JSON.stringify({ progress, avoided, avoid: movement.avoid }))).toEqual({ progress, avoided, avoid: movement.avoid });

        const [ground] = movement.avoid;
        const shift = new MapShift({ dx: 4, dy: 2, tileSize: T, oldWidth: 20, oldHeight: 20, width: 24, height: 22 });
        vehicle.shiftPosition(shift);
        movement.shiftPosition(shift);
        expect(vehicle.avoided[0]).toEqual({ ...avoided[0], x: avoided[0].x + 4 * T, y: avoided[0].y + 2 * T });
        expect(vehicle.progress).toEqual({ ...progress, x: progress.x + 4 * T, y: progress.y + 2 * T });
        expect(movement.avoid[0]).toEqual({ ...ground, x: ground.x + 4 * T, y: ground.y + 2 * T });
    });
});

test("two matches with the same start go the same way", () => {
    const play = () => {
        const sim = setup(lane(60, 50, 15, 45, 45));
        sim.refinery(6, 10);
        sim.mine(54, 10);
        sim.blocker(30, 10);
        const trucks = [sim.truck(12, 10), sim.truck(10, 14)];
        sim.run(120);
        return trucks.map((truck) => {
            const { x, y } = truck.getComponent(TransformComponent);
            return { x, y, avoided: work(truck).avoided };
        });
    };
    expect(play()).toEqual(play());
});

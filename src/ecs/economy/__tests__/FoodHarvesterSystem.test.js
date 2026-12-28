/** Gate tests for HM03: 1x food harvester for farm wheat and breeding-safe herds. */

import fs from "fs";
import { World } from "../../World.js";
import { EntityFactory } from "../../EntityFactory.js";
import {
    BuildingComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    MovementSystem,
    TransformComponent,
    UnitMovementSystem
} from "../../index.js";
import { HarvesterAISystem } from "../../HarvesterAISystem.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { AnimalComponent, FarmComponent, HarvesterComponent, ResourceNodeComponent } from "../../ResourceComponents.js";
import { MobileMineComponent } from "../MobileMineSystem.js";
import { HerdSystem } from "../HerdSystem.js";
import {
    DEFAULT_FOOD_HARVESTER_CAPACITY,
    FoodHarvesterComponent,
    FoodHarvesterSystem,
    MIN_HERD_BREEDING_ANIMALS
} from "../FoodHarvesterSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { GROW_SECONDS, HARVEST_SECONDS, WILD_BIRTH_SECONDS, foodOf } from "../../../game/livestock.js";
import { TileMap } from "../../../map/TileMap.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";

const T = 48;
const DT = 1 / 15;
let gameData;

beforeAll(async () => {
    const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
});

function createSim({ width = 48, height = 48, startingFood = 25, startingResources = {} } = {}) {
    const map = new TileMap({ width, height });
    const world = new World();
    const match = createMatchState({
        startingResources: {
            food: startingFood,
            concrete: 50,
            steel: 50,
            copper: 50,
            "clean-energy": 50,
            "dirty-energy": 50,
            ...startingResources
        }
    });
    const factory = new EntityFactory(world, gameData, null, { headless: true });
    const movementSystem = new MovementSystem(world);
    const pathfindingSystem = new PathfindingSystem(world, map);
    const unitMovementSystem = new UnitMovementSystem(world);
    const harvesterAI = new HarvesterAISystem(world, null, map, { matchState: match, updateInterval: 100 });
    const herds = new HerdSystem(world, { match, tileMap: map, entityFactory: factory, selfDeliver: false });
    const foodSys = new FoodHarvesterSystem(world, {
        matchState: match,
        harvesterAISystem: harvesterAI,
        herds,
        tileMap: map,
        tileSize: T
    });
    world.addSystem(movementSystem);
    world.addSystem(pathfindingSystem);
    world.addSystem(unitMovementSystem);
    world.addSystem(harvesterAI);
    world.addSystem(foodSys);
    world.addSystem(herds);

    const sim = {
        world,
        match,
        factory,
        map,
        harvesterAI,
        herds,
        foodSys,
        run(seconds, stepFn = null) {
            const steps = Math.round(seconds / DT);
            for (let i = 0; i < steps; i++) {
                world.update(DT);
                if (stepFn) stepFn(i);
            }
        },
        putBuilding(type, tx, ty, faction = "factionA") {
            const def = gameData.getBuildingInfo(type);
            const w = def?.footprint?.width ?? 3;
            const h = def?.footprint?.height ?? 3;
            const entity = factory.createBuilding(type, (tx + w / 2) * T, (ty + h / 2) * T, faction);
            const b = entity.getComponent(BuildingComponent);
            b.constructing = false;
            b.powered = true;
            map.setBuildingOccupancy(entity.id, tx, ty, w, h);
            return entity;
        },
        putFarm(tier = 1, tx = 16, ty = 14, faction = "factionA", ripe = 0) {
            const entity = sim.putBuilding("farm", tx, ty, faction);
            const comp = entity.getComponent(FarmComponent);
            comp.ripe = ripe;
            for (let i = 1; i < tier; i++) {
                comp.upgrade(match.resources[faction]);
                herds.stock(entity);
            }
            return entity;
        },
        putCrystal(tx, ty, amount = 500) {
            const entity = world.createEntity();
            entity.addComponent(new TransformComponent((tx + 0.5) * T, (ty + 0.5) * T));
            entity.addComponent(new ResourceNodeComponent("crystal", amount, 25));
            return world.refreshEntity(entity);
        },
        putWildHerd(species, count, tx, ty, herdId = `wild-${tx}-${ty}`, age = GROW_SECONDS) {
            return Array.from({ length: count }, (_, i) => factory.createAnimal(
                species,
                (tx + (i % 3) * 0.45) * T,
                (ty + Math.floor(i / 3) * 0.45) * T,
                { herd: herdId, home: { x: tx * T, y: ty * T }, age, seed: i + 1 }
            ));
        },
        putFoodHarvester(tx, ty, faction = "factionA") {
            return factory.createUnit("food-harvester", (tx + 0.5) * T, (ty + 0.5) * T, faction);
        },
        food: (faction = "factionA") => getFactionResources(match, faction).food,
        crystal: (faction = "factionA") => getFactionResources(match, faction).crystal,
        animals: (farmId = null) => herds.animalsOf(farmId)
    };
    return sim;
}

describe("FoodHarvesterSystem (HM03)", () => {
    test("goes only to food, never to crystals or mines; crystal harvester never touches wheat or animals", () => {
        const sim = createSim({ startingFood: 20 });
        sim.putBuilding("refinery", 10, 12);
        const farm = sim.putFarm(1, 20, 14, "factionA", 1);
        sim.putWildHerd("deer", 4, 24, 20, "herd-food");

        // Closer crystal node and unpacked mobile mine must both be ignored by food-harvester.
        const crystalNode = sim.putCrystal(14, 15, 600);
        const mine = sim.factory.createUnit("mobile-mine", 13.5 * T, 16.5 * T, "factionA");
        const mineComp = mine.getComponent(MobileMineComponent);
        mineComp.unpacked = true;
        mineComp.resourceType = "steel";
        mineComp.storedAmount = 100;
        mineComp.state = "unpacked";

        const foodHarv = sim.putFoodHarvester(13, 15);
        expect(foodHarv.hasComponent(FoodHarvesterComponent)).toBe(true);
        expect(foodHarv.hasComponent(HarvesterComponent)).toBe(false);

        sim.run(45);

        expect(crystalNode.getComponent(ResourceNodeComponent).currentAmount).toBe(600);
        expect(mineComp.storedAmount).toBe(100);
        expect(sim.crystal()).toBe(0);
        expect(sim.food()).toBeGreaterThan(20);
        expect(farm.getComponent(FarmComponent).ripe).toBeLessThan(1);

        // Now verify the crystal harvester ignores ripe wheat and herds and only mines crystals.
        const sim2 = createSim({ startingFood: 20 });
        sim2.putBuilding("refinery", 10, 12);
        const farm2 = sim2.putFarm(1, 14, 14, "factionA", 1);
        sim2.putWildHerd("deer", 4, 15, 16, "herd-c");
        const farCrystal = sim2.putCrystal(20, 14, 400);
        const crystalHarv = sim2.factory.createUnit("harvester", 13.5 * T, 15.5 * T, "factionA");
        expect(crystalHarv.hasComponent(HarvesterComponent)).toBe(true);
        expect(crystalHarv.hasComponent(FoodHarvesterComponent)).toBe(false);

        sim2.run(30);

        expect(farm2.getComponent(FarmComponent).ripe).toBe(1);
        expect(sim2.animals().length + sim2.animals(farm2.id).length).toBe(4);
        expect(farCrystal.getComponent(ResourceNodeComponent).currentAmount).toBeLessThan(400);
        expect(sim2.food()).toBe(20);
    });

    test("switches wheat -> animals -> regrown wheat and leaves two breeding animals per herd", () => {
        const sim = createSim({ startingFood: 10 });
        sim.putBuilding("refinery", 21, 12);
        const farm = sim.putFarm(1, 14, 12, "factionA", 1);
        // Place the wild herd > 15 tiles from the farm so roaming deer stay strictly wild (farmId === null).
        const herd = sim.putWildHerd("deer", 5, 31, 14, "herd-switch");
        const fh = sim.putFoodHarvester(17, 14);
        const fhComp = fh.getComponent(FoodHarvesterComponent);

        const events = [];
        sim.foodSys.onEvent = (e) => events.push(e);

        // Track removed animals before cleanup clears components; none should be marked shot-dead.
        const removedDeadFlags = [];
        const origRemoved = sim.herds.onEntityRemoved.bind(sim.herds);
        sim.herds.onEntityRemoved = (entity) => {
            if (entity.hasComponent(AnimalComponent)) {
                removedDeadFlags.push(Boolean(entity.getComponent(HealthComponent)?.isDead));
            }
            origRemoved(entity);
        };

        // Phase 1: Reap ripe wheat first, then switch to the wild herd while wheat regrows.
        sim.run(55);

        expect(events.some((e) => e.type === "food-harvester:reaped")).toBe(true);
        expect(events.some((e) => e.type === "food-harvester:collected")).toBe(true);
        // Never reduces the wild herd below two surviving breeding animals.
        expect(sim.animals()).toHaveLength(MIN_HERD_BREEDING_ANIMALS);
        // Loaded animals are never marked shot-dead (so no double meat delivery or carcasses).
        expect(removedDeadFlags).toHaveLength(3);
        expect(removedDeadFlags.every((flag) => flag === false)).toBe(true);
        expect(herd.filter((deer) => deer.active)).toHaveLength(MIN_HERD_BREEDING_ANIMALS);
        const reapedCountAfterPhase1 = events.filter((e) => e.type === "food-harvester:reaped").length;
        expect(reapedCountAfterPhase1).toBe(1);
        expect(sim.foodSys.stats.animalsCollected).toBe(3);

        // Phase 2: Wait for wheat to regrow (~60 s) -> harvester switches back to the wheat!
        sim.run(40);
        expect(events.filter((e) => e.type === "food-harvester:reaped").length).toBeGreaterThanOrEqual(2);
        expect(sim.animals()).toHaveLength(MIN_HERD_BREEDING_ANIMALS);

        // Phase 3: Advance past WILD_BIRTH_SECONDS so the 2 surviving deer breed a 3rd, which is collected!
        const birthsBefore = sim.foodSys.stats.animalsCollected;
        sim.run(WILD_BIRTH_SECONDS + 35);
        expect(sim.foodSys.stats.animalsCollected).toBeGreaterThan(birthsBefore);
        expect(sim.animals().length).toBeGreaterThanOrEqual(MIN_HERD_BREEDING_ANIMALS);
        expect(farm.getComponent(FarmComponent).ripe).toBeLessThanOrEqual(1);
        expect(sim.food() - 10 + fhComp.currentLoad).toBe(sim.foodSys.stats.wheatReaped + sim.foodSys.stats.meatCollected);
    });

    test("mixed Tier 2 farm pen with two concurrent food-harvesters preserves a same-species breeding pair", () => {
        const sim = createSim({ startingFood: 50 });
        sim.putBuilding("refinery", 8, 12);
        const farm = sim.putFarm(2, 16, 12, "factionA", 0);
        const initialAnimals = sim.animals(farm.id);
        expect(initialAnimals).toHaveLength(6); // 2 sheep, 2 pigs, 2 hens

        sim.putFoodHarvester(13, 14);
        sim.putFoodHarvester(14, 15);

        // Let both harvesters collect down to the breeding floor (verify never < 2 at any tick).
        let minSeen = initialAnimals.length;
        sim.run(40, () => {
            const count = sim.animals(farm.id).length;
            if (count < minSeen) minSeen = count;
        });

        const survivors = sim.animals(farm.id);
        expect(minSeen).toBeGreaterThanOrEqual(MIN_HERD_BREEDING_ANIMALS);
        expect(survivors).toHaveLength(MIN_HERD_BREEDING_ANIMALS);
        const [a, b] = survivors.map((e) => e.getComponent(AnimalComponent).species);
        expect(a).toBe(b);
    });

    test("enemy farm livestock and enemy ripe wheat are ignored", () => {
        const sim = createSim({ startingFood: 10 });
        sim.putBuilding("refinery", 10, 12, "factionA");
        const enemyFarm = sim.putFarm(2, 15, 12, "factionB", 1);
        const enemyCount = sim.animals(enemyFarm.id).length;
        expect(enemyCount).toBe(6);

        sim.putFoodHarvester(13, 14, "factionA");
        sim.run(20);

        expect(enemyFarm.getComponent(FarmComponent).ripe).toBe(1);
        expect(sim.animals(enemyFarm.id)).toHaveLength(enemyCount);
        expect(sim.food("factionA")).toBe(10);
    });

    test("3-minute autonomous sim income falls inside expected range with strict conservation", () => {
        const initialFood = 25;
        const sim = createSim({ startingFood: initialFood });
        sim.putBuilding("refinery", 10, 12);
        const farm = sim.putFarm(1, 16, 12, "factionA", 0);
        sim.putWildHerd("deer", 5, 19, 17, "herd-3min");
        const fh = sim.putFoodHarvester(12, 16);
        const fhComp = fh.getComponent(FoodHarvesterComponent);
        expect(fhComp.maxCapacity).toBe(DEFAULT_FOOD_HARVESTER_CAPACITY);

        // 180 seconds at 15 Hz = 2,700 deterministic ticks.
        sim.run(180);

        const delivered = sim.food() - initialFood;
        const { wheatReaped, meatCollected, totalDelivered } = sim.foodSys.stats;
        // 3 surplus grown deer (9 food) + 2–3 Tier 1 wheat harvests (28–42 food) + optional regrown fawn (1–2 food).
        expect(delivered).toBeGreaterThanOrEqual(28);
        expect(delivered).toBeLessThanOrEqual(60);
        expect(totalDelivered).toBe(delivered);
        expect(delivered + fhComp.currentLoad).toBe(wheatReaped + meatCollected);
        // The nearby wild deer may be adopted into the Tier 1 farm; total surviving herd stays >= 2.
        expect(sim.animals().length + sim.animals(farm.id).length).toBeGreaterThanOrEqual(MIN_HERD_BREEDING_ANIMALS);
        expect(wheatReaped).toBeGreaterThanOrEqual(8);
        expect(meatCollected).toBeGreaterThanOrEqual(9);
    });

    test("wheat regrows over HARVEST_SECONDS and is reaped again", () => {
        const sim = createSim({ startingFood: 0 });
        sim.putBuilding("refinery", 10, 12);
        const farm = sim.putFarm(1, 15, 12, "factionA", 1);
        const reaps = [];
        sim.foodSys.onEvent = (e) => {
            if (e.type === "food-harvester:reaped") reaps.push(e);
        };
        sim.putFoodHarvester(14, 13);

        sim.run(15);
        expect(reaps).toHaveLength(1);
        expect(farm.getComponent(FarmComponent).ripe).toBeLessThan(0.5);

        sim.run(HARVEST_SECONDS + 10);
        expect(reaps.length).toBeGreaterThanOrEqual(2);
        expect(sim.food()).toBeGreaterThanOrEqual(8);
    });

    test("holds cargo when refinery is destroyed, respects player move orders, and survives SaveLoad round-trip", () => {
        // 1. Destroyed refinery holds cargo safely until rebuilt.
        const sim = createSim({ startingFood: 0 });
        const ref = sim.putBuilding("refinery", 6, 12);
        sim.putFarm(1, 16, 12, "factionA", 1);
        const fh = sim.putFoodHarvester(15, 13);
        const fhComp = fh.getComponent(FoodHarvesterComponent);
        sim.run(3);
        expect(fhComp.currentLoad).toBe(14);

        ref.active = false;
        sim.world.cleanupEntities();
        sim.run(10);
        expect(fhComp.state).toBe("waiting_for_refinery");
        expect(fhComp.currentLoad).toBe(14);
        expect(sim.food()).toBe(0);

        sim.putBuilding("refinery", 6, 12);
        sim.run(15);
        expect(sim.food()).toBe(14);
        expect(fhComp.currentLoad).toBe(0);

        // 2. Player MOVE order overrides autonomous harvesting until arrival, then work resumes.
        const simMove = createSim({ startingFood: 0 });
        simMove.putBuilding("refinery", 8, 10);
        simMove.putWildHerd("deer", 5, 18, 16, "herd-order");
        const fhMove = simMove.putFoodHarvester(13, 16);
        const cmd = fhMove.getComponent(CommandComponent);
        const move = fhMove.getComponent(MovementComponent);
        cmd.issueCommand("move", { x: 6 * T, y: 16.5 * T });
        move.setTarget(6 * T, 16.5 * T);
        simMove.run(2.5);
        expect(fhMove.getComponent(TransformComponent).x).toBeLessThan(12 * T);
        expect(simMove.food()).toBe(0);
        simMove.run(35);
        expect(cmd.currentCommand).toBeNull();
        expect(simMove.food()).toBeGreaterThan(0);

        // 3. Deterministic SaveLoad round-trip preserves FoodHarvesterComponent state and cargo.
        const simA = createSim({ startingFood: 10 });
        simA.putBuilding("refinery", 10, 12);
        simA.putFarm(1, 16, 12, "factionA", 1);
        simA.putWildHerd("deer", 4, 24, 24, "herd-save");
        const fhA = simA.putFoodHarvester(15, 13);
        simA.run(3);
        const savedJson = serializeMatch({
            world: simA.world,
            matchState: simA.match,
            tileMap: simA.map,
            seed: 42
        });

        const simB = createSim({ startingFood: 10 });
        deserializeMatch(savedJson, {
            world: simB.world,
            matchState: simB.match,
            tileMap: simB.map
        });
        const fhB = simB.world.getEntityById(fhA.id);
        expect(fhB.getComponent(FoodHarvesterComponent).currentLoad).toBe(fhA.getComponent(FoodHarvesterComponent).currentLoad);
        expect(fhB.getComponent(FoodHarvesterComponent).state).toBe(fhA.getComponent(FoodHarvesterComponent).state);

        simA.run(20);
        simB.run(20);
        expect(simB.food()).toBe(simA.food());
        expect(simB.animals()).toHaveLength(simA.animals().length);
        expect(foodOf("deer", GROW_SECONDS)).toBeGreaterThan(0);
    });
});

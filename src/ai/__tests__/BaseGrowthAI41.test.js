/**
 * @jest-environment node
 */
import { resolveForFaction } from "../../data/gameData.js";
import fs from "node:fs";
import { BuildingComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent, World } from "../../ecs/index.js";
import { MobileMineComponent } from "../../ecs/economy/MobileMineSystem.js";
import { MetalTruckComponent } from "../../ecs/economy/MetalTruckSystem.js";
import { TileMap } from "../../map/TileMap.js";
import { computePowerNetworks } from "../../ecs/economy/PowerNetwork.js";
import { createMatchState } from "../../game/matchState.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { darkBuildingOf } from "../economy/BaseEconomist.js";
import { BuildOrderExecutor, selectBuildOrder } from "../buildOrders/buildOrders.js";
import { BaseEconomist, GROWTH_WEIGHTS, resolveGrowthPlan, takeCensus } from "../economy/BaseEconomist.js";
import { findDefencePlacement, findExpansionBaseSpot } from "../SkirmishMatchAI.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });

let buildingDefs;
let unitDefs;

beforeAll(async () => {
    ({ buildings: buildingDefs, units: unitDefs } = await new GameDataLoader({ fetchFn: readData }).loadGameData());
});

const buildingId = (role, faction = "factionA") => resolveForFaction(role, "buildings", faction, buildingDefs) || role;

function createHarness(faction = "factionA", difficultyId = "normal", { power = null, producers = 1, queuedUnits = 0 } = {}) {
    const world = new World();
    const yardState = { queue: { length: 0, items: [] }, ready: [], readyEntries: [], sites: [], unitQueues: {} };
    const unitQueue = { length: queuedUnits, items: Array.from({ length: queuedUnits }, () => ({ itemId: "rifle" })) };
    const baseSystem = {
        buildingDefs,
        unitDefs,
        rules: {},
        yardOf: () => yardState,
        yardsOf: () => [],
        lineOf: () => [],
        producersOf: () => Array.from({ length: producers }, (_, i) => i + 1),
        unitQueueOf: () => unitQueue,
        needOf: () => ({}),
        currentTierOf: () => 4,
        researchedTiersOf: () => [1, 2, 3, 4],
        researchOf: () => null,
        nextResearchOf: () => null,
        unitOptionsOf: () => [...unitDefs.keys()].map((id) => ({ id, unlocked: true })),
        optionsOf: () => [...buildingDefs.keys()].map((id) => ({ id, unlocked: true }))
    };
    const match = createMatchState({ factions: [faction] });
    const powerSystem = power ? { powerOf: () => ({ total: power }) } : null;
    const economist = new BaseEconomist({
        world,
        match,
        baseSystem,
        powerSystem,
        faction,
        difficulty: { id: difficultyId },
        executor: new BuildOrderExecutor({ faction, opening: selectBuildOrder(faction, 1), buildingDefs, unitDefs })
    });
    economist.executor.isComplete = () => true;
    economist.executor.getNextStep = () => null;
    economist.openingDone = true;

    const addBuilding = (type, constructing = false, x = 0, y = 0) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(x, y));
        const b = new BuildingComponent(buildingId(type, faction), faction);
        b.constructing = constructing;
        entity.addComponent(b);
        entity.addComponent(new HealthComponent(200));
        return entity;
    };
    const addUnit = (type, ...extra) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(0, 0));
        entity.addComponent(new UnitComponent(type, faction));
        entity.addComponent(new HealthComponent(100));
        extra.forEach((c) => entity.addComponent(c));
        return entity;
    };
    const addMine = (resourceType = "steel") => {
        const mc = new MobileMineComponent({ unpacked: true, state: "unpacked" });
        mc.resourceType = resourceType;
        return addUnit("mobile-mine", mc);
    };
    const addTruck = () => addUnit("mine-truck", new MetalTruckComponent());
    return { world, match, baseSystem, yardState, unitQueue, economist, addBuilding, addUnit, addMine, addTruck };
}

describe("GROWTH_WEIGHTS and resolveGrowthPlan (AI41)", () => {
    test("keeps difficulty, faction, and style weights in one honest table", () => {
        expect(GROWTH_WEIGHTS.levels.easy.expandStartMs).toBeGreaterThan(GROWTH_WEIGHTS.levels.normal.expandStartMs);
        expect(GROWTH_WEIGHTS.levels.normal.expandStartMs).toBeGreaterThan(GROWTH_WEIGHTS.levels.hard.expandStartMs);
        expect(GROWTH_WEIGHTS.levels.hard.expandStartMs).toBeGreaterThan(GROWTH_WEIGHTS.levels.brutal.expandStartMs);
        expect(GROWTH_WEIGHTS.levels.easy.maxBases).toBe(1);
        expect(GROWTH_WEIGHTS.levels.brutal.maxBases).toBeGreaterThanOrEqual(2);
        expect(GROWTH_WEIGHTS.styles.default).toBeDefined();

        const un = resolveGrowthPlan("factionA", "normal");
        const front = resolveGrowthPlan("factionB", "normal");
        const gec = resolveGrowthPlan("factionC", "normal");
        expect(un.wallsBesideGuns).toBe(true);
        expect(un.wantedWalls).toBeGreaterThan(front.wantedWalls);
        expect(front.wantedTurrets).toBeGreaterThan(gec.wantedTurrets);
        expect(front.defenceSpacingTiles).toBeGreaterThan(un.defenceSpacingTiles);
        expect(gec.preferTechFirst).toBe(true);
        expect(gec.wantedAa).toBeGreaterThan(un.wantedAa);
        expect(un.wantedTurrets + un.wantedAa).toBeGreaterThanOrEqual(4);
        expect(front.wantedTurrets + front.wantedAa).toBeGreaterThanOrEqual(4);
        expect(gec.wantedTurrets + gec.wantedAa).toBeGreaterThanOrEqual(4);
    });
});

test("a factory beyond the reach of every power plant gets a plant before all savings, once (M41)", () => {
    const h = createHarness("factionC", "normal");
    h.addBuilding("power", false, 0, 0);
    const factory = h.addBuilding("factory", false, 14 * 48, 0);
    factory.getComponent(BuildingComponent).powerRequired = 30;
    h.addMine("steel");
    h.addTruck();
    h.economist.powerSystem = { powerOf: () => computePowerNetworks({ world: h.world, faction: "factionC", buildingDefs }) };
    const stock = { food: 3, concrete: 4, steel: 12 };
    const rawStock = { food: 7, concrete: 12, steel: 32 }; // a mine waits in the factory and has its share put aside
    const plant = { itemId: buildingId("power", "factionC"), category: "building" };

    expect(h.economist.nextOrder(stock, 100000, { rawStock })).toEqual(plant);
    h.yardState.queue.items.push({ itemId: plant.itemId });
    expect(h.economist.nextOrder(stock, 100000, { rawStock })).not.toEqual(plant);
    h.yardState.queue.items.pop();
    const second = h.addBuilding("power", true, 12 * 48, 0);
    expect(h.economist.nextOrder(stock, 100000, { rawStock })).not.toEqual(plant);
    second.getComponent(BuildingComponent).constructing = false;
    expect(h.economist.nextOrder(stock, 100000, { rawStock })).not.toEqual(plant);
});

test("a refinery in the dark can wait: a plant for it came before the first factory and cost the opening (M41)", () => {
    const h = createHarness("factionC", "normal");
    h.addBuilding("power", false, 0, 0);
    const darkOf = () => darkBuildingOf(h.world, "factionC", computePowerNetworks({ world: h.world, faction: "factionC", buildingDefs }), buildingDefs);
    h.addBuilding("refinery", false, 16 * 48, 0).getComponent(BuildingComponent).powerRequired = 30;
    expect(darkOf()).toBeNull();
    const factory = h.addBuilding("factory", false, 14 * 48, 0);
    factory.getComponent(BuildingComponent).powerRequired = 30;
    expect(darkOf()).toBe(factory);
});

test("once a factory runs, a refinery in the dark gets its plant (AI61)", () => {
    const h = createHarness("factionC", "normal");
    h.addBuilding("power", false, 0, 0);
    h.addBuilding("factory", false, 5 * 48, 0).getComponent(BuildingComponent).powerRequired = 30;
    const refinery = h.addBuilding("refinery", false, 16 * 48, 0);
    refinery.getComponent(BuildingComponent).powerRequired = 30;
    const powerOf = () => computePowerNetworks({ world: h.world, faction: "factionC", buildingDefs });
    expect(darkBuildingOf(h.world, "factionC", powerOf(), buildingDefs)).toBe(refinery);
    h.addBuilding("power", false, 12 * 48, 0);
    expect(darkBuildingOf(h.world, "factionC", powerOf(), buildingDefs)).toBeNull();
});

describe("BaseEconomist mid-game growth (AI41)", () => {
    const RICH = { food: 90, concrete: 120, steel: 140, diesel: 60, copper: 60, crystal: 30, "dirty-energy": 40, "clean-energy": 6 };

    test("builds a turret when under attack, AA when enemy air is seen, and tech/defence buildings after opening", () => {
        const h = createHarness("factionA", "normal");
        ["hq", "power", "barracks", "refinery", "factory", "farm"].forEach((id) => h.addBuilding(id));
        h.addMine("steel");
        h.addMine("concrete");
        h.addMine("copper");
        h.addMine("steel");
        for (let i = 0; i < 5; i++) h.addTruck();

        const attackOrder = h.economist.nextOrder(RICH, 300000, { hasSeam: true, underAttack: true });
        expect(attackOrder).toEqual({ itemId: buildingId("turret"), category: "building" });

        const airOrder = h.economist.nextOrder(RICH, 300000, { hasSeam: true, seen: { air: 1 } });
        expect(airOrder).toEqual({ itemId: buildingId("aa-site"), category: "building" });

        h.addBuilding("power-adv");
        h.addBuilding("radar");
        const afterRadar = h.economist.nextOrder(RICH, 300000, { hasSeam: true });
        expect(afterRadar.itemId).toBe(buildingId("turret"));
        h.addBuilding("turret");
        h.addBuilding("turret");
        h.addBuilding("turret");
        h.addBuilding("turret");
        const repairOrder = h.economist.nextOrder(RICH, 300000, { hasSeam: true });
        expect(repairOrder.itemId).toBe(buildingId("repair"));
    });

    test("builds walls only where a whole row makes sense, and spends on something else until then (AI62)", () => {
        const h = createHarness("factionA", "normal");
        ["hq", "power", "barracks", "refinery", "factory", "farm", "power-adv", "radar", "repair", "turret", "turret", "turret", "turret"].forEach((id) => h.addBuilding(id));
        ["steel", "concrete", "copper", "steel"].forEach((type) => h.addMine(type));
        for (let i = 0; i < 5; i++) h.addTruck();
        const asked = [];
        const orderWith = (hasPlace) => h.economist.nextOrder(RICH, 300000, {
            hasSeam: true,
            wantsWall: (wallId, room) => asked.push([wallId, room]) && hasPlace
        });
        expect(orderWith(true)).toEqual({ itemId: buildingId("wall"), category: "building" });
        expect(orderWith(false).itemId).not.toBe(buildingId("wall"));
        expect(asked[0]).toEqual([buildingId("wall"), h.economist.growthPlan.wantedWalls]);
        expect(resolveGrowthPlan("factionC", "normal").wantedWalls).toBeGreaterThanOrEqual(4);
        expect(resolveGrowthPlan("factionB", "normal").wantedWalls).toBe(0);
    });

    test("scales barracks and factory when lines are full or steel/concrete overflow", () => {
        const h = createHarness("factionA", "hard", { producers: 1, queuedUnits: 2 });
        ["hq", "power", "power-adv", "barracks", "refinery", "factory", "farm", "radar", "repair", "substation", "rail-station", "airfield", "tech", "superweapon"]
            .forEach((id) => h.addBuilding(id));
        for (let i = 0; i < 8; i++) h.addBuilding("turret");
        for (let i = 0; i < 5; i++) h.addBuilding("aa-site");
        for (let i = 0; i < 12; i++) h.addBuilding("wall");
        for (let i = 0; i < 5; i++) h.addMine(i % 2 === 0 ? "steel" : "copper");
        for (let i = 0; i < 6; i++) h.addTruck();

        const order = h.economist.nextOrder(RICH, 480000, { hasSeam: true });
        expect([buildingId("barracks"), buildingId("factory")]).toContain(order?.itemId);
    });

    test("orders extra mine for bottlenecked steel/concrete/copper and extra farm for food", () => {
        const h = createHarness("factionA", "normal");
        ["hq", "power", "barracks", "refinery", "factory", "farm", "farm"].forEach((id) => h.addBuilding(id));
        h.addMine("steel");
        h.addMine("concrete");
        for (let i = 0; i < 3; i++) h.addTruck();
        h.yardState.queue.items = [{ itemId: buildingId("turret"), paused: true, costs: { steel: 80 } }];
        const stock = { ...RICH, steel: 20 };
        const census = takeCensus(h.world, h.baseSystem, "factionA", stock);
        expect(census.bottleneck).toBe("steel");

        const mineOrder = h.economist.nextOrder(stock, 300000, { hasSeam: true });
        expect(mineOrder).toEqual({ itemId: "mobile-mine", category: "unit" });

        h.yardState.queue.items = [];
        for (let i = 0; i < 4; i++) h.addMine("copper");
        for (let i = 0; i < 3; i++) h.addTruck();
        const farmOrder = h.economist.nextOrder({ ...RICH, food: 8 }, 300000, { hasSeam: true });
        expect(farmOrder).toEqual({ itemId: "farm", category: "building" });
    });

    test("orders an expansion builder when a site is available and army or home resources justify it", () => {
        const h = createHarness("factionA", "normal");
        ["hq", "power", "barracks", "refinery", "factory", "farm"].forEach((id) => h.addBuilding(id));
        for (let i = 0; i < 4; i++) h.addMine("steel");
        for (let i = 0; i < 5; i++) h.addTruck();
        for (let i = 0; i < 8; i++) h.addUnit("rifle");
        h.yardState.queue.length = 1; // HQ busy building something while vehicle factory is free

        const order = h.economist.nextOrder(RICH, 480000, { hasSeam: true, hasExpansionSite: true });
        expect(order).toEqual({ itemId: "builder", category: "unit" });

        const takenEarly = h.economist.nextOrder(RICH, 210000, { hasSeam: true, hasExpansionSite: true, homeResourcesTaken: true });
        expect(takenEarly).toEqual({ itemId: "builder", category: "unit" });

        h.addUnit("builder");
        expect(h.economist.nextOrder(RICH, 480000, { hasSeam: true, hasExpansionSite: true })?.itemId).not.toBe("builder");
    });

    test("respects per-yard queues and placement cooldowns", () => {
        const h = createHarness("factionA", "normal");
        ["hq", "power", "barracks", "refinery", "factory", "farm"].forEach((id) => h.addBuilding(id));
        for (let i = 0; i < 4; i++) h.addMine("steel");
        for (let i = 0; i < 5; i++) h.addTruck();
        const cooldowns = new Map([["10:turret", 400000]]);
        const order = h.economist.nextOrder(RICH, 300000, {
            hasSeam: true,
            underAttack: true,
            yardId: 10,
            placementCooldowns: cooldowns
        });
        expect(order?.itemId).not.toBe("turret");
    });
});

describe("expansion and defence placement helpers (AI41)", () => {
    test("findExpansionBaseSpot chooses a reachable site near free seams clear of HQ and enemies", () => {
        const tileMap = new TileMap({ width: 128, height: 128, tileSize: 48 });
        const world = new World();
        const hqPos = { x: 20.5 * 48, y: 20.5 * 48 };
        const builder = world.createEntity();
        builder.addComponent(new TransformComponent(hqPos.x, hqPos.y));
        const uc = new UnitComponent("builder", "factionA");
        uc.isBuilder = true;
        builder.addComponent(uc);
        builder.addComponent(new HealthComponent(600));
        const mc = new MovementComponent(20);
        mc.movementClass = "tracked";
        mc.navWidth = 3;
        builder.addComponent(mc);

        const stripMines = [
            { id: "near", resourceType: "steel", seamTiles: [{ x: 25, y: 25, amount: 250, pocketId: "p1" }] },
            { id: "mid-steel", resourceType: "steel", seamTiles: [{ x: 52, y: 24, amount: 250, pocketId: "p2" }] },
            { id: "mid-copper", resourceType: "copper", seamTiles: [{ x: 56, y: 52, amount: 250, pocketId: "p3" }] }
        ];
        const spot = findExpansionBaseSpot(builder, tileMap, {
            world,
            playerId: "factionA",
            hqs: [hqPos],
            enemyPoints: [{ x: 52.5 * 48, y: 24.5 * 48 }],
            stripMines,
            activeMineTypes: new Set(["steel"])
        });
        expect(spot).not.toBeNull();
        expect(spot.resourceType).toBe("copper");
        expect(Math.hypot(spot.x - hqPos.x, spot.y - hqPos.y) / 48).toBeGreaterThanOrEqual(23);
        expect(Math.hypot(spot.x - 52.5 * 48, spot.y - 24.5 * 48) / 48).toBeGreaterThanOrEqual(18);
    });

    test("findDefencePlacement faces threat point and respects faction spacing", () => {
        const tileMap = new TileMap({ width: 64, height: 64, tileSize: 48 });
        const world = new World();
        const existingGun = world.createEntity();
        existingGun.addComponent(new TransformComponent(36.5 * 48, 30.5 * 48));
        existingGun.addComponent(new BuildingComponent("turret", "factionB"));
        existingGun.addComponent(new HealthComponent(200));

        const baseSystem = {
            tileMap,
            world,
            buildingDefs,
            evaluate: (_player, _type, tx, ty) => ({ valid: tx >= 5 && ty >= 5 && tx < 58 && ty < 58 })
        };
        const homePos = { x: 30.5 * 48, y: 30.5 * 48 };
        const threatPoint = { x: 55.5 * 48, y: 30.5 * 48 };
        const taste = resolveGrowthPlan("factionB", "normal");
        const spot = findDefencePlacement(baseSystem, "factionB", "turret", {}, homePos, { threatPoint, taste });
        expect(spot).not.toBeNull();
        expect(spot.x).toBeGreaterThan(homePos.x);
        const distToExisting = Math.hypot(spot.x - 36.5 * 48, spot.y - 30.5 * 48) / 48;
        expect(distToExisting).toBeGreaterThanOrEqual(taste.defenceSpacingTiles - 1);
    });
});

import fs from "node:fs";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent, World } from "../../../ecs/index.js";
import { MobileMineComponent } from "../../../ecs/economy/MobileMineSystem.js";
import { MetalTruckComponent } from "../../../ecs/economy/MetalTruckSystem.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { TileMap } from "../../../map/TileMap.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { BuildOrderExecutor, selectBuildOrder } from "../../buildOrders/buildOrders.js";
import { LinePostComponent } from "../../../ecs/economy/NetworkLines.js";
import { BaseEconomist, ECONOMY_BY_DIFFICULTY, SKIP_AFTER_MS, TRADE_AFTER_MS, chooseSeam, chooseSeep, takeCensus } from "../BaseEconomist.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const FACTION = "factionB";
const PLENTY = { food: 60, concrete: 60, steel: 60, "dirty-energy": 40, diesel: 0, copper: 0 };

let buildingDefs;
let unitDefs;
let world;
let yardState;
let economist;

const addBuilding = (type, constructing = false) => {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(0, 0));
    const building = new BuildingComponent(type, FACTION);
    building.constructing = constructing;
    entity.addComponent(building);
    entity.addComponent(new HealthComponent(100));
    return entity;
};
const addUnit = (type, ...components) => {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(0, 0));
    entity.addComponent(new UnitComponent(type, FACTION));
    entity.addComponent(new HealthComponent(100));
    components.forEach((component) => entity.addComponent(component));
    return entity;
};
const addMine = (state) => {
    const mine = new MobileMineComponent();
    mine.state = state;
    return addUnit("mobile-mine", mine);
};
const order = (stock, simTimeMs = 0, knows = { hasSeam: true }) => economist.nextOrder({ ...PLENTY, ...stock }, simTimeMs, knows);

beforeAll(async () => {
    ({ buildings: buildingDefs, units: unitDefs } = await new GameDataLoader({ fetchFn: readData }).loadGameData());
});

beforeEach(() => {
    world = new World();
    yardState = { queue: { length: 0, items: [] }, ready: [], unitQueues: {} };
    const baseSystem = {
        buildingDefs, unitDefs, rules: {},
        yardOf: () => yardState,
        producersOf: () => [1],
        unitQueueOf: () => ({ length: 0 }),
        needOf: () => ({}),
        unitOptionsOf: () => [...unitDefs.keys()].map((id) => ({ id, unlocked: true })),
        optionsOf: () => [...buildingDefs.keys()].map((id) => ({ id, unlocked: true }))
    };
    const match = createMatchState({ factions: [FACTION] });
    economist = new BaseEconomist({
        world, match, baseSystem, faction: FACTION,
        executor: new BuildOrderExecutor({ faction: FACTION, opening: selectBuildOrder(FACTION, 1), buildingDefs, unitDefs })
    });
});

describe("what it has", () => {
    test("counts a building that is still going up, but not as finished", () => {
        addBuilding("hq");
        addBuilding("power", true);
        const census = takeCensus(world, economist.baseSystem, FACTION);
        expect(census.owned).toEqual({ hq: 1, power: 1 });
        expect([...census.completed]).toEqual(["hq"]);
    });

    test("does not order a building again while it goes up", () => {
        addBuilding("hq");
        addMine("mining");
        addUnit("mine-truck", new MetalTruckComponent());
        const first = order();
        expect(first.category).toBe("building");
        addBuilding(first.itemId, true);
        expect(order()?.itemId).not.toBe(first.itemId);
    });
});

describe("mines", () => {
    test("orders a new mine once the ones it has are lost or exhausted on finite sites, not while endless mines work", () => {
        ["hq", "power", "barracks", "refinery", "factory"].forEach((type) => addBuilding(type));
        addUnit("mine-truck", new MetalTruckComponent());
        const mines = [addMine("unpacked"), addMine("unpacked")];
        economist.executor.isComplete = () => true;
        economist.executor.getNextStep = () => null;
        expect(order()?.itemId).not.toBe("mobile-mine");
        // Legacy `seam_depleted` state is no longer spent for endless mines (EC23)
        mines.forEach((mine) => { mine.getComponent(MobileMineComponent).state = "seam_depleted"; });
        expect(order()?.itemId).not.toBe("mobile-mine");
        // Explicitly exhausted finite mines trigger a replacement
        mines.forEach((mine) => {
            const mc = mine.getComponent(MobileMineComponent);
            mc.exhausted = true;
            mc.storedAmount = 0;
        });
        expect(order()).toEqual({ itemId: "mobile-mine", category: "unit" });
        // Lost mines also trigger a replacement
        mines.forEach((mine) => {
            const mc = mine.getComponent(MobileMineComponent);
            mc.exhausted = false;
            mine.active = false;
        });
        expect(order()).toEqual({ itemId: "mobile-mine", category: "unit" });
        expect(order({}, 0, { hasSeam: false })?.itemId).not.toBe("mobile-mine");
    });

    const site = (resourceType, x, extra = {}) => ({
        id: `${resourceType}${x}`,
        resourceType,
        finite: Boolean(extra.finite),
        seamTiles: [{ x, y: 0, amount: 250, maxAmount: 250, depleted: false, pocketId: `p${resourceType}${x}`, ...extra }]
    });
    const choose = (sites, stock, taken, options) => chooseSeam(world, sites, stock, 0, 0, 48, taken, options)?.siteId ?? null;

    test("digs what the base lacks, even when something else lies nearer", () => {
        expect(choose([site("concrete", 5), site("steel", 18)], { steel: 4, concrete: 30 })).toBe("steel18");
    });

    test("prefers an open haul route over a shortcut across another pit's walls", () => {
        const tileMap = new TileMap({ width: 24, height: 24 });
        const near = { ...site("steel", 10), ramps: [{ tiles: [{ x: 9, y: 0 }] }] };
        const far = { ...site("steel", 12, { x: 0, y: 12 }), ramps: [{ tiles: [{ x: 0, y: 11 }] }] };
        const pick = () => choose([near, far], {}, new Set(), { tileMap });
        expect(pick()).toBe(near.id);
        for (let x = 3; x <= 6; x++) tileMap.setHeight(x, 0, -2);
        expect(pick()).toBe(far.id);
    });

    test("leaves out exhausted finite seams and taken seams, while preferring higher yield/min and shorter refinery way", () => {
        const sites = [site("steel", 5, { finite: true, depleted: true, amount: 0 }), site("steel", 9), site("steel", 20)];
        expect(choose(sites, {})).toBe("steel9");
        expect(choose(sites, {}, new Set(["psteel9"]))).toBe("steel20");
        expect(choose([sites[0]], {})).toBeNull();

        // Richer patch beats a poor patch at the same distance
        const poor = { id: "steel-poor", resourceType: "steel", seamTiles: [{ x: 10, y: 0, amount: 60, maxAmount: 60, pocketId: "pp" }] };
        const rich = { id: "steel-rich", resourceType: "steel", seamTiles: [{ x: 12, y: 0, amount: 220, maxAmount: 220, pocketId: "pr" }] };
        expect(choose([poor, rich], {})).toBe("steel-rich");
    });
});

describe("oil (EC51)", () => {
    const addRig = (unpacked = true) => {
        const rig = new MobileMineComponent({ unitType: "oil-rig", unpacked, state: unpacked ? "unpacked" : "mobile" });
        if (unpacked) rig.stripMineId = "near";
        return addUnit("oil-rig", rig);
    };
    const addTanker = () => addUnit("oil-tanker", new MetalTruckComponent({ unitType: "oil-tanker" }));
    const oil = (diesel = 0, hasSeep = true) => {
        economist.unlocked = new Set(unitDefs.keys());
        return economist.oilOrder(takeCensus(world, economist.baseSystem, FACTION), { ...PLENTY, diesel }, hasSeep)?.itemId ?? null;
    };

    test("the easy level: a rig first, then a tanker, then more of both only while diesel runs short", () => {
        economist.profile = ECONOMY_BY_DIFFICULTY.easy;
        expect(oil(0, false)).toBeNull();
        expect(oil(50)).toBe("oil-rig");
        addRig(false);
        expect(oil(50)).toBe("oil-tanker");
        addTanker();
        expect(oil(50)).toBeNull();
        expect(oil(0)).toBe("oil-tanker");
        addTanker();
        expect(oil(0)).toBeNull(); // the first rig is still on its way
        world.entities.forEach((entity) => { if (entity.getComponent(MobileMineComponent)) entity.getComponent(MobileMineComponent).unpacked = true; });
        expect(oil(0)).toBe("oil-rig");
        expect(oil(0, false)).toBeNull();
    });

    test("who lays pipes orders tankers only for a rig that stands without one", () => {
        addRig(false);
        expect(oil(0)).toBeNull();
        const [rig] = [...world.entities].filter((entity) => entity.getComponent(MobileMineComponent));
        rig.getComponent(MobileMineComponent).unpacked = true;
        expect(oil(50)).toBe("oil-tanker");
        const post = world.createEntity();
        post.addComponent(new BuildingComponent("pipe", FACTION));
        post.addComponent(new LinePostComponent("pipeline", rig.id, 999, 0, [[1, 1]]));
        expect(oil(50)).toBeNull();
        expect(oil(0)).toBe("oil-rig");
    });

    test("rigs count neither as mines nor their tankers as metal trucks", () => {
        addRig();
        addTanker();
        expect(takeCensus(world, economist.baseSystem, FACTION)).toMatchObject({ mines: [], trucks: 0, rigs: 1, pumping: 1, tankers: 1 });
    });

    test("goes to the nearest free seep in reach", () => {
        const seeps = [["far", 200], ["near", 10], ["next", 30]].map(([id, x]) => ({ id, x, y: 0, amount: 400 }));
        const pick = (taken) => chooseSeep(world, seeps, 0, 0, 48, { side: FACTION, taken })?.siteId ?? null;
        expect(pick()).toBe("near");
        expect(pick(new Set(["near"]))).toBe("next");
        addRig();
        expect(pick(new Set(["next"]))).toBeNull();
    });
});

test("goes on without a step it can't pay for within a minute", () => {
    addBuilding("hq");
    addMine("mining");
    addUnit("mine-truck", new MetalTruckComponent());
    const poor = { steel: 0, concrete: 0 };
    expect(economist.openingStep(takeCensus(world, economist.baseSystem, FACTION), poor, 0)).toEqual({ wait: true });
    expect(economist.openingStep(takeCensus(world, economist.baseSystem, FACTION), poor, SKIP_AFTER_MS)).toEqual({ wait: false });
});

test("saves up and trades for a building of the opening that it still can't pay after ten minutes", () => {
    addBuilding("hq");
    addMine("mining");
    addUnit("mine-truck", new MetalTruckComponent());
    const step = (simTimeMs) => economist.openingStep(takeCensus(world, economist.baseSystem, FACTION), { steel: 60, concrete: 0 }, simTimeMs);
    step(0);
    expect(step(TRADE_AFTER_MS - 1)).toEqual({ wait: false });
    expect(step(TRADE_AFTER_MS)).toEqual({ wait: true });
    expect(economist.lastWantedUnitCosts.concrete).toBeGreaterThan(0);
    expect(step(TRADE_AFTER_MS + 2 * SKIP_AFTER_MS)).toEqual({ wait: false });
});

describe("trade", () => {
    const yard = { id: 7 };
    const trade = (stock) => economist.trade(yard, { food: 8, steel: 12, concrete: 10, "dirty-energy": 8, diesel: 0, ...stock });

    test("puts surplus crystal toward a shortage even with building orders at the last tier", () => {
        economist.baseSystem.currentTierOf = () => 4;
        const stock = { food: 0, steel: 12, concrete: 10, "dirty-energy": 8, diesel: 8, crystal: 40 };
        jest.spyOn(economist, "stockOf").mockReturnValue(stock);
        jest.spyOn(economist, "nextOrder").mockReturnValue({ category: "unit", itemId: "mine-truck" });
        expect(economist.nextCommand(yard, 0, {})).toMatchObject({
            type: "trade_resources", payload: { giveType: "crystal", receiveType: "food", baseId: 7 }
        });
    });

    test("rebalances overflowing diesel or concrete at Tier 3+ even while unit orders remain active", () => {
        economist.baseSystem.currentTierOf = () => 3;
        jest.spyOn(economist, "nextOrder").mockReturnValue({ category: "unit", itemId: "mine-truck" });

        jest.spyOn(economist, "stockOf").mockReturnValue({ food: 12, steel: 12, concrete: 10, "dirty-energy": 8, diesel: 200, copper: 20, crystal: 4 });
        expect(economist.nextCommand(yard, 0, {})).toMatchObject({
            type: "trade_resources", payload: { giveType: "diesel", receiveType: "steel", baseId: 7 }
        });

        economist.stockOf.mockReturnValue({ food: 24, steel: 10, concrete: 160, "dirty-energy": 8, diesel: 30, copper: 20, crystal: 4 });
        expect(economist.nextCommand(yard, 0, {})).toMatchObject({
            type: "trade_resources", payload: { giveType: "concrete", receiveType: "steel", baseId: 7 }
        });
    });

    test("burns diesel when energy runs short, and buys diesel when there is none", () => {
        expect(trade({ "dirty-energy": 5, diesel: 2 })).toEqual({ type: "convert_energy", payload: { mode: "dirty", baseId: 7 } });
        expect(trade({ "dirty-energy": 5, steel: 40 })).toEqual({
            type: "trade_resources", payload: { giveType: "steel", receiveType: "diesel", baseId: 7 }
        });
    });

    test("keeps what it needs itself, unless it has no energy left to make a mine", () => {
        expect(trade({ "dirty-energy": 5, steel: 18 })).toBeNull();
        expect(trade({ "dirty-energy": 0, steel: 18 })?.payload.giveType).toBe("steel");
        expect(trade({ "dirty-energy": 0 })).toBeNull();
    });

    test("gives several batches at once of what lies far above the liked stock, and never more than four", () => {
        const counts = [40, 55, 60, 64, 300].map((concrete) => trade({ food: 0, concrete }).payload);
        expect(counts.map(({ giveType, receiveType }) => `${giveType} > ${receiveType}`)).toEqual(Array(5).fill("concrete > food"));
        expect(counts.map(({ count = 1 }) => count)).toEqual([1, 1, 2, 3, 4]);
        expect(trade({ "dirty-energy": 0, concrete: 300 }).payload.count).toBeUndefined();
    });

    test("does nothing while the base has enough of everything", () => {
        expect(trade({ steel: 90 })).toBeNull();
        expect(getFactionResources(economist.match, FACTION)).toBeDefined();
    });

    test("trades surplus goods for diesel and copper once a vehicle factory stands", () => {
        addBuilding("factory");
        // Before Tier 2 is researched, do not burn steel trading for Tier 2 inputs.
        expect(trade({ steel: 90 })).toBeNull();
        economist.baseSystem.currentTierOf = () => 2;
        expect(trade({ steel: 90 })).toEqual({
            type: "trade_resources", payload: { giveType: "steel", receiveType: "diesel", baseId: 7 }
        });
        expect(trade({ steel: 90, diesel: 4 })).toEqual({
            type: "trade_resources", payload: { giveType: "steel", receiveType: "copper", baseId: 7 }
        });
        expect(trade({ steel: 90, diesel: 4, copper: 3 })).toBeNull();
    });
});

test("orders one food-harvester once a completed farm and factory stand", () => {
    ["hq", "power", "barracks", "refinery", "factory", "farm"].forEach((type) => addBuilding(type));
    addMine("mining");
    addMine("mining");
    addUnit("mine-truck", new MetalTruckComponent());
    addUnit("mine-truck", new MetalTruckComponent());
    addUnit("mine-truck", new MetalTruckComponent());
    economist.executor.isComplete = () => true;
    economist.executor.getNextStep = () => null;
    expect(order()).toEqual({ itemId: "food-harvester", category: "unit" });
});

test("no level has a largest army; the easier two add to theirs more slowly", () => {
    ["hq", "power", "refinery", "barracks", "factory"].forEach((type) => addBuilding(type));
    const armed = [...unitDefs.values()].find(({ weapon }) => weapon).id;
    for (let i = 0; i < 200; i++) addUnit(armed);
    economist.unlocked = new Set(unitDefs.keys());
    const rich = { ...PLENTY, food: 900, steel: 900 };
    const armyOrder = (difficulty, minutes) => {
        economist.profile = ECONOMY_BY_DIFFICULTY[difficulty];
        return economist.armyOrder(takeCensus(world, economist.baseSystem, FACTION), rich, {}, {}, minutes * 60000);
    };
    expect(armyOrder("hard", 0)).not.toBeNull();
    expect(armyOrder("brutal", 0)).not.toBeNull();
    expect(armyOrder("normal", 10)).toBeNull();
    expect(armyOrder("normal", 125)).not.toBeNull();
});

test("uses surplus clean energy for an army order while retaining one in reserve", () => {
    ["hq", "power", "refinery", "barracks", "factory"].forEach(type => addBuilding(type));
    economist.unlocked = new Set(unitDefs.keys());
    const census = takeCensus(world, economist.baseSystem, FACTION);
    const cost = (energy) => {
        const stock = { ...PLENTY, copper: 60, diesel: 60, crystal: 60, "clean-energy": energy };
        const choice = economist.armyOrder(census, stock, {}, {});
        return unitDefs.get(choice.itemId).costs["clean-energy"] || 0;
    };
    expect(cost(3)).toBeGreaterThan(0);
    expect(cost(3)).toBeLessThanOrEqual(2);
    expect(cost(1)).toBe(0);
});

test("burns dirty coal while energy is short, and stops once there is plenty", () => {
    expect(economist.coalOrder({ "dirty-energy": 0 })).toBeNull(); // no plant
    const plant = addBuilding("power");
    expect(economist.coalOrder({ "dirty-energy": 5 })).toBeNull();
    expect(economist.coalOrder({ "dirty-energy": 3 })).toEqual({ type: "burn_coal", payload: { entityId: plant.id, enabled: true } });
    plant.getComponent(BuildingComponent).burnsDirtyCoal = true;
    expect(economist.coalOrder({ "dirty-energy": 3 })).toBeNull();
    expect(economist.coalOrder({ "dirty-energy": 12 })).toBeNull();
    expect(economist.coalOrder({ "dirty-energy": 16 })?.payload.enabled).toBe(false);
});

test("after Tier 2 with 3 scouts and surplus concrete/crystal but no copper, trades for copper instead of spamming scouts (AI42)", () => {
    const yard = addBuilding("hq");
    ["power", "barracks", "refinery", "factory", "farm"].forEach((type) => addBuilding(type));
    addMine("mining");
    addMine("mining");
    addMine("mining");
    addUnit("mine-truck", new MetalTruckComponent());
    addUnit("mine-truck", new MetalTruckComponent());
    addUnit("mine-truck", new MetalTruckComponent());
    addUnit("food-harvester", new MetalTruckComponent());
    addUnit("harvester");
    addUnit("supply-truck");
    for (let i = 0; i < 3; i++) addUnit("wedge-raider-car");
    addUnit("oil-rig", new MobileMineComponent({ unitType: "oil-rig", unpacked: true, state: "unpacked" }));
    economist.executor.isComplete = () => true;
    economist.executor.getNextStep = () => null;
    economist.baseSystem.currentTierOf = () => 2;
    economist.baseSystem.researchedTiersOf = () => [1, 2];
    economist.stockOf = () => ({ food: 25, concrete: 110, steel: 40, diesel: 40, copper: 0, crystal: 40, "dirty-energy": 12, "clean-energy": 0 });
    const cmd = economist.nextCommand(yard, 18 * 60000, { seen: null, hasSeam: false, hasSeep: false });
    expect(cmd).toEqual({
        type: "trade_resources",
        payload: expect.objectContaining({ receiveType: "copper", baseId: yard.id })
    });
});

describe("deeper mines (EC46)", () => {
    const ARMY = 6;
    const RICH = { steel: 100, concrete: 90, diesel: 60, copper: 60 };
    const COSTS = { steel: 40, concrete: 30 };
    let mines;
    beforeEach(() => {
        economist.openingDone = true;
        economist.currentTier = () => 2;
        world.mineDepthSystem = {
            nextOf: (entity) => {
                const mine = entity.getComponent(MobileMineComponent);
                return mine && mine.level < 4 ? { level: mine.level + 1, tier: mine.level + 1, costs: COSTS } : null;
            }
        };
        for (let i = 0; i < ARMY; i++) addUnit("rifle");
        mines = ["steel", "copper"].map((resourceType) => {
            const entity = addMine("unpacked");
            entity.getComponent(MobileMineComponent).resourceType = resourceType;
            return entity;
        });
    });
    const wanted = (stock, knows = { hasSeam: false }) => economist.wantedDig(addBuilding("hq-b"), stock, knows);

    test("the mine whose metal is shortest goes first", () => {
        expect(wanted({ steel: 90, copper: 5 }).id).toBe(mines[1].id);
        expect(wanted({ steel: 5, copper: 60 }).id).toBe(mines[0].id);
    });

    test("one at a time, only with the tier, an army, and as many mines as it wants", () => {
        mines[0].getComponent(MobileMineComponent).deeperMs = 1000;
        expect(wanted(RICH)).toBeNull();
        mines[0].getComponent(MobileMineComponent).deeperMs = 0;
        expect(wanted(RICH)).not.toBeNull();
        economist.profile = { ...economist.profile, maxMines: 3 };
        economist.growthPlan = { ...economist.growthPlan, maxMines: 3 };
        expect(wanted(RICH, { hasSeam: true })).toBeNull();
        economist.currentTier = () => 1;
        expect(wanted(RICH)).toBeNull();
    });

    test("it pays only if something stays in the stock", () => {
        economist.digGoal = { id: mines[0].id, costs: COSTS };
        expect(economist.digOrder({ ...RICH })).toEqual({ type: "dig_deeper", payload: { entityId: mines[0].id } });
        expect(economist.digOrder({ ...RICH, steel: 45 })).toBeNull();
    });

    test("it saves up for some minutes, then spends as usual for as long", () => {
        economist.digGoal = { id: mines[0].id, costs: COSTS };
        expect(economist.digSavings(600000).steel).toBeGreaterThan(40);
        expect(economist.digSavings(600000 + 200000)).toBeNull();
        expect(economist.digSavings(600000 + 400000)).not.toBeNull();
        economist.digGoal = null;
        expect(economist.digSavings(600000)).toBeNull();
    });
});

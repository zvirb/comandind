import fs from "node:fs";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    World
} from "../../../ecs/index.js";
import { MobileMineComponent } from "../../../ecs/economy/MobileMineSystem.js";
import { MetalTruckComponent } from "../../../ecs/economy/MetalTruckSystem.js";
import { createMatchState } from "../../../game/matchState.js";
import { TERRAIN, TILE_FLAGS, TileMap } from "../../../map/TileMap.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { BuildOrderExecutor, selectBuildOrder } from "../../buildOrders/buildOrders.js";
import { BaseEconomist, BUILD_WEIGHTS, resolveBuildWeights } from "../BaseEconomist.js";
import { findDefenceSpot, findSpreadSpot, findWallSpot } from "../basePlacement.js";
import { findExpansionTarget, hasNearFreeSeam } from "../expansionSpot.js";
import { findMcvUnpackSpot } from "../../SkirmishMatchAI.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });

import { resolveForFaction } from "../../../data/gameData.js";

let buildingDefs;
const buildingId = (role, faction) => resolveForFaction(role, "buildings", faction, buildingDefs) || role;
const rosterCounts = (counts, faction) => Object.fromEntries(
    Object.entries(counts).map(([role, count]) => [buildingId(role, faction), count])
);
let unitDefs;

beforeAll(async () => {
    ({ buildings: buildingDefs, units: unitDefs } = await new GameDataLoader({ fetchFn: readData }).loadGameData());
});

function createBaseSystemMock({
    world,
    tileMap = null,
    tier = 1,
    research = null,
    yardState = null,
    fullQueues = false
} = {}) {
    const yard = yardState || { queue: { items: [], length: 0 }, ready: [], sites: [], unitQueues: {} };
    const options = [...buildingDefs.keys()].map((id) => ({
        id,
        unlocked: (buildingDefs.get(id)?.tier || 1) <= tier
    }));
    const unitOptions = [...unitDefs.keys()].map((id) => ({
        id,
        unlocked: (unitDefs.get(id)?.tier || 1) <= tier
    }));
    return {
        world,
        tileMap,
        buildingDefs,
        unitDefs,
        rules: { techTiers: {} },
        yardOf: () => yard,
        yardsOf: () => [...world.entities].filter((e) => e.active && e.getComponent(BuildingComponent)?.buildingType === "hq"),
        lineOf: () => [],
        producersOf: (side, cap) => {
            const want = cap === "build-vehicles" ? "factory" : "barracks";
            return [...world.entities].filter((e) => e.active && e.getComponent(BuildingComponent)?.buildingType === want);
        },
        unitQueueOf: () => ({ items: [], length: fullQueues ? 4 : 0 }),
        needOf: () => ({}),
        currentTierOf: () => tier,
        researchOf: () => research,
        nextResearchOf: () => null,
        optionsOf: () => options,
        unitOptionsOf: () => unitOptions,
        upgradeOptionsOf: () => [],
        failedLately: () => false,
        evaluate: (side, type, tx, ty) => {
            const def = buildingDefs.get(type);
            const w = def?.width || 1;
            const h = def?.height || 1;
            if (!tileMap) return { valid: true };
            const valid = tileMap.inBounds(tx, ty) && tileMap.inBounds(tx + w - 1, ty + h - 1)
                && tileMap.isBuildable(tx, ty, w, h);
            return { valid };
        }
    };
}

function addBuilding(world, type, faction, tx, ty, { constructing = false, dockApproachDir = "south" } = {}) {
    const def = buildingDefs.get(type);
    const w = def?.width || 1;
    const h = def?.height || 1;
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent((tx + w / 2) * 48, (ty + h / 2) * 48));
    const b = new BuildingComponent(type, faction);
    b.constructing = constructing;
    b.footprintWidth = w * 48;
    b.footprintHeight = h * 48;
    b.dockApproachDir = dockApproachDir;
    entity.addComponent(b);
    entity.addComponent(new HealthComponent(500));
    return entity;
}

function addUnit(world, type, faction, x = 0, y = 0, extra = []) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new UnitComponent(type, faction));
    e.addComponent(new HealthComponent(100));
    e.addComponent(new MovementComponent());
    e.addComponent(new CommandComponent());
    for (const c of extra) e.addComponent(c);
    return e;
}

describe("BUILD_WEIGHTS and resolveBuildWeights (AI41 / AI45 hook)", () => {
    test("differentiates UNCC walls/guns, NALF spread/expansion, and GEC tech priority", () => {
        const a = resolveBuildWeights("factionA", "normal");
        const b = resolveBuildWeights("factionB", "normal");
        const c = resolveBuildWeights("factionC", "normal");

        expect(BUILD_WEIGHTS.factions.factionA).toBeDefined();
        expect(a.wallWeight).toBeGreaterThan(c.wallWeight);
        expect(c.wallWeight).toBeGreaterThan(b.wallWeight);
        expect(a.wantedTurrets).toBeGreaterThan(b.wantedTurrets);
        expect(b.wantedTurrets).toBeGreaterThan(c.wantedTurrets);

        expect(b.spreadRadius).toBeGreaterThan(c.spreadRadius);
        expect(c.spreadRadius).toBeGreaterThan(a.spreadRadius);
        expect(b.expansionWeight).toBeGreaterThan(a.expansionWeight);
        expect(b.productionWeight).toBeGreaterThan(c.productionWeight);
        expect(c.techWeight).toBeGreaterThan(a.techWeight);
        expect(a.techWeight).toBeGreaterThan(b.techWeight);

        for (const w of [a, b, c]) {
            expect(w.wantedTurrets).toBeGreaterThanOrEqual(3);
            expect(w.maxMines).toBeGreaterThanOrEqual(4);
            expect(w.maxBases).toBeGreaterThanOrEqual(2);
        }
    });

    test("scales build delays and caps from easy to brutal and accepts AI45 style multipliers", () => {
        const easy = resolveBuildWeights("factionA", "easy");
        const normal = resolveBuildWeights("factionA", "normal");
        const hard = resolveBuildWeights("factionA", "hard");
        const brutal = resolveBuildWeights("factionA", "brutal");

        expect(easy.buildDelayMs).toBeGreaterThan(normal.buildDelayMs);
        expect(normal.buildDelayMs).toBeGreaterThan(hard.buildDelayMs);
        expect(hard.buildDelayMs).toBeGreaterThan(brutal.buildDelayMs);
        expect(easy.maxBases).toBe(1);
        expect(brutal.maxMines).toBeGreaterThan(normal.maxMines);

        const defenderStyle = resolveBuildWeights("factionA", "normal", {
            id: "defender",
            defence: 1.5,
            walls: 2.0,
            expansion: 0.5
        });
        expect(defenderStyle.styleId).toBe("defender");
        expect(defenderStyle.wantedTurrets).toBeGreaterThan(normal.wantedTurrets);
        expect(defenderStyle.wantedWalls).toBeGreaterThan(normal.wantedWalls);
    });
});

describe("BaseEconomist AI41 growth decisions", () => {
    test("prioritises turret immediately when under attack", () => {
        const world = new World();
        const faction = "factionA";
        ["hq", "power", "barracks", "refinery", "factory", "farm"].forEach((t, i) => addBuilding(world, t, faction, i * 6, 0));
        const baseSystem = createBaseSystemMock({ world, tier: 1 });
        const economist = new BaseEconomist({
            world,
            match: createMatchState({ factions: [faction] }),
            baseSystem,
            powerSystem: { powerOf: () => ({ total: { totalProduced: 150, totalConsumed: 90 } }) },
            faction,
            executor: new BuildOrderExecutor({ faction, opening: selectBuildOrder(faction, 1), buildingDefs, unitDefs })
        });
        economist.openingDone = true;
        const census = {
            owned: { hq: 1, power: 1, barracks: 1, refinery: 1, factory: 1, farm: 2 },
            queued: {},
            completed: new Set(["hq", "power", "barracks", "refinery", "factory", "farm"]),
            combatVehicles: 2,
            turrets: 0,
            armyCount: 2
        };
        const order = economist.buildingOrder(census, { food: 40, concrete: 50, steel: 50, "dirty-energy": 10 }, {}, 180000, { underAttack: true });
        expect(order).toEqual({ itemId: buildingId("turret", faction), category: "building" });
    });

    test("builds power-adv, radar, repair, and extra production when unlocked and saturated", () => {
        const world = new World();
        const faction = "factionC";
        ["hq", "power", "barracks", "refinery", "factory", "farm"].forEach((t, i) => addBuilding(world, t, faction, i * 6, 0));
        const baseSystem = createBaseSystemMock({ world, tier: 2, fullQueues: true });
        const economist = new BaseEconomist({
            world,
            match: createMatchState({ factions: [faction] }),
            baseSystem,
            powerSystem: { powerOf: () => ({ total: { totalProduced: 150, totalConsumed: 90 } }) },
            faction,
            executor: new BuildOrderExecutor({ faction, opening: selectBuildOrder(faction, 1), buildingDefs, unitDefs })
        });
        economist.openingDone = true;
        const rich = { food: 80, concrete: 120, steel: 140, diesel: 30, copper: 30, crystal: 20, "dirty-energy": 12, "clean-energy": 4 };
        const baseCensus = {
            owned: { hq: 1, power: 1, barracks: 1, refinery: 1, factory: 1, farm: 2 },
            queued: {},
            completed: new Set(["hq", "power", "barracks", "refinery", "factory", "farm"]),
            combatVehicles: 6,
            turrets: 3,
            armyCount: 10
        };
        baseCensus.owned = rosterCounts(baseCensus.owned, faction);
        baseCensus.completed = new Set(Object.keys(baseCensus.owned));
        expect(economist.buildingOrder(baseCensus, rich, {}, 650000, { hasAttacked: true })).toEqual({ itemId: buildingId("power-adv", faction), category: "building" });

        baseCensus.owned[buildingId("power-adv", faction)] = 1;
        expect(economist.buildingOrder(baseCensus, rich, {}, 650000, { hasAttacked: true })).toEqual({ itemId: buildingId("radar", faction), category: "building" });

        baseCensus.owned[buildingId("radar", faction)] = 1;
        expect(economist.buildingOrder(baseCensus, rich, {}, 650000, { hasAttacked: true })).toEqual({ itemId: buildingId("repair", faction), category: "building" });

        // Once tech/aa/airfield and core turrets stand, allows 2nd factory and 2nd barracks (fixing old barracks >= 1 cap).
        Object.assign(baseCensus.owned, rosterCounts({ "power-adv": 2, turret: 3, repair: 1, tech: 1, "aa-site": 2, airfield: 1, wall: 10 }, faction));
        expect(economist.buildingOrder(baseCensus, rich, {}, 700000, { hasAttacked: true })).toEqual({ itemId: buildingId("factory", faction), category: "building" });

        baseCensus.owned[buildingId("factory", faction)] = 2;
        expect(economist.buildingOrder(baseCensus, rich, {}, 700000, { hasAttacked: true })).toEqual({ itemId: buildingId("barracks", faction), category: "building" });
    });

    test("pre-stages copper/crystal/diesel from surplus once Tier 2 research reaches 80%", () => {
        const world = new World();
        const faction = "factionB";
        addBuilding(world, "hq", faction, 0, 0);
        addBuilding(world, "factory", faction, 6, 0);
        const baseSystem = createBaseSystemMock({
            world,
            tier: 1,
            research: { tier: 2, progressMs: 650000, buildTimeMs: 780000, paused: false }
        });
        const economist = new BaseEconomist({
            world,
            match: createMatchState({ factions: [faction] }),
            baseSystem,
            faction,
            executor: new BuildOrderExecutor({ faction, opening: selectBuildOrder(faction, 1), buildingDefs, unitDefs })
        });
        const cmd = economist.rebalanceSurplus({ id: 1 }, { food: 40, concrete: 60, steel: 150, diesel: 0, copper: 0, crystal: 0, "dirty-energy": 12 }, 4);
        expect(cmd).toEqual({ type: "trade_resources", payload: { giveType: "steel", receiveType: "copper", baseId: 1 } });
    });

    test("starts Tier 3 research without a local rig when diesel is stocked, and caps rebalanceSurplus diesel/food trades", () => {
        const world = new World();
        const faction = "factionC";
        const hq = addBuilding(world, "hq", faction, 0, 0);
        ["power", "barracks", "refinery", "factory", "radar"].forEach((t, i) => addBuilding(world, t, faction, (i + 1) * 6, 0));
        const m = new MobileMineComponent({ unpacked: true, state: "unpacked", resourceType: "steel" });
        addUnit(world, "mobile-mine", faction, 100, 100, [m]);
        addUnit(world, "mine-truck", faction, 100, 140, [new MetalTruckComponent()]);
        for (let i = 0; i < 3; i++) addUnit(world, "rifle", faction, 150, 150, [new CombatComponent()]);
        const baseSystem = createBaseSystemMock({ world, tier: 2 });
        baseSystem.nextResearchOf = () => ({ tier: 3, canStart: true });
        const economist = new BaseEconomist({
            world,
            match: createMatchState({ factions: [faction] }),
            baseSystem,
            faction,
            executor: new BuildOrderExecutor({ faction, opening: selectBuildOrder(faction, 1), buildingDefs, unitDefs })
        });
        economist.openingDone = true;
        const t3 = economist.researchOrder(hq, { food: 20, concrete: 30, steel: 30, diesel: 12, copper: 10, "clean-energy": 1 }, 900000);
        expect(t3).toEqual({ type: "research_tier", payload: { tier: 3, buildingId: hq.id } });

        // Overflow diesel converts to dirty energy below 24, and never trades surplus into capped diesel (>=16) or food (>=34).
        const burn = economist.rebalanceSurplus({ id: hq.id }, { food: 40, concrete: 60, steel: 100, diesel: 50, copper: 30, crystal: 12, "dirty-energy": 12 }, 4);
        expect(burn).toEqual({ type: "convert_energy", payload: { mode: "dirty", baseId: hq.id } });

        const capped = economist.rebalanceSurplus({ id: hq.id }, { food: 35, concrete: 40, steel: 140, diesel: 16, copper: 30, crystal: 12, "dirty-energy": 25 }, 4);
        expect(capped).not.toBeNull();
        expect(["diesel", "food", "crystal"]).not.toContain(capped.payload.receiveType);
    });

    test("orders expansion builder when seams taken/working >= 3 and spends secondary HQ local stock", () => {
        const world = new World();
        const faction = "factionB";
        const yard1 = addBuilding(world, "hq", faction, 2, 2);
        addBuilding(world, "factory", faction, 10, 2);
        for (let i = 0; i < 3; i++) {
            const m = new MobileMineComponent({ unpacked: true, state: "unpacked", resourceType: i === 0 ? "steel" : "concrete" });
            addUnit(world, "mobile-mine", faction, 100 + i * 20, 100, [m]);
        }
        for (let i = 0; i < 5; i++) addUnit(world, "rifle", faction, 150, 150, [new CombatComponent()]);
        addUnit(world, "mine-truck", faction, 100, 140, [new MetalTruckComponent()]);
        const match = createMatchState({ factions: [faction] });
        match.resources[faction]["dirty-energy"] = 10;
        match.bases = { [faction]: [{ id: yard1.id, depots: [{ id: yard1.id, x: 200, y: 200 }], goods: { food: 60, concrete: 60, steel: 80, "dirty-energy": 0 } }] };
        const baseSystem = createBaseSystemMock({ world, tier: 1 });
        const economist = new BaseEconomist({
            world,
            match,
            baseSystem,
            faction,
            executor: new BuildOrderExecutor({ faction, opening: selectBuildOrder(faction, 1), buildingDefs, unitDefs })
        });
        economist.unlocked = new Set(unitDefs.keys());
        const census = {
            owned: { hq: 1, factory: 1 },
            queued: {},
            completed: new Set(["hq", "factory"]),
            mines: [{ isSpent: () => false }, { isSpent: () => false }, { isSpent: () => false }],
            builders: 0,
            yards: 1,
            armyCount: 5
        };
        const expOrder = economist.expansionOrder(census, { food: 60, concrete: 60, steel: 80, "dirty-energy": 12 }, {}, 620000, {
            yardCount: 1,
            hasExpansionSite: true,
            hasAttacked: true
        });
        expect(expOrder).toEqual({ itemId: "builder", category: "unit" });

        // Secondary HQ builds a local refinery first, then local turrets.
        const yard2 = addBuilding(world, "hq", faction, 40, 40);
        match.bases[faction].push({ id: yard2.id, depots: [{ id: yard2.id, x: 42.5 * 48, y: 42.5 * 48 }], goods: { food: 30, concrete: 50, steel: 60, "dirty-energy": 0 } });
        const sec1 = economist.nextSecondaryCommand(yard2, 650000, { hasAttacked: true });
        expect(sec1).toEqual({ type: "build", payload: { itemId: buildingId("refinery", faction), category: "building", buildingId: yard2.id } });
        addBuilding(world, "refinery", faction, 46, 40);
        const sec2 = economist.nextSecondaryCommand(yard2, 660000, { hasAttacked: true });
        expect(sec2).toEqual({ type: "build", payload: { itemId: buildingId("turret", faction), category: "building", buildingId: yard2.id } });
    });
});

describe("basePlacement and expansionSpot (AI41)", () => {
    test("places turrets facing threat spaced apart, walls ahead without roads, and spreads NALF buildings", () => {
        const tileMap = new TileMap({ width: 40, height: 40, tileSize: 48 });
        for (let y = 0; y < 40; y++) {
            for (let x = 0; x < 40; x++) tileMap.setTerrain(x, y, TERRAIN.GROUND);
        }
        tileMap.setTerrain(20, 20, TERRAIN.ROAD);
        const world = new World();
        const faction = "factionB";
        const hq = addBuilding(world, "hq", faction, 12, 12);
        addBuilding(world, "refinery", faction, 12, 20, { dockApproachDir: "south" });
        const baseSystem = createBaseSystemMock({ world, tileMap });
        const targetBase = { depots: [{ id: hq.id, x: 14.5 * 48, y: 14.5 * 48 }] };
        const threat = { x: 35 * 48, y: 14.5 * 48 };

        const gun1 = findDefenceSpot(baseSystem, faction, "turret", targetBase, { towardPoint: threat });
        expect(gun1).not.toBeNull();
        expect(gun1.x).toBeGreaterThan(targetBase.depots[0].x);
        const gun2 = findDefenceSpot(baseSystem, faction, "turret", targetBase, { towardPoint: threat, existingGuns: [gun1], minGunSpacing: 4 });
        expect(gun2).not.toBeNull();
        expect(Math.hypot(gun2.x - gun1.x, gun2.y - gun1.y) / 48).toBeGreaterThanOrEqual(4);

        const wall = findWallSpot(baseSystem, faction, "wall", targetBase, { towardPoint: threat, existingGuns: [gun1] });
        expect(wall).not.toBeNull();
        expect(tileMap.getTerrain(wall.tx, wall.ty)).not.toBe(TERRAIN.ROAD);
        expect(wall.tx).toBeGreaterThanOrEqual(gun1.tx);

        const spread = findSpreadSpot(baseSystem, faction, "barracks", targetBase, { spreadFactor: 1, maxRadius: 13 });
        expect(spread).not.toBeNull();
    });

    test("hasNearFreeSeam and findExpansionTarget enforce >= 26-tile separation and support null probe", () => {
        const tileMap = new TileMap({ width: 90, height: 90, tileSize: 48 });
        for (let y = 0; y < 90; y++) {
            for (let x = 0; x < 90; x++) tileMap.setTerrain(x, y, TERRAIN.GROUND);
        }
        const world = new World();
        const bases = [{ id: 1, depots: [{ id: 1, x: 15 * 48, y: 15 * 48 }] }];
        const nearMines = [{ id: "m1", resourceType: "steel", seamTiles: [{ x: 22, y: 15, amount: 200, maxAmount: 200, pocketId: "p1" }] }];
        const farMines = [{ id: "m2", resourceType: "concrete", seamTiles: [{ x: 55, y: 55, amount: 200, maxAmount: 200, pocketId: "p2" }] }];

        expect(hasNearFreeSeam(world, nearMines, bases, 48, 36)).toBe(true);
        expect(hasNearFreeSeam(world, farMines, bases, 48, 36)).toBe(false);

        const target = findExpansionTarget({
            world,
            tileMap,
            stripMines: farMines,
            bases,
            enemyStart: { x: 80 * 48, y: 80 * 48 },
            side: "factionB",
            builderEntity: null,
            findUnpackSpot: (_entity, _map, opts) => ({
                cx: opts.anchorTx,
                cy: opts.anchorTy,
                x: (opts.anchorTx + 0.5) * 48,
                y: (opts.anchorTy + 0.5) * 48
            })
        });
        expect(target).not.toBeNull();
        expect(Math.hypot(target.x - bases[0].depots[0].x, target.y - bases[0].depots[0].y) / 48).toBeGreaterThanOrEqual(26);
        expect(target.kind).toBe("seam");
    });

    test("findExpansionTarget escapes an impassable 5x5 HQ footprint when using real findMcvUnpackSpot", () => {
        const tileMap = new TileMap({ width: 90, height: 90, tileSize: 48 });
        for (let y = 0; y < 90; y++) {
            for (let x = 0; x < 90; x++) tileMap.setTerrain(x, y, TERRAIN.GROUND);
        }
        // Block the 5x5 HQ footprint around depot (15, 15) as impassable and unbuildable.
        for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) tileMap.setFlag(15 + dx, 15 + dy, TILE_FLAGS.IMPASSABLE | TILE_FLAGS.UNBUILDABLE);
        }
        const world = new World();
        const bases = [{ id: 1, depots: [{ id: 1, x: 15.5 * 48, y: 15.5 * 48 }] }];
        const farMines = [{ id: "m2", resourceType: "concrete", seamTiles: [{ x: 55, y: 55, amount: 200, maxAmount: 200, pocketId: "p2" }] }];

        const target = findExpansionTarget({
            world,
            tileMap,
            stripMines: farMines,
            bases,
            enemyStart: { x: 80 * 48, y: 80 * 48 },
            side: "factionB",
            builderEntity: null,
            findUnpackSpot: findMcvUnpackSpot
        });
        expect(target).not.toBeNull();
        expect(Math.hypot(target.x - bases[0].depots[0].x, target.y - bases[0].depots[0].y) / 48).toBeGreaterThanOrEqual(26);
    });
});

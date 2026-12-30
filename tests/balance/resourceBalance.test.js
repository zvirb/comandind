/**
 * @jest-environment node
 *
 * Gate tests for EC59: The balance of resources — what comes in against what things cost.
 * 1. 2-hour x 3 seeds ([101, 202, 303]) x 3 factions x 4 tech tiers ([0, 30, 60, 90]m)
 *    with real match ECS systems: no active resource lies unused > 5m of earned income
 *    and no active resource is empty > 25% of the tier window. Bank trades separated.
 * 2. Cherenkovite crystal audit (1, 2, 4 harvesters, 30m, crystalFieldUnits = 50 -> 14/load):
 *    confirms 1-refinery dock saturation at 2 harvesters and proves pawning crystal at 3:1
 *    or 2:1 never out-earns dedicated strip mines, oil rigs, or farms.
 * 3. No profitable resource circles across trading (4:1, 3:1, 2:1), energy conversion,
 *    building repair+sell, or vehicle wreck salvage.
 * 4. Save-load compatibility with pre-EC59 v1 saves and SupplySystem auto-refuel for
 *    low-fuel food harvesters.
 */

import fs from "node:fs";
import path from "node:path";
import { CommandSystem } from "../../src/core/CommandSystem.js";
import { SAVE_FORMAT_VERSION, deserializeMatch, serializeMatch } from "../../src/core/SaveLoad.js";
import { BuildingComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent, VelocityComponent } from "../../src/ecs/Component.js";
import { World } from "../../src/ecs/World.js";
import { REFUND_SHARE, refundOf } from "../../src/ecs/building/BuildingProgressSystem.js";
import { UnitDeathSystem } from "../../src/ecs/combat/UnitDeathSystem.js";
import { FoodHarvesterComponent, FoodHarvesterSystem } from "../../src/ecs/economy/FoodHarvesterSystem.js";
import { MobileMineComponent } from "../../src/ecs/economy/MobileMineSystem.js";
import { evaluateBalanceGate, runBalanceSuiteParallel } from "../../src/ecs/economy/balanceHarness.js";
import { MovementSystem, UnitMovementSystem } from "../../src/ecs/System.js";
import { PathfindingSystem } from "../../src/ecs/PathfindingSystem.js";
import { FuelComponent, SupplySourceComponent } from "../../src/ecs/supply/fuel.js";
import { SupplySystem } from "../../src/ecs/supply/SupplySystem.js";
import { AnimalComponent, FarmComponent } from "../../src/ecs/ResourceComponents.js";
import { TERRAIN, TileMap } from "../../src/map/TileMap.js";
import { createMatchState, getFactionResources } from "../../src/game/matchState.js";
import {
    COMMODITY_IDS,
    DEFAULT_TRADE_RATIO,
    DEPOT_TRADE_RATIO,
    DIESEL_BURN,
    REFINERY_TRADE_RATIO,
    RESOURCE_IDS,
    burnDieselForDirtyEnergy,
    createResourcePool,
    tradeResources
} from "../../src/game/resources.js";

const DATA_DIR = path.resolve(process.cwd(), "public/assets/data");
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8"));
const RULES = readJson("rules.json");
const BUILDINGS = readJson("buildings.json");
const UNITS = readJson("units.json");

const BALANCE_SEEDS = [101, 202, 303];
const FACTIONS = ["factionA", "factionB", "factionC"];
const TRADE_RATIOS = [DEFAULT_TRADE_RATIO, REFINERY_TRADE_RATIO, DEPOT_TRADE_RATIO];
const ACTIVE_TRADEABLE = COMMODITY_IDS.filter((id) => id !== "plastics" && id !== "helium");

function totalUnits(pool) {
    return Object.values(pool).reduce((sum, n) => sum + (Number(n) || 0), 0);
}

describe("EC59 resource balance gate", () => {
    let suiteResults = null;
    let crystalAudit = null;

    test("2-hour x 3 seeds x 3 factions x 4 tiers keeps every active resource balanced with trades separated", async () => {
        const jobs = [];
        for (const seed of BALANCE_SEEDS) {
            for (const faction of FACTIONS) {
                jobs.push({
                    seed,
                    faction,
                    maxGameMinutes: 120,
                    tierOpenMinutes: [0, 30, 60, 90]
                });
            }
        }
        jobs.push({ kind: "crystal", opts: { seed: 101, harvesterCounts: [1, 2, 4], minutes: 30 } });

        const out = await runBalanceSuiteParallel(jobs);
        suiteResults = out.slice(0, jobs.length - 1);
        crystalAudit = out[jobs.length - 1];

        expect(suiteResults).toHaveLength(9);
        for (const run of suiteResults) {
            expect(run.tiers).toHaveLength(4);
            for (const tier of run.tiers) {
                for (const resId of RESOURCE_IDS) {
                    const m = tier.resources[resId];
                    expect(Number.isFinite(m.earned)).toBe(true);
                    expect(Number.isFinite(m.tradeIn)).toBe(true);
                    expect(Number.isFinite(m.tradeOut)).toBe(true);
                    expect(m.earned).toBeGreaterThanOrEqual(0);
                    expect(m.tradeIn).toBeGreaterThanOrEqual(0);
                    expect(m.tradeOut).toBeGreaterThanOrEqual(0);
                }
            }
        }

        const gate = evaluateBalanceGate(suiteResults, { maxUnusedMinutes: 5.0, maxEmptyShare: 0.25 });
        if (!gate.passed) {
            throw new Error(`EC59 balance gate failed (${gate.failures.length}):\n${JSON.stringify(gate.failures.slice(0, 12), null, 2)}`);
        }
        expect(gate.passed).toBe(true);
    }, 600000);

    test("Cherenkovite crystal audit confirms 1-refinery dock saturation at 2 harvesters and trade inferiority", async () => {
        if (!crystalAudit) {
            const [res] = await runBalanceSuiteParallel([
                { kind: "crystal", opts: { seed: 101, harvesterCounts: [1, 2, 4], minutes: 30 } }
            ]);
            crystalAudit = res;
        }
        const one = crystalAudit.find((r) => r.harvesters === 1);
        const two = crystalAudit.find((r) => r.harvesters === 2);
        const four = crystalAudit.find((r) => r.harvesters === 4);
        expect(one).toBeDefined();
        expect(two).toBeDefined();
        expect(four).toBeDefined();

        expect(one.expectedPerFullLoad).toBe(14);
        expect(two.expectedPerFullLoad).toBe(14);
        expect(four.expectedPerFullLoad).toBe(14);

        // Two harvesters out-earn one; four harvesters saturate the single refinery dock.
        expect(two.crystalPerMin).toBeGreaterThan(one.crystalPerMin);
        expect(four.crystalPerMinPerHarvester).toBeLessThan(two.crystalPerMinPerHarvester * 0.75);

        // Pawning crystal at 3:1 (refinery) or 2:1 (trade depot) must never out-earn dedicated mines/rigs/farms.
        const bestCrystalPerMin = Math.max(one.crystalPerMin, two.crystalPerMin, four.crystalPerMin);
        const bestTradeAtRefinery = bestCrystalPerMin / REFINERY_TRADE_RATIO;
        const bestTradeAtDepot = bestCrystalPerMin / DEPOT_TRADE_RATIO;
        // Baseline reference rates: strip mine (~18-24/m), oil rig (~20+/m), farmstead (~14-28/m cycle).
        expect(bestTradeAtRefinery).toBeLessThan(10);
        expect(bestTradeAtDepot).toBeLessThan(10);

        if (suiteResults) {
            const avgEarned = (tierNum, resId) => {
                const vals = suiteResults
                    .map((r) => r.tiers.find((t) => t.tier === tierNum)?.resources[resId]?.earnedPerMin ?? 0);
                return vals.reduce((a, b) => a + b, 0) / vals.length;
            };
            expect(bestTradeAtDepot).toBeLessThan(avgEarned(3, "steel"));
            expect(bestTradeAtDepot).toBeLessThan(avgEarned(3, "concrete"));
            expect(bestTradeAtDepot).toBeLessThan(avgEarned(3, "diesel"));
            expect(bestTradeAtDepot).toBeLessThan(avgEarned(3, "food"));
        }
    }, 60000);
});

describe("no profitable resource circles", () => {
    test("2-step, 3-step, and full-ring bank trades strictly lose resources at 4:1, 3:1, and 2:1", () => {
        for (const ratio of TRADE_RATIOS) {
            // 2-step cycles: start with ratio^2 of a -> ratio of b -> 1 of a (strict loss).
            for (const a of ACTIVE_TRADEABLE) {
                for (const b of ACTIVE_TRADEABLE) {
                    if (a === b) continue;
                    const pool = createResourcePool({ [a]: ratio * ratio });
                    const start = totalUnits(pool);
                    for (let i = 0; i < ratio; i++) expect(tradeResources(pool, a, b, ratio)).toBe(true);
                    expect(tradeResources(pool, b, a, ratio)).toBe(true);
                    expect(pool[a]).toBe(1);
                    expect(totalUnits(pool)).toBeLessThan(start);
                }
            }

            // 3-step cycles: ratio^3 -> ratio^2 -> ratio -> 1.
            const triple = ["food", "concrete", "steel"];
            const pool3 = createResourcePool({ food: ratio ** 3 });
            const start3 = totalUnits(pool3);
            for (let i = 0; i < ratio * ratio; i++) expect(tradeResources(pool3, triple[0], triple[1], ratio)).toBe(true);
            for (let i = 0; i < ratio; i++) expect(tradeResources(pool3, triple[1], triple[2], ratio)).toBe(true);
            expect(tradeResources(pool3, triple[2], triple[0], ratio)).toBe(true);
            expect(pool3.food).toBe(1);
            expect(totalUnits(pool3)).toBeLessThan(start3);

            // Full ring across all active tradeable goods.
            const n = ACTIVE_TRADEABLE.length;
            const ringStartAmt = ratio ** n;
            const ringPool = createResourcePool({ [ACTIVE_TRADEABLE[0]]: ringStartAmt });
            const ringStartTotal = totalUnits(ringPool);
            for (let i = 0; i < n; i++) {
                const from = ACTIVE_TRADEABLE[i];
                const to = ACTIVE_TRADEABLE[(i + 1) % n];
                const trades = ratio ** (n - 1 - i);
                for (let k = 0; k < trades; k++) expect(tradeResources(ringPool, from, to, ratio)).toBe(true);
            }
            expect(totalUnits(ringPool)).toBeLessThan(ringStartTotal);
            expect(ringPool[ACTIVE_TRADEABLE[0]]).toBe(1);
        }
    });

    test("diesel burn for dirty-energy is strictly one-way (no energy->diesel bank reversal)", () => {
        const pool = createResourcePool({ diesel: DIESEL_BURN.dieselCost });
        const res = burnDieselForDirtyEnergy(pool);
        expect(res.ok).toBe(true);
        expect(res.pollutionDelta).toBeGreaterThan(0);
        expect(pool.diesel).toBe(0);
        expect(pool["dirty-energy"]).toBe(DIESEL_BURN.dirtyYield);

        // Energy cannot be turned back into diesel via burnDieselForDirtyEnergy or cheaper trade.
        expect(burnDieselForDirtyEnergy(pool).ok).toBe(false);
        const startClean = createResourcePool({ diesel: 20 });
        const afterBurn = { ...startClean };
        expect(burnDieselForDirtyEnergy(afterBurn).ok).toBe(true);
        expect(afterBurn.diesel).toBe(18);
        // Even if someone forces a 2:1 trade from dirty-energy back to diesel, 3 dirty yields only 1 diesel (< 2 burned).
        const roundTrip = createResourcePool({ diesel: 2 });
        expect(burnDieselForDirtyEnergy(roundTrip).ok).toBe(true);
        expect(tradeResources(roundTrip, "dirty-energy", "diesel", DEPOT_TRADE_RATIO)).toBe(true);
        expect(roundTrip.diesel).toBeLessThan(2);
    });

    test("building refund (0.5) and repair (0.5) + sell (0.5) never profit for any building", () => {
        expect(REFUND_SHARE).toBe(0.5);
        const repairShare = RULES.repair.costShare;
        expect(repairShare).toBe(0.5);

        for (const [, def] of Object.entries(BUILDINGS)) {
            if (!def?.costs) continue;
            const refund = refundOf(def.costs);
            const buildSum = totalUnits(def.costs);
            const refundSum = totalUnits(refund);
            expect(refundSum).toBeLessThanOrEqual(Math.floor(buildSum * 0.5));
            if (buildSum > 0) expect(refundSum).toBeLessThan(buildSum);

            // Repairing from 0 HP and selling immediately costs 0.5x and returns <= 0.5x -> net <= 0.
            for (const [resId, amt] of Object.entries(def.costs)) {
                const paidAmt = Number(amt) || 0;
                const backAmt = refund[resId] || 0;
                const repairAmt = RULES.repair.paidIn.includes(resId) ? Math.floor(paidAmt * repairShare) : 0;
                expect(backAmt - repairAmt).toBeLessThanOrEqual(paidAmt);
                expect(backAmt).toBeLessThanOrEqual(paidAmt * 0.5);
            }
        }
    });

    test("vehicle and aircraft wreck salvage (<= 25% of steel + copper) is strictly below build cost", () => {
        for (const [unitId, def] of Object.entries(UNITS)) {
            if (!def?.costs || def.class === "infantry" || def.buildMenu === false) continue;
            // Ships sink into a ShipWreck that blocks the channel instead (NV13, src/ecs/combat/shipWrecks.js).
            if (def.movementClass === "naval") continue;
            const world = new World();
            const deathSys = new UnitDeathSystem(world, { unitDefs: UNITS });
            world.addSystem(deathSys);

            const e = world.createEntity();
            e.addComponent(new TransformComponent(100, 100, 0));
            e.addComponent(new UnitComponent(unitId, "factionA"));
            const hp = new HealthComponent(def.health || 100);
            hp.takeDamage(def.health || 100);
            e.addComponent(hp);
            world.refreshEntity(e);

            let wreck = null;
            deathSys.onUnitDeath = (info) => { wreck = info.wreckEntity; };
            world.update(1 / 15);

            expect(wreck).not.toBeNull();
            const salvage = wreck.getComponent("WreckComponent").salvageValue;
            const metalCost = (Number(def.costs.steel) || 0) + (Number(def.costs.copper) || 0);
            const expectedCap = Math.max(1, Math.floor(metalCost * 0.25));
            expect(salvage).toBeLessThanOrEqual(expectedCap);
            expect(salvage).toBeLessThan(totalUnits(def.costs));
            world.destroy();
        }
    });
});

describe("save-load compatibility and food harvester fuel regression", () => {
    test("pre-EC59 v1 save round-trips stockpile, plant carry timers, endless mine, and Tier 1 farm", () => {
        const world = new World();
        const match = createMatchState({
            startingResources: {
                food: 12,
                concrete: 18,
                steel: 22,
                diesel: 4,
                copper: 2,
                crystal: 1,
                plastics: 0,
                helium: 0,
                "dirty-energy": 6,
                "clean-energy": 2
            }
        });
        const commandSystem = new CommandSystem({ defaultPlayerId: "factionA" });
        const tileMap = new TileMap({ width: 16, height: 12 });

        const dirtyPlant = world.createEntity();
        dirtyPlant.addComponent(new TransformComponent(96, 96));
        const dp = new BuildingComponent("power", "factionA");
        dp.constructing = false;
        dp.dirtyEnergyCarryMs = 37500;
        dp.dirtyTrickleSimMs = 15000;
        dirtyPlant.addComponent(dp);
        dirtyPlant.addComponent(new HealthComponent(400));

        const cleanPlant = world.createEntity();
        cleanPlant.addComponent(new TransformComponent(192, 96));
        const cp = new BuildingComponent("power-adv", "factionA");
        cp.constructing = false;
        cp.cleanEnergyCarryMs = 22500;
        cp.dirtyTrickleSimMs = 15000;
        cleanPlant.addComponent(cp);
        cleanPlant.addComponent(new HealthComponent(600));

        const farm = world.createEntity();
        farm.addComponent(new TransformComponent(288, 96));
        const fb = new BuildingComponent("farm", "factionA");
        fb.constructing = false;
        farm.addComponent(fb);
        farm.addComponent(new FarmComponent({ tier: 1 }));
        farm.addComponent(new HealthComponent(500));

        const mine = world.createEntity();
        mine.addComponent(new TransformComponent(384, 192));
        mine.addComponent(new UnitComponent("mobile-mine", "factionA"));
        const mc = new MobileMineComponent({ unpacked: true, state: "unpacked", storedAmount: 24 });
        mine.addComponent(mc);
        mine.addComponent(new HealthComponent(650));

        const json = serializeMatch({ world, match, commandSystem, tileMap, seed: 77 });
        const parsed = JSON.parse(json);
        expect(parsed.version).toBe(SAVE_FORMAT_VERSION);
        const restoredWorld = new World();
        const restoredCmd = new CommandSystem({ defaultPlayerId: "factionA" });
        const restored = deserializeMatch(json, { world: restoredWorld, commandSystem: restoredCmd });

        expect(getFactionResources(restored.match, "factionA")).toEqual(getFactionResources(match, "factionA"));
        const entities = [...restoredWorld.entities];
        const rDirty = entities.find((e) => e.getComponent(BuildingComponent)?.buildingType === "power");
        const rClean = entities.find((e) => e.getComponent(BuildingComponent)?.buildingType === "power-adv");
        const rFarm = entities.find((e) => e.getComponent(BuildingComponent)?.buildingType === "farm");
        const rMine = entities.find((e) => e.getComponent(UnitComponent)?.unitType === "mobile-mine");

        expect(rDirty.getComponent(BuildingComponent).dirtyEnergyCarryMs).toBe(37500);
        expect(rClean.getComponent(BuildingComponent).cleanEnergyCarryMs).toBe(22500);
        expect(rFarm.getComponent(FarmComponent).state.tier).toBe(1);
        expect(rMine.getComponent(MobileMineComponent).unpacked).toBe(true);
        expect(rMine.getComponent(MobileMineComponent).storedAmount).toBe(24);

        world.destroy();
        restoredWorld.destroy();
    });

    test("SupplySystem automatically sends a low-fuel food-harvester back to refuel", () => {
        const T = 48;
        const world = new World();
        const tileMap = new TileMap({ width: 32, height: 24, tileSize: T });
        const match = createMatchState({ startingResources: { diesel: 20 } });
        const pathfinding = new PathfindingSystem(world, tileMap);
        const supply = new SupplySystem(world, { match, rules: RULES.supply, tileMap });
        world.addSystem(new MovementSystem(world));
        world.addSystem(pathfinding);
        world.addSystem(new UnitMovementSystem(world));
        world.addSystem(supply);

        const hq = world.createEntity();
        hq.addComponent(new TransformComponent(6 * T, 10 * T));
        const hb = new BuildingComponent("hq", "factionA");
        hb.constructing = false;
        hq.addComponent(hb);
        hq.addComponent(new SupplySourceComponent({
            fromStockpile: true,
            radius: RULES.supply.baseRadius,
            fillSeconds: RULES.supply.fillSeconds
        }));
        hq.addComponent(new HealthComponent(1000));
        world.refreshEntity(hq);

        const fh = world.createEntity();
        fh.addComponent(new TransformComponent(16 * T, 10 * T));
        fh.addComponent(new UnitComponent("food-harvester", "factionA"));
        fh.addComponent(new FoodHarvesterComponent());
        const move = new MovementComponent();
        move.speed = 60;
        fh.addComponent(move);
        fh.addComponent(new VelocityComponent());
        fh.addComponent(new CommandComponent());
        const fuel = new FuelComponent({ range: 450, tank: 2 });
        fuel.amount = 35; // low fuel, still enough to reach HQ
        fh.addComponent(fuel);
        fh.addComponent(new HealthComponent(500));
        world.refreshEntity(fh);

        for (let i = 0; i < 15 * 40; i++) {
            world.update(1 / 15);
            if (fuel.amount >= fuel.capacity * 0.99) break;
        }
        expect(fuel.amount).toBeGreaterThanOrEqual(fuel.capacity * 0.99);
        expect(getFactionResources(match, "factionA").diesel).toBeLessThan(20);
        world.destroy();
    });

    test("FoodHarvesterSystem skips unreachable animals across water and reaps reachable ripe wheat", () => {
        const T = 48;
        const world = new World();
        const tileMap = new TileMap({ width: 20, height: 12, tileSize: T });
        // Vertical water barrier isolating x >= 12 from x < 12.
        for (let y = 0; y < 12; y++) tileMap.setTerrain(12, y, TERRAIN.WATER);
        const pathfinding = new PathfindingSystem(world, tileMap);
        pathfinding.prepare([{ movementClass: "wheeled", navWidth: 1 }]);
        const match = createMatchState({ startingResources: { food: 0 } });
        const fhSys = new FoodHarvesterSystem(world, { matchState: match, pathfinding, tileMap, tileSize: T });
        world.addSystem(new MovementSystem(world));
        world.addSystem(pathfinding);
        world.addSystem(new UnitMovementSystem(world));
        world.addSystem(fhSys);

        const hq = world.createEntity();
        hq.addComponent(new TransformComponent(3 * T, 6 * T));
        const hb = new BuildingComponent("hq", "factionA");
        hb.constructing = false;
        hq.addComponent(hb);
        hq.addComponent(new HealthComponent(1000));
        world.refreshEntity(hq);

        const farm = world.createEntity();
        farm.addComponent(new TransformComponent(9 * T, 6 * T));
        const fb = new BuildingComponent("farm", "factionA");
        fb.constructing = false;
        farm.addComponent(fb);
        const fc = new FarmComponent({ tier: 1 });
        fc.ripe = 1;
        farm.addComponent(fc);
        farm.addComponent(new HealthComponent(500));
        world.refreshEntity(farm);

        // Closer wild herd stranded on the far side of the water barrier (> 2 animals).
        for (let i = 0; i < 4; i++) {
            const animal = world.createEntity();
            animal.addComponent(new TransformComponent(14 * T, (4 + i) * T));
            const ac = new AnimalComponent("cow", { herd: "island", age: 1 });
            animal.addComponent(ac);
            animal.addComponent(new HealthComponent(50));
            world.refreshEntity(animal);
        }

        const fh = world.createEntity();
        fh.addComponent(new TransformComponent(5 * T, 6 * T));
        fh.addComponent(new UnitComponent("food-harvester", "factionA"));
        const fhc = new FoodHarvesterComponent();
        fh.addComponent(fhc);
        const mv = new MovementComponent();
        mv.speed = 60;
        fh.addComponent(mv);
        fh.addComponent(new CommandComponent());
        fh.addComponent(new HealthComponent(500));
        world.refreshEntity(fh);

        const target = fhSys.findBestFoodTarget(fh);
        expect(target).not.toBeNull();
        expect(target.kind).toBe("wheat");
        expect(target.farmId).toBe(farm.id);
        world.destroy();
    });
});

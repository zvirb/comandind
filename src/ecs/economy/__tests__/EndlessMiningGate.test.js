/**
 * @jest-environment node
 */
/**
 * Gate tests for EC23: Mines and oil that last the whole match.
 * - 4 hours (240 min) of continuous digging on 5 seeds: no patch or seep stops.
 * - Old save with a spent mine (`seam_depleted`, `depleted: true`, `surface: "rock"`) revives and digs again.
 * - Full store stands still for 30 minutes without backlog burst.
 * - 1 mine + 1 truck vs 1 mine + 2 trucks throughput on real rules.json values.
 * - Fairness by yield per minute (<= 5% across 5 seeds; fails when richness differs despite identical legacy `value`).
 * - Save/load mid-digging with `digCarry` and deterministic replay.
 * - 5-seed AI 45-minute Tier 2 check + income/spending per minute table.
 */

import fs from "node:fs";
import { DEFAULT_SIM_TICK_HZ } from "../../../core/GameLoop.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { createCompetitiveGenerator } from "../../../mapgen/index.js";
import {
    computeStripMineFairness,
    createStripMineSite,
    getPocketYieldPerMinute
} from "../../../map/stripMines.js";
import {
    computeMapFeatureFairness,
    createDieselSeep,
    createMarineOilSeep,
    getOilSeepYieldPerMinute,
    pumpOilSeep
} from "../../../map/mapFeatures.js";
import { runHeadlessMatchesParallel } from "../../../ai/headless/HeadlessMatchRunner.js";
import {
    BuildingComponent,
    CommandComponent,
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
import { HarvesterAISystem } from "../../HarvesterAISystem.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { MetalTruckComponent, MetalTruckSystem } from "../MetalTruckSystem.js";
import { MobileMineComponent, MobileMineSystem, unpackMobileMine } from "../MobileMineSystem.js";
import { TileMap } from "../../../map/TileMap.js";

const rules = JSON.parse(fs.readFileSync("public/assets/data/rules.json", "utf8"));
const miningRules = rules.mining;
const dt = 1 / DEFAULT_SIM_TICK_HZ;
const FIVE_SEEDS = [11, 22, 33, 44, 55];

function spawnMine(world, tx, ty, faction = "factionA", opts = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * 48, (ty + 0.5) * 48));
    e.addComponent(new HealthComponent(650, "heavy"));
    e.addComponent(new UnitComponent("mobile-mine", faction, 0));
    const move = new MovementComponent();
    move.speed = 14;
    e.addComponent(move);
    e.addComponent(new CommandComponent());
    e.addComponent(new MobileMineComponent(opts));
    world.refreshEntity(e);
    return e;
}

function spawnTruck(world, x, y, faction = "factionA") {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new VelocityComponent(0, 0, 70));
    e.addComponent(new UnitComponent("mine-truck", faction, 0));
    const move = new MovementComponent();
    // Without PathfindingSystem, UnitMovementSystem multiplies speed by dt before MovementSystem integrates dt again.
    move.speed = 70 * DEFAULT_SIM_TICK_HZ; // equals real 70 px/s (25 * 2.8 unitSpeedScale)
    move.movementClass = "wheeled";
    move.navWidth = 2;
    e.addComponent(move);
    e.addComponent(new MetalTruckComponent());
    world.refreshEntity(e);
    return e;
}

describe("EC23: Endless mining and oil gate", () => {
    test("four hours of continuous digging and oil pumping on 5 seeds never stop or deplete", async () => {
        for (const seed of FIVE_SEEDS) {
            const map = await createCompetitiveGenerator(2, { seed, width: 64, height: 64 }).generateMap({ seed });
            const site = map.stripMines.find((s) => s.resourceType === "steel");
            const seep = map.dieselSeeps[0];
            const marine = createMarineOilSeep({ x: 8, y: 8 });
            const seam = site.seamTiles[0];
            const expectedYield = getPocketYieldPerMinute(site, seam.pocketId, miningRules);
            const expectedSeepYield = getOilSeepYieldPerMinute(seep, miningRules);
            const expectedMarineYield = getOilSeepYieldPerMinute(marine, miningRules);

            Entity.nextId = 1;
            const world = new World();
            const sys = new MobileMineSystem(world, {
                stripMines: map.stripMines,
                dieselSeeps: map.dieselSeeps,
                rules: miningRules
            });
            world.addSystem(sys);
            const mine = spawnMine(world, seam.x, seam.y);
            const mc = mine.getComponent(MobileMineComponent);
            expect(unpackMobileMine({ entity: mine, world, stripMines: map.stripMines, dieselSeeps: map.dieselSeeps, tx: seam.x, ty: seam.y }).ok).toBe(true);

            let totalDug = 0;
            let minute2Dug = 0;
            let minute240Dug = 0;
            let totalSeep = 0;
            let totalMarine = 0;

            for (let minute = 1; minute <= 240; minute++) {
                let dugThisMin = 0;
                // Advance 30 dig intervals (2000ms each = 60s) per simulated minute; haul whenever cargo nears capacity
                for (let step = 0; step < 30; step++) {
                    world.simTimeMs += miningRules.digIntervalMs;
                    const beforeStep = mc.storedAmount;
                    sys.dig(mine, mc, world.simTimeMs);
                    dugThisMin += mc.storedAmount - beforeStep;
                    if (mc.storedAmount >= miningRules.truck.capacity) {
                        mc.storedAmount = 0;
                        mc.state = "unpacked";
                    }
                }
                totalDug += dugThisMin;
                if (minute === 2) minute2Dug = dugThisMin;
                if (minute === 240) minute240Dug = dugThisMin;

                const sRes = pumpOilSeep(seep, expectedSeepYield);
                const mRes = pumpOilSeep(marine, expectedMarineYield);
                expect(sRes.depleted).toBe(false);
                expect(mRes.depleted).toBe(false);
                totalSeep += sRes.pumped;
                totalMarine += mRes.pumped;
            }

            expect(totalDug).toBeGreaterThanOrEqual(expectedYield * 238);
            expect(Math.abs(minute240Dug - minute2Dug)).toBeLessThanOrEqual(4);
            expect(seam.depleted).toBe(false);
            expect(site.depleted).toBe(false);
            expect(seep.depleted).toBe(false);
            expect(marine.depleted).toBe(false);
            expect(totalSeep).toBe(expectedSeepYield * 240);
            expect(totalMarine).toBe(expectedMarineYield * 240);
        }
    });

    test("an old save with a spent mine revives, heals the seam, and resumes digging", () => {
        const site = createStripMineSite({ id: "steel-old", x: 10, y: 10, resourceType: "steel" });
        const seam = site.seamTiles[0];
        // Simulate pre-EC23 spent mine & depleted bare-rock seam
        seam.amount = 0;
        seam.depleted = true;
        seam.surface = "rock";
        site.depleted = true;

        Entity.nextId = 1;
        const world = new World();
        const mine = spawnMine(world, seam.x, seam.y);
        const mc = mine.getComponent(MobileMineComponent);
        Object.assign(mc, {
            unpacked: true,
            seamTileX: seam.x,
            seamTileY: seam.y,
            stripMineId: site.id,
            pocketId: seam.pocketId,
            resourceType: "steel",
            storedAmount: 0,
            state: "seam_depleted"
        });

        const saved = serializeMatch({ world, stripMines: [site] });
        const restoredWorld = new World();
        const restored = deserializeMatch(saved, { world: restoredWorld });
        const restoredSys = new MobileMineSystem(restoredWorld, { stripMines: restored.stripMines, rules: miningRules });
        restoredWorld.addSystem(restoredSys);
        for (const e of restoredWorld.entities) restoredWorld.refreshEntity(e);

        const loadedMine = [...restoredWorld.entities].find((e) => e.hasComponent(MobileMineComponent));
        const loadedMc = loadedMine.getComponent(MobileMineComponent);
        expect(loadedMc.state).toBe("unpacked");
        expect(loadedMc.isSpent()).toBe(false);

        for (let step = 0; step < 30; step++) {
            restoredWorld.simTimeMs += miningRules.digIntervalMs;
            restoredSys.dig(loadedMine, loadedMc, restoredWorld.simTimeMs);
        }
        expect(loadedMc.storedAmount).toBe(miningRules.storeCapacity);
        expect(restored.stripMines[0].seamTiles[0].depleted).toBe(false);
        expect(restored.stripMines[0].seamTiles[0].surface).toBe("steel");
    });

    test("full store stands still for 30 minutes and resumes cleanly with no backlog burst", () => {
        const site = createStripMineSite({ id: "steel-full", x: 10, y: 10, resourceType: "steel" });
        const seam = site.seamTiles[0];
        Entity.nextId = 1;
        const world = new World();
        const sys = new MobileMineSystem(world, { stripMines: [site], rules: miningRules });
        world.addSystem(sys);
        const mine = spawnMine(world, seam.x, seam.y);
        const mc = mine.getComponent(MobileMineComponent);
        unpackMobileMine({ entity: mine, world, stripMines: [site], tx: seam.x, ty: seam.y });

        // Fill store and sit full for 30 minutes
        for (let i = 0; i < 900; i++) {
            world.simTimeMs += miningRules.digIntervalMs;
            sys.dig(mine, mc, world.simTimeMs);
        }
        expect(mc.storedAmount).toBe(miningRules.storeCapacity);
        expect(mc.state).toBe("full");

        // Truck empties 24 units -> mine does NOT dump 30 minutes of backlog
        mc.storedAmount -= miningRules.truck.capacity;
        mc.state = "unpacked";
        mc.lastDigTime = world.simTimeMs;
        world.simTimeMs += miningRules.digIntervalMs;
        sys.dig(mine, mc, world.simTimeMs);
        expect(mc.storedAmount).toBeLessThanOrEqual(miningRules.storeCapacity - miningRules.truck.capacity + 10);
    });

    test("one mine + two trucks outperform one truck under rules.json tuning", () => {
        const runWith = (truckCount) => {
            const site = createStripMineSite({ id: "steel-rate", x: 30, y: 30, resourceType: "steel" });
            const seam = site.seamTiles[0];
            Entity.nextId = 1;
            const match = createMatchState({ startingResources: { ...rules.startingResources, steel: 0 } });
            const world = new World();
            world.addSystem(new MovementSystem(world));
            world.addSystem(new UnitMovementSystem(world));
            const harvAI = new HarvesterAISystem(world, null, null, { matchState: match, updateInterval: 100 });
            world.addSystem(harvAI);
            world.addSystem(new MobileMineSystem(world, { stripMines: [site], rules: miningRules }));
            world.addSystem(new MetalTruckSystem(world, { matchState: match, harvesterAISystem: harvAI, rules: miningRules }));

            // Refinery 18 tiles away from seam (positive map coordinates)
            const ref = world.createEntity();
            ref.addComponent(new TransformComponent((seam.x - 18) * 48, seam.y * 48));
            ref.addComponent(new BuildingComponent("refinery", "factionA", 2000));
            world.refreshEntity(ref);

            const mine = spawnMine(world, seam.x, seam.y);
            unpackMobileMine({ entity: mine, world, stripMines: [site], tx: seam.x, ty: seam.y });
            const trucks = [];
            for (let i = 0; i < truckCount; i++) {
                trucks.push(spawnTruck(world, (seam.x - 14 + i * 2) * 48, seam.y * 48));
            }

            const startSteel = getFactionResources(match, "factionA").steel;
            for (let i = 0; i < 180 * DEFAULT_SIM_TICK_HZ; i++) world.update(dt);
            const gained = getFactionResources(match, "factionA").steel - startSteel;
            if (gained === 0) {
                const mc = mine.getComponent(MobileMineComponent);
                const tc = trucks[0].getComponent(MetalTruckComponent);
                const tr = trucks[0].getComponent(TransformComponent);
                throw new Error(`No steel delivered! mine=${mc.state}/${mc.storedAmount} truck=${tc.state}/${tc.currentLoad} at (${Math.round(tr.x)},${Math.round(tr.y)}) ref=(${(seam.x - 18) * 48},${seam.y * 48})`);
            }
            return gained / 3;
        };

        const oneTruckPerMin = runWith(1);
        const twoTrucksPerMin = runWith(2);
        expect(oneTruckPerMin).toBeGreaterThan(20);
        expect(twoTrucksPerMin).toBeGreaterThan(oneTruckPerMin);
    });

    test("fairness compares yield per minute, not legacy value", async () => {
        for (const seed of FIVE_SEEDS) {
            const map = await createCompetitiveGenerator(2, { seed, width: 64, height: 64 }).generateMap({ seed });
            const sf = computeStripMineFairness(map.stripMines, map.startingPositions, 5, { miningRules });
            const ff = computeMapFeatureFairness(
                { dieselSeeps: map.dieselSeeps, marineOilSeeps: map.marineOilSeeps, wildHerds: map.wildHerds },
                map.startingPositions,
                5,
                { miningRules }
            );
            expect(sf.fair).toBe(true);
            expect(ff.fair).toBe(true);
        }

        // Identical legacy `value`, unequal richness -> MUST fail fairness by yield/min
        const weakA = createStripMineSite({ id: "s0", x: 10, y: 10, resourceType: "steel", amount: 110, ownerPlayerId: 0 });
        const concA = createStripMineSite({ id: "c0", x: 10, y: 30, resourceType: "concrete", amount: 110, ownerPlayerId: 0 });
        const strongB = createStripMineSite({ id: "s1", x: 50, y: 10, resourceType: "steel", amount: 300, ownerPlayerId: 1 });
        const concB = createStripMineSite({ id: "c1", x: 50, y: 30, resourceType: "concrete", amount: 300, ownerPlayerId: 1 });
        strongB.value = weakA.value;
        concB.value = concA.value;
        const bad = computeStripMineFairness([weakA, concA, strongB, concB], [{ playerId: 0 }, { playerId: 1 }], 5, { miningRules });
        expect(bad.fair).toBe(false);

        const d0 = createDieselSeep({ id: "d0", x: 10, y: 10, amount: 120, ownerPlayerId: 0 });
        const d1 = createDieselSeep({ id: "d1", x: 40, y: 10, amount: 400, ownerPlayerId: 1 });
        d1.value = d0.value;
        const badDiesel = computeMapFeatureFairness({ dieselSeeps: [d0, d1] }, [{ playerId: 0 }, { playerId: 1 }], 5, { miningRules });
        expect(badDiesel.diesel.ok).toBe(false);
    });

    test("save/load mid-digging preserves digCarry and reproduces identical state", () => {
        const site = createStripMineSite({ id: "steel-save", x: 10, y: 10, resourceType: "steel", amount: 180 });
        const seam = site.seamTiles[0];
        Entity.nextId = 1;
        const worldA = new World();
        const sysA = new MobileMineSystem(worldA, { stripMines: [site], rules: miningRules });
        worldA.addSystem(sysA);
        const mineA = spawnMine(worldA, seam.x, seam.y);
        const mcA = mineA.getComponent(MobileMineComponent);
        unpackMobileMine({ entity: mineA, world: worldA, stripMines: [site], tx: seam.x, ty: seam.y });

        for (let i = 0; i < 7; i++) {
            worldA.simTimeMs += miningRules.digIntervalMs;
            sysA.dig(mineA, mcA, worldA.simTimeMs);
        }
        const saved = serializeMatch({ world: worldA, stripMines: [site] });
        const worldB = new World();
        const loaded = deserializeMatch(saved, { world: worldB });
        const sysB = new MobileMineSystem(worldB, { stripMines: loaded.stripMines, rules: miningRules });
        worldB.addSystem(sysB);
        for (const e of worldB.entities) worldB.refreshEntity(e);
        const mineB = [...worldB.entities].find((e) => e.hasComponent(MobileMineComponent));
        const mcB = mineB.getComponent(MobileMineComponent);

        for (let i = 0; i < 15; i++) {
            worldA.simTimeMs += miningRules.digIntervalMs;
            worldB.simTimeMs += miningRules.digIntervalMs;
            sysA.dig(mineA, mcA, worldA.simTimeMs);
            sysB.dig(mineB, mcB, worldB.simTimeMs);
        }
        expect(mcB.storedAmount).toBe(mcA.storedAmount);
        expect(mcB.digCarry).toBeCloseTo(mcA.digCarry, 6);
        expect(mcB.yieldPerMinute).toBe(mcA.yieldPerMinute);
    });

    test("save/load while a mine-truck is mid-route on a PathfindingSystem path stays exact", () => {
        const buildWorld = () => {
            const site = createStripMineSite({ id: "steel-route", x: 26, y: 20, resourceType: "steel" });
            const seam = site.seamTiles[0];
            const tileMap = new TileMap({ width: 48, height: 48, tileSize: 48 });
            const match = createMatchState({ startingResources: { ...rules.startingResources, steel: 0 } });
            Entity.nextId = 1;
            const world = new World();
            world.addSystem(new MovementSystem(world));
            const pathfinding = new PathfindingSystem(world, tileMap);
            world.addSystem(pathfinding);
            const harvAI = new HarvesterAISystem(world, null, tileMap, { matchState: match });
            world.addSystem(harvAI);
            world.addSystem(new MobileMineSystem(world, { stripMines: [site], rules: miningRules }));
            const truckSys = new MetalTruckSystem(world, { matchState: match, harvesterAISystem: harvAI, rules: miningRules });
            world.addSystem(truckSys);

            const ref = world.createEntity();
            ref.addComponent(new TransformComponent(10 * 48, 20 * 48));
            ref.addComponent(new BuildingComponent("refinery", "factionA", 2000));
            world.refreshEntity(ref);

            const mine = spawnMine(world, seam.x, seam.y);
            unpackMobileMine({ entity: mine, world, stripMines: [site], tx: seam.x, ty: seam.y });
            const mc = mine.getComponent(MobileMineComponent);
            mc.storedAmount = miningRules.storeCapacity;

            const truck = world.createEntity();
            truck.addComponent(new TransformComponent(14 * 48, 20 * 48));
            truck.addComponent(new VelocityComponent(0, 0, 70));
            truck.addComponent(new UnitComponent("mine-truck", "factionA", 0));
            const move = new MovementComponent();
            move.speed = 70;
            move.movementClass = "wheeled";
            move.navWidth = 2;
            truck.addComponent(move);
            truck.addComponent(new MetalTruckComponent());
            world.refreshEntity(truck);

            return { world, match, tileMap, pathfinding, truckSys, site, truckId: truck.id };
        };

        // Run A: uninterrupted 45s
        const a = buildWorld();
        for (let i = 0; i < 45 * DEFAULT_SIM_TICK_HZ; i++) a.world.update(dt);
        const truckA = a.world.getEntityById(a.truckId).getComponent(TransformComponent);
        const steelA = getFactionResources(a.match, "factionA").steel;

        // Run B: run 5s (truck mid-route on PathfindingSystem path), save, restore, run remaining 40s
        const b = buildWorld();
        for (let i = 0; i < 5 * DEFAULT_SIM_TICK_HZ; i++) b.world.update(dt);
        const truckMid = b.world.getEntityById(b.truckId);
        expect(truckMid.getComponent(MovementComponent).isMoving).toBe(true);
        expect(truckMid.getComponent(MovementComponent).path.length).toBeGreaterThan(0);

        const saved = serializeMatch({
            world: b.world,
            match: b.match,
            tileMap: b.tileMap,
            stripMines: [b.site],
            meta: { pathfinding: b.pathfinding.toJSON() }
        });

        const cWorld = new World();
        cWorld.addSystem(new MovementSystem(cWorld));
        const cTileMap = TileMap.fromJSON(JSON.parse(saved).tileMap);
        const cPath = new PathfindingSystem(cWorld, cTileMap);
        cWorld.addSystem(cPath);
        const cHarvAI = new HarvesterAISystem(cWorld, null, cTileMap, { matchState: null });
        cWorld.addSystem(cHarvAI);
        const loaded = deserializeMatch(saved, { world: cWorld });
        cHarvAI.matchState = loaded.match;
        cWorld.addSystem(new MobileMineSystem(cWorld, { stripMines: loaded.stripMines, rules: miningRules }));
        const cTruckSys = new MetalTruckSystem(cWorld, { matchState: loaded.match, harvesterAISystem: cHarvAI, rules: miningRules });
        cWorld.addSystem(cTruckSys);
        cPath.restoreFromJSON(loaded.meta.pathfinding);

        for (let i = 0; i < 40 * DEFAULT_SIM_TICK_HZ; i++) cWorld.update(dt);
        const truckC = cWorld.getEntityById(b.truckId).getComponent(TransformComponent);
        const steelC = getFactionResources(loaded.match, "factionA").steel;

        expect(truckC.x).toBe(truckA.x);
        expect(truckC.y).toBe(truckA.y);
        expect(steelC).toBe(steelA);
    });

    test("5-seed AI matches: at least 4 of 5 reach Tier 2 within 45 minutes (reports income/min & spend/min)", async () => {
        const results = await runHeadlessMatchesParallel(FIVE_SEEDS.map((seed) => ({
            seed,
            mapTiles: 72,
            maxGameMinutes: 45,
            stopAfterTier2Minutes: 12,
            factions: ["factionA", "factionB"]
        })));
        const rows = [];
        let reachedTier2 = 0;
        for (const res of results) {
            const mins = Math.max(0.1, res.durationMs / 60000);
            const a = res.stats.factionA;
            const b = res.stats.factionB;
            const eitherT2 = a.tier2ReachedAtMs !== null || b.tier2ReachedAtMs !== null;
            if (eitherT2) reachedTier2++;
            rows.push({
                seed: res.seed,
                durationMin: mins.toFixed(1),
                aIncPerMin: (a.resourcesGathered / mins).toFixed(1),
                aSpendPerMin: (a.resourcesSpent / mins).toFixed(1),
                bIncPerMin: (b.resourcesGathered / mins).toFixed(1),
                bSpendPerMin: (b.resourcesSpent / mins).toFixed(1),
                aT2Min: a.tier2ReachedAtMs !== null ? (a.tier2ReachedAtMs / 60000).toFixed(1) : "—",
                bT2Min: b.tier2ReachedAtMs !== null ? (b.tier2ReachedAtMs / 60000).toFixed(1) : "—",
                outcome: res.outcome
            });
        }
        const table = [
            "| Seed | Min | A inc/m | A spend/m | A T2 | B inc/m | B spend/m | B T2 | Outcome |",
            "| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |",
            ...rows.map((r) => `| ${r.seed} | ${r.durationMin} | ${r.aIncPerMin} | ${r.aSpendPerMin} | ${r.aT2Min} | ${r.bIncPerMin} | ${r.bSpendPerMin} | ${r.bT2Min} | ${r.outcome} |`)
        ].join("\n");
        process.stderr.write(`\nEC23 5-seed AI table:\n${table}\n`);
        expect(reachedTier2).toBeGreaterThanOrEqual(4);
    }, 300000);
});

/**
 * @jest-environment node
 */

import {
    TRAFFIC_SHORT_MATCH_LIMITS,
    TRAFFIC_SHORT_MATCH_SPEC,
    TrafficMonitor,
    assertTrafficLimits,
    evaluateTrafficLimits,
    runTrafficBatchParallel,
    runTrafficMatch
} from "../src/ai/headless/trafficCheck.js";
import { COMMAND_TYPES } from "../src/core/CommandSystem.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../src/ecs/Component.js";
import { HarvesterComponent } from "../src/ecs/ResourceComponents.js";
import { World } from "../src/ecs/World.js";
import { FuelComponent } from "../src/ecs/supply/fuel.js";
import { DEFAULT_TILE_SIZE, TERRAIN, TileMap } from "../src/map/TileMap.js";

function createSyntheticHarness(width = 16, height = 16) {
    const tileMap = new TileMap({ width, height, tileSize: DEFAULT_TILE_SIZE });
    tileMap.terrain.fill(TERRAIN.GROUND);
    const world = new World();
    const dockQueues = new Map();
    const repairStates = new Map();
    const monitor = new TrafficMonitor({
        world,
        tileMap,
        pathfindingSystem: null,
        harvesterSystem: { dockQueues },
        repairSystem: { states: repairStates },
        buildingDefs: new Map([["wall", { isWall: true }], ["hq", { isWall: false }]])
    });
    return { world, tileMap, dockQueues, repairStates, monitor };
}

function addUnit(world, {
    unitType = "light-tank",
    faction = "player1",
    x = 2.5 * DEFAULT_TILE_SIZE,
    y = 2.5 * DEFAULT_TILE_SIZE,
    targetX = 10.5 * DEFAULT_TILE_SIZE,
    targetY = 2.5 * DEFAULT_TILE_SIZE,
    isMoving = true
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new UnitComponent(unitType, faction));
    e.addComponent(new HealthComponent(100));
    const move = new MovementComponent();
    move.speed = 80;
    if (isMoving) move.setTarget(targetX, targetY);
    e.addComponent(move);
    e.addComponent(new CombatComponent(10, 200, 1));
    e.addComponent(new CommandComponent());
    world.refreshEntity(e);
    return e;
}

function sampleSeconds(monitor, count, startSec = 0) {
    for (let i = 0; i < count; i++) {
        monitor.sample((startSec + i) * 1000);
    }
}

describe("QA27 TrafficMonitor classifications", () => {
    test("flags a moving unit that advances less than half a tile in 10 s", () => {
        const { world, monitor } = createSyntheticHarness();
        const tank = addUnit(world, { unitType: "light-tank", faction: "player1" });

        sampleSeconds(monitor, 12);
        const report = monitor.finalize();

        expect(report.stuck.events).toBe(1);
        expect(report.stuck.incidents[0].entityId).toBe(tank.id);
        expect(report.stuck.incidents[0].who).toBe(`light-tank#${tank.id} (player1)`);
        expect(report.stuck.incidents[0].tx).toBe(2);
        expect(report.stuck.incidents[0].ty).toBe(2);
        expect(report.stuck.incidents[0].durationSec).toBeGreaterThanOrEqual(10);
        expect(report.stuck.incidents[0].stoodAgainst).toBeTruthy();
        world.destroy();
    });

    test("excludes firing, harvesting/unloading, dock-queued, unpacking, and out-of-fuel units", () => {
        const { world, dockQueues, monitor } = createSyntheticHarness();

        // Firing unit
        const shooter = addUnit(world, { unitType: "rifle", x: 1.5 * 48, y: 1.5 * 48 });
        // Harvesting unit
        const harvester = addUnit(world, { unitType: "harvester", x: 3.5 * 48, y: 1.5 * 48 });
        const hc = new HarvesterComponent();
        hc.state = "harvesting";
        harvester.addComponent(hc);
        world.refreshEntity(harvester);
        // Unloading unit
        const unloader = addUnit(world, { unitType: "harvester", x: 5.5 * 48, y: 1.5 * 48 });
        const uc = new HarvesterComponent();
        uc.state = "unloading";
        unloader.addComponent(uc);
        world.refreshEntity(unloader);
        // Dock-queued unit beside a working refinery
        const refinery = world.createEntity();
        refinery.addComponent(new TransformComponent(7.5 * 48, 3.5 * 48));
        const rb = new BuildingComponent("refinery", "player1");
        rb.footprintWidth = 2 * 48;
        rb.footprintHeight = 2 * 48;
        refinery.addComponent(rb);
        world.refreshEntity(refinery);
        dockQueues.set(refinery.id, { active: unloader.id });
        const queued = addUnit(world, { unitType: "harvester", x: 7.5 * 48, y: 5.5 * 48 });
        const qc = new HarvesterComponent();
        qc.state = "queued_for_dock";
        qc.homeRefineryId = refinery.id;
        queued.addComponent(qc);
        world.refreshEntity(queued);
        // Unpacking unit
        const unpacker = addUnit(world, { unitType: "mobile-mine", x: 9.5 * 48, y: 1.5 * 48 });
        unpacker.getComponent(CommandComponent).currentCommand = "deploy";
        // Stranded out-of-fuel unit
        const dry = addUnit(world, { unitType: "light-tank", x: 11.5 * 48, y: 1.5 * 48 });
        const fuel = new FuelComponent({ range: 100 });
        fuel.amount = 0;
        fuel.stranded = true;
        dry.addComponent(fuel);
        world.refreshEntity(dry);

        for (let s = 0; s < 14; s++) {
            shooter.getComponent(CombatComponent).lastAttackTime = s * 1000;
            monitor.sample(s * 1000);
        }
        const report = monitor.finalize();

        expect(report.stuck.events).toBe(0);
        world.destroy();
    });

    test("detects a unit inside a blocking building while exempting unloading harvesters at home", () => {
        const { world, tileMap, monitor } = createSyntheticHarness();
        const hq = world.createEntity();
        hq.addComponent(new TransformComponent(4.5 * 48, 4.5 * 48));
        const hqB = new BuildingComponent("hq", "player1");
        hqB.footprintWidth = 2 * 48;
        hqB.footprintHeight = 2 * 48;
        hqB.blocksGround = true;
        hq.addComponent(hqB);
        world.refreshEntity(hq);
        tileMap.setBuildingOccupancy(hq.id, 4, 4, 2, 2);

        const trapped = addUnit(world, {
            unitType: "rifle",
            x: 4.5 * 48,
            y: 4.5 * 48,
            isMoving: false
        });
        const unloading = addUnit(world, {
            unitType: "harvester",
            x: 5.5 * 48,
            y: 4.5 * 48,
            isMoving: false
        });
        const hc = new HarvesterComponent();
        hc.state = "unloading";
        hc.homeRefineryId = hq.id;
        unloading.addComponent(hc);
        world.refreshEntity(unloading);

        sampleSeconds(monitor, 4);
        const report = monitor.finalize();

        expect(report.insideBuilding.events).toBe(1);
        expect(report.insideBuilding.incidents[0].entityId).toBe(trapped.id);
        expect(report.insideBuilding.incidents[0].buildingType).toBe("hq");
        world.destroy();
    });
});

describe("QA27 real-match traffic gates", () => {
    test("fails and names the unit when a unit is walled in on purpose", async () => {
        let trappedId = null;
        let trappedTile = null;

        const result = await runTrafficMatch({
            seed: 7,
            players: 2,
            minutes: 0.4,
            mapTiles: 64,
            setupHook: ({ tileMap, commandSystem, entityFactory, skirmishAI, gameData }) => {
                // Keep player1 from overwriting our test order.
                skirmishAI.controllers = skirmishAI.controllers.filter((c) => c.playerId !== "player1");
                const ts = tileMap.tileSize;
                // Find a clear 3x3 patch near center plus an open destination tile east of it.
                let chosen = null;
                for (let cy = 22; cy <= 42 && !chosen; cy++) {
                    for (let cx = 22; cx <= 42 && !chosen; cx++) {
                        let ok = true;
                        for (let dy = -1; dy <= 1 && ok; dy++) {
                            for (let dx = -1; dx <= 1 && ok; dx++) {
                                if (!tileMap.isPassable(cx + dx, cy + dy, "infantry") || tileMap.getBuildingAt(cx + dx, cy + dy) > 0) {
                                    ok = false;
                                }
                            }
                        }
                        if (ok && tileMap.isPassable(cx + 6, cy, "infantry")) {
                            chosen = { cx, cy };
                        }
                    }
                }
                expect(chosen).not.toBeNull();
                const { cx, cy } = chosen;
                trappedTile = { cx, cy };

                const unit = entityFactory.createUnit("rifle", (cx + 0.5) * ts, (cy + 0.5) * ts, "player1");
                expect(unit).toBeTruthy();
                trappedId = unit.id;

                const wallDef = gameData.buildings.get("wall");
                expect(wallDef).toBeTruthy();
                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        if (dx === 0 && dy === 0) continue;
                        entityFactory.createBuilding("wall", (cx + dx + 0.5) * ts, (cy + dy + 0.5) * ts, "player1");
                    }
                }

                commandSystem.enqueue(
                    COMMAND_TYPES.MOVE,
                    { entityIds: [unit.id], x: (cx + 6.5) * ts, y: (cy + 0.5) * ts },
                    { tick: 1, playerId: "player1" }
                );
            }
        });

        expect(result.stuck.events).toBeGreaterThanOrEqual(1);
        const strictLimits = {
            maxStuckEvents: 0,
            maxStuckOver30s: 0,
            maxLostUnitSec: 0,
            maxInsideBuildingEvents: 0,
            maxMovingNoWayEvents: 99
        };
        const evaluation = evaluateTrafficLimits(result, strictLimits);
        expect(evaluation.passed).toBe(false);
        expect(() => assertTrafficLimits(result, strictLimits)).toThrow(
            new RegExp(`rifle#${trappedId} \\(player1\\) at \\(${trappedTile.cx},${trappedTile.cy}\\).*wall`)
        );
    }, 60000);

    test("short real-match ratchet gate stays within measured limits in under 60 s", async () => {
        const t0 = Date.now();
        const [result] = await runTrafficBatchParallel([TRAFFIC_SHORT_MATCH_SPEC], { concurrency: 1 });
        const elapsedMs = Date.now() - t0;

        expect(elapsedMs).toBeLessThan(60000);
        assertTrafficLimits(result, TRAFFIC_SHORT_MATCH_LIMITS);
    }, 60000);
});

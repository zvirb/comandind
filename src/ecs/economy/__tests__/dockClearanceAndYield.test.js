/**
 * Gate tests for U45: Trucks clear the dock, and idle vehicles make room.
 * Covers Do #1–#5 plus the 15-minute 10-hauler busy-refinery stress gate,
 * seed determinism, and mid-match SaveLoad round-trip.
 * @jest-environment node
 */

import fs from "node:fs";
import { DEFAULT_SIM_TICK_HZ } from "../../../core/GameLoop.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { createMatchState } from "../../../game/matchState.js";
import { TERRAIN, TILE_FLAGS, TileMap } from "../../../map/TileMap.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    Entity,
    HealthComponent,
    MovementComponent,
    MovementSystem,
    TransformComponent,
    UnitComponent,
    UnitMovementSystem,
    VelocityComponent,
    World,
    CombatSystem
} from "../../index.js";
import { EntityFactory } from "../../EntityFactory.js";
import { HarvesterAISystem } from "../../HarvesterAISystem.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { HarvesterComponent, ResourceNodeComponent } from "../../ResourceComponents.js";
import { VehicleClearanceSystem } from "../../VehicleClearanceSystem.js";
import { BaseBuildingSystem } from "../../building/BaseBuildingSystem.js";
import { PLACEMENT_REASONS } from "../../building/placementRules.js";
import { WreckComponent } from "../../combat/UnitDeathSystem.js";
import { STANCES } from "../../combat/stances.js";
import { DEPLOY_REASONS, canDeployMcv, deployMcvToYard } from "../../deploy/McvDeploySystem.js";
import { SupplySystem } from "../../supply/SupplySystem.js";
import { FuelComponent, SupplySourceComponent } from "../../supply/fuel.js";
import { MetalTruckComponent, MetalTruckSystem } from "../MetalTruckSystem.js";
import { MobileMineComponent } from "../MobileMineSystem.js";
import { beginDockExit, stepDockExit, waitBesideDock } from "../dockAccess.js";
import {
    collectKeepClearZones,
    dockRectTilesOfBuilding,
    isForbiddenParkingSpot,
    zoneAtWorldPoint
} from "../../keepClearZones.js";
import { STUCK_MS } from "../stuckHaulers.js";

const T = 48;
const DT = 1 / DEFAULT_SIM_TICK_HZ;
let gameData;

beforeAll(async () => {
    const fetchFn = async (url) => ({
        ok: true,
        json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
    });
    gameData = await new GameDataLoader({ fetchFn }).loadGameData();
});

function createSim(width = 64, height = 64, { withCombat = true, withSupply = true, withClearance = true } = {}) {
    Entity.nextId = 1;
    const tileMap = new TileMap({ width, height, tileSize: T });
    const world = new World();
    const match = createMatchState();
    match.resources.factionA.diesel = 5000;
    match.resources.factionA.crystal = 5000;
    match.resources.factionA.steel = 5000;
    match.resources.factionA.copper = 5000;
    match.resources.factionA.concrete = 5000;
    match.resources.factionA.clean_energy = 5000;

    const factory = new EntityFactory(world, gameData, null, { headless: true });
    const pathfinding = new PathfindingSystem(world, tileMap);
    const harvesterAI = new HarvesterAISystem(world, null, tileMap, { matchState: match, pathfinding });
    const truckSystem = new MetalTruckSystem(world, {
        matchState: match,
        harvesterAISystem: harvesterAI,
        pathfinding,
        tileSize: T,
        rules: gameData.rules?.mining
    });
    const supplySystem = withSupply
        ? new SupplySystem(world, { match, rules: gameData.rules.supply, tileMap, tileSize: T })
        : null;
    const notices = [];
    const clearance = withClearance
        ? new VehicleClearanceSystem(world, {
            tileMap,
            pathfinding,
            harvesterAISystem: harvesterAI,
            supplySystem,
            onNotice: (side, message, detail) => notices.push({ side, message, detail })
        })
        : null;

    const systems = [
        new MovementSystem(world),
        pathfinding,
        new UnitMovementSystem(world),
        ...(supplySystem ? [supplySystem] : []),
        ...(withCombat ? [new CombatSystem(world)] : []),
        harvesterAI,
        truckSystem,
        ...(clearance ? [clearance] : [])
    ];
    for (const sys of systems) world.addSystem(sys);

    const put = (xTiles, yTiles, ...components) => {
        const e = world.createEntity();
        e.addComponent(new TransformComponent(xTiles * T, yTiles * T));
        for (const c of components) e.addComponent(c);
        return world.refreshEntity(e) ?? e;
    };

    const building = (type, xTiles, yTiles, faction = "factionA", wTiles = 4, hTiles = 4, extra = {}) => {
        const b = new BuildingComponent(type, faction, 1000);
        b.footprintWidth = wTiles * T;
        b.footprintHeight = hTiles * T;
        b.constructing = false;
        b.powered = true;
        Object.assign(b, extra);
        return put(xTiles, yTiles, new HealthComponent(2000), b);
    };

    const vehicle = (type, xTiles, yTiles, {
        faction = "factionA",
        navWidth = 2,
        speed = 70,
        movementClass = "wheeled",
        withFuel = false,
        fuelAmount = 200,
        damage = 0,
        range = 0,
        extra = []
    } = {}) => {
        const m = new MovementComponent();
        m.speed = speed;
        m.navWidth = navWidth;
        m.movementClass = movementClass;
        m.turnRate = 120;
        m.accelTime = 0.6;
        m.brakeTime = 0.4;
        const unit = new UnitComponent(type, faction, 100);
        unit.canAttack = damage > 0;
        const comps = [
            new VelocityComponent(0, 0, speed),
            new HealthComponent(400),
            unit,
            new CommandComponent(),
            m,
            ...extra
        ];
        if (withFuel) {
            const f = new FuelComponent({ range: 200, tank: 1 });
            f.amount = fuelAmount;
            comps.push(f);
        }
        if (damage > 0) {
            const c = new CombatComponent(damage, range || 6 * T, 1.0);
            comps.push(c);
        }
        return put(xTiles, yTiles, ...comps);
    };

    const wreck = (xTiles, yTiles, wreckClass = "medium", durationMs = 1200000) => put(
        xTiles,
        yTiles,
        new WreckComponent({
            unitType: "main-tank",
            wreckClass,
            createdAtMs: world.simTimeMs,
            durationMs
        })
    );

    const mine = (xTiles, yTiles, resourceType = "steel") => {
        const e = vehicle("mobile-mine", xTiles, yTiles, {
            extra: [new MobileMineComponent({
                unpacked: true,
                state: "unpacked",
                resourceType,
                storeCapacity: 1e6,
                storedAmount: 1e5
            })]
        });
        e.deployed = true;
        return e;
    };

    const crystal = (xTiles, yTiles, amount = 50000, regrow = 12) => put(
        xTiles,
        yTiles,
        new ResourceNodeComponent("crystal", amount, 15, { regenerationRate: regrow })
    );

    const tick = (seconds, onTick = null) => {
        const steps = Math.round(seconds * DEFAULT_SIM_TICK_HZ);
        for (let i = 0; i < steps; i++) {
            world.update(DT);
            if (onTick) onTick(i, (i + 1) * DT);
        }
    };

    return {
        world,
        match,
        tileMap,
        factory,
        pathfinding,
        harvesterAI,
        truckSystem,
        supplySystem,
        clearance,
        notices,
        put,
        building,
        vehicle,
        wreck,
        mine,
        crystal,
        tick
    };
}

function addWallColumn(tileMap, x, y0, y1, gapYs = []) {
    const gaps = new Set(gapYs);
    for (let y = y0; y <= y1; y++) {
        if (!gaps.has(y)) tileMap.setTerrain(x, y, TERRAIN.CLIFF);
    }
}

describe("U45 Do #1: dock exit avoids waiting line and 10 idle work vehicles park side by side", () => {
    test("a distant reservation leaves the dock clear for a direct return trip", () => {
        const sim = createSim(48, 48);
        const refinery = sim.building("refinery", 14, 14, "factionA", 4, 4);
        const queue = sim.truckSystem._getDockQueue(refinery);
        const dock = queue.geometry.dockPoint;
        const hauler = new HarvesterComponent();
        const leaver = sim.vehicle("harvester", dock.x / T, dock.y / T, { extra: [hauler] });
        const incoming = sim.vehicle("harvester", 35, 35, { extra: [new HarvesterComponent()] });
        queue.requestDock(leaver.id, "crystal", 0, { durationMs: 1000 });
        queue.requestDock(incoming.id, "crystal", 0, { durationMs: 1000 });
        expect(beginDockExit(leaver, hauler, refinery, queue, sim.pathfinding.nav, T, 0)).toBeNull();
        expect(queue.waiting[0].entityId).toBe(incoming.id);
    });

    test("departing empty hauler peels laterally off dock without entering waiting slot 0", () => {
        const sim = createSim(48, 48);
        const refinery = sim.building("refinery", 14, 14, "factionA", 4, 4);
        const queue = sim.harvesterAI.getDockQueue(refinery.id)
            ?? sim.truckSystem._getDockQueue(refinery);
        const slot0 = queue.geometry.getQueueSlotPoint(0);
        const dockPt = queue.geometry.dockPoint;

        const leaver = sim.vehicle("harvester", dockPt.x / T, dockPt.y / T, {
            extra: [new HarvesterComponent()]
        });
        const waiter = sim.vehicle("harvester", slot0.x / T, slot0.y / T, {
            extra: [new HarvesterComponent()]
        });
        queue.requestDock(leaver.id, "crystal", 0, { durationMs: 1000 });
        queue.requestDock(waiter.id, "crystal", 0, { durationMs: 1000 });

        const exit = beginDockExit(
            leaver,
            leaver.getComponent(HarvesterComponent),
            refinery,
            queue,
            sim.pathfinding.nav,
            T,
            0,
            { x: 30 * T, y: 14 * T }
        );
        expect(exit).not.toBeNull();
        const lateralDist = Math.abs((exit.x - dockPt.x) * exit.dirY + (exit.y - dockPt.y) * exit.dirX);
        expect(lateralDist).toBeGreaterThanOrEqual(3 * T);
        expect(leaver.getComponent(MovementComponent).avoid.length).toBeGreaterThan(0);

        queue.release(leaver.id, 100);
        let enteredSlot0 = false;
        for (let i = 0; i < 45; i++) {
            sim.world.update(DT);
            stepDockExit(leaver, leaver.getComponent(HarvesterComponent), T, sim.world.simTimeMs);
            const lt = leaver.getComponent(TransformComponent);
            if (i > 3 && Math.hypot(lt.x - slot0.x, lt.y - slot0.y) < T * 0.9) {
                enteredSlot0 = true;
            }
        }
        expect(enteredSlot0).toBe(false);
        expect(queue.active?.vehicleId ?? queue.active?.entityId).toBe(waiter.id);
    });

    test("10 idle work vehicles park side by side off roads, ramps, bridges, and narrow gates", () => {
        const sim = createSim(48, 48);
        const refinery = sim.building("refinery", 20, 20, "factionA", 4, 4);
        const queue = sim.harvesterAI.getDockQueue(refinery.id)
            ?? sim.truckSystem._getDockQueue(refinery);
        const dock = queue.geometry;

        // Place hazards adjacent to dock: road, ramp, bridge, narrow 2-tile wall gate.
        for (let x = 14; x <= 30; x++) {
            sim.tileMap.setTerrain(x, 26, TERRAIN.ROAD);
        }
        sim.tileMap.setFlag(25, 22, TILE_FLAGS.RAMP);
        sim.tileMap.setTerrain(26, 22, TERRAIN.BRIDGE);
        addWallColumn(sim.tileMap, 28, 17, 25, [20, 21]);

        const vehicles = Array.from({ length: 10 }, (_, i) => sim.vehicle(
            i % 2 === 0 ? "harvester" : "mine-truck",
            20 + (i % 5) * 0.4,
            23 + Math.floor(i / 5) * 0.4,
            { extra: [i % 2 === 0 ? new HarvesterComponent() : new MetalTruckComponent()] }
        ));

        for (let t = 0; t < 360; t++) {
            for (const v of vehicles) {
                const comp = v.getComponent(HarvesterComponent) ?? v.getComponent(MetalTruckComponent);
                waitBesideDock(v, comp, refinery, dock, T, sim.world.simTimeMs, {
                    nav: sim.pathfinding.nav,
                    tileMap: sim.tileMap
                });
            }
            sim.world.update(DT);
            if (t >= 10 && vehicles.every((v) => !v.getComponent(MovementComponent).isMoving)) break;
        }

        const zones = collectKeepClearZones({
            world: sim.world,
            tileMap: sim.tileMap,
            harvesterAISystem: sim.harvesterAI,
            nav: sim.pathfinding.nav
        });

        for (const v of vehicles) {
            const tr = v.getComponent(TransformComponent);
            expect(isForbiddenParkingSpot(zones, sim.tileMap, tr.x, tr.y, 2, { forbidRoad: true })).toBe(false);
        }

        for (let i = 0; i < vehicles.length; i++) {
            const a = vehicles[i].getComponent(TransformComponent);
            for (let j = i + 1; j < vehicles.length; j++) {
                const b = vehicles[j].getComponent(TransformComponent);
                expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(1.4 * T);
            }
        }
    });
});

describe("U45 Do #2: keep-clear zones, 3s idle clearance, post-build exit, and OCCUPIED_DOCK placement", () => {
    const cases = [
        ["dock", (sim) => {
            const r = sim.building("refinery", 16, 16, "factionA", 4, 4);
            const dr = dockRectTilesOfBuilding(r, T);
            return { x: dr.dockPoint.x / T, y: dr.dockPoint.y / T };
        }],
        ["waiting-line", (sim) => {
            const r = sim.building("refinery", 16, 16, "factionA", 4, 4);
            const dr = dockRectTilesOfBuilding(r, T);
            return {
                x: (dr.dockPoint.x + dr.dir.dx * 3.5 * T) / T,
                y: (dr.dockPoint.y + dr.dir.dy * 3.5 * T) / T
            };
        }],
        ["factory-door", (sim) => {
            sim.building("factory", 16, 16, "factionA", 4, 4);
            const zones = collectKeepClearZones({
                world: sim.world,
                tileMap: sim.tileMap,
                harvesterAISystem: sim.harvesterAI,
                nav: sim.pathfinding.nav
            });
            const door = zones.rects.find((z) => z.kind === "factory-door");
            return { x: (door.minX + door.maxX) / 2 / T, y: (door.minY + door.maxY) / 2 / T };
        }],
        ["repair-door", (sim) => {
            sim.building("repair", 16, 16, "factionA", 4, 4);
            const zones = collectKeepClearZones({
                world: sim.world,
                tileMap: sim.tileMap,
                harvesterAISystem: sim.harvesterAI,
                nav: sim.pathfinding.nav
            });
            const door = zones.rects.find((z) => z.kind === "repair-door");
            return { x: (door.minX + door.maxX) / 2 / T, y: (door.minY + door.maxY) / 2 / T };
        }],
        ["gate", (sim) => {
            addWallColumn(sim.tileMap, 20, 10, 26, [18, 19]);
            return { x: 20.5, y: 18.5 };
        }],
        ["ramp", (sim) => {
            sim.tileMap.setFlag(20, 18, TILE_FLAGS.RAMP);
            sim.tileMap.setFlag(21, 18, TILE_FLAGS.RAMP);
            return { x: 20.5, y: 18.5 };
        }],
        ["bridge", (sim) => {
            sim.tileMap.setTerrain(20, 18, TERRAIN.BRIDGE);
            sim.tileMap.setTerrain(21, 18, TERRAIN.BRIDGE);
            return { x: 20.5, y: 18.5 };
        }],
        ["mine-loading", (sim) => {
            sim.mine(20, 18);
            return { x: 21.8, y: 18 };
        }]
    ];

    test.each(cases)("idle vehicle clears %s after 3s (and not before)", (kind, setupZone) => {
        const sim = createSim(40, 40);
        const pos = setupZone(sim);
        const tank = sim.vehicle("main-tank", pos.x, pos.y, { navWidth: 1, movementClass: "tracked" });
        const start = { x: tank.getComponent(TransformComponent).x, y: tank.getComponent(TransformComponent).y };

        sim.tick(2.5);
        expect(Math.hypot(
            tank.getComponent(TransformComponent).x - start.x,
            tank.getComponent(TransformComponent).y - start.y
        )).toBeLessThan(T * 0.25);

        sim.tick(3.5);
        const zones = collectKeepClearZones({
            world: sim.world,
            tileMap: sim.tileMap,
            harvesterAISystem: sim.harvesterAI,
            nav: sim.pathfinding.nav
        });
        const tr = tank.getComponent(TransformComponent);
        const zoneNow = zoneAtWorldPoint(zones, sim.tileMap, tr.x, tr.y, 18);
        expect(zoneNow?.kind ?? null).not.toBe(kind);
    });

    test("harvester actively harvesting inside a waiting-line is not evicted and finishes harvesting", () => {
        const sim = createSim(40, 40);
        const refinery = sim.building("refinery", 16, 16, "factionA", 4, 4);
        const dock = dockRectTilesOfBuilding(refinery, T);
        const cx = dock.dockPoint.x + dock.dir.dx * 2.5 * T;
        const cy = dock.dockPoint.y + dock.dir.dy * 2.5 * T;
        sim.crystal(cx / T, cy / T, 5000, 0);

        const harvComp = new HarvesterComponent();
        harvComp.harvestTime = 4200;
        const harv = sim.vehicle("harvester", cx / T, cy / T, { extra: [harvComp] });

        sim.tick(0.5);
        expect(harvComp.state).toBe("harvesting");

        const startX = harv.getComponent(TransformComponent).x;
        const startY = harv.getComponent(TransformComponent).y;
        sim.tick(4.0);

        const trNow = harv.getComponent(TransformComponent);
        expect(Math.hypot(trNow.x - startX, trNow.y - startY)).toBeLessThan(T * 0.25);
        expect(harvComp.currentLoad).toBeGreaterThan(0);
    });

    test("just-built vehicle leaves factory door immediately without waiting 3s", () => {
        const sim = createSim(40, 40);
        sim.building("factory", 16, 16, "factionA", 4, 4);
        const zones = collectKeepClearZones({
            world: sim.world,
            tileMap: sim.tileMap,
            harvesterAISystem: sim.harvesterAI,
            nav: sim.pathfinding.nav
        });
        const door = zones.rects.find((z) => z.kind === "factory-door");
        const tank = sim.vehicle("main-tank", (door.minX + door.maxX) / 2 / T, (door.minY + door.maxY) / 2 / T, {
            navWidth: 1,
            movementClass: "tracked"
        });
        tank.getComponent(UnitComponent).justBuiltAtMs = 0;

        sim.tick(0.2);
        expect(tank.getComponent(MovementComponent).isMoving).toBe(true);
        expect(tank.getComponent(UnitComponent).justBuiltAtMs).toBeNull();
    });

    test("buildings and HQ deploy refuse refinery docks with OCCUPIED_DOCK while pipes succeed", () => {
        const sim = createSim(48, 48);
        sim.building("hq", 12, 16, "factionA", 5, 5, { isHeadquarters: true, buildRadiusTiles: 20 });
        const refinery = sim.building("refinery", 20, 16, "factionA", 4, 4);
        const dock = dockRectTilesOfBuilding(refinery, T);

        const baseSys = new BaseBuildingSystem(sim.world, {
            tileMap: sim.tileMap,
            buildingDefs: gameData.buildings,
            rules: gameData.rules,
            match: sim.match,
            pathfinding: sim.pathfinding
        });
        sim.world.addSystem(baseSys);

        const blocked = baseSys.evaluate("factionA", "power", dock.tx, dock.ty);
        expect(blocked.valid).toBe(false);
        expect(blocked.reason).toBe(PLACEMENT_REASONS.OCCUPIED_DOCK);

        const pipeAllowed = baseSys.evaluate("factionA", "pipe", dock.tx, dock.ty);
        expect(pipeAllowed.valid).toBe(true);

        const mcv = sim.vehicle(
            "mcv",
            (dock.dockPoint.x + dock.dir.dx * 2.5 * T) / T,
            (dock.dockPoint.y + dock.dir.dy * 2.5 * T) / T,
            { navWidth: 2 }
        );
        const deployCheck = canDeployMcv({
            entity: mcv,
            tileMap: sim.tileMap,
            tileSize: T,
            entities: sim.world.entities
        });
        expect(deployCheck.valid).toBe(false);
        expect(deployCheck.reason).toBe(DEPLOY_REASONS.OCCUPIED_DOCK);

        const deployRes = deployMcvToYard({
            world: sim.world,
            entity: mcv,
            tileMap: sim.tileMap,
            entityFactory: sim.factory,
            pathfinding: sim.pathfinding,
            tileSize: T
        });
        expect(deployRes.ok).toBe(false);
        expect(deployRes.reason).toBe(DEPLOY_REASONS.OCCUPIED_DOCK);
    });
});

describe("U45 Do #3: ordered, guard, and hold vehicles stay, yield to friends, and return", () => {
    test.each(["move", "guard", "hold"])("%s unit stays past 3s, yields for approaching truck, and returns", (mode) => {
        const sim = createSim(40, 40);
        const refinery = sim.building("refinery", 16, 16, "factionA", 4, 4);
        const dock = dockRectTilesOfBuilding(refinery, T);
        const postX = dock.dockPoint.x;
        const postY = dock.dockPoint.y;

        const tank = sim.vehicle("main-tank", postX / T, postY / T, { navWidth: 1, movementClass: "tracked" });
        const cmd = tank.getComponent(CommandComponent);
        if (mode === "move") cmd.issueCommand("move", { x: postX, y: postY });
        else if (mode === "guard") cmd.issueCommand("guard", { x: postX, y: postY });
        else {
            cmd.stance = STANCES.HOLD;
        }

        // Stays put past 3s when nobody approaches.
        sim.tick(4.0);
        expect(Math.hypot(
            tank.getComponent(TransformComponent).x - postX,
            tank.getComponent(TransformComponent).y - postY
        )).toBeLessThan(T * 0.35);

        // Friendly truck approaches along the dock lane directly toward the post.
        const truck = sim.vehicle(
            "mine-truck",
            (postX + dock.dir.dx * 3.2 * T) / T,
            (postY + dock.dir.dy * 3.2 * T) / T,
            { extra: [new MetalTruckComponent()] }
        );
        truck.getComponent(CommandComponent).issueCommand("move", { x: postX, y: postY });
        truck.getComponent(MovementComponent).setTarget(postX, postY);

        let yieldedFar = 0;
        sim.tick(3.0, () => {
            const d = Math.hypot(
                tank.getComponent(TransformComponent).x - postX,
                tank.getComponent(TransformComponent).y - postY
            );
            yieldedFar = Math.max(yieldedFar, d);
        });
        expect(yieldedFar).toBeGreaterThan(T * 0.8);

        // Move truck away and wait for tank to return to post.
        truck.getComponent(CommandComponent).issueCommand("move", {
            x: postX + dock.dir.dx * 10 * T,
            y: postY + dock.dir.dy * 10 * T
        });
        truck.getComponent(MovementComponent).setTarget(postX + dock.dir.dx * 10 * T, postY + dock.dir.dy * 10 * T);
        sim.tick(8.0);
        expect(Math.hypot(
            tank.getComponent(TransformComponent).x - postX,
            tank.getComponent(TransformComponent).y - postY
        )).toBeLessThan(T * 0.9);
    });
});

describe("U45 Do #4: unmovable blockers, rerouting, 15s notice, supply call, and enemies", () => {
    test("non-hauler reroutes around a ground wreck blocking a narrow corridor", () => {
        const sim = createSim(40, 28);
        addWallColumn(sim.tileMap, 18, 0, 27, [13, 14, 22, 23]);
        sim.wreck(18.5, 13.5, "heavy");
        const tank = sim.vehicle("main-tank", 12, 13.5, { navWidth: 1, movementClass: "tracked" });
        tank.getComponent(MovementComponent).setTarget(26 * T, 13.5 * T);

        sim.tick(24);
        expect(tank.getComponent(MovementComponent).avoid.length + sim.pathfinding.crowd.stats.detours).toBeGreaterThan(0);
        expect(tank.getComponent(TransformComponent).x).toBeGreaterThan(21 * T);
    });

    test("hauler reroutes around an unmovable blocker sooner than 30s", () => {
        const sim = createSim(48, 30);
        addWallColumn(sim.tileMap, 22, 0, 29, [10, 11, 25, 26]);
        sim.building("refinery", 8, 10, "factionA", 4, 4);
        sim.mine(36, 10, "steel");
        const altMine = sim.mine(10, 24, "copper");
        sim.match.resources.factionA.steel = 1000;
        sim.match.resources.factionA.copper = 5000;
        sim.wreck(22.5, 10.5, "heavy");
        const truck = sim.vehicle("mine-truck", 15, 10.5, { extra: [new MetalTruckComponent()] });

        sim.tick(20);
        const mc = truck.getComponent(MetalTruckComponent);
        expect(mc.avoided.length).toBeGreaterThan(0);
        expect(mc.targetExtractorId).toBe(altMine.id);
        expect(STUCK_MS).toBe(30000);
    });

    test("walled-in vehicle emits exactly one 15s notice naming blocker and tile", () => {
        const sim = createSim(32, 32);
        // Box the vehicle into a sealed dead end behind a wreck.
        for (let x = 8; x <= 14; x++) {
            sim.tileMap.setTerrain(x, 10, TERRAIN.CLIFF);
            sim.tileMap.setTerrain(x, 14, TERRAIN.CLIFF);
        }
        for (let y = 10; y <= 14; y++) {
            sim.tileMap.setTerrain(8, y, TERRAIN.CLIFF);
            sim.tileMap.setTerrain(14, y, TERRAIN.CLIFF);
        }
        sim.tileMap.setTerrain(14, 12, TERRAIN.GROUND);
        sim.wreck(12.5, 12.5, "heavy");
        const tank = sim.vehicle("main-tank", 10.5, 12.5, { navWidth: 1, movementClass: "tracked" });
        tank.getComponent(MovementComponent).setTarget(20 * T, 12.5 * T);

        sim.tick(12);
        expect(sim.notices).toHaveLength(0);
        sim.tick(35);
        expect(sim.notices).toHaveLength(1);
        expect(sim.notices[0].message).toMatch(/wreck/i);
        expect(sim.notices[0].message).toMatch(/\(\d+,\s*\d+\)/);
    });

    test("stranded out-of-fuel vehicle calls a supply truck beyond 40 tiles, refuels, and resumes", () => {
        const sim = createSim(72, 24);
        const tank = sim.vehicle("main-tank", 10, 12, { withFuel: true, fuelAmount: 0 });
        tank.getComponent(CommandComponent).issueCommand("move", { x: 20 * T, y: 12 * T });
        tank.getComponent(MovementComponent).setTarget(20 * T, 12 * T);

        const supplyTruck = sim.vehicle("supply-truck", 58, 12, {
            speed: 140,
            withFuel: true,
            fuelAmount: 500,
            extra: [new SupplySourceComponent({ stock: 200, capacity: 200, radius: 3, fillSeconds: 4 })]
        });

        sim.tick(2);
        expect(tank.getComponent(FuelComponent).stranded).toBe(true);
        expect(supplyTruck.getComponent(CommandComponent).currentCommand).toBe("supply");
        expect(supplyTruck.getComponent(CommandComponent).commandTarget.targetId).toBe(tank.id);

        sim.tick(30);
        expect(tank.getComponent(FuelComponent).stranded).toBe(false);
        expect(tank.getComponent(TransformComponent).x).toBeGreaterThan(12 * T);
    });

    test("enemy in the way: armed tank engages and resumes; unarmed truck turns back", () => {
        const sim = createSim(40, 24);
        const enemy = sim.vehicle("scout", 18, 12, { faction: "factionB", navWidth: 1, speed: 0 });
        enemy.getComponent(HealthComponent).currentHealth = 30;
        const tank = sim.vehicle("main-tank", 15, 12, { navWidth: 1, movementClass: "tracked", damage: 25, range: 6 * T });
        tank.getComponent(MovementComponent).setTarget(26 * T, 12 * T);

        const truck = sim.vehicle("mine-truck", 15, 15, { extra: [new MetalTruckComponent()] });
        truck.getComponent(CommandComponent).issueCommand("move", { x: 26 * T, y: 15 * T });
        const enemy2 = sim.vehicle("scout", 17.5, 15, { faction: "factionB", navWidth: 1, speed: 0 });
        truck.getComponent(MovementComponent).setTarget(26 * T, 15 * T);

        sim.tick(1.5);
        expect(tank.getComponent(CombatComponent).target).toBe(enemy);
        expect(truck.getComponent(TransformComponent).x).toBeLessThan(15 * T);

        sim.tick(4);
        expect(enemy.destroyed || Boolean(enemy.getComponent(HealthComponent)?.isDead)).toBe(true);
        expect(tank.getComponent(TransformComponent).x).toBeGreaterThan(18 * T);
        expect(!enemy2.destroyed && !enemy2.getComponent(HealthComponent)?.isDead).toBe(true);
    });
});

describe("U45 Do #5: narrow-lane nose-to-nose yield priority", () => {
    function buildNarrowLane(sim) {
        for (let x = 10; x <= 26; x++) {
            sim.tileMap.setTerrain(x, 8, TERRAIN.CLIFF);
            sim.tileMap.setTerrain(x, 12, TERRAIN.CLIFF);
        }
        // Only row 10 is open (1-vehicle lane with side shoulders at the mouths).
        for (let x = 10; x <= 26; x++) {
            sim.tileMap.setTerrain(x, 9, TERRAIN.CLIFF);
            sim.tileMap.setTerrain(x, 11, TERRAIN.CLIFF);
        }
    }

    test("empty truck backs up for loaded truck even if ordered earlier", () => {
        const sim = createSim(38, 22);
        buildNarrowLane(sim);
        const empty = sim.vehicle("mine-truck", 12, 10.5, {
            navWidth: 1,
            extra: [new MetalTruckComponent({ currentLoad: 0 })]
        });
        const loaded = sim.vehicle("mine-truck", 24, 10.5, {
            navWidth: 1,
            extra: [new MetalTruckComponent({ currentLoad: 24, carriedResourceType: "steel" })]
        });

        empty.getComponent(CommandComponent).issueCommand("move", { x: 30 * T, y: 10.5 * T });
        empty.getComponent(MovementComponent).setTarget(30 * T, 10.5 * T);
        sim.tick(0.2);
        loaded.getComponent(CommandComponent).issueCommand("move", { x: 6 * T, y: 10.5 * T });
        loaded.getComponent(MovementComponent).setTarget(6 * T, 10.5 * T);

        sim.tick(24);
        expect(loaded.getComponent(TransformComponent).x).toBeLessThan(11 * T);
        expect(empty.getComponent(TransformComponent).x).toBeGreaterThan(18 * T);
    });

    test("equal-load trucks: later order backs up", () => {
        const sim = createSim(38, 22);
        buildNarrowLane(sim);
        const first = sim.vehicle("mine-truck", 12, 10.5, {
            navWidth: 1,
            extra: [new MetalTruckComponent({ currentLoad: 24, carriedResourceType: "steel" })]
        });
        const second = sim.vehicle("mine-truck", 24, 10.5, {
            navWidth: 1,
            extra: [new MetalTruckComponent({ currentLoad: 24, carriedResourceType: "steel" })]
        });

        first.getComponent(CommandComponent).issueCommand("move", { x: 30 * T, y: 10.5 * T });
        first.getComponent(MovementComponent).setTarget(30 * T, 10.5 * T);
        sim.tick(0.2);
        second.getComponent(CommandComponent).issueCommand("move", { x: 6 * T, y: 10.5 * T });
        second.getComponent(MovementComponent).setTarget(6 * T, 10.5 * T);

        let maxSecondX = -Infinity;
        sim.tick(32, () => {
            maxSecondX = Math.max(maxSecondX, second.getComponent(TransformComponent).x);
        });
        expect(maxSecondX).toBeGreaterThan(26.5 * T);
        expect(first.getComponent(TransformComponent).x).toBeGreaterThan(28 * T);
        expect(second.getComponent(TransformComponent).x).toBeLessThan(8 * T);
    });
});

describe("U45 Gate: 15-minute 10-hauler busy refinery, determinism, and SaveLoad", () => {
    function buildBusyRefinerySim() {
        const sim = createSim(64, 64);

        // Regenerating crystal field to the west and unpacked mines to the south/east
        // (spawned before the refinery so its dock naturally faces the crystal field from t = 0).
        for (let ty = 18; ty <= 26; ty++) {
            for (let tx = 8; tx <= 11; tx++) {
                sim.crystal(tx + 0.5, ty + 0.5, 40000, 15);
            }
        }
        sim.mine(34, 16, "steel");
        sim.mine(34, 28, "copper");

        const refinery = sim.building("refinery", 22, 22, "factionA", 4, 4);
        const dock = dockRectTilesOfBuilding(refinery, T);

        // 10 haulers (6 crystal harvesters + 4 mining trucks).
        for (let i = 0; i < 6; i++) {
            sim.vehicle("harvester", 14 + (i % 3) * 2.2, 19 + Math.floor(i / 3) * 3.0, {
                withFuel: true,
                fuelAmount: 400,
                extra: [new HarvesterComponent()]
            });
        }
        for (let i = 0; i < 4; i++) {
            sim.vehicle("mine-truck", 27 + (i % 2) * 2.5, 20 + Math.floor(i / 2) * 3.0, {
                withFuel: true,
                fuelAmount: 400,
                extra: [new MetalTruckComponent()]
            });
        }

        // Obstacles required by U45 gate:
        // 1) Parked idle tank right on the dock bay + 2) guard tank in the waiting line
        sim.vehicle("main-tank", dock.dockPoint.x / T, dock.dockPoint.y / T, {
            navWidth: 1,
            movementClass: "tracked",
            damage: 0,
            range: 0
        });
        const guardTank = sim.vehicle(
            "main-tank",
            (dock.dockPoint.x + dock.dir.dx * 3 * T) / T,
            (dock.dockPoint.y + dock.dir.dy * 3 * T) / T,
            { navWidth: 1, movementClass: "tracked", damage: 30, range: 7 * T }
        );
        guardTank.getComponent(CommandComponent).issueCommand("guard", {
            x: guardTank.getComponent(TransformComponent).x,
            y: guardTank.getComponent(TransformComponent).y
        });

        // 3) Unpacked builder on approach
        const builder = sim.vehicle("builder", (dock.dockPoint.x + dock.dir.dx * 5 * T) / T, (dock.dockPoint.y + dock.dir.dy * 5 * T) / T, {
            navWidth: 1
        });
        builder.deployed = true;

        // 4) Persistent wreck on haul lane
        sim.wreck(20, 26, "medium", 1200000);

        // 5) Friendly truck starting out of fuel on approach + supply truck 48 tiles away
        const stranded = sim.vehicle(
            "mine-truck",
            (dock.dockPoint.x + dock.dir.dx * 3.8 * T) / T,
            (dock.dockPoint.y + dock.dir.dy * 3.8 * T + 1.5 * T) / T,
            { withFuel: true, fuelAmount: 0, extra: [new MetalTruckComponent()] }
        );
        sim.vehicle("supply-truck", 56, 56, {
            speed: 110,
            withFuel: true,
            fuelAmount: 1000,
            extra: [new SupplySourceComponent({ stock: 400, capacity: 400, radius: 3, fillSeconds: 4 })]
        });

        // 6) Enemy scout in the dock's way within reach of guard tank
        const enemy = sim.vehicle(
            "scout",
            (dock.dockPoint.x + dock.dir.dx * 4 * T) / T,
            (dock.dockPoint.y + dock.dir.dy * 4 * T + 2.5 * T) / T,
            { faction: "factionB", navWidth: 1, speed: 0 }
        );
        enemy.getComponent(HealthComponent).currentHealth = 40;

        // Keep start resources crisp for measuring income/min.
        const startRes = { ...sim.match.resources.factionA };
        const totalIncome = () => (
            (sim.match.resources.factionA.crystal - startRes.crystal)
            + (sim.match.resources.factionA.steel - startRes.steel)
            + (sim.match.resources.factionA.copper - startRes.copper)
        );
        return { sim, refinery, dock, stranded, enemy, totalIncome };
    }

    test("runs 15 minutes with <=5s friendly dock block, matches seed, and matches mid-match SaveLoad", () => {
        const ctxA = buildBusyRefinerySim();
        const { sim, dock, stranded, enemy } = ctxA;
        let currentBlockSec = 0;
        let maxBlockSec = 0;
        const nonHaulerIds = new Set();
        for (const e of sim.world.entities) {
            if (!e.hasComponent(UnitComponent)) continue;
            if (e.hasComponent(HarvesterComponent) || e.hasComponent(MetalTruckComponent)) continue;
            if (e.deployed) continue; // unpacked builder is unmovable
            if (e.getComponent(UnitComponent).faction === "factionA") nonHaulerIds.add(e.id);
        }
        const trackBlock = () => {
            const blockedByFriend = [...sim.world.entities].some((e) => {
                if (!nonHaulerIds.has(e.id) || !e.active || e.destroyed) return false;
                const tr = e.getComponent(TransformComponent);
                return tr && Math.hypot(tr.x - dock.dockPoint.x, tr.y - dock.dockPoint.y) < T * 1.1;
            });
            if (blockedByFriend) {
                currentBlockSec += DT;
                maxBlockSec = Math.max(maxBlockSec, currentBlockSec);
            } else {
                currentBlockSec = 0;
            }
        };

        sim.tick(450, trackBlock);
        const hash450 = hashSimState(sim.world);
        const saved = serializeMatch({
            world: sim.world,
            match: sim.match,
            tileMap: sim.tileMap,
            seed: 42,
            meta: { pathfinding: sim.pathfinding.toJSON(), harvesterAI: sim.harvesterAI.toJSON() }
        });

        sim.tick(450, trackBlock);
        const fullResources = { ...sim.match.resources.factionA };
        const fullIncome = ctxA.totalIncome();

        expect(maxBlockSec).toBeLessThanOrEqual(5.0);
        expect(enemy.destroyed || Boolean(enemy.getComponent(HealthComponent)?.isDead)).toBe(true);
        expect(stranded.getComponent(FuelComponent)?.amount ?? 0).toBeGreaterThan(0);
        expect(fullIncome).toBeGreaterThan(1000);

        // Seed determinism check at t = 450s
        const ctxDet = buildBusyRefinerySim();
        ctxDet.sim.tick(450);
        expect(hashSimState(ctxDet.sim.world)).toBe(hash450);

        // SaveLoad round-trip from t = 450s -> 900s
        const simB = createSim(64, 64);
        const data = deserializeMatch(saved, { world: simB.world });
        Object.assign(simB.match.resources.factionA, data.match.resources.factionA);
        simB.tileMap.terrain.set(data.tileMap.terrain);
        simB.pathfinding.restoreFromJSON(data.meta.pathfinding);
        simB.harvesterAI.restoreFromJSON(data.meta.harvesterAI);
        // Rebuild dock queues deterministically (unloading first by id, then queued by slot/id) matching MatchEconomy.restoreDockQueues().
        const now = simB.world.simTimeMs;
        const unloading = [];
        const queued = [];
        for (const e of simB.world.entities) {
            if (!e?.active || e.destroyed) continue;
            const comp = e.getComponent(MetalTruckComponent) ?? e.getComponent(HarvesterComponent);
            if (!comp?.homeRefineryId) continue;
            if (comp.state === "unloading") unloading.push({ e, comp });
            else if (comp.state === "queued_for_dock") queued.push({ e, comp });
        }
        const queueOf = (refineryId) => {
            const ref = simB.world.getEntityById(refineryId);
            return ref && (simB.harvesterAI.getDockQueue(ref.id) ?? simB.truckSystem._getDockQueue(ref));
        };
        for (const { e, comp } of unloading.sort((a, b) => a.e.id - b.e.id)) {
            const q = queueOf(comp.homeRefineryId);
            if (!q) continue;
            const req = q.requestDock(e.id, comp.carriedResourceType || "crystal", Number.isFinite(comp.unloadStartTime) ? comp.unloadStartTime : now, {
                durationMs: comp.unloadTime
            });
            if (req.status === "docked" && q.active) {
                q.active.progress = comp.unloadProgress ?? q.active.progress;
                q.active.phase = comp.unloadPhase ?? q.active.phase;
            }
        }
        for (const { e, comp } of queued.sort((a, b) => (a.comp.dockQueueSlot ?? 0) - (b.comp.dockQueueSlot ?? 0) || a.e.id - b.e.id)) {
            const q = queueOf(comp.homeRefineryId);
            if (!q) continue;
            q.requestDock(e.id, comp.carriedResourceType || "crystal", now, { durationMs: comp.unloadTime });
        }
        simB.tick(450);

        expect(simB.match.resources.factionA).toEqual(fullResources);
    }, 120000);
});

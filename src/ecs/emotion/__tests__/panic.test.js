import { Entity } from "../../Entity.js";
import { World } from "../../World.js";
import {
    BuildingComponent,
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    VelocityComponent
} from "../../Component.js";
import { HarvesterComponent, ResourceNodeComponent } from "../../ResourceComponents.js";
import { CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { HarvesterAISystem } from "../../HarvesterAISystem.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { DEFAULT_TILE_SIZE, TERRAIN, TileMap } from "../../../map/TileMap.js";
import { AIR_STATES, AirUnitSystem, AircraftComponent, HelipadComponent } from "../../air/AirUnits.js";
import { COMMAND_TYPES, executeCommand } from "../../../core/CommandSystem.js";
import { EmotionComponent } from "../EmotionComponent.js";
import { EmotionSystem } from "../EmotionSystem.js";
import { computePanicLine } from "../emotionRules.js";
import { formatUnitPanicStatus, isUnitPanicking } from "../panic.js";

const TILE = DEFAULT_TILE_SIZE;

function makeOpenMap(width = 30, height = 30) {
    return new TileMap({ width, height, tileSize: TILE });
}

function makeWorld(tileMap) {
    Entity.nextId = 1;
    const world = new World();
    world.tick = 0;
    world.simTimeMs = 0;
    world.tileMap = tileMap;
    const pathfinding = new PathfindingSystem(world, tileMap);
    world.addSystem(new MovementSystem(world));
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(pathfinding);
    const combat = new CombatSystem(world, null, { tileMap });
    world.addSystem(combat);
    const emotion = new EmotionSystem(world, { tileSize: TILE, tileMap });
    world.addSystem(emotion);
    return { world, pathfinding, combat, emotion };
}

function addUnit(world, {
    faction = "uncc",
    unitType = "rifle",
    unitClass = "infantry",
    capabilities = [],
    tx = 10,
    ty = 10,
    speed = 180,
    health = 100,
    damage = 10,
    range = 200,
    canMove = true,
    loyalty = 600,
    fear = 0,
    anger = 0,
    pride = 200
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new VelocityComponent());
    const move = new MovementComponent(speed);
    move.movementClass = unitClass === "infantry" ? "infantry" : "tracked";
    e.addComponent(move);
    e.addComponent(new HealthComponent(health));
    const unit = new UnitComponent(unitType, faction, 0);
    unit.unitClass = unitClass;
    unit.canMove = canMove;
    unit.capabilities = capabilities;
    e.addComponent(unit);
    e.addComponent(new CombatComponent(damage, range, 1));
    e.addComponent(new CommandComponent());
    const em = new EmotionComponent({ unitId: e.id, simTimeMs: world.simTimeMs });
    em.loyalty = loyalty;
    em.fear = fear;
    em.anger = anger;
    em.pride = pride;
    e.addComponent(em);
    world.refreshEntity(e);
    return e;
}

function addBuilding(world, {
    faction = "uncc",
    buildingType = "barracks",
    tx = 5,
    ty = 10,
    footprintWidth = TILE * 2,
    footprintHeight = TILE * 2,
    isDropoff = false,
    constructing = false
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    e.addComponent(new HealthComponent(500));
    const b = new BuildingComponent(buildingType, faction, 0);
    b.footprintWidth = footprintWidth;
    b.footprintHeight = footprintHeight;
    b.constructing = constructing;
    b.isDropoff = isDropoff;
    e.addComponent(b);
    world.refreshEntity(e);
    return e;
}

function stepMs(world, totalMs, dtMs = 100, onStep = null) {
    const steps = Math.ceil(totalMs / dtMs);
    for (let i = 0; i < steps; i++) {
        world.tick += 1;
        world.simTimeMs += dtMs;
        world.update(dtMs / 1000);
        if (onStep) onStep(dtMs / 1000);
    }
}

describe("EM04 panic, cover fleeing, saved orders, and special units", () => {
    test("runs away from the enemy and toward friendly cover building within 12 tiles", () => {
        const tileMap = makeOpenMap(30, 30);
        const { world } = makeWorld(tileMap);
        addBuilding(world, { faction: "uncc", buildingType: "barracks", tx: 4, ty: 10 });
        const soldier = addUnit(world, { faction: "uncc", tx: 10, ty: 10, loyalty: 600, fear: computePanicLine(600) + 50 });
        addUnit(world, { faction: "nalf", tx: 13, ty: 10, damage: 1 });

        const startX = soldier.getComponent(TransformComponent).x;
        stepMs(world, 200);

        const em = soldier.getComponent(EmotionComponent);
        const move = soldier.getComponent(MovementComponent);
        expect(isUnitPanicking(soldier, world.simTimeMs)).toBe(true);
        expect(em.cornered).toBe(false);
        expect(em.coverTarget).not.toBeNull();
        expect(em.coverTarget.x).toBeLessThan(startX);
        expect(move.targetX).toBeLessThan(startX);
        expect(formatUnitPanicStatus(soldier, world.simTimeMs)).toContain("Panicking — running for cover");
    });

    test("runs toward a group of 4 calm friends within 12 tiles when no building is closer", () => {
        const tileMap = makeOpenMap(30, 30);
        const { world } = makeWorld(tileMap);
        // 4 calm friends clustered around tile (6, 10), farther from enemy at (16, 10).
        addUnit(world, { faction: "uncc", tx: 6, ty: 9, fear: 0 });
        addUnit(world, { faction: "uncc", tx: 6, ty: 10, fear: 0 });
        addUnit(world, { faction: "uncc", tx: 6, ty: 11, fear: 0 });
        addUnit(world, { faction: "uncc", tx: 5, ty: 10, fear: 0 });

        const runner = addUnit(world, { faction: "uncc", tx: 12, ty: 10, loyalty: 600, fear: 900 });
        addUnit(world, { faction: "nalf", tx: 16, ty: 10, damage: 1 });

        stepMs(world, 100);
        const em = runner.getComponent(EmotionComponent);
        expect(isUnitPanicking(runner, world.simTimeMs)).toBe(true);
        expect(em.cornered).toBe(false);
        expect(em.coverTarget.x).toBeLessThanOrEqual(7 * TILE);
    });

    test("panic ends on reaching cover or after 8 s max, dropping fear to 450, and carries out the latest order given in panic", () => {
        const tileMap = makeOpenMap(30, 30);
        const { world, pathfinding } = makeWorld(tileMap);
        addBuilding(world, { faction: "uncc", buildingType: "barracks", tx: 3, ty: 10 });
        const soldier = addUnit(world, { faction: "uncc", tx: 10, ty: 10, speed: 60, loyalty: 600, fear: 900 });
        addUnit(world, { faction: "nalf", tx: 15, ty: 10, damage: 0, range: 10 });

        stepMs(world, 100);
        expect(isUnitPanicking(soldier, world.simTimeMs)).toBe(true);

        // First order given during panic, superseded by a second latest order.
        executeCommand({
            type: COMMAND_TYPES.MOVE,
            tick: world.tick,
            playerId: "uncc",
            seq: 0,
            payload: { entityIds: [soldier.id], x: 20 * TILE, y: 20 * TILE }
        }, { world, pathfindingSystem: pathfinding });
        const latestX = 18 * TILE;
        const latestY = 12 * TILE;
        const cmdRes = executeCommand({
            type: COMMAND_TYPES.MOVE,
            tick: world.tick,
            playerId: "uncc",
            seq: 1,
            payload: { entityIds: [soldier.id], x: latestX, y: latestY }
        }, { world, pathfindingSystem: pathfinding });
        expect(cmdRes.ok).toBe(true);
        expect(cmdRes.affectedIds).toEqual([soldier.id]);
        // Still fleeing toward cover, NOT obeying immediately during panic.
        expect(soldier.getComponent(MovementComponent).targetX).toBeLessThan(10 * TILE);
        expect(formatUnitPanicStatus(soldier, world.simTimeMs)).toContain("will carry out move order when steady");

        // Advance past 8000 ms panic cap.
        stepMs(world, 8200);
        const em = soldier.getComponent(EmotionComponent);
        expect(isUnitPanicking(soldier, world.simTimeMs)).toBe(false);
        expect(em.fear).toBeLessThanOrEqual(450);
        expect(em.savedOrder).toBeNull();
        expect(soldier.getComponent(CommandComponent).currentCommand).toBe("move");
        expect(soldier.getComponent(MovementComponent).targetX).toBe(latestX);
        expect(soldier.getComponent(MovementComponent).targetY).toBe(latestY);
    });

    test("no second panic occurs within 20 s cooldown even when pushed above panic line again", () => {
        const tileMap = makeOpenMap(30, 30);
        const { world } = makeWorld(tileMap);
        const soldier = addUnit(world, { faction: "uncc", tx: 10, ty: 10, loyalty: 600, fear: 950 });
        addUnit(world, { faction: "nalf", tx: 14, ty: 10, damage: 0, range: 10 });

        stepMs(world, 100);
        expect(isUnitPanicking(soldier, world.simTimeMs)).toBe(true);

        // Wait until first panic ends (either on reaching cover or at 8 s cap).
        while (isUnitPanicking(soldier, world.simTimeMs) && world.simTimeMs < 9000) {
            stepMs(world, 100);
        }
        expect(isUnitPanicking(soldier, world.simTimeMs)).toBe(false);
        const recoveryMs = world.simTimeMs;

        // Push fear to max immediately and run 19 s from recovery: must NOT re-panic inside 20 s cooldown.
        const em = soldier.getComponent(EmotionComponent);
        while (world.simTimeMs - recoveryMs < 19000) {
            em.fear = 1000;
            stepMs(world, 500);
            expect(isUnitPanicking(soldier, world.simTimeMs)).toBe(false);
        }

        // Cross the 20 s cooldown mark from recovery: now panic is allowed again.
        em.fear = 1000;
        stepMs(world, 2000);
        expect(isUnitPanicking(soldier, world.simTimeMs)).toBe(true);
    });

    test("angry (1000), proud (1000), and loyal (0..1000) non-panicking units obey every order immediately (Q64)", () => {
        const tileMap = makeOpenMap(30, 30);
        const { world, pathfinding } = makeWorld(tileMap);
        const cases = [
            { anger: 1000, pride: 200, loyalty: 600 },
            { anger: 0, pride: 1000, loyalty: 600 },
            { anger: 0, pride: 200, loyalty: 0 },
            { anger: 0, pride: 200, loyalty: 1000 }
        ];
        cases.forEach((stats, idx) => {
            const unit = addUnit(world, { faction: "uncc", tx: 5, ty: 5 + idx * 2, ...stats, fear: 400 });
            const tx = 14 * TILE;
            const ty = (5 + idx * 2) * TILE;
            const res = executeCommand({
                type: COMMAND_TYPES.MOVE,
                tick: world.tick,
                playerId: "uncc",
                seq: idx,
                payload: { entityIds: [unit.id], x: tx, y: ty }
            }, { world, pathfindingSystem: pathfinding });
            expect(res.ok).toBe(true);
            expect(unit.getComponent(MovementComponent).targetX).toBe(tx);
            expect(unit.getComponent(MovementComponent).targetY).toBe(ty);
            expect(unit.getComponent(EmotionComponent).savedOrder).toBeNull();
        });
    });

    test("cornered unit stays put and shoots back when surrounded by impassable tiles", () => {
        const tileMap = makeOpenMap(20, 20);
        // Box the unit at (10, 10) inside water/impassable tiles on all sides.
        for (let ty = 0; ty < 20; ty++) {
            for (let tx = 0; tx < 20; tx++) {
                if (!(tx === 10 && ty === 10)) {
                    tileMap.setTerrain(tx, ty, TERRAIN.WATER);
                }
            }
        }
        const { world } = makeWorld(tileMap);
        const cornered = addUnit(world, { faction: "uncc", tx: 10, ty: 10, damage: 25, range: 300, loyalty: 0, fear: 900 });
        const enemy = addUnit(world, { faction: "nalf", tx: 11, ty: 10, health: 200, damage: 1, range: 300 });

        stepMs(world, 200);
        expect(isUnitPanicking(cornered, world.simTimeMs)).toBe(true);
        expect(cornered.getComponent(EmotionComponent).cornered).toBe(true);
        expect(cornered.getComponent(MovementComponent).isMoving).toBe(false);
        expect(formatUnitPanicStatus(cornered, world.simTimeMs)).toContain("cornered");

        // Advance so combat attack fires.
        stepMs(world, 1500);
        expect(enemy.getComponent(HealthComponent).currentHealth).toBeLessThan(200);
    });

    test("commandos and heroes never panic, even at fear 1000", () => {
        const tileMap = makeOpenMap(20, 20);
        const { world } = makeWorld(tileMap);
        const commando = addUnit(world, { faction: "uncc", unitType: "commando", capabilities: ["commando"], tx: 10, ty: 10, fear: 1000 });
        const hero = addUnit(world, { faction: "uncc", unitType: "officer", capabilities: ["hero"], tx: 10, ty: 12, fear: 1000 });
        addUnit(world, { faction: "nalf", tx: 14, ty: 10, damage: 0, range: 10 });

        stepMs(world, 500);
        expect(isUnitPanicking(commando, world.simTimeMs)).toBe(false);
        expect(isUnitPanicking(hero, world.simTimeMs)).toBe(false);
    });

    test("panicking aircraft switches to returning-to-pad and docks at friendly helipad", () => {
        const tileMap = makeOpenMap(30, 30);
        const { world } = makeWorld(tileMap);
        const airSystem = new AirUnitSystem(world);

        const pad = addBuilding(world, { faction: "uncc", buildingType: "helipad", tx: 4, ty: 10 });
        pad.addComponent(new HelipadComponent({ faction: "uncc", capacity: 1 }));
        world.refreshEntity(pad);

        const gunship = addUnit(world, { faction: "uncc", unitType: "orca", unitClass: "air", tx: 10, ty: 10, loyalty: 0, fear: 900 });
        const ac = new AircraftComponent("orca", { faction: "uncc", state: AIR_STATES.FLYING, homePadId: pad.id });
        gunship.addComponent(ac);
        world.refreshEntity(gunship);

        stepMs(world, 100, 100, (dtSec) => airSystem.update(dtSec));
        expect(isUnitPanicking(gunship, world.simTimeMs)).toBe(true);
        expect(ac.state).toBe(AIR_STATES.RETURNING_TO_PAD);

        // Advance so AirUnitSystem flies gunship back to the helipad.
        stepMs(world, 3000, 100, (dtSec) => airSystem.update(dtSec));
        expect(ac.state === AIR_STATES.REARMING || ac.state === AIR_STATES.PARKED).toBe(true);
        expect(isUnitPanicking(gunship, world.simTimeMs)).toBe(false);
    });

    test("panicking harvester releases its dock queue slot, runs to the refinery, and resumes work after recovery", () => {
        const tileMap = makeOpenMap(30, 30);
        const { world } = makeWorld(tileMap);
        const harvesterSys = new HarvesterAISystem(world, null, tileMap, { updateInterval: 100 });
        world.addSystem(harvesterSys);

        const refinery = addBuilding(world, { faction: "uncc", buildingType: "refinery", tx: 5, ty: 10, isDropoff: true });
        harvesterSys.registerRefinery(refinery);

        const crystal = world.createEntity();
        crystal.addComponent(new TransformComponent(15 * TILE, 10 * TILE));
        crystal.addComponent(new ResourceNodeComponent("crystal", 500, 100, 90));
        world.refreshEntity(crystal);
        harvesterSys.registerResourceNode(crystal);

        const harvester = addUnit(world, { faction: "uncc", unitType: "harvester", unitClass: "vehicle", tx: 11, ty: 10, loyalty: 0, fear: 900 });
        const hc = new HarvesterComponent({ capacity: 100, resourceTypes: ["crystal"], dropoffTypes: ["refinery", "hq"] });
        hc.homeRefineryId = refinery.id;
        hc.state = "queued_for_dock";
        hc.currentLoad = 40;
        harvester.addComponent(hc);
        world.refreshEntity(harvester);

        const queue = harvesterSys.getDockQueue(refinery.id);
        queue.requestDock(999, "crystal", world.simTimeMs, { durationMs: 5000 });
        const queued = queue.requestDock(harvester.id, "crystal", world.simTimeMs, { durationMs: 5000 });
        expect(queued.status).toBe("queued");
        hc.dockQueueSlot = queued.slot;

        addUnit(world, { faction: "nalf", tx: 16, ty: 10, damage: 0, range: 10 });

        stepMs(world, 100);
        expect(isUnitPanicking(harvester, world.simTimeMs)).toBe(true);
        // Must have released its place in the dock queue!
        expect(queue.getQueuePosition(harvester.id)).toBeNull();
        expect(hc.dockQueueSlot).toBe(-1);
        expect(harvester.getComponent(EmotionComponent).coverTarget).not.toBeNull();

        // After recovery, harvester resumes automatic work ("returning" since currentLoad > 0).
        stepMs(world, 8200);
        expect(isUnitPanicking(harvester, world.simTimeMs)).toBe(false);
        expect(["returning", "queued_for_dock", "unloading", "seeking", "moving_to_resource"]).toContain(hc.state);
    });

    test("panic spreads +20 raw fear once to friends within 4 tiles and not beyond 4 tiles", () => {
        const tileMap = makeOpenMap(30, 30);
        const { world } = makeWorld(tileMap);
        addUnit(world, { faction: "uncc", tx: 10, ty: 10, loyalty: 0, fear: 900 });
        const nearFriend = addUnit(world, { faction: "uncc", tx: 12, ty: 10, loyalty: 600, fear: 100 });
        const farFriend = addUnit(world, { faction: "uncc", tx: 16, ty: 10, loyalty: 600, fear: 100 });
        // Pin nervePercent to 100 and defer ambient fade so exact raw +20 spread is checked.
        const nearEm = nearFriend.getComponent(EmotionComponent);
        const farEm = farFriend.getComponent(EmotionComponent);
        nearEm.nervePercent = 100;
        farEm.nervePercent = 100;
        nearEm.nextThinkTimeMs = 5000;
        farEm.nextThinkTimeMs = 5000;
        addUnit(world, { faction: "nalf", tx: 22, ty: 10, damage: 0, range: 10 });

        stepMs(world, 100);
        expect(nearEm.fear).toBe(120);
        expect(farEm.fear).toBe(100);

        // Next tick does NOT spread panic a second time from the same panicking unit.
        stepMs(world, 100);
        expect(nearEm.fear).toBe(120);
    });
});

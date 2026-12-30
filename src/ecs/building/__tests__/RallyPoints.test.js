/**
 * @jest-environment node
 *
 * Headless gate tests for B05: Rally points.
 * Uses compact 48x40 node maps for fast deterministic verification.
 */

import fs from "node:fs";
import { COMMAND_TYPES, CommandSystem, createCommand, executeCommand, validateCommand } from "../../../core/CommandSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { ReplayPlayer, ReplayRecorder } from "../../../core/ReplaySystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { resolveWeapons } from "../../../data/dataValidation.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { createMatchState } from "../../../game/matchState.js";
import { TileMap } from "../../../map/TileMap.js";
import {
    AIComponent,
    BuildingComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { Entity } from "../../Entity.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { AISystem, MovementSystem } from "../../System.js";
import { World } from "../../World.js";
import { BaseBuildingSystem } from "../BaseBuildingSystem.js";
import { BuildingProgressSystem } from "../BuildingProgressSystem.js";
import { isPointOnBuilding, isUnitProducerBuilding, selectedRallyProducers } from "../rallyPoints.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const rules = read("rules");
const weapons = normalizeDefinitions(read("weapons"));
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), weapons);
const unitDefs = resolveWeapons(normalizeDefinitions(read("units")), weapons);

const RICH_STOCK = {
    food: 500,
    concrete: 500,
    steel: 500,
    diesel: 500,
    copper: 500,
    crystal: 500,
    plastics: 500,
    helium: 500,
    "dirty-energy": 500,
    "clean-energy": 500
};

function makeGameData() {
    return {
        rules,
        buildings: buildingDefs,
        units: unitDefs,
        weapons,
        getBuildingInfo: (id) => buildingDefs.get(id),
        getUnitInfo: (id) => unitDefs.get(id),
        getWeaponInfo: (id) => weapons.get(id),
        getTileSize: () => T,
        getFactionColor: () => 0xffffff
    };
}

function createGame({ faction = "factionA", mapWidth = 56, mapHeight = 40, instantBuild = true, researchedTiers = [1, 2, 3, 4] } = {}) {
    const match = createMatchState({ startingResources: RICH_STOCK, researchedTiers });
    match.instantBuild = instantBuild;
    const world = new World();
    const tileMap = new TileMap({ width: mapWidth, height: mapHeight, tileSize: T });
    const gameData = makeGameData();
    const entityFactory = new EntityFactory(world, gameData, null, { headless: true });
    const pathfinding = new PathfindingSystem(world, tileMap);
    const movement = new MovementSystem(world);
    const ai = new AISystem(world, tileMap);
    const progress = new BuildingProgressSystem(world, { match, tileSize: T, buildingDefs });
    const refused = [];
    const base = new BaseBuildingSystem(world, {
        match,
        tileMap,
        entityFactory,
        buildingDefs,
        unitDefs,
        rules,
        progress,
        pathfinding,
        playerFaction: faction,
        onRefused: (side, msg) => refused.push({ side, msg })
    });
    for (const system of [pathfinding, movement, ai, progress, base]) world.addSystem(system);
    const commands = new CommandSystem({ defaultPlayerId: faction });

    const run = (seconds) => {
        const steps = Math.max(1, Math.round(seconds * 15));
        for (let i = 0; i < steps; i++) {
            commands.processTick(world.tick + 1, {
                world,
                match,
                pathfindingSystem: pathfinding,
                buildingDefs,
                unitDefs,
                onEvent: (event) => base.handleCommand(event)
            });
            world.stepFixedTick(1 / 15);
        }
    };
    const put = (type, tx, ty, side = faction) => {
        const { width, height } = buildingDefs.get(type);
        const entity = base.putUp(type, side, { tx, ty, width, height });
        entity.getComponent(BuildingComponent).unitToBring = null;
        tileMap.setBuildingOccupancy(entity.id, tx, ty, width, height);
        return entity;
    };
    const order = (type, payload, side = faction) => {
        const cmd = commands.enqueue(type, payload, { tick: world.tick + 1, playerId: side });
        run(1 / 15);
        return cmd;
    };
    const unitsOf = (unitType = null, side = faction) => [...world.entities].filter((e) => {
        if (!e.active || e.destroyed) return false;
        const u = e.getComponent(UnitComponent);
        return u && u.faction === side && (!unitType || u.unitType === unitType);
    });
    return { world, match, tileMap, pathfinding, entityFactory, base, commands, refused, run, put, order, unitsOf };
}

describe("B05: Rally points", () => {
    test("SET_RALLY validates numeric coords or null pair to clear", () => {
        expect(validateCommand(createCommand(COMMAND_TYPES.SET_RALLY, { entityIds: [1], x: 200, y: 300 }, { tick: 1, playerId: "factionA", seq: 0 })).valid).toBe(true);
        expect(validateCommand(createCommand(COMMAND_TYPES.SET_RALLY, { entityIds: [1], x: null, y: null }, { tick: 1, playerId: "factionA", seq: 0 })).valid).toBe(true);
        expect(validateCommand({ type: COMMAND_TYPES.SET_RALLY, tick: 1, playerId: "factionA", seq: 0, payload: { entityIds: [1], x: 200, y: null } }).valid).toBe(false);
        expect(validateCommand({ type: COMMAND_TYPES.SET_RALLY, tick: 1, playerId: "factionA", seq: 0, payload: { entityIds: [1], x: NaN, y: 100 } }).valid).toBe(false);
    });

    test("producer helpers prioritize units over buildings and detect building footprints", () => {
        const game = createGame();
        const factory = game.put("factory", 10, 10);
        const power = game.put("power", 18, 10);
        const unit = game.entityFactory.createPlayerUnit("rifle", 5 * T, 5 * T, "factionA");

        expect(isUnitProducerBuilding(factory, buildingDefs)).toBe(true);
        expect(isUnitProducerBuilding(power, buildingDefs)).toBe(false);
        expect(selectedRallyProducers([factory], "factionA", buildingDefs)).toEqual([factory]);
        expect(selectedRallyProducers([factory, unit], "factionA", buildingDefs)).toEqual([]);
        expect(selectedRallyProducers([factory], "factionB", buildingDefs)).toEqual([]);

        const at = factory.getComponent(TransformComponent);
        expect(isPointOnBuilding(factory, { x: at.x, y: at.y }, T)).toBe(true);
        expect(isPointOnBuilding(factory, { x: at.x + 12 * T, y: at.y }, T)).toBe(false);
    });

    test("produced infantry and vehicles walk to the rally point and guard it instead of returning to exit", () => {
        const game = createGame();
        game.put("hq", 2, 10);
        game.put("power-adv", 8, 10);
        const barracks = game.put("barracks", 12, 10);
        const factory = game.put("factory", 12, 16);

        const infRally = { x: 24.5 * T, y: 11.5 * T };
        const vehRally = { x: 26.5 * T, y: 20.5 * T };
        game.order(COMMAND_TYPES.SET_RALLY, { entityIds: [barracks.id], ...infRally });
        game.order(COMMAND_TYPES.SET_RALLY, { entityIds: [factory.id], ...vehRally });

        game.order(COMMAND_TYPES.BUILD, { itemId: "containment-rifleman", category: "unit", buildingId: barracks.id });
        game.order(COMMAND_TYPES.BUILD, { itemId: "patrol-car", category: "unit", buildingId: factory.id });
        game.run(25);

        const [rifle] = game.unitsOf("containment-rifleman");
        const [scout] = game.unitsOf("patrol-car");
        expect(rifle).toBeTruthy();
        expect(scout).toBeTruthy();

        const rPos = rifle.getComponent(TransformComponent);
        const sPos = scout.getComponent(TransformComponent);
        expect(Math.hypot(rPos.x - infRally.x, rPos.y - infRally.y)).toBeLessThan(1.5 * T);
        expect(Math.hypot(sPos.x - vehRally.x, sPos.y - vehRally.y)).toBeLessThan(1.5 * T);

        // Guard post is at the rally point, so units stay there rather than walking back to the door
        const rAi = rifle.getComponent(AIComponent);
        const sAi = scout.getComponent(AIComponent);
        expect(Math.hypot(rAi.spawnX - infRally.x, rAi.spawnY - infRally.y)).toBeLessThan(1.5 * T);
        expect(Math.hypot(sAi.spawnX - vehRally.x, sAi.spawnY - vehRally.y)).toBeLessThan(1.5 * T);
    });

    test("without a rally point or after clearing it, produced units remain at the exit", () => {
        const game = createGame();
        game.put("hq", 2, 10);
        game.put("power-adv", 8, 10);
        const factory = game.put("factory", 12, 12);

        const rally = { x: 28.5 * T, y: 14.5 * T };
        game.order(COMMAND_TYPES.SET_RALLY, { entityIds: [factory.id], ...rally });
        expect(factory.getComponent(CommandComponent).rallyPoint).toEqual(rally);

        const events = [];
        const clearCmd = createCommand(COMMAND_TYPES.SET_RALLY, { entityIds: [factory.id], x: null, y: null }, { tick: game.world.tick + 1, playerId: "factionA", seq: 0 });
        const clearRes = executeCommand(clearCmd, { world: game.world, match: game.match, onEvent: (e) => events.push(e) });
        expect(clearRes.ok).toBe(true);
        expect(factory.getComponent(CommandComponent).rallyPoint).toBeNull();
        expect(events).toEqual([expect.objectContaining({ type: COMMAND_TYPES.SET_RALLY, entityIds: [factory.id], x: null, y: null })]);

        game.order(COMMAND_TYPES.BUILD, { itemId: "patrol-car", category: "unit", buildingId: factory.id });
        game.run(3);
        const [scout] = game.unitsOf("patrol-car");
        expect(scout).toBeTruthy();
        expect(scout.getComponent(MovementComponent).isMoving).toBe(false);
        expect(scout.getComponent(CommandComponent).currentCommand).toBeNull();
        expect(Math.hypot(scout.getComponent(TransformComponent).x - rally.x, scout.getComponent(TransformComponent).y - rally.y)).toBeGreaterThan(8 * T);
    });

    test("multiple units rallied to the same flag spread onto distinct tiles without overlapping", () => {
        const game = createGame();
        game.put("hq", 2, 10);
        game.put("power-adv", 8, 10);
        const factory = game.put("factory", 12, 12);
        const rally = { x: 26.5 * T, y: 16.5 * T };
        game.order(COMMAND_TYPES.SET_RALLY, { entityIds: [factory.id], ...rally });

        for (let i = 0; i < 3; i++) {
            game.order(COMMAND_TYPES.BUILD, { itemId: "patrol-car", category: "unit", buildingId: factory.id });
            game.run(0.5);
        }
        game.run(25);

        const scouts = game.unitsOf("patrol-car");
        expect(scouts).toHaveLength(3);
        for (const s of scouts) {
            const p = s.getComponent(TransformComponent);
            expect(Math.hypot(p.x - rally.x, p.y - rally.y)).toBeLessThan(4 * T);
        }
        for (let i = 0; i < scouts.length; i++) {
            for (let j = i + 1; j < scouts.length; j++) {
                const a = scouts[i].getComponent(TransformComponent);
                const b = scouts[j].getComponent(TransformComponent);
                expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.45 * T);
            }
        }
    });

    test("two factories use independent rally points and refinery free harvesters ignore rally points", () => {
        const game = createGame();
        game.put("hq", 2, 10);
        game.put("power-adv", 8, 10);
        const f1 = game.put("factory", 12, 10);
        const f2 = game.put("factory", 12, 20);
        const refinery = game.put("refinery", 22, 10);
        refinery.getComponent(BuildingComponent).unitToBring = "harvester";
        refinery.getComponent(CommandComponent).rallyPoint = { x: 40.5 * T, y: 30.5 * T };

        const r1 = { x: 26.5 * T, y: 12.5 * T };
        const r2 = { x: 26.5 * T, y: 26.5 * T };
        game.order(COMMAND_TYPES.SET_RALLY, { entityIds: [f1.id], ...r1 });
        game.order(COMMAND_TYPES.SET_RALLY, { entityIds: [f2.id], ...r2 });

        game.order(COMMAND_TYPES.BUILD, { itemId: "patrol-car", category: "unit", buildingId: f1.id });
        game.order(COMMAND_TYPES.BUILD, { itemId: "patrol-car", category: "unit", buildingId: f2.id });
        game.run(2);

        const [harvester] = game.unitsOf("harvester");
        expect(harvester).toBeTruthy();
        expect(harvester.getComponent(CommandComponent).currentCommand).toBeNull();
        expect(harvester.getComponent(MovementComponent).isMoving).toBe(false);

        const scouts = game.unitsOf("patrol-car");
        expect(scouts).toHaveLength(2);
        const targets = scouts.map((s) => s.getComponent(MovementComponent)).map((m) => ({ x: m.targetX, y: m.targetY }));
        expect(targets).toEqual(expect.arrayContaining([
            expect.objectContaining({ x: r1.x, y: r1.y }),
            expect.objectContaining({ x: r2.x, y: r2.y })
        ]));
    });

    test("airfield without rally keeps aircraft parked; airfield with rally dispatches it", () => {
        const game = createGame();
        game.put("hq", 2, 10);
        game.put("power-adv", 8, 10);
        game.put("refinery", 24, 10);
        game.put("factory", 30, 10);
        game.put("radar", 20, 14);
        game.put("tech", 20, 6);
        const airfield = game.put("airfield", 14, 10);
        game.put("runway-piece", 17, 10);
        game.put("runway-piece", 20, 10);

        game.order(COMMAND_TYPES.BUILD, { itemId: "ground-attack-plane", category: "unit", buildingId: airfield.id });
        game.run(0.5);
        expect(game.refused).toEqual([]);
        const [parked] = game.unitsOf("ground-attack-plane");
        expect(parked).toBeTruthy();
        expect(parked.getComponent(UnitComponent).parkedAirfieldId).toBe(airfield.id);
        expect(parked.getComponent(MovementComponent).isMoving).toBe(false);

        const airRally = { x: 30.5 * T, y: 18.5 * T };
        game.order(COMMAND_TYPES.SET_RALLY, { entityIds: [airfield.id], ...airRally });
        game.order(COMMAND_TYPES.BUILD, { itemId: "ground-attack-plane", category: "unit", buildingId: airfield.id });
        game.run(0.5);
        const planes = game.unitsOf("ground-attack-plane");
        const launched = planes.find((e) => e.id !== parked.id);
        expect(launched).toBeTruthy();
        expect(launched.getComponent(MovementComponent).isMoving).toBe(true);
        expect(launched.getComponent(MovementComponent).targetX).toBe(airRally.x);
        expect(launched.getComponent(MovementComponent).targetY).toBe(airRally.y);
    });

    test("SaveLoad and Replay preserve rally points and match deterministic sim hash", () => {
        const setup = () => {
            Entity.nextId = 1;
            const g = createGame({ instantBuild: false });
            g.put("hq", 2, 10);
            g.put("power-adv", 8, 10);
            const f = g.put("factory", 12, 12);
            return { g, f };
        };

        const runA = setup();
        const rally = { x: 25.5 * T, y: 15.5 * T };
        const rec = new ReplayRecorder({ seed: 11, mapName: "rally", rulesVersion: "1" });
        const cmd1 = createCommand(COMMAND_TYPES.SET_RALLY, { entityIds: [runA.f.id], ...rally }, { tick: runA.g.world.tick + 1, playerId: "factionA", seq: 0 });
        const cmd2 = createCommand(COMMAND_TYPES.BUILD, { itemId: "patrol-car", category: "unit", buildingId: runA.f.id }, { tick: runA.g.world.tick + 2, playerId: "factionA", seq: 0 });
        rec.recordCommand(cmd1);
        rec.recordCommand(cmd2);
        runA.g.commands.enqueue(cmd1.type, cmd1.payload, { tick: cmd1.tick, playerId: cmd1.playerId });
        runA.g.commands.enqueue(cmd2.type, cmd2.payload, { tick: cmd2.tick, playerId: cmd2.playerId });
        runA.g.run(3);

        // Save mid-production and resume on a fresh world
        const savedJson = serializeMatch({
            world: runA.g.world,
            match: runA.g.match,
            commandQueue: runA.g.commands.queue,
            tileMap: runA.g.tileMap,
            seed: 11
        });
        runA.g.run(12);
        const expectedHash = hashSimState(runA.g.world, runA.g.match);
        const expectedScout = runA.g.unitsOf("patrol-car")[0];
        expect(expectedScout).toBeTruthy();

        const loadedWorld = new World();
        const loadedCmds = new CommandSystem({ defaultPlayerId: "factionA" });
        const prevNextId = Entity.nextId;
        const { match: loadedMatch, tileMap: loadedTileMap } = deserializeMatch(savedJson, { world: loadedWorld, commandSystem: loadedCmds });
        const loadedFactory = loadedWorld.getEntityById(runA.f.id);
        expect(loadedFactory.getComponent(CommandComponent).rallyPoint).toEqual(rally);

        const loadedGameData = makeGameData();
        const loadedEF = new EntityFactory(loadedWorld, loadedGameData, null, { headless: true });
        const loadedPath = new PathfindingSystem(loadedWorld, loadedTileMap);
        const loadedMove = new MovementSystem(loadedWorld);
        const loadedAI = new AISystem(loadedWorld, loadedTileMap);
        const loadedProgress = new BuildingProgressSystem(loadedWorld, { match: loadedMatch, tileSize: T, buildingDefs });
        const loadedBase = new BaseBuildingSystem(loadedWorld, {
            match: loadedMatch,
            tileMap: loadedTileMap,
            entityFactory: loadedEF,
            buildingDefs,
            unitDefs,
            rules,
            progress: loadedProgress,
            pathfinding: loadedPath,
            playerFaction: "factionA"
        });
        for (const system of [loadedPath, loadedMove, loadedAI, loadedProgress, loadedBase]) loadedWorld.addSystem(system);
        for (let i = 0; i < Math.round(12 * 15); i++) {
            loadedCmds.processTick(loadedWorld.tick + 1, {
                world: loadedWorld,
                match: loadedMatch,
                pathfindingSystem: loadedPath,
                buildingDefs,
                unitDefs,
                onEvent: (event) => loadedBase.handleCommand(event)
            });
            loadedWorld.stepFixedTick(1 / 15);
        }
        expect(hashSimState(loadedWorld, loadedMatch)).toBe(expectedHash);

        // ReplayPlayer replays SET_RALLY identically
        Entity.nextId = prevNextId;
        const runB = setup();
        const player = new ReplayPlayer(rec.toObject());
        const totalTicks = Math.round(15 * 15);
        for (let i = 0; i < totalTicks; i++) {
            const nextTick = runB.g.world.tick + 1;
            for (const c of player.queue.drainForTick(nextTick)) {
                runB.g.commands.enqueue(c.type, c.payload, { tick: c.tick, playerId: c.playerId });
            }
            runB.g.commands.processTick(nextTick, {
                world: runB.g.world,
                match: runB.g.match,
                pathfindingSystem: runB.g.pathfinding,
                buildingDefs,
                unitDefs,
                onEvent: (event) => runB.g.base.handleCommand(event)
            });
            runB.g.world.stepFixedTick(1 / 15);
        }
        expect(runB.f.getComponent(CommandComponent).rallyPoint).toEqual(rally);
        expect(runB.g.unitsOf("patrol-car")).toHaveLength(1);
    });

    test("dead producer's cleared health does not qualify as rally producer", () => {
        const game = createGame();
        const factory = game.put("factory", 10, 10);
        factory.getComponent(HealthComponent).takeDamage(Infinity);
        expect(isUnitProducerBuilding(factory, buildingDefs)).toBe(false);
    });
});

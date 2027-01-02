/**
 * U23: helicopters land to take soldiers in and let them out, over water and
 * walls, and lift vehicles on a hook.
 */

import { beforeAll, beforeEach, describe, expect, test } from "@jest/globals";
import { readFile } from "node:fs/promises";
import path from "node:path";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { createMatchState } from "../../../game/matchState.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { AIComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { Entity } from "../../Entity.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { MovementSystem, UnitMovementSystem } from "../../System.js";
import { World } from "../../World.js";
import { canReach } from "../../combat/targeting.js";
import { SupplySystem } from "../../supply/SupplySystem.js";
import { FuelComponent } from "../../supply/fuel.js";
import { TransportComponent, UnitTransportSystem, canCarryUnit } from "../../transport/UnitTransportSystem.js";
import { AirLiftSystem, FETCH_COMMAND, NO_LANDING_PLACE } from "../AirLiftSystem.js";
import { FallingAircraftSystem, isAirborne } from "../FallingAircraft.js";

const readData = async (url) => JSON.parse(await readFile(path.resolve("public", url.replace(/^\//, "")), "utf8"));
const T = 48;
const STEP = 1 / 15;
const LIFTER = "test-carryall";

let gameData;
let game;

beforeAll(async () => {
    gameData = await new GameDataLoader({ fetchFn: async (url) => ({ ok: true, json: () => readData(url) }) }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const helicopter = gameData.units.get("transport-helicopter");
    gameData.units.set(LIFTER, { ...helicopter, id: LIFTER, transport: { ...helicopter.transport, sling: "any" } });
});

/** A river from north to south at x 30 to 39, and a ring of cliffs-high wood round (60, 20). */
function makeMap() {
    const map = new TileMap({ width: 90, height: 60, tileSize: T });
    for (let y = 0; y < 60; y++) for (let x = 30; x < 40; x++) map.setTerrain(x, y, TERRAIN.WATER);
    for (let y = 14; y <= 26; y++) {
        for (let x = 54; x <= 66; x++) if (x === 54 || x === 66 || y === 14 || y === 26) map.setTerrain(x, y, TERRAIN.CLIFF);
    }
    return map;
}

function newGame() {
    const world = new World();
    const tileMap = makeMap();
    world.tileMap = tileMap;
    const match = createMatchState({ startingCredits: 0, startingResources: gameData.rules.startingResources });
    const pathfinding = new PathfindingSystem(world, tileMap);
    const supply = new SupplySystem(world, {
        match, rules: gameData.rules.supply, upgrades: gameData.rules.upgrades, tileMap,
        buildingDefs: gameData.buildings, unitDefs: gameData.units, onEvent: () => {}
    });
    const options = { unitDefs: gameData.units, getNav: () => pathfinding.nav, tileSize: T };
    const blocked = [];
    const transport = new UnitTransportSystem(world, options);
    const lifts = new AirLiftSystem(world, { ...options, onBlocked: (entity) => blocked.push(entity.id) });
    const falls = new FallingAircraftSystem(world, { rules: gameData.rules.aircraftCrashes, unitDefs: gameData.units, buildingDefs: gameData.buildings });
    world.fallingAircraft = falls;
    for (const system of [new MovementSystem(world), pathfinding, new UnitMovementSystem(world), supply, lifts, transport, falls]) world.addSystem(system);
    return { world, match, tileMap, pathfinding, supply, lifts, blocked, commands: new CommandSystem(), factory: new EntityFactory(world, gameData) };
}

beforeEach(() => {
    Entity.nextId = 1;
    game = newGame();
});

const at = (entity) => entity.getComponent(TransformComponent);
const transportOf = (entity) => entity.getComponent(TransportComponent);
const commandOf = (entity) => entity.getComponent(CommandComponent).currentCommand;
const unit = (id, tx, ty, side = "factionA") => game.factory.createPlayerUnit(id, tx * T, ty * T, side);
const squad = (count, tx, ty) => Array.from({ length: count }, (_, i) => unit("rifle", tx + i % 3, ty + Math.floor(i / 3)));
const terrainUnder = (entity) => game.tileMap.getTerrain(Math.floor(at(entity).x / T), Math.floor(at(entity).y / T));
const tilesBetween = (a, b) => Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y) / T;

function step() {
    const results = game.commands.processTick(game.world.tick + 1, {
        world: game.world, match: game.match, pathfindingSystem: game.pathfinding, supplySystem: game.supply, unitDefs: gameData.units, tileSize: T
    });
    game.world.update(STEP);
    return results;
}
function order(type, payload) {
    game.commands.enqueue(type, payload, { tick: game.world.tick + 1, playerId: "factionA" });
    return step()[0];
}
function run(seconds) {
    for (let i = 0; i < seconds * 15; i++) step();
}
function runUntil(condition, seconds) {
    for (let i = 0; i < seconds * 15 && !condition(); i++) step();
    expect(condition()).toBe(true);
}
const load = (helicopter, units) => order(COMMAND_TYPES.LOAD_TRANSPORT, { entityIds: units.map(({ id }) => id), targetId: helicopter.id });
const unload = (helicopter, tx, ty, rest = {}) => order(COMMAND_TYPES.UNLOAD_TRANSPORT, { entityIds: [helicopter.id], x: tx * T, y: ty * T, ...rest });
const phase = (helicopter) => transportOf(helicopter).lift?.phase ?? null;
const isFull = (helicopter, count) => () => transportOf(helicopter).passengerIds.length === count && !transportOf(helicopter).lift;

describe("soldiers", () => {
    test("it comes to them, lands, and takes the whole squad in one after the other", () => {
        const helicopter = unit("transport-helicopter", 10, 10);
        const soldiers = squad(6, 22, 20);
        expect(load(helicopter, soldiers).ok).toBe(true);
        expect(commandOf(helicopter)).toBe(FETCH_COMMAND);
        expect(transportOf(helicopter).passengerIds).toEqual([]);
        runUntil(() => phase(helicopter) === "ground", 30);
        expect(transportOf(helicopter).passengerIds).toEqual([]); // nobody got in while it flew
        expect(tilesBetween(helicopter, soldiers[0])).toBeLessThan(6);
        runUntil(() => transportOf(helicopter).passengerIds.length === 2, 10);
        runUntil(isFull(helicopter, 6), 20);
        expect(commandOf(helicopter)).toBeNull();
        expect(soldiers.every((soldier) => !soldier.active)).toBe(true);
    });

    test("across the river and into a place behind cliffs that nobody can walk to", () => {
        const helicopter = unit("transport-helicopter", 20, 20);
        const soldiers = squad(4, 22, 20);
        load(helicopter, soldiers);
        runUntil(isFull(helicopter, 4), 40);
        unload(helicopter, 60, 20);
        runUntil(() => phase(helicopter) === "ground", 60);
        expect(transportOf(helicopter).passengerIds).toHaveLength(4);
        runUntil(() => !transportOf(helicopter).lift, 10);
        for (const soldier of soldiers) {
            expect(soldier.active).toBe(true);
            expect(Math.max(Math.abs(at(soldier).x / T - 60), Math.abs(at(soldier).y / T - 20))).toBeLessThan(5.5);
            expect(tilesBetween(soldier, helicopter)).toBeLessThan(3.5);
            const { spawnX, spawnY } = soldier.getComponent(AIComponent); // it stays here and doesn't go back to guard its old place
            expect([spawnX, spawnY]).toEqual([at(soldier).x, at(soldier).y]);
        }
        expect(new Set(soldiers.map((soldier) => `${at(soldier).x},${at(soldier).y}`)).size).toBe(4);
    });

    test("a little into the river it lands on the bank, far out it takes no such order", () => {
        const helicopter = unit("transport-helicopter", 20, 20);
        load(helicopter, squad(2, 22, 20));
        runUntil(isFull(helicopter, 2), 40);
        const refused = unload(helicopter, 35, 30);
        expect(refused).toMatchObject({ ok: false, reason: NO_LANDING_PLACE });
        expect(unload(helicopter, 31, 30).ok).toBe(true);
        runUntil(() => phase(helicopter) === "ground", 40);
        expect(terrainUnder(helicopter)).not.toBe(TERRAIN.WATER);
        expect(at(helicopter).x / T).toBeLessThanOrEqual(29.5);
    });

    test("it doesn't land on a building or on anybody, and picks another place when one is taken meanwhile", () => {
        const helicopter = unit("transport-helicopter", 10, 40);
        load(helicopter, squad(1, 12, 40));
        runUntil(isFull(helicopter, 1), 40);
        game.factory.createBuilding("barracks", 50 * T, 45 * T, "factionA");
        unload(helicopter, 50, 45);
        const first = { ...transportOf(helicopter).lift };
        expect(game.lifts.isStillClear(helicopter, first, new Set([helicopter.id]))).toBe(true);
        unit("main-tank", first.x / T, first.y / T);
        runUntil(() => phase(helicopter) === "ground", 60);
        const { x, y } = transportOf(helicopter).lift;
        expect(Math.hypot(x - first.x, y - first.y)).toBeGreaterThan(T);
        expect(game.blocked).toEqual([]);
    });

    test("with no room left it waits above, says so once, and lands when the place is free", () => {
        const helicopter = unit("transport-helicopter", 46, 20);
        load(helicopter, squad(1, 48, 20));
        runUntil(isFull(helicopter, 1), 40);
        // An island of two tiles each way in the river
        for (const [x, y] of [[34, 40], [35, 40], [34, 41], [35, 41]]) game.tileMap.setTerrain(x, y, TERRAIN.GROUND);
        game.pathfinding.nav.refresh?.(34, 40, 35, 41);
        expect(unload(helicopter, 35, 41).ok).toBe(true);
        const other = unit("rifle", 35, 41);
        run(25);
        expect(transportOf(helicopter).passengerIds).toHaveLength(1);
        expect(game.blocked).toEqual([helicopter.id]);
        game.world.removeEntity(other);
        runUntil(() => phase(helicopter) === "ground", 10);
    });

    test("another order on the way ends it: who waited needn't any more", () => {
        const helicopter = unit("transport-helicopter", 10, 10);
        const soldiers = squad(3, 25, 20);
        load(helicopter, soldiers);
        run(1);
        order(COMMAND_TYPES.MOVE, { entityIds: [helicopter.id], x: 10 * T, y: 50 * T });
        expect(transportOf(helicopter).lift).toBeNull();
        expect(soldiers.map(commandOf)).toEqual([null, null, null]);
        run(20);
        expect(at(helicopter).y / T).toBeGreaterThan(45);
    });

    test("orders lined up behind it are carried out", () => {
        const helicopter = unit("transport-helicopter", 10, 20);
        const soldiers = squad(2, 20, 20);
        load(helicopter, soldiers);
        expect(unload(helicopter, 48, 35, { queued: true }).ok).toBe(true);
        order(COMMAND_TYPES.MOVE, { entityIds: [helicopter.id], x: 10 * T, y: 30 * T, queued: true });
        runUntil(isFull(helicopter, 2), 40);
        runUntil(() => soldiers.every((soldier) => soldier.active), 90);
        expect(at(soldiers[0]).x / T).toBeGreaterThan(40);
        runUntil(() => at(helicopter).x / T < 12, 60);
    });
});

describe("on the ground", () => {
    test("guns that can't shoot at aircraft reach it there, it burns no fuel, and doesn't fall when it is shot", () => {
        const helicopter = unit("transport-helicopter", 20, 20);
        const soldiers = squad(1, 22, 20);
        load(helicopter, soldiers);
        runUntil(isFull(helicopter, 1), 40);
        const gun = new CombatComponent(10);
        gun.canAttackAir = false;
        gun.canAttackGround = true;
        unload(helicopter, 24, 30);
        runUntil(() => phase(helicopter) === "sink", 30);
        expect(canReach(gun, helicopter)).toBe(false);
        expect(isAirborne(helicopter, game.world)).toBe(true);
        runUntil(() => phase(helicopter) === "ground", 5);
        expect(canReach(gun, helicopter)).toBe(true);
        expect(isAirborne(helicopter, game.world)).toBe(false);
        const { amount } = helicopter.getComponent(FuelComponent);
        step();
        expect(helicopter.getComponent(FuelComponent).amount).toBe(amount);
    });
});

describe("a vehicle on the hook", () => {
    test("light ones only for a transport helicopter, any for a heavy lifter, and nothing that floats or flies", () => {
        const helicopter = unit("transport-helicopter", 10, 10);
        const lifter = unit(LIFTER, 12, 10);
        const can = (id) => [helicopter, lifter].map((carrier) => canCarryUnit(carrier, unit(id, 20, 20), gameData.units, game.world));
        expect(can("gun-jeep")).toEqual([true, true]);
        for (const id of ["main-tank", "harvester", "builder", "mobile-mine"]) expect([id, ...can(id)]).toEqual([id, false, true]);
        expect(can("gunboat")).toEqual([false, false]);
        expect(can("transport-helicopter")).toEqual([false, false]);
        expect(can("rifle")).toEqual([true, true]);
        transportOf(lifter).passengerIds = [unit("main-tank", 30, 50).id];
        expect(canCarryUnit(lifter, unit("rifle", 20, 20), gameData.units, game.world)).toBe(false);
        expect(canCarryUnit(lifter, unit("gun-jeep", 20, 20), gameData.units, game.world)).toBe(false);
    });

    test.each(["main-tank", "builder", "harvester"])("%s: over the river and the cliffs, down where it has room", (id) => {
        const lifter = unit(LIFTER, 12, 20);
        const vehicle = unit(id, 20, 20);
        expect(load(lifter, [vehicle]).ok).toBe(true);
        runUntil(() => phase(lifter) === "hang", 30);
        expect(vehicle.active).toBe(true);
        runUntil(isFull(lifter, 1), 5);
        expect(game.lifts.loadOf(lifter)).toBe(vehicle);
        unload(lifter, 60, 20);
        runUntil(() => vehicle.active, 60);
        expect(transportOf(lifter).passengerIds).toEqual([]);
        const movement = vehicle.getComponent(MovementComponent);
        const size = Math.ceil(movement.navWidth);
        const layer = game.pathfinding.nav.layer(movement.movementClass, size);
        expect(layer.fits(Math.round(at(vehicle).x / T - size / 2), Math.round(at(vehicle).y / T - size / 2))).toBe(true);
        expect(Math.abs(at(vehicle).x / T - 60)).toBeLessThan(5.5);
        // It drives on from there
        order(COMMAND_TYPES.MOVE, { entityIds: [vehicle.id], x: 62 * T, y: 23 * T });
        const before = { x: at(vehicle).x, y: at(vehicle).y };
        run(2);
        expect(Math.hypot(at(vehicle).x - before.x, at(vehicle).y - before.y)).toBeGreaterThan(4);
    });

    test("a gap of one tile is enough for a jeep and not for a harvester", () => {
        for (let y = 44; y < 60; y++) for (let x = 40; x < 90; x++) if (x !== 60 || y !== 52) game.tileMap.setTerrain(x, y, TERRAIN.WATER);
        game.pathfinding.nav.refresh?.(40, 44, 89, 59);
        const [forJeep, forHarvester] = [unit(LIFTER, 46, 30), unit(LIFTER, 46, 34)];
        load(forJeep, [unit("gun-jeep", 48, 30)]);
        load(forHarvester, [unit("harvester", 48, 34)]);
        runUntil(() => isFull(forJeep, 1)() && isFull(forHarvester, 1)(), 30);
        expect(unload(forHarvester, 60, 52)).toMatchObject({ ok: false, reason: NO_LANDING_PLACE });
        expect(unload(forJeep, 60, 52).ok).toBe(true);
    });
});

describe("shot down", () => {
    test.each([["soldiers", "transport-helicopter", "rifle"], ["the vehicle", LIFTER, "main-tank"]])("%s on board are lost with it", (_, carrier, cargo) => {
        const helicopter = unit(carrier, 20, 20);
        const aboard = unit(cargo, 23, 20);
        load(helicopter, [aboard]);
        runUntil(isFull(helicopter, 1), 40);
        unload(helicopter, 50, 35);
        run(3);
        Object.assign(helicopter.getComponent(HealthComponent), { currentHealth: 0, isDead: true });
        const { id } = aboard;
        step();
        expect(aboard.getComponent(HealthComponent)?.isDead ?? true).toBe(true);
        run(5);
        expect(game.world.getEntityById(id)?.active ?? false).toBe(false);
    });

    test("soldiers in a carrier on the hook too", () => {
        const lifter = unit(LIFTER, 20, 20);
        const carrier = unit("apc", 23, 20);
        const soldier = unit("rifle", 24, 20);
        load(carrier, [soldier]);
        run(3);
        expect(transportOf(carrier).passengerIds).toEqual([soldier.id]);
        load(lifter, [carrier]);
        runUntil(isFull(lifter, 1), 40);
        order(COMMAND_TYPES.MOVE, { entityIds: [lifter.id], x: 40 * T, y: 40 * T });
        run(3);
        expect(tilesBetween(soldier, lifter)).toBeLessThan(0.5);
        Object.assign(lifter.getComponent(HealthComponent), { currentHealth: 0, isDead: true });
        step();
        expect(soldier.getComponent(HealthComponent)?.isDead ?? true).toBe(true);
    });
});

test.each(["fly", "sink", "ground", "hang"])("a match saved while it is in the phase %s goes on the same", (wanted) => {
    const isHook = wanted === "hang";
    const helicopter = unit(isHook ? LIFTER : "transport-helicopter", 12, 20);
    const cargo = isHook ? [unit("main-tank", 22, 20)] : squad(3, 22, 20);
    load(helicopter, cargo);
    runUntil(() => phase(helicopter) === wanted, 30);
    run(0.2);
    const json = serializeMatch({ world: game.world, match: game.match });
    const hash = hashSimState(game.world);
    const lift = JSON.parse(JSON.stringify(transportOf(helicopter).lift));
    const finish = (entity) => {
        runUntil(isFull(entity, cargo.length), 40);
        unload(entity, 50, 20);
        runUntil(() => transportOf(entity).passengerIds.length === 0, 60);
        return [game.world.tick, hashSimState(game.world)];
    };
    const straight = finish(helicopter);

    game = newGame();
    deserializeMatch(json, { world: game.world, match: game.match, verifyChecksum: false });
    const loaded = game.world.getEntityById(helicopter.id);
    expect(transportOf(loaded).lift).toEqual(lift);
    expect(hashSimState(game.world)).toBe(hash);
    if (wanted !== "fly") expect(finish(loaded)).toEqual(straight);
    else finish(loaded);
});

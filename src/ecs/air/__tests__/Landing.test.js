/** U83: helicopters land on order, by themselves, and stay on the ground until the next order. */

import { beforeAll, beforeEach, describe, expect, test } from "@jest/globals";
import { readFile } from "node:fs/promises";
import path from "node:path";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { createMatchState } from "../../../game/matchState.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { describeSelectedUnit, evaluateUnitOrders } from "../../../ui/selectionPanelModel.js";
import { CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { Entity } from "../../Entity.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { MovementSystem, UnitMovementSystem } from "../../System.js";
import { World } from "../../World.js";
import { recomputeBuildingPartGroups } from "../../building/BuildingParts.js";
import { canReach } from "../../combat/targeting.js";
import { OrderQueueSystem } from "../../orders/OrderQueueSystem.js";
import { SupplySystem } from "../../supply/SupplySystem.js";
import { FuelComponent } from "../../supply/fuel.js";
import { TransportComponent, UnitTransportSystem } from "../../transport/UnitTransportSystem.js";
import { AirLiftSystem, NO_LANDING_PLACE } from "../AirLiftSystem.js";
import { isLandedInField, liftJobHeight } from "../fieldLanding.js";

const readData = async (url) => JSON.parse(await readFile(path.resolve("public", url.replace(/^\//, "")), "utf8"));
const T = 48;
const HELI = "transport-helicopter";
let gameData;
let game;

beforeAll(async () => {
    gameData = await new GameDataLoader({ fetchFn: async (url) => ({ ok: true, json: () => readData(url) }) }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

/** Water from x 50 on. */
function wire(world) {
    const tileMap = new TileMap({ width: 120, height: 60, tileSize: T });
    for (let y = 0; y < 60; y++) for (let x = 50; x < 120; x++) tileMap.setTerrain(x, y, TERRAIN.WATER);
    world.tileMap = tileMap;
    const match = createMatchState({ startingCredits: 0, startingResources: gameData.rules.startingResources });
    const pathfinding = new PathfindingSystem(world, tileMap);
    const supply = new SupplySystem(world, {
        match, rules: gameData.rules.supply, upgrades: gameData.rules.upgrades, tileMap, buildingDefs: gameData.buildings, unitDefs: gameData.units
    });
    const options = { unitDefs: gameData.units, getNav: () => pathfinding.nav, tileSize: T };
    for (const system of [
        new OrderQueueSystem(world, { tileSize: T }), new MovementSystem(world), pathfinding, new UnitMovementSystem(world), supply,
        new AirLiftSystem(world, options), new UnitTransportSystem(world, options)
    ]) world.addSystem(system);
    return { world, match, tileMap, pathfinding, supply, commands: new CommandSystem(), factory: new EntityFactory(world, gameData) };
}
beforeEach(() => {
    Entity.nextId = 1;
    game = wire(new World());
});

const at = (entity) => entity.getComponent(TransformComponent);
const cargo = (entity) => entity.getComponent(TransportComponent);
const fuelOf = (entity) => entity.getComponent(FuelComponent);
const healthOf = (entity) => entity.getComponent(HealthComponent);
const commandOf = (entity) => entity.getComponent(CommandComponent).currentCommand;
const unit = (id, tx, ty, side = "factionA") => game.factory.createPlayerUnit(id, tx * T, ty * T, side);
const tiles = (a, { x, y }) => Math.hypot(at(a).x - x, at(a).y - y) / T;
const isDown = (entity) => cargo(entity).landed?.phase === "ground";
function build(type, tx, ty) {
    const { width, height } = gameData.buildings.get(type);
    const entity = game.factory.createBuilding(type, (tx + width / 2) * T, (ty + height / 2) * T, "factionA");
    recomputeBuildingPartGroups(game.world, gameData.buildings, T);
    return entity;
}
function step() {
    const results = game.commands.processTick(game.world.tick + 1, {
        world: game.world, match: game.match, pathfindingSystem: game.pathfinding, supplySystem: game.supply, unitDefs: gameData.units, tileSize: T
    });
    game.world.update(1 / 15);
    return results;
}
function order(type, entities, payload = {}) {
    game.commands.enqueue(type, { entityIds: entities.map(({ id }) => id), ...payload }, { tick: game.world.tick + 1, playerId: "factionA" });
    return step()[0];
}
const land = (entities, tx, ty, more = {}) => order(COMMAND_TYPES.LAND, [entities].flat(), { x: tx * T, y: ty * T, ...more });
const run = (seconds) => { for (let i = 0; i < seconds * 15; i++) step(); };
function until(condition, seconds) {
    for (let i = 0; i < seconds * 15 && !condition(); i++) step();
    expect(condition()).toBe(true);
}

describe("on order", () => {
    test("an empty one lands where it was sent, burns nothing, stands on the ground for every gun, and stays", () => {
        const heli = unit(HELI, 10, 10);
        expect(land(heli, 25, 20).ok).toBe(true);
        until(() => isDown(heli), 30);
        expect(tiles(heli, { x: 25 * T, y: 20 * T })).toBeLessThan(1);
        expect(commandOf(heli)).toBeNull();
        expect([isLandedInField(heli), liftJobHeight(heli), canReach(unit("line-tank", 27, 22, "factionB").getComponent(CombatComponent), heli)]).toEqual([true, 0, true]);
        const before = fuelOf(heli).amount;
        run(60);
        expect(isDown(heli)).toBe(true);
        expect(fuelOf(heli).amount).toBe(before);
        fuelOf(heli).amount = 1;
        expect(describeSelectedUnit(heli).fuelNote).toBe(""); // no warning that it turns back
    });

    test("it needs two seconds to take off for the next order", () => {
        const heli = unit(HELI, 10, 10);
        land(heli, 15, 10);
        until(() => isDown(heli), 20);
        const { x, y } = at(heli);
        order(COMMAND_TYPES.MOVE, [heli], { x: 30 * T, y: 10 * T });
        run(1.7);
        expect(at(heli)).toMatchObject({ x, y });
        until(() => tiles(heli, { x: 30 * T, y: 10 * T }) < 1, 20);
        expect(cargo(heli).landed).toBeNull();
    });

    test("four of them come down side by side, and one with soldiers keeps them on board", () => {
        const helis = [0, 1, 2, 3].map((i) => unit(HELI, 8 + 3 * i, 10));
        const soldiers = [0, 1].map((i) => unit("rifle", 8 + i, 13));
        order(COMMAND_TYPES.LOAD_TRANSPORT, soldiers, { targetId: helis[0].id });
        until(() => cargo(helis[0]).passengerIds.length === 2, 30);
        expect(land(helis, 30, 30).affectedIds).toHaveLength(4);
        until(() => helis.every(isDown), 40);
        for (const a of helis) for (const b of helis) if (a !== b) expect(tiles(a, at(b))).toBeGreaterThanOrEqual(1.9);
        expect(cargo(helis[0]).passengerIds).toHaveLength(2);
    });

    test("over open water there is no place, near the shore it takes the shore", () => {
        const heli = unit(HELI, 40, 10);
        expect(land(heli, 90, 30)).toMatchObject({ ok: false, reason: NO_LANDING_PLACE });
        expect(land(heli, 55, 10).ok).toBe(true);
        until(() => isDown(heli), 30);
        expect(at(heli).x / T).toBeLessThan(50);
    });

    test("with Shift it lands after what it does first, and planes and the airship have no such order", () => {
        const heli = unit(HELI, 10, 10);
        order(COMMAND_TYPES.MOVE, [heli], { x: 20 * T, y: 10 * T });
        land(heli, 20, 25, { queued: true });
        until(() => isDown(heli), 40);
        expect(tiles(heli, { x: 20 * T, y: 25 * T })).toBeLessThan(1);
        const plane = unit("jet-fighter", 10, 20);
        expect(land(plane, 20, 20).ok).toBe(false);
        const offers = (one) => evaluateUnitOrders([one]).find(({ id }) => id === "land").supported;
        expect([offers(heli), offers(plane)]).toEqual([true, false]);
    });
});

describe("without an order", () => {
    test("after 20 seconds it lands by itself, but not with an enemy near", () => {
        const heli = unit(HELI, 20, 20);
        order(COMMAND_TYPES.MOVE, [heli], { x: 22 * T, y: 20 * T });
        run(18);
        expect(cargo(heli).landed).toBeNull();
        until(() => isDown(heli), 10);
        const other = unit(HELI, 20, 45);
        unit("rifle", 25, 45, "factionB");
        run(40);
        expect(cargo(other).landed).toBeNull();
    });

    test("with the soldiers aboard it waits on the ground, and lets them out there at once", () => {
        const heli = unit(HELI, 15, 15);
        const soldiers = [0, 1].map((i) => unit("rifle", 20 + i, 20));
        order(COMMAND_TYPES.LOAD_TRANSPORT, soldiers, { targetId: heli.id });
        until(() => cargo(heli).passengerIds.length === 2 && isDown(heli), 40);
        run(30);
        expect(isDown(heli)).toBe(true);
        order(COMMAND_TYPES.UNLOAD_TRANSPORT, [heli]);
        run(2);
        expect(cargo(heli).passengerIds).toHaveLength(0);
        expect(isDown(heli)).toBe(true);
    });

    test("hit on the ground it takes off, unless it was told to hold", () => {
        const [heli, held] = [unit(HELI, 10, 10), unit(HELI, 20, 10)];
        land(heli, 10, 15);
        land(held, 20, 15);
        until(() => isDown(heli) && isDown(held), 20);
        held.getComponent(CommandComponent).stance = "hold";
        for (const one of [heli, held]) healthOf(one).currentHealth -= 5;
        run(3);
        expect([cargo(heli).landed === null, isDown(held)]).toEqual([true, true]);
    });

    test("far from any airfield with its last fuel it lands instead of falling", () => {
        const heli = unit(HELI, 20, 20);
        fuelOf(heli).amount = fuelOf(heli).capacity * 0.1;
        until(() => isDown(heli), 10);
        run(30);
        expect(heli.active).toBe(true);
    });
});

describe("airfields", () => {
    test("sent to a helipad that it wasn't built at, it lands there and is filled up; with no place left it lands beside it", () => {
        build("hq", 10, 20);
        const pad = build("helipad", 15, 20);
        const heli = unit(HELI, 30, 10);
        fuelOf(heli).amount = fuelOf(heli).capacity * 0.6;
        order(COMMAND_TYPES.MOVE, [heli], { x: at(pad).x, y: at(pad).y });
        until(() => fuelOf(heli).flight.isDown, 40);
        expect(heli.getComponent(UnitComponent).parkedAirfieldId).toBe(pad.id);
        const before = fuelOf(heli).amount;
        run(5);
        expect(fuelOf(heli).amount).toBeGreaterThan(before);

        const second = unit(HELI, 30, 15);
        order(COMMAND_TYPES.MOVE, [second], { x: at(pad).x, y: at(pad).y });
        until(() => isDown(second), 40);
        expect(tiles(second, at(pad))).toBeLessThan(6);
        expect(tiles(second, at(heli))).toBeGreaterThan(1.5);
    });
});

test("a saved match keeps it on the ground", () => {
    const heli = unit(HELI, 10, 10);
    land(heli, 15, 10);
    until(() => isDown(heli), 20);
    const saved = JSON.parse(JSON.stringify(serializeMatch({ world: game.world, match: game.match, tileMap: game.tileMap, commandSystem: game.commands })));
    const other = wire(new World());
    const { match } = deserializeMatch(saved, { world: other.world });
    Object.assign(game, other, { match });
    const again = game.world.getEntityById(heli.id);
    expect(isDown(again)).toBe(true);
    run(10);
    expect(isDown(again)).toBe(true);
    expect(again.getComponent(MovementComponent).isMoving).toBe(false);
    expect(again.hasComponent(CombatComponent)).toBe(heli.hasComponent(CombatComponent));
});

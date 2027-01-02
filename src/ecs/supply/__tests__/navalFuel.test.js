/** Ships and their fuel (NV18, NV22), with the systems of a match on open water and a pier. */

import fs from "fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { createMatchState } from "../../../game/matchState.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import {
    CommandComponent, EntityFactory, FuelComponent, MovementComponent, MovementSystem, SupplySourceComponent, SupplySystem,
    TransformComponent, UnitComponent, UnitMovementSystem, World
} from "../../index.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { hasPower } from "../fuel.js";
import { SHIP_DRIFT_SPEED_FACTOR, SHIP_REFUEL_BUILDINGS, TOW_SPEED_FACTOR } from "../navalFuel.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const T = 48;
const SHIPS = ["gunboat", "landing-craft", "frigate", "cruiser", "aircraft-carrier", "container-ship"];

let gameData;
let game;

beforeAll(async () => {
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

beforeEach(() => {
    const world = new World();
    const tileMap = new TileMap({ width: 120, height: 40, tileSize: T });
    for (let y = 0; y < 40; y++) for (let x = 20; x < 120; x++) tileMap.setTerrain(x, y, TERRAIN.WATER);
    const match = createMatchState({ startingCredits: 0, startingResources: { ...gameData.rules.startingResources, diesel: 200 } });
    const pathfinding = new PathfindingSystem(world, tileMap);
    const events = [];
    const supply = new SupplySystem(world, {
        match, rules: gameData.rules.supply, upgrades: gameData.rules.upgrades, tileMap, onEvent: (e) => events.push(e.type)
    });
    for (const system of [new MovementSystem(world), pathfinding, new UnitMovementSystem(world), supply]) world.addSystem(system);
    game = { world, match, pathfinding, supply, events, commands: new CommandSystem(), factory: new EntityFactory(world, gameData) };
});

const ship = (id, tx, ty, share = 1, faction = "factionA") => {
    const entity = game.factory.createPlayerUnit(id, tx * T, ty * T, faction);
    const fuel = entity.getComponent(FuelComponent);
    fuel.amount = fuel.capacity * share;
    return entity;
};
const building = (id, tx, ty) => game.factory.createBuilding(id, tx * T, ty * T, "factionA");
const fuelOf = (entity) => entity.getComponent(FuelComponent);
const tileX = (entity) => entity.getComponent(TransformComponent).x / T;
const sail = (entities, tx, ty) => game.commands.enqueue(COMMAND_TYPES.MOVE, { entityIds: entities.map((e) => e.id), x: tx * T, y: ty * T }, { tick: game.world.tick + 1, playerId: "factionA" });
const run = (seconds) => {
    for (let i = 0; i < seconds * 15; i++) {
        game.commands.processTick(game.world.tick + 1, {
            world: game.world, match: game.match, pathfindingSystem: game.pathfinding, supplySystem: game.supply
        });
        game.world.update(1 / 15);
    }
};

test("every ship has a tank for about four crossings of 120 tiles, and yard and pier fill it", () => {
    for (const id of SHIPS) expect(gameData.units.get(id).fuel.range).toBeGreaterThanOrEqual(480);
    for (const id of SHIP_REFUEL_BUILDINGS.filter((type) => gameData.buildings.has(type))) {
        expect(building(id, 18, 10).getComponent(SupplySourceComponent)?.fromStockpile).toBe(true);
    }
});

test("a ship that is low and has no orders sails to the pier, not to a refinery nearer by, and comes back", () => {
    building("refinery", 14, 30);
    building("pier", 20, 10);
    const low = ship("gunboat", 34, 30, 0.2);
    let filled = false;
    for (let i = 0; i < 60 && !filled; i++) {
        run(2);
        filled = fuelOf(low).level() > 0.95;
    }
    expect(filled).toBe(true);
    expect(low.getComponent(TransformComponent).y / T).toBeLessThan(20);
    run(60);
    expect(tileX(low)).toBeGreaterThan(30);
});

test("an empty ship drifts at a tenth of its speed, can still shoot, and is reported once", () => {
    const empty = ship("gunboat", 40, 10, 0);
    const full = ship("gunboat", 40, 30);
    sail([empty], 100, 10);
    sail([full], 100, 30);
    run(20);
    expect(hasPower(empty)).toBe(true);
    expect(empty.getComponent(UnitComponent).canMove).toBe(true);
    const share = (tileX(empty) - 40) / (tileX(full) - 40);
    expect(share).toBeGreaterThan(SHIP_DRIFT_SPEED_FACTOR * 0.7);
    expect(share).toBeLessThan(SHIP_DRIFT_SPEED_FACTOR * 1.3);
    expect(game.events.filter((type) => type === "fuel:empty")).toHaveLength(1);
});

test("a ship with fuel tows an empty one of its side that sails beside it, and no other", () => {
    const empty = ship("gunboat", 40, 10, 0);
    const tug = ship("gunboat", 41.5, 10);
    const passing = ship("gunboat", 40, 12, 1, "factionB");
    sail([empty, tug], 100, 10);
    run(4);
    const { speed } = empty.getComponent(MovementComponent);
    expect(empty.getComponent(MovementComponent).fuelCap).toBeCloseTo(speed * TOW_SPEED_FACTOR);
    expect(tug.getComponent(MovementComponent).fuelCap).toBeCloseTo(speed * TOW_SPEED_FACTOR);
    expect(passing.getComponent(MovementComponent).fuelCap).toBeNull();
    const before = tileX(empty);
    run(10);
    expect(tileX(empty) - before).toBeGreaterThan((10 * speed * TOW_SPEED_FACTOR * 0.7) / T);
});

test("a supply truck on land does not set out for a ship, and an empty ship stays empty after loading", () => {
    const empty = ship("gunboat", 26, 10, 0);
    const truck = game.factory.createPlayerUnit("supply-truck", 15 * T, 10 * T, "factionA");
    run(5);
    expect(truck.getComponent(CommandComponent).currentCommand).toBeNull();
    const restored = new World();
    deserializeMatch(serializeMatch({ world: game.world, match: { players: null }, seed: 9 }), { world: restored });
    expect(fuelOf(restored.getEntityById(empty.id))).toMatchObject({ amount: 0, drifting: true, stranded: false });
});

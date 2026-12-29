/** Fuel: burning it, running empty, and every way to get more. Real data, on open ground. */

import fs from "fs";
import * as PIXI from "pixi.js";
import { CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { TileMap } from "../../../map/TileMap.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import {
    BuildingComponent, CombatComponent, CombatSystem, CommandComponent, EntityFactory, FuelComponent, HealthComponent,
    MovementComponent, MovementSystem, SupplySourceComponent, SupplySystem, TransformComponent, UnitComponent,
    UnitMovementSystem, World
} from "../../index.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const T = 48;
const STEP = 1 / 15;

let gameData;
let game;

beforeAll(async () => {
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

function newGame() {
    const world = new World();
    const tileMap = new TileMap({ width: 100, height: 60, tileSize: T });
    const match = createMatchState({ startingCredits: 0, startingResources: gameData.rules.startingResources });
    const pathfinding = new PathfindingSystem(world, tileMap);
    const events = [];
    const supply = new SupplySystem(world, { match, rules: gameData.rules.supply, tileMap, onEvent: (e) => events.push(e) });
    for (const system of [new MovementSystem(world), pathfinding, new UnitMovementSystem(world), new CombatSystem(world), supply]) {
        world.addSystem(system);
    }
    return { world, tileMap, match, pathfinding, supply, events, commands: new CommandSystem(), factory: new EntityFactory(world, gameData) };
}

beforeEach(() => {
    game = newGame();
});

const unit = (id, tx, ty, faction = "factionA") => game.factory.createPlayerUnit(id, tx * T, ty * T, faction);
const building = (id, tx, ty, faction = "factionA") => game.factory.createBuilding(id, tx * T, ty * T, faction);
const fuelOf = (entity) => entity.getComponent(FuelComponent);
const drain = (entity, share) => { fuelOf(entity).amount = fuelOf(entity).capacity * share; };
const at = (entity) => entity.getComponent(TransformComponent);
const tilesApart = (a, tx, ty) => Math.hypot(at(a).x / T - tx, at(a).y / T - ty);
const stock = (faction = "factionA") => getFactionResources(game.match, faction);
const eventTypes = () => game.events.map((e) => e.type);

function order(type, payload, faction = "factionA") {
    game.commands.enqueue(type, payload, { tick: game.world.tick + 1, playerId: faction });
}
function run(seconds) {
    for (let i = 0; i < seconds * 15; i++) {
        game.commands.processTick(game.world.tick + 1, {
            world: game.world, match: game.match, pathfindingSystem: game.pathfinding, supplySystem: game.supply
        });
        game.world.update(STEP);
    }
}

describe("running on fuel", () => {
    test("every vehicle that drives has a tank; people, aircraft and trains do not", () => {
        const withTank = gameData.getAvailableUnits().filter((u) => u.fuel).map((u) => u.id);
        const vehicles = gameData.getAvailableUnits().filter((u) => u.class === "vehicle" && u.id !== "train" && u.movementClass !== "naval").map((u) => u.id);
        expect(withTank.sort()).toEqual(vehicles.sort());
    });

    test("driving uses as much as the distance, standing still uses none", () => {
        const tank = unit("main-tank", 10, 10);
        run(2);
        expect(fuelOf(tank).amount).toBe(200);
        order("move", { entityIds: [tank.id], x: 30 * T, y: 10 * T });
        run(40);
        expect(tilesApart(tank, 30, 10)).toBeLessThan(1);
        expect(200 - fuelOf(tank).amount).toBeCloseTo(20, 0);
    });

    test("shooting uses fuel too", () => {
        const tank = unit("main-tank", 10, 10);
        unit("main-tank", 13, 10, "factionB").getComponent(HealthComponent).currentHealth = 1e6;
        run(10);
        const shots = (200 - fuelOf(tank).amount) / (200 / 80);
        expect(shots).toBeGreaterThanOrEqual(5);
        expect(shots).toBeCloseTo(Math.round(shots), 5);
    });

    test("an empty tank neither drives nor shoots, and its owner is told once", () => {
        const tank = unit("main-tank", 10, 10);
        const enemy = unit("harvester", 13, 10, "factionB");
        drain(tank, 0);
        order("attack", { entityIds: [tank.id], targetId: enemy.id });
        const health = enemy.getComponent(HealthComponent);
        run(5);
        expect(health.currentHealth).toBe(health.maxHealth);
        order("move", { entityIds: [tank.id], x: 30 * T, y: 10 * T });
        run(5);
        expect(tilesApart(tank, 10, 10)).toBeLessThan(0.05);
        expect(eventTypes().filter((t) => t === "fuel:empty")).toHaveLength(1);
    });

    test("it runs dry on the way and goes on when it gets fuel", () => {
        const tank = unit("main-tank", 10, 10);
        fuelOf(tank).amount = 5;
        order("move", { entityIds: [tank.id], x: 30 * T, y: 10 * T });
        run(20);
        expect(tilesApart(tank, 15, 10)).toBeLessThan(1);
        fuelOf(tank).amount = 100;
        run(40);
        expect(tilesApart(tank, 30, 10)).toBeLessThan(1);
    });

    test("an attack order goes on as well", () => {
        const tank = unit("main-tank", 10, 10);
        const enemy = unit("harvester", 30, 10, "factionB");
        fuelOf(tank).amount = 5;
        order("attack", { entityIds: [tank.id], targetId: enemy.id });
        run(20);
        expect(fuelOf(tank).stranded).toBe(true);
        fuelOf(tank).amount = 100;
        run(40);
        const health = enemy.getComponent(HealthComponent);
        expect(!enemy.active || health.currentHealth < health.maxHealth).toBe(true);
    });
});

describe("at the base", () => {
    test("vehicles near it fill up from the stockpile", () => {
        building("hq", 20, 20);
        const tank = unit("main-tank", 25, 20);
        drain(tank, 0);
        stock().diesel = 10;
        run(9);
        expect(fuelOf(tank).level()).toBe(1);
        expect(stock().diesel).toBe(8);
        expect(fuelOf(tank).stranded).toBe(false);
        expect(eventTypes()).toEqual([]); // no warning while it fills up
    });

    test("without fuel in the stockpile it goes slowly, for free", () => {
        building("hq", 20, 20);
        const tank = unit("main-tank", 25, 20);
        drain(tank, 0);
        stock().diesel = 0;
        run(8);
        expect(fuelOf(tank).level()).toBeCloseTo(0.25, 1);
        expect(stock().diesel).toBe(0);
    });

    test("Geneva initializes fuel burnScale immediately at spawn before SupplySystem ticks", () => {
        const gecTank = unit("main-tank", 10, 10, "factionC");
        const unccTank = unit("main-tank", 10, 14, "factionA");
        expect(fuelOf(gecTank).burnScale).toBeCloseTo(1 / 1.35, 6);
        expect(fuelOf(unccTank).burnScale).toBe(1);

        const before = fuelOf(gecTank).amount;
        fuelOf(gecTank).burnShot();
        expect(before - fuelOf(gecTank).amount).toBeCloseTo(fuelOf(gecTank).shotCost / 1.35, 6);
    });

    test("Geneva runs on efficient diesel at Tiers 1–2 and unlocks clean-energy fallback + 2x range with Synthetic Catalytic Fuel", () => {
        building("hq", 20, 20, "factionC");
        const gecTank = unit("main-tank", 25, 20, "factionC");
        const unccTank = unit("main-tank", 25, 30, "factionA");
        expect(game.supply.resourceFor("factionC")).toBe("diesel");
        drain(gecTank, 0);
        Object.assign(stock("factionC"), { diesel: 5, "clean-energy": 5 });
        run(9);
        expect(stock("factionC")).toMatchObject({ diesel: 3, "clean-energy": 5 });

        // Baseline efficiency: Geneva burns less fuel per tile driven than UNCC.
        fuelOf(gecTank).amount = 200;
        fuelOf(unccTank).amount = 200;
        order("move", { entityIds: [gecTank.id], x: 45 * T, y: 20 * T }, "factionC");
        order("move", { entityIds: [unccTank.id], x: 45 * T, y: 30 * T }, "factionA");
        run(20);
        expect(fuelOf(gecTank).amount).toBeGreaterThan(fuelOf(unccTank).amount);

        // Tier 3 upgrade: clean-energy fallback when diesel is empty + 2x range boost.
        game.supply.upgrades = gameData.rules.upgrades;
        game.match.upgrades = { factionC: ["synthetic-catalytic-fuel"] };
        const fallbackTank = unit("main-tank", 24, 20, "factionC");
        drain(fallbackTank, 0);
        Object.assign(stock("factionC"), { diesel: 0, "clean-energy": 5 });
        run(9);
        expect(fuelOf(fallbackTank).level()).toBe(1);
        expect(stock("factionC")["clean-energy"]).toBe(3);
    });

    test("an enemy base, or one still being built or without power, gives nothing", () => {
        building("hq", 20, 20, "factionB");
        building("factory", 20, 30).getComponent(BuildingComponent).constructing = true;
        building("repair", 26, 25).getComponent(BuildingComponent).powered = false;
        const tank = unit("main-tank", 20, 25);
        drain(tank, 0.5);
        tank.getComponent(CombatComponent).damage = 0;
        fuelOf(tank).shotCost = 0;
        run(3);
        expect(fuelOf(tank).level()).toBe(0.5);
    });

    test("the refuel order drives there and the vehicle stays; an idle low one also comes back", () => {
        building("hq", 20, 20);
        stock().diesel = 20;
        const sent = unit("main-tank", 40, 20);
        const idle = unit("main-tank", 40, 30);
        drain(sent, 0.6);
        drain(idle, 0.2);
        order("refuel", { entityIds: [sent.id] });
        run(120);
        expect(fuelOf(sent).level()).toBeGreaterThan(0.95);
        expect(tilesApart(sent, 20, 20)).toBeLessThan(10);
        expect(fuelOf(idle).level()).toBeGreaterThan(0.8);
        expect(tilesApart(idle, 40, 30)).toBeLessThan(1);
    });

    test("a vehicle on the player's orders only warns", () => {
        building("hq", 10, 20);
        const tank = unit("main-tank", 40, 20);
        drain(tank, 0.24);
        order("move", { entityIds: [tank.id], x: 60 * T, y: 20 * T });
        run(3);
        expect(at(tank).x).toBeGreaterThan(40 * T);
        expect(eventTypes()).toContain("fuel:low");
    });

    test("with nowhere to go, the refuel order ends and says so", () => {
        const tank = unit("main-tank", 40, 20);
        drain(tank, 0.5);
        order("refuel", { entityIds: [tank.id] });
        run(1);
        expect(eventTypes()).toContain("fuel:no_supply");
        expect(tank.getComponent(CommandComponent).currentCommand).toBeNull();
    });
});

describe("supply trucks", () => {
    test("one drives to an empty tank, fills it and goes back to its post", () => {
        const truck = unit("supply-truck", 10, 10);
        const tank = unit("main-tank", 30, 10);
        drain(tank, 0);
        run(60);
        expect(fuelOf(tank).level()).toBeGreaterThan(0.9);
        expect(truck.getComponent(SupplySourceComponent).stock).toBeLessThan(11);
        expect(tilesApart(truck, 10, 10)).toBeLessThan(1.5);
    });

    test("an empty truck loads up at the base", () => {
        building("hq", 20, 20);
        stock().diesel = 30;
        const truck = unit("supply-truck", 40, 20);
        const load = truck.getComponent(SupplySourceComponent);
        load.stock = 0;
        run(80);
        expect(load.stock).toBeGreaterThan(11.5);
        expect(stock().diesel).toBeLessThanOrEqual(18);
        expect(tilesApart(truck, 40, 20)).toBeLessThan(1.5);
    });

    test("two trucks do not go to the same vehicle", () => {
        const trucks = [unit("supply-truck", 10, 10), unit("supply-truck", 10, 14)];
        const tanks = [unit("main-tank", 30, 10), unit("main-tank", 30, 30)];
        tanks.forEach((tank) => drain(tank, 0));
        run(2);
        const targets = trucks.map((t) => t.getComponent(CommandComponent).commandTarget?.targetId);
        expect(new Set(targets)).toEqual(new Set(tanks.map((t) => t.id)));
    });

    test("it does not feed the enemy", () => {
        unit("supply-truck", 10, 10);
        const tank = unit("main-tank", 12, 10, "factionB");
        drain(tank, 0);
        run(5);
        expect(fuelOf(tank).amount).toBe(0);
    });

    test("anything with a stock and a place refuels, such as a train's wagon", () => {
        const wagon = game.world.createEntity();
        wagon.addComponent(new TransformComponent(12 * T, 10 * T));
        wagon.addComponent(new SupplySourceComponent({ stock: 1, radius: 3, fillSeconds: 5, faction: "factionA" }));
        game.world.refreshEntity(wagon);
        const tank = unit("main-tank", 10, 10);
        drain(tank, 0);
        run(10);
        expect(fuelOf(tank).level()).toBeCloseTo(0.5, 2); // half a tank for one diesel
        expect(wagon.getComponent(SupplySourceComponent).stock).toBeCloseTo(0, 5);
        expect(wagon.active).toBe(true);
    });
});

describe("air drops", () => {
    test("a plane drops a crate that refuels, and flies off", () => {
        building("hq", 20, 40);
        stock().steel = 16;
        const tank = unit("main-tank", 50, 10);
        drain(tank, 0);
        order("air_drop", { x: 52 * T, y: 10 * T });
        run(1);
        expect(stock().steel).toBe(2);
        run(29);
        expect(eventTypes()).toEqual(expect.arrayContaining(["air_drop:sent", "air_drop:landed"]));
        expect(fuelOf(tank).level()).toBeGreaterThan(0.9);
        run(180);
        const left = [...game.world.entities].filter((e) => !e.hasComponent(UnitComponent) && !e.hasComponent(BuildingComponent));
        expect(left).toHaveLength(0);
    });

    test("it needs a headquarters or airfield, steel, dry land and time for the next plane", () => {
        const refusal = () => game.supply.requestAirDrop("factionA", 50 * T, 10 * T).reason;
        expect(refusal()).toBe("no_base");
        building("hq", 20, 40);
        stock().steel = 0;
        expect(refusal()).toBe("too_expensive");
        stock().steel = 50;
        expect(game.supply.requestAirDrop("factionA", -50, 0).reason).toBe("bad_ground");
        expect(refusal()).toBeUndefined();
        expect(refusal()).toBe("not_ready");
        expect(game.supply.airDropStatus("factionA").waitMs).toBe(180000);
        expect(stock().steel).toBe(36);
    });

    test("an airfield halves the wait", () => {
        building("hq", 20, 40);
        building("airfield", 40, 40);
        expect(game.supply.airDropStatus("factionA").nextWaitSeconds).toBe(90);
    });
});

test("a saved game keeps tanks, loads, crates and the plane in the air", () => {
    building("hq", 20, 40);
    stock().steel = 20;
    drain(unit("main-tank", 50, 10), 0);
    unit("supply-truck", 90, 50);
    game.supply.requestAirDrop("factionA", 50 * T, 12 * T);
    run(5);
    const json = serializeMatch({ world: game.world, match: game.match, commandSystem: game.commands });
    const picture = () => [...game.world.entities].map((e) => [
        e.id, at(e).fx, at(e).fy, fuelOf(e)?.amount, fuelOf(e)?.stranded, e.getComponent(SupplySourceComponent)?.stock,
        e.getComponent(MovementComponent)?.isMoving
    ]).sort((a, b) => a[0] - b[0]);
    run(20);
    const expected = picture();
    game = newGame();
    const { match } = deserializeMatch(json, { world: game.world, commandSystem: game.commands });
    Object.assign(game.match, match);
    run(20);
    expect(picture()).toEqual(expected);
    expect(game.match.airDropReadyAt.factionA).toBe(180000);
});

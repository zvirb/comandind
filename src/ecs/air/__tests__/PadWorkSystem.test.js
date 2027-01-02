/**
 * Helicopters bring people and goods by themselves (U38, docs/gameplay/helicopters-by-themselves.md).
 */
import { beforeAll, beforeEach, describe, expect, test } from "@jest/globals";
import { readFile } from "node:fs/promises";
import path from "node:path";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { baseOfDepot, updateBases } from "../../../game/baseStocks.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { TileMap } from "../../../map/TileMap.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { BuildingComponent, CombatComponent, CommandComponent, HealthComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { MovementSystem, UnitMovementSystem } from "../../System.js";
import { World } from "../../World.js";
import { recomputeBuildingPartGroups } from "../../building/BuildingParts.js";
import { applyRallyOrderToSpawnedUnit } from "../../building/rallyPoints.js";
import { OrderQueueSystem } from "../../orders/OrderQueueSystem.js";
import { RepairSystem } from "../../combat/RepairSystem.js";
import { FuelComponent, SupplySourceComponent } from "../../supply/fuel.js";
import { SupplySystem } from "../../supply/SupplySystem.js";
import { TransportComponent, UnitTransportSystem } from "../../transport/UnitTransportSystem.js";
import { AirLiftSystem } from "../AirLiftSystem.js";
import { PadWorkSystem, wayRound } from "../PadWorkSystem.js";

const readData = async (url) => JSON.parse(await readFile(path.resolve("public", url.replace(/^\//, "")), "utf8"));
const T = 48;
const STEP = 1 / 15;
const UN = "transport-helicopter";
const LIGHT = "light-helicopter";

let gameData;
let game;

beforeAll(async () => {
    gameData = await new GameDataLoader({ fetchFn: async (url) => ({ ok: true, json: () => readData(url) }) }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

function wire(world, match, tileMap) {
    world.tileMap = tileMap;
    const pathfinding = new PathfindingSystem(world, tileMap);
    const supply = new SupplySystem(world, {
        buildingDefs: gameData.buildings, unitDefs: gameData.units, tileMap, tileSize: T, match, rules: gameData.rules.supply, upgrades: gameData.rules.upgrades
    });
    const nav = { unitDefs: gameData.units, getNav: () => pathfinding.nav, tileSize: T };
    const systems = [
        new OrderQueueSystem(world, { tileSize: T }), new MovementSystem(world), pathfinding, new UnitMovementSystem(world), supply, new RepairSystem(world, { match, rules: gameData.rules.repair, tileSize: T }),
        new AirLiftSystem(world, nav), new UnitTransportSystem(world, nav),
        new PadWorkSystem(world, { match, rules: gameData.rules.padWork, buildingDefs: gameData.buildings, unitDefs: gameData.units, supply, getNav: () => pathfinding.nav, tileSize: T })
    ];
    for (const system of systems) world.addSystem(system);
    return { world, tileMap, match, pathfinding, supply, commands: new CommandSystem(), factory: new EntityFactory(world, gameData) };
}

beforeEach(() => {
    const match = createMatchState({ startingCredits: 0, startingResources: gameData.rules.startingResources });
    for (const side of ["factionA", "factionB", "factionC"]) Object.assign(getFactionResources(match, side), { concrete: 0, steel: 0, copper: 0, diesel: 0, food: 0, crystal: 0, plastics: 0, helium: 0 });
    game = wire(new World(), match, new TileMap({ width: 140, height: 60, tileSize: T }));
});

const at = (entity) => entity.getComponent(TransformComponent);
const unitOf = (entity) => entity.getComponent(UnitComponent);
const fuelOf = (entity) => entity.getComponent(FuelComponent);
const healthOf = (entity) => entity.getComponent(HealthComponent);
const cargo = (entity) => entity.getComponent(TransportComponent);
const tiles = (a, b) => Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y) / T;

function build(type, tx, ty, side = "factionA") {
    const { width, height } = gameData.buildings.get(type);
    const entity = game.factory.createBuilding(type, (tx + width / 2) * T, (ty + height / 2) * T, side);
    recomputeBuildingPartGroups(game.world, gameData.buildings, T);
    return entity;
}
function unit(type, tx, ty, side = "factionA", share = 1) {
    const entity = game.factory.createUnit(type, tx * T, ty * T, side);
    healthOf(entity).currentHealth = healthOf(entity).maxHealth * share;
    return entity;
}
function helicopter(pad, type = UN) {
    const entity = unit(type, at(pad).x / T, at(pad).y / T, pad.getComponent(BuildingComponent).faction);
    unitOf(entity).parkedAirfieldId = pad.id;
    fuelOf(entity).amount = fuelOf(entity).capacity;
    return entity;
}
/** Two bases 60 tiles apart, a pad beside the building of the first one that is asked for, and a helicopter on it. */
function setUp(type, { side = "factionA", heli = UN } = {}) {
    const near = build("hq", 10, 20, side);
    const far = build("hq", 75, 20, side);
    const owner = type === "hq" ? near : type && build(type, 22, 20, side);
    const pad = owner ? build("helipad", Math.round(at(owner).x / T + gameData.buildings.get(type).width / 2), 20, side) : build("helipad", 40, 40, side);
    updateBases(game.match, side, [near, far].map((hq) => ({ id: hq.id, x: at(hq).x, y: at(hq).y, buildingType: "hq" })), 20 * T);
    return { near, far, owner, pad, heli: helicopter(pad, heli), side };
}
const goods = (hq, side = "factionA") => baseOfDepot(game.match, side, hq.id).goods;
function stock(hq, more, side = "factionA") {
    for (const [type, amount] of Object.entries(more)) {
        goods(hq, side)[type] += amount;
        getFactionResources(game.match, side)[type] += amount;
    }
}
function step() {
    game.commands.processTick(game.world.tick + 1, {
        world: game.world, match: game.match, pathfindingSystem: game.pathfinding, supplySystem: game.supply, unitDefs: gameData.units, buildingDefs: gameData.buildings
    });
    game.world.update(STEP);
}
function run(seconds, until = null) {
    for (let i = 0; i < seconds * 15; i++) {
        step();
        if (until?.()) return i / 15;
    }
    return null;
}
const order = (type, entity, payload) => game.commands.enqueue(type, { entityIds: [entity.id], ...payload }, { tick: game.world.tick + 1, playerId: "factionA" });
const isHome = (heli, pad) => fuelOf(heli).flight.isDown && !cargo(heli).errand && tiles(heli, pad) < 1;
/** A gun that the side knows of, which shoots at aircraft or not. */
function gun(tx, ty, r, { isFlak = true, until = null } = {}) {
    const entity = build(isFlak ? "aa-site" : "turret", tx, ty, "factionB");
    expect(entity.hasComponent(CombatComponent)).toBe(true);
    ((game.match.knownGuns ??= {}).factionA ??= []).push({ id: entity.id, x: at(entity).x, y: at(entity).y, r: r * T, until });
    return entity;
}

describe("the way round flak", () => {
    const from = { x: 0, y: 0 };
    const to = { x: 1000, y: 0 };
    test("straight on, round one gun, and none when the goal is in its reach or the way round is too long", () => {
        expect(wayRound(from, to, [{ x: 500, y: 400, r: 300 }], 50)).toEqual([]);
        const gunAhead = { x: 500, y: 50, r: 200 };
        const via = wayRound(from, to, [gunAhead], 50);
        expect(via.length).toBeGreaterThan(0);
        for (const { x, y } of via) expect(Math.hypot(x - 500, y - 50)).toBeGreaterThan(200);
        expect(wayRound(from, to, [{ x: 950, y: 0, r: 200 }], 50)).toBeNull();
        expect(wayRound(from, to, [{ x: 500, y: 0, r: 450 }, { x: 500, y: 900, r: 700 }, { x: 500, y: -900, r: 700 }], 50)).toBeNull();
    });
});

describe("crates between bases", () => {
    test("a helipad at a headquarters brings another base what it lacks, and a crate back of what lies there", () => {
        const { near, far, pad, heli } = setUp("hq");
        stock(near, { steel: 40 });
        stock(far, { copper: 40 });
        expect(run(5, () => cargo(heli).errand)).not.toBeNull();
        expect(cargo(heli).crates).toEqual({ steel: 4 });
        expect([goods(near).steel, getFactionResources(game.match, "factionA").steel]).toEqual([36, 36]);
        expect(run(90, () => goods(far).steel > 0)).not.toBeNull();
        expect([goods(far).steel, goods(far).copper, cargo(heli).crates]).toEqual([4, 36, { copper: 4 }]);
        expect(run(120, () => goods(near).copper > 0)).not.toBeNull();
        expect(isHome(heli, pad)).toBe(true);
        expect(getFactionResources(game.match, "factionA")).toMatchObject({ steel: 40, copper: 40 });
    });

    test("the small helicopter takes a small crate, and with nothing to even out it stays", () => {
        const { near, heli } = setUp("hq", { side: "factionC", heli: LIGHT });
        run(5);
        expect(cargo(heli).errand).toBeNull();
        stock(near, { steel: 40 }, "factionC");
        run(5);
        expect(cargo(heli).crates).toEqual({ steel: 2 });
    });

    test("shot down on the way, its crate is lost with it", () => {
        const { near, far, heli } = setUp("hq");
        stock(near, { steel: 40 });
        run(15);
        Object.assign(healthOf(heli), { currentHealth: 0, isDead: true });
        run(5);
        expect([goods(near).steel + goods(far).steel, getFactionResources(game.match, "factionA").steel]).toEqual([36, 36]);
    });

    test("hit on the way it turns back with the crate", () => {
        const { near, far, pad, heli } = setUp("hq");
        stock(near, { steel: 40 });
        run(12);
        healthOf(heli).currentHealth -= 20;
        expect(run(90, () => isHome(heli, pad))).not.toBeNull();
        step();
        expect([goods(near).steel, goods(far).steel]).toEqual([40, 0]);
    });

    test("it goes round flak that its side knows of, and stays at home when the other base lies in its reach", () => {
        const { near, far, heli } = setUp("hq");
        const flak = gun(45, 21, 8);
        stock(near, { steel: 40 });
        let nearest = Infinity;
        expect(run(150, () => {
            nearest = Math.min(nearest, tiles(heli, flak));
            return goods(far).steel > 0;
        })).not.toBeNull();
        expect(nearest).toBeGreaterThan(8);

        game.match.knownGuns.factionA = [];
        expect(run(120, () => !cargo(heli).errand)).not.toBeNull();
        gun(75, 30, 14);
        run(40);
        expect(cargo(heli).errand).toBeNull();
    });

    test("guns that come near the landing place make it wait, and go home when they stay", () => {
        const { near, far, pad, heli } = setUp("hq");
        stock(near, { steel: 40 });
        run(15);
        gun(76, 30, 12, { isFlak: false });
        run(5);
        const waitsAt = { x: at(heli).x, y: at(heli).y };
        run(10);
        expect(Math.hypot(at(heli).x - waitsAt.x, at(heli).y - waitsAt.y)).toBeLessThan(T);
        game.match.knownGuns.factionA = [];
        expect(run(90, () => goods(far).steel > 0)).not.toBeNull();
        run(120, () => isHome(heli, pad));
        run(20, () => cargo(heli).errand);
        run(10);
        gun(70, 30, 14, { isFlak: false });
        const had = goods(far).steel;
        expect(run(120, () => isHome(heli, pad))).not.toBeNull();
        expect(goods(far).steel).toBe(had);
    });
});

describe("the player's choice", () => {
    test("an order of the player comes first, also one with Shift, and the crate comes back to its base", () => {
        for (const queued of [false, true]) {
            const { near, pad, heli } = setUp("hq");
            stock(near, { steel: 40 });
            run(10);
            order(COMMAND_TYPES.MOVE, heli, { x: 40 * T, y: 45 * T, queued });
            run(2);
            expect(cargo(heli).errand).toBeNull();
            expect(cargo(heli).crates).toEqual({ steel: 4 });
            expect(heli.getComponent(CommandComponent).currentCommand).toBe("move");
            run(40);
            expect(Math.hypot(at(heli).x / T - 40, at(heli).y / T - 45)).toBeLessThan(2);
            order(COMMAND_TYPES.PAD_WORK, pad, { work: "none" });
            order(COMMAND_TYPES.MOVE, heli, { x: at(pad).x, y: at(pad).y });
            run(60, () => isHome(heli, pad));
            run(1);
            expect([goods(near).steel, cargo(heli).crates]).toEqual([40, null]);
            for (const entity of [...game.world.entities]) entity.active = false;
            stock(near, { steel: -40 });
        }
    });

    test("it stops the work, or chooses another base for the crates", () => {
        const { near, far, pad, heli } = setUp("hq");
        const third = build("hq", 10, 50);
        updateBases(game.match, "factionA", [near, far, third].map((hq) => ({ id: hq.id, x: at(hq).x, y: at(hq).y, buildingType: "hq" })), 20 * T);
        order(COMMAND_TYPES.PAD_WORK, pad, { work: "none" });
        step();
        stock(near, { steel: 40 });
        run(10);
        expect(cargo(heli).errand).toBeNull();
        order(COMMAND_TYPES.PAD_WORK, pad, { work: "freight", toId: third.id });
        run(3);
        expect(cargo(heli).errand.toId).toBe(third.id);
        expect(() => order(COMMAND_TYPES.PAD_WORK, pad, { work: "sing" })).toThrow();
    });
});

describe("people", () => {
    test("at a hospital it fetches the badly wounded, puts them down beside it and leaves the others", () => {
        const { owner, pad, heli } = setUp("field-hospital");
        const hurt = [unit("rifle", 70, 40, "factionA", 0.2), unit("rifle", 71, 41, "factionA", 0.3)];
        const sound = unit("rifle", 70, 42, "factionA", 0.8);
        expect(run(60, () => hurt.every(({ active }) => !active))).not.toBeNull();
        expect(run(120, () => hurt.every((one) => one.active) && isHome(heli, pad))).not.toBeNull();
        for (const one of hurt) expect(tiles(one, owner)).toBeLessThan(6);
        expect(tiles(sound, owner)).toBeGreaterThan(30);
        run(20);
        expect(cargo(heli).errand).toBeNull();
    });

    test("Geneva's small one has beds for two, and without a hospital medics treat them at the pad", () => {
        const { pad, heli } = setUp("barracks", { side: "factionC", heli: LIGHT });
        pad.getComponent(BuildingComponent).padWork = { work: "wounded", toId: null };
        const hurt = [0, 1, 2].map((i) => unit("rifle", 60 + i, 40, "factionC", 0.2));
        expect(run(60, () => cargo(heli).passengerIds.length === 2)).not.toBeNull();
        expect(run(200, () => hurt.every((one) => one.active && healthOf(one).getHealthPercentage() === 1))).not.toBeNull();
        for (const one of hurt) expect(tiles(one, pad)).toBeLessThan(6);
    });

    test("it doesn't land for wounded in the reach of a known gun", () => {
        const { heli } = setUp("field-hospital");
        unit("rifle", 70, 40, "factionA", 0.2);
        gun(70, 44, 10, { isFlak: false });
        run(10);
        expect(cargo(heli).errand).toBeNull();
    });

    test("whoever is on board is lost with it", () => {
        const { heli } = setUp("field-hospital");
        const hurt = unit("rifle", 70, 40, "factionA", 0.2);
        const { id } = hurt;
        expect(run(60, () => !hurt.active)).not.toBeNull();
        Object.assign(healthOf(heli), { currentHealth: 0, isDead: true });
        run(5);
        expect(game.world.getEntityById(id)?.active ?? false).toBe(false);
    });

    /** Soldiers that come out of the barracks one after the other and set off for the rally point. */
    function train(barracks, count) {
        const squad = [];
        for (let i = 0; i < count; i++) {
            const soldier = unit("rifle", at(barracks).x / T - 1 + i * 0.5, at(barracks).y / T + 3);
            unitOf(soldier).newSinceMs = game.world.simTimeMs;
            applyRallyOrderToSpawnedUnit(soldier, barracks, { nav: game.pathfinding.nav, entities: game.world.entities, tileSize: T });
            squad.push(soldier);
            run(3);
        }
        return squad;
    }

    test("at barracks new soldiers wait for a flight to a rally point far away", () => {
        const { owner, heli, pad } = setUp("barracks");
        owner.getComponent(CommandComponent).rallyPoint = { x: 80 * T, y: 40 * T };
        const squad = train(owner, 6);
        expect(run(60, () => squad.every(({ active }) => !active))).not.toBeNull();
        expect(run(90, () => squad.every(({ active }) => active))).not.toBeNull();
        for (const soldier of squad) expect(Math.hypot(at(soldier).x / T - 80, at(soldier).y / T - 40)).toBeLessThan(9);
        expect(run(90, () => isHome(heli, pad))).not.toBeNull();
    });

    test("to a rally point near by they walk, and so does a squad whose helicopter is gone", () => {
        const { owner, heli } = setUp("barracks");
        owner.getComponent(CommandComponent).rallyPoint = { x: 30 * T, y: 28 * T };
        const [walker] = train(owner, 1);
        expect(walker.getComponent(CommandComponent).currentCommand).toBe("move");
        owner.getComponent(CommandComponent).rallyPoint = { x: 80 * T, y: 40 * T };
        const [one] = train(owner, 1);
        expect(one.getComponent(CommandComponent).currentCommand).toBeNull();
        order(COMMAND_TYPES.MOVE, heli, { x: 60 * T, y: 10 * T });
        expect(run(70, () => one.getComponent(CommandComponent).currentCommand === "move")).not.toBeNull();
    });
});

describe("vehicles", () => {
    test("at a repair building it brings a mechanic who mends a vehicle where it stands", () => {
        const { near, heli, pad } = setUp("repair");
        stock(near, { steel: 200, concrete: 200, copper: 200 });
        order(COMMAND_TYPES.PAD_WORK, pad, { work: "mechanic" });
        const tank = unit("light-tank", 60, 40, "factionA", 0.3);
        expect(run(150, () => healthOf(tank).getHealthPercentage() >= 0.8)).not.toBeNull();
        expect(run(90, () => isHome(heli, pad))).not.toBeNull();
        expect(getFactionResources(game.match, "factionA").steel).toBeLessThan(200);
    });

    test("without materials at its base the mechanic gives up", () => {
        const { heli, pad } = setUp("repair");
        const tank = unit("light-tank", 60, 40, "factionA", 0.3);
        expect(run(90, () => cargo(heli).lift?.phase === "ground")).not.toBeNull();
        expect(run(60, () => !cargo(heli).errand)).not.toBeNull();
        expect(healthOf(tank).getHealthPercentage()).toBeLessThan(0.5);
        expect(run(90, () => isHome(heli, pad))).not.toBeNull();
    });

    test("at a supply depot it brings fuel to a vehicle that ran dry", () => {
        const { near, pad, heli } = setUp("supply-depot");
        stock(near, { diesel: 20 });
        const tank = unit("light-tank", 60, 40);
        fuelOf(tank).amount = 0;
        expect(run(5, () => cargo(heli).errand)).not.toBeNull();
        expect(cargo(heli).crates).toEqual({ diesel: 6 });
        expect(run(120, () => [...game.world.entities].some((one) => one.active && one.getComponent(SupplySourceComponent)?.expiresAt))).not.toBeNull();
        expect(run(30, () => !fuelOf(tank).stranded && fuelOf(tank).amount > 1)).not.toBeNull();
        expect(run(90, () => isHome(heli, pad))).not.toBeNull();
    });

    test("without fuel for both ways it stays at home", () => {
        const { near, heli } = setUp("hq");
        stock(near, { steel: 40 });
        fuelOf(heli).amount = fuelOf(heli).capacity = 50;
        run(10);
        expect(cargo(heli).errand).toBeNull();
    });
});

test("a saved match goes on in the middle of a flight, as the one that was saved does", () => {
    const { near, far, heli } = setUp("hq");
    stock(near, { steel: 40 });
    run(12);
    const saved = serializeMatch({ world: game.world, match: game.match, tileMap: game.tileMap, commandSystem: game.commands });
    const other = new World();
    const { match } = deserializeMatch(JSON.parse(JSON.stringify(saved)), { world: other });
    const first = game;
    const arrives = (ids) => {
        const time = run(120, () => baseOfDepot(game.match, "factionA", ids.far).goods.steel > 0);
        const { x, y } = at(game.world.getEntityById(ids.heli));
        return { time, x, y };
    };
    const ids = { far: far.id, heli: heli.id };
    const before = arrives(ids);
    expect(before.time).not.toBeNull();
    game = wire(other, match, first.tileMap);
    const after = arrives(ids);
    expect(after.time).toBeCloseTo(before.time, 0);
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(2 * T);
});

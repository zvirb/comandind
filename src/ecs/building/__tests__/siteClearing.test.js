/**
 * @jest-environment node
 *
 * B34: no building goes up over a unit, and no unit stays inside one.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { findBuildingPlacementNearBase } from "../../../ai/logistics/LineNetworkController.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { resolveWeapons } from "../../../data/dataValidation.js";
import { basesOf } from "../../../game/baseStocks.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { TileMap } from "../../../map/TileMap.js";
import {
    EntityFactory, McvDeploySystem, MovementComponent, MovementSystem, TransformComponent, UnitComponent,
    UnitMovementSystem, World
} from "../../index.js";
import { BaseStockSystem } from "../../economy/BaseStockSystem.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { FuelComponent } from "../../supply/fuel.js";
import { BaseBuildingSystem } from "../BaseBuildingSystem.js";
import { SITE_CLEAR_TIME } from "../siteClearing.js";
import { depthInBuilding } from "../trappedUnits.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const { _note, ...units } = read("units");
const rules = read("rules");
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
const unitDefs = new Map(Object.entries(units).map(([id, def]) => [id, { id, ...def }]));
const gameData = {
    units: unitDefs,
    getUnitInfo: (id) => unitDefs.get(id),
    getBuildingInfo: (id) => buildingDefs.get(id),
    getPlaceholderTexture: () => PIXI.Texture.EMPTY,
    getTileSize: () => T,
    getFactionColor: () => 0xffffff
};

function setUp({ match = createMatchState({ startingResources: { concrete: 99, steel: 99 } }), hq = true, loading = false } = {}) {
    const world = new World();
    const tileMap = new TileMap({ width: 56, height: 48, tileSize: T });
    const entityFactory = new EntityFactory(world, gameData, null, { headless: true });
    const refused = [];
    const pathfinding = new PathfindingSystem(world, tileMap);
    const base = new BaseBuildingSystem(world, {
        match, tileMap, entityFactory, buildingDefs, unitDefs, rules, pathfinding, onRefused: (side, message) => refused.push(message)
    });
    const deploy = new McvDeploySystem(world, { tileMap, entityFactory, pathfinding, match, onEvent: ({ message }) => message && refused.push(message) });
    for (const system of [
        new MovementSystem(world), pathfinding, new UnitMovementSystem(world), base, deploy,
        new BaseStockSystem(world, { match, tileSize: T, buildingDefs })
    ]) world.addSystem(system);
    const commands = new CommandSystem();
    const make = (id, tx, ty, side = "factionA") => {
        const entity = entityFactory.createUnit(id, tx * T, ty * T, side);
        entity.getComponent(MovementComponent).speed = 130;
        return entity;
    };
    const depth = (entity) => depthInBuilding(tileMap, entity.getComponent(MovementComponent), entity.getComponent(TransformComponent));
    const vehicles = () => [...pathfinding.entities].filter((entity) => entity.active && entity.hasComponent(MovementComponent));
    /** Runs until `done`, for at most `seconds`; returns the seconds it took. Fails when a unit is inside a building on the way. */
    const run = (seconds, done = () => false, { mayBeInside = false } = {}) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            if (done()) return i / 15;
            commands.processTick(world.tick + 1, { world, match, pathfindingSystem: pathfinding, onEvent: (event) => base.handleCommand(event) });
            world.update(1 / 15);
            if (!mayBeInside) for (const entity of vehicles()) if (depth(entity) > 6) throw new Error(`${entity.getComponent(UnitComponent).unitType} is in a building`);
        }
        return seconds;
    };
    const ready = (type) => {
        const yard = base.yardOf("factionA");
        yard.ready.push(type);
        yard.readyEntries.push({ itemId: type, payer: null, paid: { steel: 5 } });
    };
    const place = (type, tileX, tileY) => {
        ready(type);
        commands.enqueue(COMMAND_TYPES.PLACE_BUILDING, { buildingType: type, x: 0, y: 0, tileX, tileY }, { tick: world.tick + 1, playerId: "factionA" });
        run(1 / 15);
    };
    const go = (entities, x, y) => commands.enqueue(COMMAND_TYPES.MOVE, { entityIds: entities.map(({ id }) => id), x: x * T, y: y * T }, { tick: world.tick + 1 });
    const stands = (tx, ty) => tileMap.getBuildingAt(tx, ty) !== 0;
    if (hq) base.putUp("hq", "factionA", { tx: 10, ty: 20, width: 5, height: 5 });
    if (!loading) run(2 / 15);
    return { world, match, tileMap, base, pathfinding, commands, refused, make, depth, run, place, go, stands, ready };
}

const at = (entity) => entity.getComponent(TransformComponent);
const strand = (entity) => {
    entity.getComponent(FuelComponent).stranded = true;
    entity.getComponent(UnitComponent).canMove = false;
};

const CROWDS = {
    "a tank": [["main-tank", 19.5, 21.5]],
    "a harvester": [["harvester", 19, 21]],
    "a metal truck": [["mine-truck", 18.5, 22]],
    soldiers: [["rifle", 18.4, 20.5], ["rifle", 19.2, 20.6], ["rifle", 20.1, 21.4], ["rifle", 18.8, 22.3], ["rifle", 20.4, 22.4]],
    "a tank that only reaches in with its side": [["main-tank", 21.4, 21.5]]
};

describe("own units on the site of a building", () => {
    test.each(Object.entries(CROWDS))("%s: drives off first, then the building goes up", (_, crowd) => {
        const game = setUp();
        const standing = crowd.map((unit) => game.make(...unit));
        game.place("factory", 18, 20);
        expect(game.stands(19, 21)).toBe(false);
        expect(game.base.yardOf("factionA").sites).toHaveLength(1);
        expect(game.run(SITE_CLEAR_TIME, () => game.stands(19, 21))).toBeLessThan(SITE_CLEAR_TIME - 1);
        expect(game.base.yardOf("factionA")).toMatchObject({ ready: [], sites: [] });
        game.run(1);
        for (const unit of standing) expect(game.depth(unit)).toBe(0);
        expect(game.refused).toEqual([]);
    });

    test("a wall waits for the soldier on its tile, and goes up at once where nobody stands", () => {
        const game = setUp();
        const soldier = game.make("rifle", 17.5, 22.5);
        game.place("wall", 17, 22);
        expect(game.stands(17, 22)).toBe(false);
        expect(game.run(4, () => game.stands(17, 22))).toBeLessThan(3);
        expect(game.depth(soldier)).toBe(0);
        game.place("wall", 17, 24);
        expect(game.stands(17, 24)).toBe(true);
    });

    test("allies drive off too", () => {
        const match = createMatchState({ startingResources: { steel: 9 } });
        match.players = [{ id: "factionA", faction: "factionA", team: 1 }, { id: "factionB", faction: "factionB", team: 1 }];
        const game = setUp({ match });
        const ally = game.make("main-tank", 19.5, 21.5, "factionB");
        game.place("factory", 18, 20);
        expect(game.run(SITE_CLEAR_TIME, () => game.stands(19, 21))).toBeLessThan(SITE_CLEAR_TIME);
        expect(game.depth(ally)).toBe(0);
    });

    test("whoever can't move refuses it, and the line says who", () => {
        const game = setUp();
        strand(game.make("main-tank", 19.5, 21.5));
        game.place("factory", 18, 20);
        expect(game.refused).toEqual([`Your ${units["main-tank"].name} has no fuel and can't move away.`]);
        expect(game.base.yardOf("factionA").ready).toEqual(["factory"]);

        const rig = game.make("mobile-mine", 30, 40);
        rig.deployed = true;
        const check = game.base.checkUnits("factionA", "factory", { valid: true, footprint: { tx: 28, ty: 38, width: 5, height: 5 }, cells: Array.from({ length: 5 }, () => Array(5).fill(true)) });
        expect(check).toMatchObject({ valid: false, reason: "occupied-unit", message: `Your ${units["mobile-mine"].name} is unpacked here and can't move away.` });
        expect(check.cells[2][2]).toBe(false);
        expect(check.cells[0][4]).toBe(true);
    });

    test("a cancelled site gives its ground and its price back", () => {
        const game = setUp();
        game.make("main-tank", 19.5, 21.5);
        game.place("factory", 18, 20);
        expect(game.tileMap.isReserved(18, 20)).toBe(true);
        const before = getFactionResources(game.match, "factionA").steel;
        expect(game.base.cancelBuilding("factionA", "factory")).toBe(true);
        expect(getFactionResources(game.match, "factionA").steel).toBe(before + 5);
        expect(game.tileMap.isReserved(18, 20)).toBe(false);
        game.run(SITE_CLEAR_TIME);
        expect(game.stands(19, 21)).toBe(false);
    });
});

describe("enemies on the site", () => {
    test("one in sight refuses it", () => {
        const game = setUp();
        game.make("main-tank", 19.5, 21.5, "factionB");
        game.place("factory", 18, 20);
        expect(game.refused).toEqual([`Enemy in the way: ${units["main-tank"].name}.`]);
        expect(game.base.yardOf("factionA").sites ?? []).toEqual([]);
    });

    test("one out of sight does not give itself away: the builder reports it when the work can't start", () => {
        const game = setUp();
        const enemy = game.make("main-tank", 19.5, 21.5, "factionB");
        game.world.canSeeEntity = (side, target) => target !== enemy;
        expect(game.base.evaluate("factionA", "factory", 18, 20).valid).toBe(true);
        game.place("factory", 18, 20);
        game.run(SITE_CLEAR_TIME - 1);
        expect(game.refused).toEqual([]);
        expect(enemy.getComponent(MovementComponent).isMoving).toBe(false); // nobody orders the enemy about
        game.run(2);
        expect(game.refused).toEqual([`Enemy in the way: ${units["main-tank"].name}.`]);
        expect(game.base.yardOf("factionA")).toMatchObject({ ready: ["factory"], sites: [] });
        expect(game.tileMap.isReserved(18, 20)).toBe(false);
    });
});

test("nobody plans a way across a waiting site or stops on it, and whoever is on it leaves", () => {
    const game = setUp();
    // An unseen enemy keeps the site waiting
    const enemy = game.make("rifle", 18.3, 20.3, "factionB");
    game.world.canSeeEntity = (side, target) => target !== enemy;
    const passing = game.make("main-tank", 20.5, 22.5);
    const later = game.make("main-tank", 20.5, 30.5);
    game.go([passing], 20.5, 15.5);
    game.run(0.4);
    game.place("factory", 18, 20);
    game.go([later], 20.5, 15.5);
    const inSite = (entity) => {
        const { tx, ty } = game.tileMap.worldToTile(at(entity).x, at(entity).y);
        return tx >= 18 && tx < 23 && ty >= 20 && ty < 25;
    };
    let entered = false;
    game.run(3, () => {
        entered ||= inSite(later);
        return false;
    });
    expect(entered).toBe(false);
    expect(inSite(passing)).toBe(false);
    game.go([later], 20.5, 22.5);
    game.run(3);
    expect(inSite(later)).toBe(false);
});

describe("unpacking a headquarters", () => {
    const deploy = (game, builder) => game.commands.enqueue(COMMAND_TYPES.DEPLOY, { entityIds: [builder.id], deployed: true }, { tick: game.world.tick + 1 });

    test("own units drive off and nobody drives in meanwhile", () => {
        const game = setUp({ hq: false });
        const builder = game.make("builder", 20.5, 20.5);
        for (const [id, x, y] of [["harvester", 23.5, 20], ["main-tank", 18.5, 18.5], ["rifle", 20.5, 22.7]]) game.make(id, x, y);
        deploy(game, builder);
        game.run(2 / 15);
        expect(game.tileMap.isReserved(18, 18)).toBe(true);
        expect(game.run(SITE_CLEAR_TIME, () => game.stands(20, 20))).toBeLessThan(SITE_CLEAR_TIME);
        game.run(1);
        expect(game.tileMap.isReserved(18, 18)).toBe(false);
        expect(game.refused).toEqual([]);
    });

    test("a unit without fuel or an enemy in sight stops it by name; another order opens the ground again", () => {
        const game = setUp({ hq: false });
        const builder = game.make("builder", 20.5, 20.5);
        const tank = game.make("main-tank", 18.5, 18.5);
        strand(tank);
        deploy(game, builder);
        game.run(0.5);
        expect(game.refused).toEqual([`Your ${units["main-tank"].name} has no fuel and can't move away.`]);
        tank.active = false;
        const enemy = game.make("main-tank", 18.5, 22.5, "factionB");
        game.world.canSeeEntity = () => false;
        deploy(game, builder);
        game.run(1);
        expect(game.refused).toHaveLength(1);
        expect(game.tileMap.isReserved(18, 18)).toBe(true);
        game.go([builder], 30.5, 30.5);
        game.run(0.5);
        expect(game.tileMap.isReserved(18, 18)).toBe(false);
        delete game.world.canSeeEntity;
        enemy.active = false;
    });
});

describe("a unit that is inside a building all the same", () => {
    test.each(["main-tank", "harvester", "rifle", "builder"])("a %s without an order is out within a second, on ground it can drive away from", (id) => {
        const game = setUp();
        const unit = game.make(id, 20.5, 22.5);
        const stranded = game.make("main-tank", 34.5, 22.5);
        strand(stranded);
        for (const tx of [18, 32]) game.base.putUp("factory", "factionA", { tx, ty: 20, width: 5, height: 5 });
        expect(game.depth(unit)).toBeGreaterThan(0);
        game.run(1, undefined, { mayBeInside: true });
        expect(game.depth(unit)).toBe(0);
        expect(game.depth(stranded)).toBe(0);
        const from = { x: at(unit).x, y: at(unit).y };
        game.go([unit], 27, 35);
        game.run(3);
        expect(Math.hypot(at(unit).x - from.x, at(unit).y - from.y)).toBeGreaterThan(3 * T);
    });

    test("an unpacked mine stays where it is", () => {
        const game = setUp();
        const mine = game.make("mobile-mine", 20.5, 22.5);
        mine.deployed = true;
        game.base.putUp("factory", "factionA", { tx: 18, ty: 20, width: 5, height: 5 });
        game.run(1, undefined, { mayBeInside: true });
        expect(at(mine)).toMatchObject({ x: 20.5 * T, y: 22.5 * T });
    });

    test("an older save with one inside loads and frees it; a waiting site goes on after a load", () => {
        const game = setUp();
        game.base.putUp("factory", "factionA", { tx: 18, ty: 20, width: 5, height: 5 });
        game.run(1);
        const trapped = game.make("main-tank", 20.5, 22.5);
        const onSite = game.make("harvester", 27, 22);
        game.ready("power");
        expect(game.base.placeBuilding("factionA", "power", 26, 21)).toBe(true);
        const json = serializeMatch({ world: game.world, commandSystem: game.commands, match: game.match });

        const loaded = setUp({ match: JSON.parse(json).match, hq: false, loading: true });
        deserializeMatch(json, { world: loaded.world, commandSystem: loaded.commands });
        const [tank, truck] = [trapped, onSite].map(({ id }) => loaded.world.getEntityById(id));
        expect(loaded.depth(tank)).toBeGreaterThan(0);
        loaded.run(1, undefined, { mayBeInside: true });
        expect(loaded.depth(tank)).toBe(0);
        expect(loaded.run(SITE_CLEAR_TIME, () => loaded.stands(27, 22))).toBeLessThan(SITE_CLEAR_TIME);
        expect(loaded.depth(truck)).toBe(0);
    });
});

test("a computer player looks elsewhere while an enemy stands there, and after units did not clear a site", () => {
    const game = setUp();
    game.run(0.5);
    const find = () => findBuildingPlacementNearBase(game.base, "factionA", "power", basesOf(game.match, "factionA")[0]);
    const first = find();
    const middle = [first.x / T, first.y / T];
    const enemy = game.make("main-tank", ...middle, "factionB");
    expect(game.base.evaluate("factionA", "power", first.tx, first.ty).valid).toBe(false);
    game.world.canSeeEntity = () => false;
    game.place("power", first.tx, first.ty);
    game.run(SITE_CLEAR_TIME + 1);
    expect(game.base.yardOf("factionA").ready).toEqual(["power"]);
    enemy.active = false;
    game.run(0.2);
    expect(find()).not.toMatchObject({ tx: first.tx, ty: first.ty });
    game.run(60);
    expect(find()).toMatchObject({ tx: first.tx, ty: first.ty });
});

test("a computer player leaves room for a rig around an oil seep", () => {
    const game = setUp();
    game.run(0.5);
    const find = (seeps) => findBuildingPlacementNearBase(game.base, "factionA", "factory", basesOf(game.match, "factionA")[0], { seeps });
    const { tx, ty } = find([]);
    const seep = { x: tx - 1, y: ty + 2 };
    const spot = find([seep]);
    expect(Math.max(spot.tx - seep.x, seep.x - (spot.tx + 4), spot.ty - seep.y, seep.y - (spot.ty + 4))).toBeGreaterThan(3);
});

test("a computer player puts its barracks where its power reaches, and in the dark only if there is no other place", () => {
    const game = setUp();
    game.run(0.5);
    const evaluate = game.base.evaluate.bind(game.base);
    const hq = at(game.base.yardsOf("factionA")[0]);
    const near = { tx: Math.round(hq.x / T) - 7, ty: Math.round(hq.y / T) }; // both leave a street to the headquarters
    const far = { tx: Math.round(hq.x / T) + 8, ty: Math.round(hq.y / T) };
    let allowed = [near, far];
    game.base.evaluate = (side, type, tx, ty, ...rest) => (allowed.some((spot) => spot.tx === tx && spot.ty === ty)
        ? { valid: true } : { ...evaluate(side, type, tx, ty, ...rest), valid: false });
    const find = () => findBuildingPlacementNearBase(game.base, "factionA", "barracks", basesOf(game.match, "factionA")[0]);
    expect(find()).toMatchObject(near);

    // A plant that reaches only the farther spot
    const source = { x: (far.tx + 2) * T, y: far.ty * T, range: 5 };
    game.base.power = { powerOf: () => ({ sources: [source], networkOf: new Map([[source.id, { grid: { netPower: 100 } }]]) }) };
    expect(find()).toMatchObject(far);
    allowed = [near];
    expect(find()).toMatchObject(near);
});

test("a group on a march goes round the building beside it, not through", () => {
    const game = setUp();
    game.base.putUp("factory", "factionA", { tx: 20, ty: 20, width: 5, height: 5 });
    game.run(0.2);
    // South of the factory, sent far to the north
    const squad = [0, 1, 2, 3, 4, 5].map((i) => game.make(i % 2 ? "rifle" : "main-tank", 19.5 + i, 26.5));
    game.go(squad, 22.5, 4.5);
    game.run(14);
    for (const unit of squad) expect(at(unit).y).toBeLessThan(18 * T);
});

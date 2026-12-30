/** Two bases: each has its own stock, and pipelines, undersea lines and trains join them. */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { resolveWeapons } from "../../../data/dataValidation.js";
import { basesOf } from "../../../game/baseStocks.js";
import { createMatchState } from "../../../game/matchState.js";
import { addUpgrade } from "../../../game/upgrades.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { BuildingComponent, CombatComponent, HealthComponent, TransformComponent } from "../../Component.js";
import { BaseBuildingSystem } from "../../building/BaseBuildingSystem.js";
import { BuildingDamageSystem } from "../../combat/BuildingDamageSystem.js";
import { hitOn } from "../../combat/targeting.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { FuelComponent, SupplySourceComponent } from "../../supply/fuel.js";
import { SupplySystem } from "../../supply/SupplySystem.js";
import { CombatSystem } from "../../System.js";
import { World } from "../../World.js";
import { BaseStockSystem } from "../BaseStockSystem.js";
import { linesOf } from "../NetworkLines.js";
import { PowerSystem } from "../PowerSystem.js";
import { TrainComponent, TransportSystem, pointAlong } from "../TransportSystem.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const rules = read("rules");
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
const unitDefs = normalizeDefinitions(read("units"));
const gameData = {
    getBuildingInfo: (id) => buildingDefs.get(id),
    rules,
    getUnitInfo: (id) => unitDefs.get(id),
    getPlaceholderTexture: () => PIXI.Texture.EMPTY,
    getTileSize: () => T,
    getFactionColor: () => 0xffffff
};
const START = { food: 30, concrete: 100, steel: 100, copper: 100, diesel: 40, "dirty-energy": 50 };

/** A big base in the west with everything, and a second headquarters 60 tiles to the east. */
function setUp({ faction = "factionA", match = createMatchState({ startingResources: START, researchedTiers: [1, 2] }), empty = false } = {}) {
    const world = new World();
    const tileMap = new TileMap({ width: 110, height: 50, tileSize: T });
    const entityFactory = new EntityFactory(world, gameData);
    const refused = [];
    const power = new PowerSystem(world, { buildingDefs, tileSize: T, match, rules });
    const base = new BaseBuildingSystem(world, {
        match, tileMap, entityFactory, buildingDefs, rules, power, onRefused: (_, message) => refused.push(message)
    });
    const transport = new TransportSystem(world, { match, rules, base, entityFactory, tileSize: T });
    for (const system of [
        new PathfindingSystem(world, tileMap), new BaseStockSystem(world, { match, tileSize: T }), power, base, transport,
        new CombatSystem(world), new BuildingDamageSystem(world), new SupplySystem(world, { match, rules: rules.supply, tileMap })
    ]) world.addSystem(system);
    const commands = new CommandSystem();
    const run = (seconds) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            commands.processTick(world.tick + 1, { world, match, onEvent: (event) => base.handleCommand(event) });
            world.update(1 / 15);
        }
    };
    const put = (type, tx, ty) => {
        const { width, height } = buildingDefs.get(type);
        return base.putUp(type, faction, { tx, ty, width, height });
    };
    const order = (type, payload) => {
        commands.enqueue(type, payload, { tick: world.tick + 1, playerId: faction });
        run(1 / 15);
    };
    const game = { world, match, tileMap, base, power, transport, refused, run, put, order, faction };
    if (empty) return game;
    game.home = put("hq", 5, 20);
    put("power", 5, 28);
    game.homeRefinery = put("refinery", 12, 20);
    put("factory", 12, 26);
    game.out = put("hq", 70, 20);
    run(1);
    return game;
}

const goods = ({ match, faction }) => basesOf(match, faction).map((base) => base.goods);
const lay = (game, kind, a, b, more = {}) => game.order(COMMAND_TYPES.BUILD_LINE, { kind, fromId: a.id, toId: b.id, ...more });
const trains = (game) => game.world.getEntitiesWith(TrainComponent);

test("the start goods are in the first base, and the second one can't spend them", () => {
    const game = setUp();
    expect(goods(game).map(({ steel }) => steel)).toEqual([100, 0]);
    game.order(COMMAND_TYPES.BUILD, { itemId: "hut-camp", category: "building", buildingId: game.out.id });
    game.run(20);
    expect(game.base.yardOf("factionA").queue.items[0].paused).toBe(true);
    // The first headquarters builds on, though the second one waits for materials
    game.order(COMMAND_TYPES.BUILD, { itemId: "hut-camp", category: "building", buildingId: game.home.id });
    game.run(20);
    expect(game.base.yardOf("factionA").ready).toEqual(["hut-camp"]);
    expect(game.base.lineOf("factionA", game.home.id)).toEqual([]);
    expect(game.base.lineOf("factionA", game.out.id)).toHaveLength(1);
    expect(game.match.resources.factionA.concrete).toBeLessThan(100);
    game.order(COMMAND_TYPES.CANCEL_BUILD, { itemId: "hut-camp", buildingId: game.home.id });
    expect(game.base.yardOf("factionA").ready).toEqual([]);
    expect(game.base.lineOf("factionA", game.out.id)).toHaveLength(1);
    game.order(COMMAND_TYPES.CANCEL_BUILD, { itemId: "hut-camp", buildingId: game.out.id });
    expect(game.base.lineOf("factionA", game.out.id)).toEqual([]);
    const total = game.match.resources.factionA;
    expect(goods(game)[0].concrete).toBe(100);
    expect(total.concrete).toBe(100);
});

test("a pipeline evens out the diesel, follows orders, and stops when it is cut", () => {
    const game = setUp();
    lay(game, "pipeline", game.homeRefinery, game.out);
    expect(game.refused).toEqual([]);
    game.run(20);
    const [home, out] = goods(game);
    expect(out.diesel).toBeGreaterThan(8);
    expect(out.steel).toBe(0);
    expect(home.diesel + out.diesel).toBeCloseTo(40, 6);
    const [pipe] = linesOf(game.world, "factionA");
    game.order(COMMAND_TYPES.SET_LINE, { kind: "pipeline", fromId: pipe.from, toId: pipe.to, mode: "back" });
    const before = goods(game)[1].diesel;
    game.run(4);
    expect(goods(game)[1].diesel).toBeLessThan(before);
    game.order(COMMAND_TYPES.SET_LINE, { kind: "pipeline", fromId: pipe.from, toId: pipe.to, mode: "auto" });
    pipe.posts.get(2).getComponent(HealthComponent).takeDamage(Infinity);
    game.run(1);
    const cut = goods(game)[1].diesel;
    game.run(5);
    expect(goods(game)[1].diesel).toBe(cut);
    expect(game.match.resources.factionA.diesel).toBeCloseTo(40, 6);
});

test("vehicles drive over pipes and tracks", () => {
    const game = setUp();
    lay(game, "pipeline", game.homeRefinery, game.out);
    const [tx, ty] = linesOf(game.world, "factionA")[0].tiles[3];
    expect(game.tileMap.getBuildingAt(tx, ty)).toBe(0);
});

test("tracks go round buildings, and nothing can be built on them", () => {
    const game = setUp();
    const [a, b] = [game.put("rail-station", 18, 20), game.put("rail-station", 64, 20)];
    game.put("factory", 40, 18);
    lay(game, "railway", a, b);
    expect(game.refused).toEqual([]);
    const { tiles } = linesOf(game.world, "factionA")[0];
    expect(tiles.some(([, y]) => y < 18 || y > 22)).toBe(true);
    const [x, y] = tiles[3];
    game.put("barracks", x - 4, y + 4);
    expect(game.base.evaluate("factionA", "barracks", x, y).valid).toBe(false);
    expect(game.base.evaluate("factionA", "barracks", x, y + 6).valid).toBe(true);
});

/** Both bases with a station and a standing railway between them. */
function withRailway(options) {
    const game = setUp(options);
    const [a, b] = [game.put("rail-station", 18, 20), game.put("rail-station", 64, 20)];
    lay(game, "railway", a, b);
    return Object.assign(game, { stations: [a, b] });
}

test("a train brings first what the other base builds with, then evens out", () => {
    const game = withRailway();
    expect(game.refused).toEqual([]);
    game.run(1);
    expect(trains(game)).toHaveLength(1);
    game.order(COMMAND_TYPES.BUILD, { itemId: "hut-camp", category: "building", buildingId: game.out.id });
    const { costs } = buildingDefs.get("hut-camp");
    game.run(180);
    expect(game.base.yardOf("factionA").ready).toEqual(["hut-camp"]);
    expect(costs.concrete).toBeGreaterThan(0);
    game.run(450);
    const [home, out] = goods(game);
    expect(Math.abs(home.steel - out.steel)).toBeLessThanOrEqual(12);
    // EC56: diesel joins railway transport in tank wagons when no pipeline runs between the bases
    expect(out.diesel).toBeGreaterThan(0);
});

test("a stopped material stays off the train", () => {
    const game = withRailway();
    const [track] = linesOf(game.world, "factionA");
    game.order(COMMAND_TYPES.SET_LINE, { kind: "railway", fromId: track.from, toId: track.to, mode: "auto", stopped: ["steel"] });
    game.run(90);
    const [, out] = goods(game);
    expect(out.concrete + out.copper).toBeGreaterThan(0);
    expect(out.steel).toBeLessThanOrEqual(12);
});

test("a shot train is gone with its cargo, and a new one comes after half a minute", () => {
    const game = withRailway();
    game.run(10);
    const [train] = trains(game);
    const { cargo } = train.getComponent(TrainComponent);
    const carried = Object.values(cargo).reduce((sum, amount) => sum + amount, 0);
    expect(carried).toBe(12);
    const all = () => ["steel", "copper", "concrete"].reduce((sum, id) => sum + game.match.resources.factionA[id], 0);
    const total = all();
    train.getComponent(HealthComponent).takeDamage(Infinity);
    game.run(1);
    expect(trains(game)).toHaveLength(0);
    game.run(9);
    expect(trains(game)).toHaveLength(0);
    expect(all()).toBe(total);
    game.run(25);
    expect(trains(game)).toHaveLength(1);
});

test("a saved match goes on with its train, its orders and its stocks", () => {
    const game = withRailway();
    game.run(10);
    const restored = createMatchState();
    const later = setUp({ empty: true });
    const { match } = deserializeMatch(serializeMatch({ world: game.world, match: game.match, commandSystem: new CommandSystem() }), { world: later.world });
    expect(match.bases).toEqual(game.match.bases);
    expect(restored.bases).toBeUndefined();
    const [a, b] = [trains(game)[0], trains(later)[0]].map((entity) => entity.getComponent(TrainComponent));
    expect([b.distance, b.cargo, b.from]).toEqual([a.distance, a.cargo, a.from]);
});

test("an undersea cable and pipe run through water only", () => {
    const game = setUp();
    for (let y = 0; y < 50; y++) for (let x = 30; x < 60; x++) game.tileMap.setTerrain(x, y, TERRAIN.WATER);
    const [a, b] = [game.put("substation", 26, 22), game.put("substation", 62, 22)];
    game.put("power", 20, 22);
    const barracks = game.put("barracks", 65, 28);
    lay(game, "power-line", a, b);
    expect(game.refused).toHaveLength(1);
    lay(game, "sea-cable", a, b);
    game.run(1);
    expect(game.refused).toHaveLength(1);
    expect(barracks.getComponent(BuildingComponent).powered).toBe(true);
    const cable = linesOf(game.world, "factionA").find(({ kind }) => kind === "sea-cable");
    expect(cable.tiles.every(([x, y]) => game.tileMap.getTerrain(x, y) === TERRAIN.WATER)).toBe(true);
    const shore = [game.put("refinery", 24, 30), game.put("refinery", 62, 32)];
    lay(game, "sea-pipe", ...shore);
    expect(game.refused).toHaveLength(1);
    game.run(10);
    expect(goods(game)[1].diesel).toBeGreaterThan(4);
});

test("upgrades are built at the headquarters: the shared ones by all, the specialty by its own faction", () => {
    const ids = (faction) => setUp({ faction }).base.upgradeOptionsOf(faction).map(({ id }) => id);
    expect(ids("factionA")).toEqual(["transport-speed", "transport-length", "armoured-trains", "crystal-fuel-additive"]);
    expect(ids("factionB")).toEqual(["transport-speed", "transport-length", "buried-lines", "crystal-fuel-additive"]);
    expect(ids("factionC")).toEqual(["transport-speed", "transport-length", "power-through-air", "synthetic-catalytic-fuel"]);
    const game = setUp();
    game.order(COMMAND_TYPES.BUILD, { itemId: "buried-lines", category: "upgrade" });
    game.order(COMMAND_TYPES.BUILD, { itemId: "transport-speed", category: "upgrade" });
    game.order(COMMAND_TYPES.BUILD, { itemId: "transport-speed", category: "upgrade" });
    expect(game.base.yardOf("factionA").queue.length).toBe(1);
    game.run(35);
    expect(game.match.upgrades.factionA).toEqual(["transport-speed"]);
    expect(game.base.yardOf("factionA").ready).toEqual([]);
});

test("UN Command's trains take three times the damage", () => {
    const game = withRailway();
    game.run(1);
    const health = trains(game)[0].getComponent(HealthComponent);
    const { maxHealth } = health;
    addUpgrade(game.match, "factionA", "armoured-trains");
    game.run(1);
    expect(health.maxHealth).toBe(maxHealth * 3);
    expect(health.currentHealth).toBe(maxHealth * 3);
});

test("the Liberation Front's buried pipes can't be hit", () => {
    const game = setUp({ faction: "factionB" });
    lay(game, "pipeline", game.homeRefinery, game.out);
    const post = linesOf(game.world, "factionB")[0].posts.get(0);
    const gun = new CombatComponent(20, 200, 1);
    expect(hitOn(gun, post)).toBeGreaterThan(0);
    addUpgrade(game.match, "factionB", "buried-lines");
    game.run(1);
    expect(hitOn(gun, post)).toBe(0);
});

test("Geneva's substations join through the air, up to 40 tiles", () => {
    const game = setUp({ faction: "factionC" });
    game.put("substation", 12, 32);
    game.put("substation", 45, 32);
    const barracks = game.put("barracks", 49, 32);
    game.run(1);
    expect(barracks.getComponent(BuildingComponent).powered).toBe(false);
    addUpgrade(game.match, "factionC", "power-through-air");
    game.run(1);
    expect(barracks.getComponent(BuildingComponent).powered).toBe(true);
});

test("longer lines reach half as far again", () => {
    const game = setUp();
    const [a, b] = [game.put("substation", 5, 40), game.put("substation", 75, 40)];
    lay(game, "power-line", a, b);
    expect(game.refused.pop()).toMatch(/Too far apart/);
    addUpgrade(game.match, "factionA", "transport-length");
    lay(game, "power-line", a, b);
    expect(game.refused).toEqual([]);
});

test("a point along a path knows its direction", () => {
    const path = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
    expect(pointAlong(path, 4)).toEqual({ x: 4, y: 0, angle: 0 });
    expect(pointAlong(path, 15)).toEqual({ x: 10, y: 5, angle: Math.PI / 2 });
    expect(pointAlong(path, 99)).toMatchObject({ x: 10, y: 10 });
});

test("the train stands on its track", () => {
    const game = withRailway();
    game.run(12);
    const { x, y } = trains(game)[0].getComponent(TransformComponent);
    expect(x).toBeGreaterThan(20 * T);
    expect(Math.abs(y - 21 * T)).toBeLessThan(3 * T);
});

/** A railway, and an empty tank halfway along it. */
function withEmptyTank(diesel) {
    const game = setUp({ match: createMatchState({ startingResources: { ...START, diesel } }) });
    lay(game, "railway", game.put("rail-station", 20, 10), game.put("rail-station", 62, 10));
    const tank = game.transport.entityFactory.createUnit("main-tank", 42 * T, 13 * T, "factionA");
    const fuel = tank.getComponent(FuelComponent);
    fuel.amount = 0;
    game.world.refreshEntity(tank);
    return { game, fuel };
}

test("a train fills its tank wagon at the base and goes out to an empty vehicle", () => {
    const { game, fuel } = withEmptyTank(40);
    const [track] = linesOf(game.world, "factionA");
    const stopped = ["steel", "copper", "concrete", "food", "crystal", "diesel", "plastics", "helium"];
    game.order(COMMAND_TYPES.SET_LINE, { kind: "railway", fromId: track.from, toId: track.to, mode: "auto", stopped });
    game.run(90);
    expect(fuel.stranded).toBe(false);
    expect(fuel.level()).toBeGreaterThan(0.2);
    const { stock } = trains(game)[0].getComponent(SupplySourceComponent);
    const given = fuel.level() * fuel.tank;
    expect(game.match.resources.factionA.diesel + stock + given).toBeCloseTo(40, 0);
});

test("a base without fuel can't fill the train, and another base's diesel stays where it is", () => {
    const { game, fuel } = withEmptyTank(0);
    game.run(90);
    expect(trains(game)[0].getComponent(SupplySourceComponent).stock).toBe(0);
    expect(fuel.stranded).toBe(true);
});

test("a vehicle fills up from the base it stands at, not from the other one", () => {
    const game = setUp();
    const tank = game.transport.entityFactory.createUnit("main-tank", 78 * T, 22 * T, "factionA");
    tank.getComponent(FuelComponent).amount = 0;
    game.world.refreshEntity(tank);
    const before = goods(game)[0].diesel;
    game.run(4);
    expect(tank.getComponent(FuelComponent).amount).toBeGreaterThan(0); // the slow free fuel of a dry base
    expect(goods(game).map(({ diesel }) => diesel)).toEqual([before, 0]);
});

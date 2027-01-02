/** Building a base in a match: queue, placing, power lines and what they carry. */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { ReplayPlayer, ReplayRecorder } from "../../../core/ReplaySystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { normalizeDefinitions, producerCapabilityForUnit } from "../../../data/gameData.js";
import { resolveWeapons } from "../../../data/dataValidation.js";
import { basesOf } from "../../../game/baseStocks.js";
import { addFactionResource, createMatchState, getFactionResources } from "../../../game/matchState.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { BuildingComponent, HealthComponent } from "../../Component.js";
import { BuildingDamageSystem } from "../../combat/BuildingDamageSystem.js";
import { Entity } from "../../Entity.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { BaseStockSystem } from "../../economy/BaseStockSystem.js";
import { LINE_REASONS, linesOf } from "../../economy/NetworkLines.js";
import { PowerSystem } from "../../economy/PowerSystem.js";
import { World } from "../../World.js";
import { BaseBuildingSystem } from "../BaseBuildingSystem.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const rules = read("rules");
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
const gameData = {
    getBuildingInfo: (id) => buildingDefs.get(id),
    getPlaceholderTexture: () => PIXI.Texture.EMPTY,
    getTileSize: () => T,
    getFactionColor: () => 0xffffff
};

function setUp(match = createMatchState({ startingResources: { concrete: 99, steel: 99, copper: 99 } })) {
    const world = new World();
    const tileMap = new TileMap({ width: 90, height: 40, tileSize: T });
    const entityFactory = new EntityFactory(world, gameData);
    const refused = [];
    const power = new PowerSystem(world, { buildingDefs, tileSize: T });
    const pathfinding = new PathfindingSystem(world, tileMap);
    const base = new BaseBuildingSystem(world, {
        match, tileMap, entityFactory, buildingDefs, rules, power, pathfinding, onRefused: (_, message) => refused.push(message)
    });
    for (const system of [pathfinding, power, base, new BuildingDamageSystem(world)]) world.addSystem(system);
    const commands = new CommandSystem();
    const run = (seconds) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            commands.processTick(world.tick + 1, { world, match, onEvent: (event) => base.handleCommand(event) });
            world.update(1 / 15);
        }
    };
    const put = (type, tx, ty) => {
        const { width, height } = buildingDefs.get(type);
        return base.putUp(type, "factionA", { tx, ty, width, height });
    };
    const order = (type, payload) => {
        commands.enqueue(type, payload, { tick: world.tick + 1 });
        run(1 / 15);
    };
    return { world, match, tileMap, base, power, commands, refused, run, put, order };
}

const powered = (entity) => entity.getComponent(BuildingComponent).powered;
const line = (game) => linesOf(game.world, "factionA")[0];

/** A powered base in the west, and a factory in the east next to a substation without supply. */
function twoBases(game = setUp()) {
    game.put("hq", 2, 10);
    game.put("power", 10, 10);
    const near = game.put("substation", 15, 10);
    const far = game.put("substation", 50, 10);
    const factory = game.put("factory", 54, 9);
    game.run(0.5);
    return { ...game, near, far, factory, link: { kind: "power-line", fromId: near.id, toId: far.id } };
}

test("a building is paid for while it is built, then waits to be put down near the base", () => {
    const game = setUp();
    game.order(COMMAND_TYPES.BUILD, { itemId: "coal-power-station", category: "building" });
    expect(game.refused).toEqual(["Unpack your builder into a headquarters first."]);
    game.put("hq", 2, 10);
    game.order(COMMAND_TYPES.BUILD, { itemId: "ore-works", category: "building" });
    expect(game.refused[1]).toBe("Build first: UNCC Coal Power Station.");
    game.order(COMMAND_TYPES.BUILD, { itemId: "coal-power-station", category: "building" });
    game.run(5);
    expect(game.base.yardOf("factionA").ready).toEqual(["coal-power-station"]);
    expect(getFactionResources(game.match, "factionA")).toMatchObject({ steel: 87, concrete: 87 });
    const place = (tileX, tileY) => game.order(COMMAND_TYPES.PLACE_BUILDING, { buildingType: "coal-power-station", x: 0, y: 0, tileX, tileY });
    place(40, 10);
    expect(game.refused[2]).toBe("Too far from your base.");
    place(9, 10);
    expect(game.tileMap.getBuildingAt(9, 10)).toBeGreaterThan(0);
    place(12, 10);
    expect(game.tileMap.getBuildingAt(12, 10)).toBe(0); // only one was built
});

test("a power line lights a far base until one pylon falls, and is mended for the price of that pylon", () => {
    const game = twoBases();
    expect(powered(game.factory)).toBe(false);
    game.order(COMMAND_TYPES.BUILD_LINE, game.link);
    game.run(0.5);
    expect(powered(game.factory)).toBe(true);
    const { posts } = line(game);
    expect(getFactionResources(game.match, "factionA").steel).toBe(99 - posts.size);

    posts.get(2).getComponent(HealthComponent).takeDamage(9999);
    posts.get(2).active = false;
    game.run(0.5);
    expect(powered(game.factory)).toBe(false);
    game.order(COMMAND_TYPES.BUILD_LINE, game.link);
    game.run(0.5);
    expect(powered(game.factory)).toBe(true);
    expect(getFactionResources(game.match, "factionA").steel).toBe(98 - posts.size);
});

test("the path goes through the tiles the player drags it to, or stands exactly where the player puts each pylon", () => {
    const game = twoBases();
    const dragged = game.base.planLine("factionA", { ...game.link, via: [[33, 20]] });
    expect(dragged.tiles).toContainEqual([33, 20]);
    expect(dragged.tiles.length).toBeGreaterThan(3);
    const via = [[27, 11], [38, 11]];
    expect(game.base.planLine("factionA", { ...game.link, via, manual: true })).toMatchObject({ ok: true, tiles: via });
    expect(game.base.planLine("factionA", { ...game.link, via: [[27, 11]], manual: true }).reason).toBe(LINE_REASONS.SPAN);
    // The same line, clicked from the other end
    const back = { kind: "power-line", fromId: game.far.id, toId: game.near.id, via: [...via].reverse(), manual: true };
    expect(game.base.planLine("factionA", back)).toMatchObject({ ok: true, tiles: via });
});

test("a line crosses cliffs and water, but not a gap that is too wide", () => {
    const game = twoBases();
    const flood = (x0, x1) => {
        for (let y = 0; y < 40; y++) for (let x = x0; x <= x1; x++) game.tileMap.setTerrain(x, y, TERRAIN.WATER);
    };
    flood(28, 34);
    const plan = game.base.planLine("factionA", game.link);
    expect(plan.ok).toBe(true);
    expect(plan.tiles.every(([tx]) => tx < 28 || tx > 34)).toBe(true);
    // A lake that is too wide is passed on the nearer side
    for (let y = 2; y < 17; y++) for (let x = 22; x <= 42; x++) game.tileMap.setTerrain(x, y, TERRAIN.WATER);
    for (let y = 17; y < 40; y++) for (let x = 28; x <= 34; x++) game.tileMap.setTerrain(x, y, TERRAIN.GRASS ?? 0);
    const round = game.base.planLine("factionA", game.link);
    expect(round.ok).toBe(true);
    expect(Math.max(...round.tiles.map(([, ty]) => ty))).toBe(17);
    flood(24, 40);
    expect(game.base.planLine("factionA", game.link).reason).toBe(LINE_REASONS.BLOCKED);
});

test("a line can't be ordered without the means, and falls with its substation", () => {
    const game = twoBases();
    addFactionResource(game.match, "factionA", "copper", -98);
    game.order(COMMAND_TYPES.BUILD_LINE, game.link);
    expect(game.refused[0]).toMatch(/^This line needs \d+ copper more at this base\.$/);
    addFactionResource(game.match, "factionA", "copper", 50);
    game.order(COMMAND_TYPES.BUILD_LINE, game.link);
    game.far.active = false;
    game.run(3);
    expect(linesOf(game.world, "factionA")).toHaveLength(0);
});

test("a saved match keeps its lines and what is being built", () => {
    const game = twoBases();
    game.order(COMMAND_TYPES.BUILD_LINE, game.link);
    game.order(COMMAND_TYPES.BUILD, { itemId: "coal-power-station", category: "building" });
    game.run(1);
    const json = serializeMatch({ world: game.world, match: game.match, commandSystem: game.commands });
    const match = createMatchState();
    const copy = setUp(match);
    Object.assign(match, deserializeMatch(json, { world: copy.world, commandSystem: copy.commands }).match);
    copy.run(5);
    expect(line(copy).stands).toBe(true);
    expect(copy.base.yardOf("factionA").ready).toEqual(["coal-power-station"]);
});

function setUpWithStocks(startingResources = { food: 20, concrete: 50, steel: 50, "dirty-energy": 1, "clean-energy": 6 }) {
    const match = createMatchState({ startingResources });
    const world = new World();
    const tileMap = new TileMap({ width: 100, height: 40, tileSize: T });
    const entityFactory = new EntityFactory(world, gameData);
    const power = new PowerSystem(world, { buildingDefs, tileSize: T, match, rules });
    const stocks = new BaseStockSystem(world, { match, tileSize: T, buildingDefs });
    const base = new BaseBuildingSystem(world, { match, tileMap, entityFactory, buildingDefs, rules, power });
    for (const system of [new PathfindingSystem(world, tileMap), stocks, power, base]) world.addSystem(system);
    const commands = new CommandSystem({ defaultPlayerId: "factionA" });
    const run = (seconds) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            commands.processTick(world.tick + 1, { world, match, onEvent: (event) => base.handleCommand(event) });
            world.stepFixedTick(1 / 15);
        }
    };
    const put = (type, tx, ty) => {
        const { width, height } = buildingDefs.get(type);
        return base.putUp(type, "factionA", { tx, ty, width, height });
    };
    const order = (type, payload) => {
        commands.enqueue(type, payload, { tick: world.tick + 1, playerId: "factionA" });
        run(1 / 15);
    };
    return { world, match, tileMap, base, stocks, power, commands, run, put, order };
}

test("B15: cancelling ready building refunds full cost including substituted clean energy, and leaves standing buildings alone", () => {
    const game = setUpWithStocks({ food: 20, concrete: 50, steel: 50, "dirty-energy": 1, "clean-energy": 6 });
    const hq = game.put("hq", 2, 10);
    const existingPower = game.put("power", 10, 10);
    game.run(0.2);

    // Build refinery (requires 4 dirty-energy -> pays 1 dirty + 3 clean)
    game.order(COMMAND_TYPES.BUILD, { itemId: "ore-works", category: "building", buildingId: hq.id });
    game.run(26);
    expect(game.base.yardOf("factionA").ready).toEqual(["ore-works"]);
    expect(getFactionResources(game.match, "factionA")).toMatchObject({
        food: 16, concrete: 34, steel: 32, "dirty-energy": 0, "clean-energy": 3
    });

    game.order(COMMAND_TYPES.CANCEL_BUILD, { itemId: "ore-works", buildingId: hq.id });
    expect(game.base.yardOf("factionA").ready).toEqual([]);
    expect(getFactionResources(game.match, "factionA")).toMatchObject({
        food: 20, concrete: 50, steel: 50, "dirty-energy": 1, "clean-energy": 6
    });

    // A building already standing on the map is never removed by CANCEL_BUILD
    game.order(COMMAND_TYPES.CANCEL_BUILD, { itemId: "coal-power-station", buildingId: hq.id });
    expect(existingPower.active).toBe(true);
});

test("B15: two headquarters keep ready refunds scoped to payer across save/load and prefer own ready copy", () => {
    const game = setUpWithStocks({ food: 20, concrete: 50, steel: 50, "dirty-energy": 20, "clean-energy": 0 });
    const hq1 = game.put("hq", 2, 10);
    const hq2 = game.put("hq", 70, 10);
    game.run(0.3);

    // Transfer some stock to HQ2 so both bases can build
    const [, base2] = basesOf(game.match, "factionA");
    base2.goods.concrete = 20;
    base2.goods.steel = 20;
    game.match.resources.factionA.concrete += 20;
    game.match.resources.factionA.steel += 20;

    game.order(COMMAND_TYPES.BUILD, { itemId: "coal-power-station", category: "building", buildingId: hq1.id });
    game.order(COMMAND_TYPES.BUILD, { itemId: "coal-power-station", category: "building", buildingId: hq2.id });
    game.run(5);
    expect(game.base.yardOf("factionA").ready).toEqual(["coal-power-station", "coal-power-station"]);
    expect(basesOf(game.match, "factionA").map((b) => [b.goods.concrete, b.goods.steel])).toEqual([[38, 38], [8, 8]]);

    // Save and reload before cancelling
    const saved = serializeMatch({ world: game.world, match: game.match, commandSystem: game.commands });
    const copy = setUpWithStocks();
    Object.assign(copy.match, deserializeMatch(saved, { world: copy.world, commandSystem: copy.commands }).match);
    copy.run(0.2);

    // Cancel at HQ2 -> cancels HQ2's ready power and refunds HQ2 only
    copy.order(COMMAND_TYPES.CANCEL_BUILD, { itemId: "coal-power-station", buildingId: hq2.id });
    expect(copy.base.yardOf("factionA").ready).toEqual(["coal-power-station"]);
    expect(basesOf(copy.match, "factionA").map((b) => [b.goods.concrete, b.goods.steel])).toEqual([[38, 38], [20, 20]]);

    // Cancel while naming HQ2 again -> falls back to HQ1's remaining ready power, still refunding HQ1
    copy.order(COMMAND_TYPES.CANCEL_BUILD, { itemId: "coal-power-station", buildingId: hq2.id });
    expect(copy.base.yardOf("factionA").ready).toEqual([]);
    expect(basesOf(copy.match, "factionA").map((b) => [b.goods.concrete, b.goods.steel])).toEqual([[50, 50], [20, 20]]);
});

test("B15: cancelling active and ready buildings replays deterministically", () => {
    const start = { food: 20, concrete: 50, steel: 50, "dirty-energy": 20, "clean-energy": 0 };
    Entity.nextId = 1;
    const live = setUpWithStocks(start);
    const liveHq = live.put("hq", 2, 10);
    live.run(0.2);

    const recorder = new ReplayRecorder({ seed: 7 });
    const send = (type, payload) => {
        const cmd = live.commands.enqueue(type, payload, { tick: live.world.tick + 1, playerId: "factionA" });
        recorder.recordCommand(cmd);
        live.run(1 / 15);
    };

    send(COMMAND_TYPES.BUILD, { itemId: "power", category: "building", buildingId: liveHq.id });
    live.run(2);
    send(COMMAND_TYPES.CANCEL_BUILD, { itemId: "power", buildingId: liveHq.id });
    send(COMMAND_TYPES.BUILD, { itemId: "power", category: "building", buildingId: liveHq.id });
    live.run(5);
    send(COMMAND_TYPES.CANCEL_BUILD, { itemId: "power", buildingId: liveHq.id });
    live.run(0.5);
    recorder.finish({ finalTick: live.world.tick, finalHash: hashSimState(live.world) });

    Entity.nextId = 1;
    const playback = setUpWithStocks(start);
    playback.put("hq", 2, 10);
    playback.run(0.2);
    const player = new ReplayPlayer(recorder.toJSON());
    // Align player starting tick to post-setup tick
    player.currentTick = playback.world.tick;
    const result = player.runToEnd({
        world: playback.world,
        match: playback.match,
        onEvent: (event) => playback.base.handleCommand(event)
    });
    expect(result.matchesExpected).toBe(true);
    expect(playback.base.yardOf("factionA").ready).toEqual([]);
    expect(playback.base.yardOf("factionA").queue.items).toEqual([]);
    expect(getFactionResources(playback.match, "factionA")).toEqual(getFactionResources(live.match, "factionA"));
    expect(getFactionResources(playback.match, "factionA")).toMatchObject({ concrete: 50, steel: 50 });
});

test("a farm stands up to 40 tiles from the base, works without power, and nothing else follows it out", () => {
    const game = setUp();
    game.put("hq", 2, 10);
    game.run(0.2);
    const reason = (type, tx, ty = 10) => game.base.evaluate("factionA", type, tx, ty).reason;
    expect(reason("farm", 47)).toBe("ok"); // the headquarters ends at tile 7
    expect(reason("farm", 48)).toBe("too-far-from-base");
    expect(reason("power", 14)).toBe("too-far-from-base");

    const farm = game.put("farm", 40, 10);
    game.run(0.5);
    expect(powered(farm)).toBe(true);
    expect(reason("power", 44)).toBe("too-far-from-base");
    expect(reason("farm", 50)).toBe("too-far-from-base"); // farms don't lead to more farms
});

test("a far farm needs a way for harvesters to the base", () => {
    const game = setUp();
    game.put("hq", 2, 10);
    for (let y = 0; y < 40; y++) game.tileMap.setTerrain(20, y, TERRAIN.WATER);
    game.run(0.2);
    expect(game.base.evaluate("factionA", "farm", 16, 10).valid).toBe(true);
    const across = game.base.evaluate("factionA", "farm", 30, 10);
    expect(across).toMatchObject({ valid: false, reason: "no-way-from-base" });
    expect(across.cells.flat()).not.toContain(true);
});

test("a headquarters builds in its own base only, except for what stands out in the fields or joins bases", () => {
    const game = setUp();
    game.world.addSystem(new BaseStockSystem(game.world, { match: game.match, tileSize: T, buildingDefs }));
    const first = game.put("hq", 2, 10);
    game.run(0.2);
    for (const itemId of ["coal-power-station", "coal-power-station"]) game.order(COMMAND_TYPES.BUILD, { itemId, category: "building", buildingId: first.id });
    game.run(10);
    const second = game.put("hq", 50, 10);
    const outpost = game.put("refinery", 25, 20); // without a headquarters it is part of the nearest base with one
    outpost.getComponent(BuildingComponent).unitToBring = null;
    game.run(0.2);
    const reason = (type, yard, tx, ty = 10) => game.base.evaluate("factionA", type, tx, ty, yard.id).reason;
    expect(reason("coal-power-station", first, 9)).toBe("ok");
    expect(reason("coal-power-station", first, 57)).toBe("other-base");
    expect(reason("coal-power-station", first, 38)).toBe("too-far-from-base");
    expect(reason("coal-power-station", second, 57)).toBe("ok");
    expect(reason("coal-power-station", second, 9)).toBe("other-base");
    expect(reason("coal-power-station", first, 30, 20)).toBe("ok");
    expect(reason("farm", first, 36)).toBe("ok");
    for (const type of ["substation", "rail-station"]) expect(reason(type, first, 57)).toBe("ok");

    const place = (tileX, buildingId) => game.order(COMMAND_TYPES.PLACE_BUILDING, { buildingType: "coal-power-station", x: 0, y: 0, tileX, tileY: 10, ...(buildingId && { buildingId }) });
    place(57, first.id);
    place(57);
    expect(game.refused).toEqual(Array(2).fill("This was built at another base. Place it there, or order one at the headquarters of this base."));
    place(9, second.id); // that one has nothing ready
    expect(game.base.yardOf("factionA").ready).toEqual(["coal-power-station", "coal-power-station"]);
    place(9, first.id);
    expect(game.tileMap.getBuildingAt(9, 10)).toBeGreaterThan(0);

    // What a lost headquarters had ready is not lost with it
    first.getComponent(HealthComponent).takeDamage(Infinity);
    first.active = false;
    game.run(0.2);
    place(57);
    expect(game.tileMap.getBuildingAt(57, 10)).toBeGreaterThan(0);
});

test("ships and naval yards are only offered on maps with a sea, and Tier 1 ships need no building above Tier 1 (NV01 / Q75)", () => {
    const unitDefs = resolveWeapons(normalizeDefinitions(read("units")), normalizeDefinitions(read("weapons")));
    const game = setUp();
    game.base.unitDefs = unitDefs;
    game.put("hq", 10, 10);

    // Land-only map: neither naval-yard nor ships appear
    expect(game.base.optionsOf("factionA").some((o) => o.id === "naval-yard")).toBe(false);
    expect(game.base.unitOptionsOf("factionA").some((o) => o.id === "gunboat" || o.id === "landing-craft" || o.id === "offshore-oil-rig")).toBe(false);

    // Carve a sea (>= 5% connected water: 6 columns x 40 rows = 240 / 3600 = 6.7%)
    for (let y = 0; y < 40; y++) {
        for (let x = 0; x < 6; x++) {
            game.tileMap.setTerrain(x, y, TERRAIN.WATER);
        }
    }
    const yardOpt = game.base.optionsOf("factionA").find((o) => o.id === "naval-yard");
    expect(yardOpt).toMatchObject({ id: "naval-yard", tier: 1, unlocked: true, missing: [] });

    game.put("naval-yard", 6, 10);
    const units = game.base.unitOptionsOf("factionA");
    expect(units.find(o => o.id === "offshore-oil-rig").missing).not.toContain("naval-yard");
    expect(units.find((o) => o.id === "gunboat")).toMatchObject({ id: "gunboat", tier: 1, unlocked: true, missing: [] });
    expect(units.find((o) => o.id === "landing-craft")).toMatchObject({ id: "landing-craft", tier: 1, unlocked: true, missing: [] });
});

test("an offshore rig launches into water from a yard, never from a factory", () => {
    const game = setUp();
    const defs = normalizeDefinitions(read("units"));
    game.base.unitDefs = defs;
    const id = "offshore-oil-rig";
    expect(defs.get(id).prerequisites).toEqual(["naval-yard"]);
    expect(producerCapabilityForUnit(defs.get(id))).toBe("build-naval");
    expect(producerCapabilityForUnit(defs.get("oil-rig"))).toBe("build-vehicles");
    const factory = game.put("factory", 8, 5);
    const yard = game.put("naval-yard", 10, 18);
    game.base.entityFactory = { createUnit: (type, x, y) => ({ type, x, y, getComponent: () => null }) };
    const launch = producer => game.base.trySpawnProducedUnit("factionA", id, producer, { applyRally: false });
    expect(launch(yard)).toBeNull();
    for (let y = 20; y < game.tileMap.height; y++) {
        for (let x = 0; x < game.tileMap.width; x++) game.tileMap.setTerrain(x, y, TERRAIN.WATER);
    }
    game.base.pathfinding = new PathfindingSystem(game.world, game.tileMap);
    expect(launch(factory)).toBeNull();
    const rig = launch(yard);
    expect(rig.type).toBe(id);
    expect(game.tileMap.getTerrain(Math.floor(rig.x / T), Math.floor(rig.y / T))).toBe(TERRAIN.WATER);
});

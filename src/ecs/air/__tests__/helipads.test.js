/**
 * Helipads on other buildings (B22, docs/gameplay/runways.md): where they may stand, and how a helicopter uses one.
 */
import { beforeAll, beforeEach, describe, expect, test } from "@jest/globals";
import { readFile } from "node:fs/promises";
import path from "node:path";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { MovementSystem, UnitMovementSystem } from "../../System.js";
import { World } from "../../World.js";
import { PART_MESSAGES, evaluatePartPlacement, recomputeBuildingPartGroups } from "../../building/BuildingParts.js";
import { padWork, waysOfPad } from "../../building/helipads.js";
import { RepairSystem } from "../../combat/RepairSystem.js";
import { FuelComponent } from "../../supply/fuel.js";
import { SupplySystem } from "../../supply/SupplySystem.js";
import { isOnAirfield } from "../flightHeight.js";

const readData = async (url) => JSON.parse(await readFile(path.resolve("public", url.replace(/^\//, "")), "utf8"));
const T = 48;
const STEP = 1 / 15;
const HELICOPTER = "transport-helicopter";

let gameData;
let game;

beforeAll(async () => {
    gameData = await new GameDataLoader({ fetchFn: async (url) => ({ ok: true, json: () => readData(url) }) }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

function newGame() {
    const world = new World();
    const tileMap = new TileMap({ width: 120, height: 60, tileSize: T });
    world.tileMap = tileMap;
    const match = createMatchState({ startingCredits: 0, startingResources: gameData.rules.startingResources });
    for (const faction of ["factionA", "factionB", "factionC"]) Object.assign(getFactionResources(match, faction), { concrete: 500, steel: 500, copper: 500, diesel: 500 });
    const pathfinding = new PathfindingSystem(world, tileMap);
    const supply = new SupplySystem(world, {
        buildingDefs: gameData.buildings, unitDefs: gameData.units, tileMap, tileSize: T, match, rules: gameData.rules.supply, upgrades: gameData.rules.upgrades
    });
    const repairs = new RepairSystem(world, { match, rules: gameData.rules.repair, tileSize: T });
    for (const system of [new MovementSystem(world), pathfinding, new UnitMovementSystem(world), supply, repairs]) world.addSystem(system);
    return { world, tileMap, match, pathfinding, supply, commands: new CommandSystem(), factory: new EntityFactory(world, gameData) };
}

beforeEach(() => {
    game = newGame();
});

const at = (entity) => entity.getComponent(TransformComponent);
const unitOf = (entity) => entity.getComponent(UnitComponent);
const fuelOf = (entity) => entity.getComponent(FuelComponent);
const tileOf = (entity) => ({ x: at(entity).x / T, y: at(entity).y / T });
const options = () => ({ buildingDefs: gameData.buildings, tileMap: game.tileMap, tileSize: T });

function build(type, tx, ty, faction = "factionA") {
    const { width, height } = gameData.buildings.get(type);
    const entity = game.factory.createBuilding(type, (tx + width / 2) * T, (ty + height / 2) * T, faction);
    recomputeBuildingPartGroups(game.world, gameData.buildings, T);
    return entity;
}
function helicopter(pad, x, y, { fuel = 1, faction = pad.getComponent(BuildingComponent).faction } = {}) {
    const entity = game.factory.createUnit(HELICOPTER, x * T, y * T, faction);
    unitOf(entity).parkedAirfieldId = pad.id;
    fuelOf(entity).amount = fuelOf(entity).capacity * fuel;
    return entity;
}
function step() {
    game.commands.processTick(game.world.tick + 1, {
        world: game.world, match: game.match, pathfindingSystem: game.pathfinding, supplySystem: game.supply, unitDefs: gameData.units
    });
    game.world.update(STEP);
}
function run(seconds, each = null) {
    for (let i = 0; i < seconds * 15; i++) {
        step();
        each?.();
    }
}
function order(entity, tx, ty) {
    game.commands.enqueue(COMMAND_TYPES.MOVE, { entityIds: [entity.id], x: tx * T, y: ty * T }, { tick: game.world.tick + 1, playerId: unitOf(entity).faction });
}
const place = (tx, ty, { side = "factionA", friendlyBuildings = [] } = {}) => evaluatePartPlacement({
    world: game.world, tileMap: game.tileMap, side, faction: side, buildingType: "helipad", def: gameData.buildings.get("helipad"), tx, ty,
    buildingDefs: gameData.buildings, friendlyBuildings
});

describe("where a helipad may stand", () => {
    test.each(["airfield", "hq", "barracks", "field-hospital", "repair", "supply-depot", "pier", "radar", "radar-station"])("it joins the %s", (type) => {
        const owner = build(type, 20, 20);
        const { width } = gameData.buildings.get(type);
        const check = place(20 + width, 20);
        expect(check).toMatchObject({ valid: true, targetParentId: owner.id });
        expect(check.previewSummary).toMatch(/Helicopters come in from the south/);
        const pad = build("helipad", 20 + width, 20);
        expect(pad.getComponent(BuildingComponent).attachedToId).toBe(owner.id);
    });

    test("beside another building of the base it is just a place to land, and far from the base it may not stand", () => {
        build("factory", 20, 20);
        const friendlyBuildings = [{ tx: 20, ty: 20, width: 4, height: 4, buildRadiusTiles: 8 }];
        expect(place(26, 20, { friendlyBuildings })).toMatchObject({ valid: true, targetParentId: null, previewSummary: "A place to land. Helicopters come in from the south" });
        expect(place(60, 20, { friendlyBuildings }).valid).toBe(false);
    });

    test("Geneva has it from tier 2, the UN from tier 3 with its helicopter, and the Front not at all", () => {
        const { factions, factionOverrides } = gameData.buildings.get("helipad");
        expect(factions).toEqual(["factionA", "factionC"]);
        expect(factionOverrides.factionC.tier).toBe(2);
        expect(factionOverrides.factionA.tier).toBe(3);
        expect(gameData.units.get(HELICOPTER).tier).toBe(3);
    });

    test("the ghost says so when tall buildings leave no side free, and a wall is no hindrance", () => {
        build("hq", 20, 20);
        build("radar", 25, 23); // south
        build("radar", 28, 20); // east, with one tile between
        expect(place(25, 20)).toMatchObject({ valid: true });
        expect(place(25, 20).previewSummary).toMatch(/from the north/);
        build("radar", 25, 17);
        expect(place(25, 20)).toMatchObject({ valid: false, message: PART_MESSAGES["no-way-in"], cells: [[false, false], [false, false]] });
        game = newGame();
        build("hq", 20, 20);
        for (const x of [25, 26]) build("wall", x, 22);
        expect(place(25, 20).previewSummary).toMatch(/from the south/);
    });

    test("trees, a cliff and higher ground are in the way too", () => {
        const ways = () => waysOfPad(game.world, { tx: 30, ty: 30, width: 2, height: 2 }, options()).ways.map(({ name }) => name);
        expect(ways()).toEqual(["south", "east", "west", "north"]);
        game.tileMap.setTerrain(31, 33, TERRAIN.TREES);
        game.tileMap.setTerrain(32, 30, TERRAIN.CLIFF);
        game.tileMap.setHeight(28, 31, game.tileMap.getHeight(30, 30) + 1);
        expect(ways()).toEqual(["north"]);
    });

    test("it needs open ground beside it, so that squads and crates find a way off", () => {
        build("hq", 20, 20);
        for (let x = 24; x <= 27; x++) for (let y = 19; y <= 22; y++) {
            const isPad = x >= 25 && x <= 26 && y >= 20 && y <= 21;
            if (!isPad && x > 24) game.tileMap.setTerrain(x, y, TERRAIN.WATER);
        }
        expect(place(25, 20)).toMatchObject({ valid: false, message: PART_MESSAGES["no-way-off"] });
        game.tileMap.setTerrain(27, 20, TERRAIN.GROUND);
        expect(place(25, 20).valid).toBe(true);
    });
});

describe("a helicopter on a helipad", () => {
    test("it comes home over the free side and never over the headquarters, and lands on the pad", () => {
        build("hq", 20, 20);
        const pad = build("helipad", 25, 20); // free to the south, the headquarters in the west
        const heli = helicopter(pad, 8, 21, { fuel: 0.3 });
        game.commands.enqueue(COMMAND_TYPES.REFUEL, { entityIds: [heli.id] }, { tick: 1, playerId: "factionA" });
        const last = [];
        run(40, () => last.push({ ...tileOf(heli), isDown: fuelOf(heli).flight.isDown }));
        const landed = last.findIndex(({ isDown }) => isDown);
        expect(landed).toBeGreaterThan(0);
        expect(last[landed].x).toBeCloseTo(26, 0);
        expect(last[landed].y).toBeCloseTo(21, 0);
        // the last two tiles lead up from the south
        const onTheWayIn = last.slice(0, landed).filter(({ x, y }) => Math.hypot(x - 26, y - 21) < 2.5);
        expect(onTheWayIn.length).toBeGreaterThan(0);
        for (const { x, y } of onTheWayIn) {
            expect(Math.abs(x - 26)).toBeLessThan(1);
            expect(y).toBeGreaterThan(20.5);
        }
    });

    test("for an order it first goes up over the free side, then to where it was sent", () => {
        build("hq", 20, 20);
        const pad = build("helipad", 25, 20);
        const heli = helicopter(pad, 26, 21);
        run(3);
        expect(fuelOf(heli).flight.isDown).toBe(true);
        expect(isOnAirfield(heli, game.world)).toBe(true);
        order(heli, 8, 21); // straight through the headquarters
        const path = [];
        run(4, () => path.push(tileOf(heli)));
        const gone = path.findIndex(({ x }) => x < 24.5);
        expect(gone).toBeGreaterThan(0);
        expect(Math.max(...path.slice(0, gone).map(({ y }) => y))).toBeGreaterThan(23.5);
        expect(isOnAirfield(heli, game.world)).toBe(false);
        run(20);
        expect(tileOf(heli).x).toBeLessThan(10);
    });

    test("the pad fills it from the stock of its base, and twice as fast beside a fuel store", () => {
        const fillTime = (type) => {
            game = newGame();
            const owner = build(type, 20, 20);
            const pad = build("helipad", 20 + gameData.buildings.get(type).width, 20);
            const heli = helicopter(pad, at(pad).x / T, at(pad).y / T, { fuel: 0.2 });
            const before = getFactionResources(game.match, "factionA").diesel;
            let seconds = 0;
            while (fuelOf(heli).amount < fuelOf(heli).capacity * 0.99 && seconds < 120) {
                run(1);
                seconds++;
            }
            expect(getFactionResources(game.match, "factionA").diesel).toBeLessThan(before);
            expect(owner.active).toBe(true);
            return seconds;
        };
        const store = fillTime("supply-depot");
        const barracks = fillTime("barracks");
        expect(store).toBeLessThan(60);
        expect(barracks / store).toBeGreaterThan(1.6);
        expect(barracks / store).toBeLessThan(2.4);
    });

    test("without diesel in the stock only the emergency reserve of every base is left", () => {
        const filledIn5s = (diesel) => {
            game = newGame();
            build("barracks", 20, 20);
            const pad = build("helipad", 22, 20);
            getFactionResources(game.match, "factionA").diesel = diesel;
            const heli = helicopter(pad, 23, 21, { fuel: 0.2 });
            run(5);
            return fuelOf(heli).amount - fuelOf(heli).capacity * 0.2;
        };
        expect(filledIn5s(0) / filledIn5s(500)).toBeCloseTo(gameData.rules.supply.emergencyShare, 1);
    });

    test("beside the repair building it is mended, beside barracks it is not", () => {
        const healthAfter = (type) => {
            game = newGame();
            build(type, 20, 20);
            const pad = build("helipad", 20 + gameData.buildings.get(type).width, 20);
            const heli = helicopter(pad, at(pad).x / T, at(pad).y / T);
            const health = heli.getComponent(HealthComponent);
            health.currentHealth = health.maxHealth / 2;
            expect(padWork(game.world, pad, gameData.buildings).mends).toBe(type === "repair");
            run(30);
            return health.currentHealth / health.maxHealth;
        };
        expect(healthAfter("repair")).toBeGreaterThan(0.6);
        expect(healthAfter("barracks")).toBeCloseTo(0.5, 2);
    });

    test("one helicopter a pad: the second is sent to the next one", () => {
        build("hq", 20, 20);
        const pads = [build("helipad", 25, 20), build("helipad", 25, 24)];
        const first = helicopter(pads[0], 26, 21);
        run(1);
        const second = helicopter(pads[0], 40, 30, { fuel: 0.3 });
        unitOf(second).parkedAirfieldId = null;
        game.commands.enqueue(COMMAND_TYPES.REFUEL, { entityIds: [second.id] }, { tick: game.world.tick + 1, playerId: "factionA" });
        run(30);
        expect(unitOf(first).parkedAirfieldId).toBe(pads[0].id);
        expect(unitOf(second).parkedAirfieldId).toBe(pads[1].id);
        expect(fuelOf(second).flight.isDown).toBe(true);
    });

    test("a pad that was built in on all sides takes nobody any more", () => {
        build("hq", 20, 20);
        const shut = build("helipad", 25, 20);
        for (const [x, y] of [[25, 22], [27, 20], [25, 18]]) build("radar", x, y);
        const open = build("helipad", 20, 25);
        const heli = helicopter(shut, 40, 30, { fuel: 0.3 });
        game.commands.enqueue(COMMAND_TYPES.REFUEL, { entityIds: [heli.id] }, { tick: 1, playerId: "factionA" });
        run(30);
        expect(unitOf(heli).parkedAirfieldId).toBe(open.id);
        expect(fuelOf(heli).flight.isDown).toBe(true);
    });

    test("the Front lands a captured helicopter on a captured pad", () => {
        const owner = build("barracks", 20, 20);
        const pad = build("helipad", 22, 20);
        for (const entity of [owner, pad]) Object.assign(entity.getComponent(BuildingComponent), { faction: "factionB", playerId: "factionB" });
        recomputeBuildingPartGroups(game.world, gameData.buildings, T);
        const heli = helicopter(pad, 40, 30, { fuel: 0.3, faction: "factionB" });
        unitOf(heli).parkedAirfieldId = null;
        game.commands.enqueue(COMMAND_TYPES.REFUEL, { entityIds: [heli.id] }, { tick: 1, playerId: "factionB" });
        run(40);
        expect(unitOf(heli).parkedAirfieldId).toBe(pad.id);
        expect(fuelOf(heli).flight.isDown).toBe(true);
        expect(fuelOf(heli).amount).toBeGreaterThan(fuelOf(heli).capacity * 0.3);
    });

    test("it stays on its pad when an airfield goes up beside it, and when that airfield falls", () => {
        build("barracks", 20, 20);
        const pad = build("helipad", 22, 20);
        const heli = helicopter(pad, 23, 21);
        run(1);
        const before = tileOf(heli);
        pad.getComponent(BuildingComponent).attachedToId = null;
        const field = build("airfield", 24, 20);
        pad.getComponent(BuildingComponent).attachedToId = field.id;
        recomputeBuildingPartGroups(game.world, gameData.buildings, T);
        run(3);
        expect(tileOf(heli)).toEqual(before);
        game.world.removeEntity(field);
        recomputeBuildingPartGroups(game.world, gameData.buildings, T);
        run(3);
        expect(tileOf(heli)).toEqual(before);
        expect(unitOf(heli).parkedAirfieldId).toBe(pad.id);
    });

    test("a match saved on the way in and on the way out goes on the same", () => {
        build("hq", 20, 20);
        const pad = build("helipad", 25, 20);
        const inbound = helicopter(pad, 40, 30, { fuel: 0.3 });
        game.commands.enqueue(COMMAND_TYPES.REFUEL, { entityIds: [inbound.id] }, { tick: 1, playerId: "factionA" });
        const other = build("helipad", 20, 25);
        const outbound = helicopter(other, 21, 26);
        run(1);
        order(outbound, 50, 10);
        run(0.4);
        expect(Number.isFinite(fuelOf(outbound).flight.leaveX)).toBe(true);
        expect(Number.isFinite(fuelOf(inbound).flight.wayX)).toBe(true);
        const json = serializeMatch({ world: game.world, match: game.match });
        const stateAfter = (seconds) => {
            run(seconds);
            return [inbound, outbound].map(({ id }) => game.world.getEntityById(id)).map((heli) => [
                Math.round(at(heli).x), Math.round(at(heli).y), Math.round(fuelOf(heli).amount), fuelOf(heli).flight.isDown, unitOf(heli).parkedAirfieldId
            ]);
        };
        const expected = [stateAfter(0.5), stateAfter(3), stateAfter(20)];
        expect(expected[2][0][3]).toBe(true);
        game = newGame();
        deserializeMatch(json, { world: game.world, match: game.match, verifyChecksum: false });
        recomputeBuildingPartGroups(game.world, gameData.buildings, T);
        expect([stateAfter(0.5), stateAfter(3), stateAfter(20)]).toEqual(expected);
    });
});

/**
 * FU02: aircraft burn fuel, refuse what they can't come back from, turn home
 * in time, find another airfield when theirs is gone, and fill up there.
 */

import { beforeAll, beforeEach, describe, expect, test } from "@jest/globals";
import { readFile } from "node:fs/promises";
import path from "node:path";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { TileMap } from "../../../map/TileMap.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { BuildingComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { MovementSystem, UnitMovementSystem } from "../../System.js";
import { World } from "../../World.js";
import { FuelComponent } from "../../supply/fuel.js";
import { SupplySystem } from "../../supply/SupplySystem.js";
import { AIR_STATES, AirUnitSystem, AircraftComponent, HelipadComponent, resolveAircraftSpec } from "../AirUnits.js";
import { recomputeBuildingPartGroups } from "../../building/BuildingParts.js";
import { FUEL_ZONES, OUT_OF_FUEL_RANGE, fuelZoneAt } from "../AircraftFuel.js";

const readData = async (url) => JSON.parse(await readFile(path.resolve("public", url.replace(/^\//, "")), "utf8"));
const T = 48;
const STEP = 1 / 15;

let gameData;
let game;

beforeAll(async () => {
    gameData = await new GameDataLoader({ fetchFn: async (url) => ({ ok: true, json: () => readData(url) }) }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

function newGame() {
    const world = new World();
    const tileMap = new TileMap({ width: 300, height: 60, tileSize: T });
    world.tileMap = tileMap;
    const match = createMatchState({ startingCredits: 0, startingResources: gameData.rules.startingResources });
    getFactionResources(match, "factionA").diesel = 50;
    const pathfinding = new PathfindingSystem(world, tileMap);
    const events = [];
    const checks = [];
    const supply = new SupplySystem(world, {
        match, rules: gameData.rules.supply, upgrades: gameData.rules.upgrades, tileMap,
        buildingDefs: gameData.buildings, unitDefs: gameData.units, onEvent: (event) => events.push(event)
    });
    const air = new AirUnitSystem(world, { unitDefs: Object.fromEntries(gameData.units), onFuelCheck: (check) => checks.push(check) });
    for (const system of [new MovementSystem(world), pathfinding, new UnitMovementSystem(world), air, supply]) world.addSystem(system);
    return { world, match, pathfinding, supply, air, events, checks, commands: new CommandSystem(), factory: new EntityFactory(world, gameData) };
}

beforeEach(() => {
    game = newGame();
});

const at = (entity) => entity.getComponent(TransformComponent);
const fuelOf = (entity) => entity.getComponent(FuelComponent);
const commandOf = (entity) => entity.getComponent(CommandComponent).currentCommand;
const stock = () => getFactionResources(game.match, "factionA");
const tilesTo = (entity, tx, ty) => Math.hypot(at(entity).x / T - tx, at(entity).y / T - ty);
const eventsOf = (type) => game.events.filter((event) => event.type === type);

/** A plane as airfields build it, standing on its airfield when there is one. */
function plane(id, tx, ty, airfield = null) {
    const entity = game.factory.createPlayerUnit(id, tx * T, ty * T, "factionA");
    if (airfield) entity.getComponent(UnitComponent).parkedAirfieldId = airfield.id;
    return entity;
}
/** With `pieces` runway pieces east of it: 0 is enough for a helicopter. */
function airfield(tx, ty, pieces = 6) {
    const field = game.factory.createBuilding("airfield", (tx + 1.5) * T, (ty + 1) * T, "factionA");
    for (let i = 0; i < pieces; i++) game.factory.createBuilding("runway-piece", (tx + 4.5 + 3 * i) * T, (ty + 1.5) * T, "factionA");
    recomputeBuildingPartGroups(game.world, gameData.buildings, T); // BaseBuildingSystem does this in a match
    return field;
}
function order(type, payload) {
    game.commands.enqueue(type, payload, { tick: game.world.tick + 1, playerId: "factionA" });
    return step()[0];
}
function step() {
    const results = game.commands.processTick(game.world.tick + 1, {
        world: game.world, match: game.match, pathfindingSystem: game.pathfinding, supplySystem: game.supply, unitDefs: gameData.units
    });
    game.world.update(STEP);
    return results;
}
function run(seconds) {
    for (let i = 0; i < seconds * 15; i++) step();
}
function runUntil(condition, seconds) {
    for (let i = 0; i < seconds * 15 && !condition(); i++) step();
    expect(condition()).toBe(true);
}
const fly = (entity, tx, ty) => order(COMMAND_TYPES.MOVE, { entityIds: [entity.id], x: tx * T, y: ty * T });

describe("how far the fuel lasts", () => {
    const zoneAt = (tiles, fuel, site = 0, rest = {}) => fuelZoneAt({
        from: { x: 0, y: 0 }, target: { x: tiles * T, y: 0 }, fuel, sites: [{ id: 1, x: site * T, y: 0 }], ...rest
    }).zone;

    test("green there and back with a tenth to spare, yellow with nothing to spare, red only the way there", () => {
        expect(zoneAt(50, 110)).toBe(FUEL_ZONES.GREEN);
        expect(zoneAt(50, 109.9)).toBe(FUEL_ZONES.YELLOW);
        expect(zoneAt(50, 100)).toBe(FUEL_ZONES.YELLOW);
        expect(zoneAt(50, 99.9)).toBe(FUEL_ZONES.RED);
        expect(zoneAt(50, 50)).toBe(FUEL_ZONES.RED);
        expect(zoneAt(50, 49.9)).toBe(FUEL_ZONES.BEYOND);
    });

    test("the way back goes to the landing place nearest to the target", () => {
        expect(zoneAt(50, 66, 60)).toBe(FUEL_ZONES.GREEN);
        expect(fuelZoneAt({
            from: { x: 0, y: 0 }, target: { x: 500, y: 0 }, fuel: 99, sites: [{ id: 3, x: 0, y: 0 }, { id: 2, x: 900, y: 0 }, { id: 1, x: 900, y: 0 }]
        }).site.id).toBe(1);
    });

    test("engines that burn less reach farther, and the reserve is a number in the data", () => {
        expect(zoneAt(50, 60, 0, { burnPerTile: 0.5 })).toBe(FUEL_ZONES.GREEN);
        expect(zoneAt(50, 110, 0, { reserveRatio: 0.2 })).toBe(FUEL_ZONES.YELLOW);
    });

    test("without a place to land there is only the way there", () => {
        expect(zoneAt(50, 1000, 0, { sites: [] })).toBe(FUEL_ZONES.RED);
    });
});

describe("aircraft from an airfield", () => {
    test("every aircraft has the tank of units.json", () => {
        for (const [id, def] of gameData.units) {
            if (def.class !== "air") continue;
            expect(def.fuel.range).toBeGreaterThan(0);
            expect(def.fuel.reserveRatio).toBe(0.1);
            expect(fuelOf(plane(id, 50, 50))).toMatchObject({ capacity: def.fuel.range, tank: def.fuel.tank });
        }
    });

    test("burn by distance under way, by time over one place, and nothing on the ground", () => {
        const field = airfield(10, 20, 0);
        const heli = plane("transport-helicopter", 11, 21, field);
        run(5);
        expect(fuelOf(heli).amount).toBe(440);

        expect(fly(heli, 40, 21).ok).toBe(true);
        runUntil(() => !heli.getComponent(MovementComponent).isMoving, 60);
        const flown = 440 - fuelOf(heli).amount;
        expect(flown).toBeGreaterThan(28);
        expect(flown).toBeLessThan(33);

        const before = fuelOf(heli).amount;
        run(10);
        expect(before - fuelOf(heli).amount).toBeCloseTo(16, 0);
    });

    test("the side's better engines count in the air too", () => {
        const heli = game.factory.createUnit("air", 50 * T, 20 * T, "factionC");
        step();
        expect(fuelOf(heli).burnScale).toBeCloseTo(1 / 1.35, 5);
    });

    test("an order within reach is taken, a far one with a warning, one without a way back is refused", () => {
        const heli = plane("transport-helicopter", 11, 21, airfield(10, 20, 0));
        const home = at(heli).x / T;
        step();
        fuelOf(heli).amount = fuelOf(heli).capacity = 100;
        const near = fly(heli, home + 40, 21);
        expect(near).toMatchObject({ ok: true, affectedIds: [heli.id] });
        expect(near.riskyFuelIds).toBeUndefined();

        const far = fly(heli, home + 48.5, 21);
        expect(far).toMatchObject({ ok: true, riskyFuelIds: [heli.id] });

        const target = { ...heli.getComponent(MovementComponent) }.targetX;
        expect(fly(heli, home + 60, 21)).toMatchObject({ ok: false, affectedIds: [], reason: OUT_OF_FUEL_RANGE, refusedIds: [heli.id] });
        expect(heli.getComponent(MovementComponent).targetX).toBe(target);
    });

    test("the others of a group go when one is refused", () => {
        const field = airfield(10, 20, 0);
        const [full, low] = [plane("transport-helicopter", 10.5, 21, field), plane("transport-helicopter", 11.5, 21, field)];
        fuelOf(low).capacity = fuelOf(low).amount = 50;
        const result = order(COMMAND_TYPES.PATROL, { entityIds: [full.id, low.id], x: 80 * T, y: 21 * T });
        expect(result).toMatchObject({ ok: true, affectedIds: [full.id], refusedIds: [low.id] });
    });

    test("attack orders count the way to the target", () => {
        const heli = plane("transport-helicopter", 11, 21, airfield(10, 20, 0));
        const enemy = game.factory.createUnit("main-tank", 280 * T, 20 * T, "factionB");
        expect(order(COMMAND_TYPES.ATTACK, { entityIds: [heli.id], targetId: enemy.id }).reason).toBe(OUT_OF_FUEL_RANGE);
    });

    test("turns back in time, lands on its airfield and fills up out of the base's diesel", () => {
        const field = airfield(10, 20, 0);
        const heli = plane("transport-helicopter", 11, 21, field);
        fly(heli, 60, 21);
        runUntil(() => !heli.getComponent(MovementComponent).isMoving, 60);
        fuelOf(heli).amount = 70;
        const diesel = stock().diesel;
        runUntil(() => commandOf(heli) === "refuel", 30);
        expect(fuelOf(heli).amount).toBeGreaterThan(50);
        expect(eventsOf("fuel:bingo")).toMatchObject([{ entityId: heli.id, faction: "factionA" }]);

        runUntil(() => fuelOf(heli).flight.isDown, 60);
        expect(tilesTo(heli, at(field).x / T, at(field).y / T)).toBeLessThan(2.5);
        expect(fuelOf(heli).amount).toBeGreaterThan(0);
        expect(fuelOf(heli).stranded).toBe(false);
        runUntil(() => fuelOf(heli).level() > 0.999, 12);
        expect(diesel - stock().diesel).toBeGreaterThanOrEqual(4);
        expect(diesel - stock().diesel).toBeLessThanOrEqual(5);
        run(1);
        expect(commandOf(heli)).toBeNull();
        expect(eventsOf("fuel:bingo")).toHaveLength(1);
    });

    test("orders that keep coming don't hold it in the air until it is empty", () => {
        const heli = plane("transport-helicopter", 11, 21, airfield(10, 20, 0));
        fly(heli, 60, 21);
        runUntil(() => !heli.getComponent(MovementComponent).isMoving, 60);
        fuelOf(heli).amount = 60;
        for (let i = 0; i < 60 * 15 && !fuelOf(heli).flight.isDown; i++) {
            if (i % 15 === 0) { // as a computer player does
                heli.getComponent(CommandComponent).issueCommand("move", { x: 62 * T, y: 21 * T });
                heli.getComponent(MovementComponent).setTarget(62 * T, 21 * T);
            }
            step();
        }
        expect(fuelOf(heli).flight.isDown).toBe(true);
        expect(fuelOf(heli).stranded).toBe(false);
    });

    test("flies to another airfield when its own is lost on the way", () => {
        const home = airfield(10, 20, 0);
        const other = airfield(70, 40, 0);
        const heli = plane("transport-helicopter", 11, 21, home);
        fly(heli, 35, 21);
        runUntil(() => !heli.getComponent(MovementComponent).isMoving, 60);
        fuelOf(heli).amount = 90;
        order(COMMAND_TYPES.REFUEL, { entityIds: [heli.id] });
        run(2);
        expect(fuelOf(heli).flight.goalId).toBe(home.id);
        home.getComponent(HealthComponent).isDead = true;
        home.active = false;
        run(2);
        expect(fuelOf(heli).flight).toMatchObject({ goalId: other.id, isDiverted: true });
        runUntil(() => fuelOf(heli).flight.isDown, 60);
        expect(heli.getComponent(UnitComponent).parkedAirfieldId).toBe(other.id);
    });

    test("a jet can't land where the runway is too short, and a full airfield takes nobody else", () => {
        const long = airfield(10, 20, 6);
        airfield(60, 20, 0);
        const jet = plane("jet-fighter", 55, 21);
        step();
        expect(game.supply.aircraftFuel.sitesFor(jet).map(({ id }) => id)).toEqual([long.id]);
        for (let i = 0; i < 12; i++) plane("jet-fighter", 11, 21, long);
        expect(game.supply.aircraftFuel.sitesFor(jet)).toEqual([]);
        jet.getComponent(UnitComponent).parkedAirfieldId = long.id;
        expect(game.supply.aircraftFuel.sitesFor(jet)).toHaveLength(1);
    });

    test("without diesel it fills up for free at a quarter of the speed", () => {
        const heli = plane("transport-helicopter", 11, 21, airfield(10, 20, 0));
        step();
        stock().diesel = 0;
        fuelOf(heli).amount = 0.001;
        run(8);
        expect(fuelOf(heli).level()).toBeCloseTo(0.25, 1);
        expect(stock().diesel).toBe(0);
    });

    test("an airfield without power fills it up by hand, at a quarter of the speed", () => {
        const field = airfield(10, 20, 0);
        field.getComponent(BuildingComponent).powered = false;
        const heli = plane("transport-helicopter", 11, 21, field);
        step();
        fuelOf(heli).amount = 0.001;
        run(8);
        expect(fuelOf(heli).level()).toBeCloseTo(0.25, 1);
        expect(stock().diesel).toBeLessThan(50);
    });

    test("a saved match goes on with the same fuel and the same way home", () => {
        const heli = plane("transport-helicopter", 11, 21, airfield(10, 20, 0));
        fly(heli, 60, 21);
        runUntil(() => !heli.getComponent(MovementComponent).isMoving, 60);
        fuelOf(heli).amount = 58;
        runUntil(() => fuelOf(heli).flight.goalId !== null, 20);
        const json = serializeMatch({ world: game.world, match: game.match });
        const flight = JSON.parse(JSON.stringify(fuelOf(heli).flight));
        const hash = hashSimState(game.world);

        game = newGame();
        deserializeMatch(json, { world: game.world, verifyChecksum: false });
        const loaded = game.world.getEntityById(heli.id);
        expect(fuelOf(loaded).flight).toEqual(flight);
        expect(fuelOf(loaded).amount).toBe(fuelOf(heli).amount);
        expect(hashSimState(game.world)).toBe(hash);
        runUntil(() => fuelOf(loaded).flight.isDown, 60);

        fuelOf(loaded).amount -= 1;
        expect(hashSimState(game.world)).not.toBe(hash);
    });
});

describe("aircraft that AirUnitSystem flies", () => {
    function pad(tx, options = {}) {
        const entity = game.world.createEntity();
        entity.addComponent(new TransformComponent(tx * T, 20 * T));
        entity.addComponent(new HelipadComponent({ faction: "factionA", ...options }));
        game.world.refreshEntity(entity);
        return entity;
    }
    function aircraft(id, tx, homePad, range) {
        const defs = Object.fromEntries(gameData.units);
        const entity = game.world.createEntity();
        entity.addComponent(new TransformComponent(tx * T, 20 * T));
        const ac = new AircraftComponent(id, { faction: "factionA", homePadId: homePad?.id ?? null }, defs);
        entity.addComponent(ac);
        entity.addComponent(new FuelComponent({ ...resolveAircraftSpec(id, "factionA", defs).fuel, ...(range && { range }) }));
        game.world.refreshEntity(entity);
        step();
        return [entity, ac];
    }

    test("cruise, orbit and hover each burn in their own way", () => {
        const home = pad(10, { runwayLength: 10 });
        const [spotter, sac] = aircraft("spotter-plane", 10, home);
        expect(game.air.orderLoiter(spotter, 60 * T, 20 * T)).toBe(true);
        runUntil(() => sac.state === AIR_STATES.LOITERING, 60);
        expect(560 - fuelOf(spotter).amount).toBeCloseTo(51.5, 0);
        let before = fuelOf(spotter).amount;
        run(10);
        expect(before - fuelOf(spotter).amount).toBeCloseTo(10, 1);

        const [heli, hac] = aircraft("transport-helicopter", 10, home);
        expect(game.air.orderMove(heli, 40 * T, 20 * T)).toBe(true);
        runUntil(() => hac.state === AIR_STATES.HOVERING, 60);
        before = fuelOf(heli).amount;
        run(10);
        expect(before - fuelOf(heli).amount).toBeCloseTo(16, 1);
    });

    test("orders right at the limit are taken with a warning, beyond it refused, for every kind of order", () => {
        const home = pad(10, { runwayLength: 10 });
        const [jet, ac] = aircraft("jet-fighter", 10, home, 100);
        expect(game.air.orderMove(jet, 55 * T, 20 * T)).toBe(true);
        expect(game.checks).toEqual([]);
        ac.state = AIR_STATES.PARKED;
        expect(game.air.orderMove(jet, 60 * T, 20 * T)).toBe(true);
        expect(game.checks.at(-1)).toMatchObject({ zone: FUEL_ZONES.YELLOW, ok: true, isRisky: true });

        ac.state = AIR_STATES.PARKED;
        const [enemy] = aircraft("transport-helicopter", 75, null);
        enemy.getComponent(AircraftComponent).faction = "factionB";
        const [friend] = aircraft("transport-helicopter", 76, null);
        for (const give of [
            () => game.air.orderMove(jet, 60.1 * T, 20 * T), () => game.air.orderLoiter(jet, 61 * T, 20 * T),
            () => game.air.orderIntercept(jet, enemy), () => game.air.orderEscort(jet, friend)
        ]) {
            expect(give()).toBe(false);
            expect(game.checks.at(-1)).toMatchObject({ zone: FUEL_ZONES.RED, ok: false, reason: OUT_OF_FUEL_RANGE });
            expect(ac.state).toBe(AIR_STATES.PARKED);
        }
    });

    test("turns back at bingo fuel, to another pad when its own is gone, and parks with a full tank", () => {
        const home = pad(10);
        const other = pad(50);
        const [heli, ac] = aircraft("transport-helicopter", 10, home, 100);
        game.air.orderMove(heli, 40 * T, 20 * T);
        runUntil(() => ac.state === AIR_STATES.HOVERING, 60);
        home.active = false;
        runUntil(() => ac.state === AIR_STATES.RETURNING_TO_PAD, 60);
        expect(fuelOf(heli).amount).toBeGreaterThan(10);
        expect(ac.homePadId).toBe(other.id);
        runUntil(() => ac.state === AIR_STATES.REARMING, 20);
        expect(fuelOf(heli).level()).toBeLessThan(0.3);
        runUntil(() => ac.state === AIR_STATES.PARKED, 12);
        expect(fuelOf(heli).level()).toBeGreaterThan(0.99);
    });

    test("planes that only cross the map need no fuel", () => {
        const pass = game.air.launchSupportPass({ targetX: 5000, exitX: 9000 });
        expect(pass.hasComponent(FuelComponent)).toBe(false);
        expect(game.supply.aircraftFuel.check(pass, 1e6, 0)).toBeNull();
        expect(resolveAircraftSpec("c17-cargo", "factionA", Object.fromEntries(gameData.units)).fuel ?? null).toBeNull();
    });
});

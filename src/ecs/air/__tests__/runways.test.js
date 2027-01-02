/**
 * U37: the length of a runway decides which planes can use it, one at a time.
 * Holes, mud, the dark, carriers, towns' airports, emergency landings, saves.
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
import { BuildingProgressSystem } from "../../building/BuildingProgressSystem.js";
import {
    checkAircraftEligibilityAtAirfield, getEffectiveRunwayLength, recomputeBuildingPartGroups, requiredRunwayLengthForUnit
} from "../../building/BuildingParts.js";
import { FuelComponent, REFUEL_COMMAND } from "../../supply/fuel.js";
import { SupplySystem } from "../../supply/SupplySystem.js";
import { getRunwayLength } from "../AirUnits.js";
import { isOnAirfield } from "../flightHeight.js";
import { DARK_LANDING_FACTOR, runwaySecondsFor } from "../runwayTraffic.js";

const readData = async (url) => JSON.parse(await readFile(path.resolve("public", url.replace(/^\//, "")), "utf8"));
const T = 48;
const STEP = 1 / 15;
const LENGTHS = [0, 6, 9, 12, 15, 18, 21, 24];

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
    for (const faction of ["factionA", "factionB", "factionC"]) getFactionResources(match, faction).diesel = 500;
    const pathfinding = new PathfindingSystem(world, tileMap);
    const events = [];
    const supply = new SupplySystem(world, {
        match, rules: gameData.rules.supply, upgrades: gameData.rules.upgrades, tileMap,
        buildingDefs: gameData.buildings, unitDefs: gameData.units, onEvent: (event) => events.push(event)
    });
    for (const system of [new MovementSystem(world), pathfinding, new UnitMovementSystem(world), supply]) world.addSystem(system);
    return { world, tileMap, match, pathfinding, supply, events, commands: new CommandSystem(), factory: new EntityFactory(world, gameData) };
}

beforeEach(() => {
    game = newGame();
});

const at = (entity) => entity.getComponent(TransformComponent);
const fuelOf = (entity) => entity.getComponent(FuelComponent);
const flightOf = (entity) => fuelOf(entity).flight;
const healthOf = (entity) => entity.getComponent(HealthComponent);
const homeOf = (entity) => entity.getComponent(UnitComponent).parkedAirfieldId;
const eventsOf = (type) => game.events.filter((event) => event.type === type);
const lengthOf = (field) => getEffectiveRunwayLength(game.world, field, gameData.buildings, T);

/** An airfield with so many pieces of runway east of it. */
function airfield(tx, ty, pieces = 6, faction = "factionA") {
    const field = game.factory.createBuilding("airfield", (tx + 1.5) * T, (ty + 1) * T, faction);
    field.pieces = [];
    for (let i = 0; i < pieces; i++) field.pieces.push(game.factory.createBuilding("runway-piece", (tx + 4.5 + 3 * i) * T, (ty + 1.5) * T, faction));
    return joined(field);
}
function part(type, tx, ty, faction = "factionA") {
    const entity = game.factory.createBuilding(type, tx * T, ty * T, faction);
    return joined(entity);
}
function joined(entity) {
    recomputeBuildingPartGroups(game.world, gameData.buildings, T); // BaseBuildingSystem does this in a match
    return entity;
}
/** Stands for the airport of a town, which map makers and the mayor place. */
function townAirport(type, tx, ty, townId = null) {
    const airport = game.factory.createBuilding("airfield", tx * T, ty * T, "factionA");
    Object.assign(airport.getComponent(BuildingComponent), { buildingType: type, faction: "neutral", playerId: null, townId });
    return airport;
}
function plane(id, tx, ty, field = null, faction = "factionA") {
    const entity = game.factory.createUnit(id, tx * T, ty * T, faction);
    if (field) entity.getComponent(UnitComponent).parkedAirfieldId = field.id;
    return entity;
}
const hole = (piece, share = 0.2) => {
    healthOf(piece).currentHealth = healthOf(piece).maxHealth * share;
};
const mend = (piece) => hole(piece, 1);

function step() {
    const results = game.commands.processTick(game.world.tick + 1, {
        world: game.world, match: game.match, pathfindingSystem: game.pathfinding, supplySystem: game.supply, unitDefs: gameData.units
    });
    game.world.update(STEP);
    return results;
}
function run(seconds, each = null) {
    for (let i = 0; i < seconds * 15; i++) {
        step();
        each?.();
    }
}
function runUntil(condition, seconds) {
    for (let i = 0; i < seconds * 15 && !condition(); i++) step();
    expect(condition()).toBe(true);
}
function fly(entities, tx, ty, faction = "factionA") {
    game.commands.enqueue(COMMAND_TYPES.MOVE, { entityIds: [entities].flat().map(({ id }) => id), x: tx * T, y: ty * T }, { tick: game.world.tick + 1, playerId: faction });
    return step()[0];
}
const callHome = (entity) => entity.getComponent(CommandComponent).issueCommand(REFUEL_COMMAND);
const isDown = (entity) => flightOf(entity).isDown;

describe("length", () => {
    test("every plane of every side at every length: it can be stationed, and land, exactly where the runway is long enough", () => {
        const fields = LENGTHS.map((tiles, i) => {
            const field = airfield(10, 5 + 5 * i, Math.max(0, (tiles - 6) / 3));
            if (tiles === 0) field.getComponent(BuildingComponent).faction = "factionC"; // the mats of Geneva come piece by piece
            return field;
        });
        expect(fields.map((field) => lengthOf(field).lengthTiles)).toEqual(LENGTHS);
        let checked = 0;
        for (const [id, def] of gameData.units) {
            if (def.class !== "air") continue;
            for (const faction of def.factions ?? ["factionA", "factionB", "factionC"]) {
                const need = requiredRunwayLengthForUnit({ id, ...def }, faction);
                fields.forEach((field, i) => {
                    const { ok, missingRunwayTiles } = checkAircraftEligibilityAtAirfield(game.world, field, { id, ...def }, faction, gameData.buildings, T);
                    expect([id, faction, LENGTHS[i], ok]).toEqual([id, faction, LENGTHS[i], LENGTHS[i] >= need]);
                    expect(missingRunwayTiles).toBe(Math.max(0, need - LENGTHS[i]));
                    checked++;
                });
            }
        }
        expect(checked).toBeGreaterThan(80);
    });

    test("planes that AirUnitSystem flies read the same unbroken runway", () => {
        const field = airfield(10, 20, 4);
        expect(getRunwayLength(field, game.world, gameData.buildings)).toBe(18);
        hole(field.pieces[1]);
        expect(getRunwayLength(field, game.world, gameData.buildings)).toBe(9);
    });

    test("a hole in the middle cuts it in two, one at the end shortens it, and mended it is whole again", () => {
        const field = airfield(10, 20, 6);
        expect(lengthOf(field)).toMatchObject({ lengthTiles: 24, brokenPieces: 0, surface: "concrete" });
        hole(field.pieces[2]);
        expect(lengthOf(field)).toMatchObject({ lengthTiles: 12, brokenPieces: 1 }); // 6 + 2 x 3 on one side, 3 x 3 on the other
        mend(field.pieces[2]);
        hole(field.pieces[5]);
        expect(lengthOf(field).lengthTiles).toBe(21);
        mend(field.pieces[5]);
        expect(lengthOf(field)).toMatchObject({ lengthTiles: 24, brokenPieces: 0 });
    });
});

describe("one at a time", () => {
    test("whoever had to wait at the very end of the runway takes off when it is free", () => {
        const field = airfield(10, 34, 6); // in this row the middle of the runway has no rounding error
        const { westX, centerlineY } = lengthOf(field);
        const waiting = plane("spotter-plane", 11, 35, field);
        run(1);
        for (const place of [at(waiting), flightOf(waiting)]) Object.assign(place, { x: westX, y: centerlineY });
        fly(waiting, 120, 34);
        run(20);
        expect(isDown(waiting)).toBe(false);
        expect(at(waiting).x / T).toBeGreaterThan(30);
    });

    /** Counts the steps with more than `most` planes on the runway, and when each of them left. */
    function startAll(planes, seconds) {
        const left = new Map();
        fly(planes, 120, 20);
        run(seconds, () => planes.forEach((entity) => {
            if (!left.has(entity) && !isDown(entity)) left.set(entity, game.world.simTimeMs / 1000);
        }));
        return [...left.values()].sort((a, b) => a - b);
    }
    const bombers = (field, count) => Array.from({ length: count }, (_, i) => plane("heavy-bomber", 11 + 0.4 * i, 21, field));

    test("bombers get up one after the other, and wait on the ground without using fuel", () => {
        const field = airfield(10, 20, 6);
        const planes = bombers(field, 4);
        run(1);
        expect(planes.every(isDown)).toBe(true);
        const left = startAll(planes, 30);
        expect(left).toHaveLength(4);
        for (let i = 1; i < 4; i++) expect(left[i] - left[i - 1]).toBeGreaterThanOrEqual(runwaySecondsFor(24) - 0.1);
        expect(left[3]).toBeLessThan(4 * runwaySecondsFor(24) + 4);
    });

    test("a second runway with its tower takes two at once", () => {
        const field = airfield(10, 20, 6);
        part("control-tower", 9.5, 20.5);
        expect(lengthOf(field).simultaneousRunways).toBe(2);
        const left = startAll(bombers(field, 4), 30);
        expect(left[1] - left[0]).toBeLessThan(1);
        expect(left[2] - left[1]).toBeGreaterThan(3);
        expect(left[3] - left[2]).toBeLessThan(1);
    });

    test("helicopters need no runway and never wait", () => {
        const field = airfield(10, 20, 6);
        const helis = Array.from({ length: 2 }, (_, i) => plane("transport-helicopter", 11 + i, 21, field));
        const left = startAll(helis, 5);
        expect(left[1]).toBe(left[0]);
    });

    test("landing planes circle until it is their turn, and all get down", () => {
        const field = airfield(10, 20, 6);
        part("airfield-hangar", 12, 18.5);
        part("airfield-hangar", 16, 18.5);
        const planes = Array.from({ length: 4 }, (_, i) => plane("jet-fighter", 50 + i, 21, field));
        planes.forEach(callHome);
        let most = 0;
        const down = new Map();
        const circled = new Set();
        run(60, () => {
            const using = planes.filter((entity) => !isDown(entity) && flightOf(entity).runwayId === field.id && game.world.simTimeMs < flightOf(entity).runwayUntil);
            most = Math.max(most, using.length);
            for (const entity of planes) {
                if (isDown(entity) && !down.has(entity)) down.set(entity, game.world.simTimeMs / 1000);
                if ((flightOf(entity).orbit ?? null) !== null) circled.add(entity);
            }
        });
        expect(down.size).toBe(4);
        expect(most).toBe(1);
        expect(circled.size).toBeGreaterThanOrEqual(2);
        expect(planes.every((entity) => homeOf(entity) === field.id && healthOf(entity).currentHealth === healthOf(entity).maxHealth)).toBe(true);
        const times = [...down.values()].sort((a, b) => a - b);
        for (let i = 1; i < 4; i++) expect(times[i] - times[i - 1]).toBeGreaterThan(runwaySecondsFor(18) - 0.5);
    });

    test("nobody falls because he waited: with its last fuel a plane comes down beside the others", () => {
        const field = airfield(10, 20, 6);
        part("airfield-hangar", 12, 18.5);
        const planes = Array.from({ length: 4 }, (_, i) => plane("jet-fighter", 40 + i, 21, field));
        for (const entity of planes) {
            fuelOf(entity).amount = 36;
            callHome(entity);
        }
        run(40);
        expect(planes.every((entity) => entity.active && !healthOf(entity).isDead && isDown(entity))).toBe(true);
    });

    test("sent to its own airfield, a plane lands there like the others", () => {
        const field = airfield(10, 20, 6);
        const jet = plane("jet-fighter", 60, 21, field);
        fly(jet, 11, 21);
        runUntil(() => isDown(jet), 60);
        expect(flightOf(jet).runwayId).toBe(field.id);
    });
});

describe("a runway that is too short now", () => {
    test("a jet on the ground stays there, its owner is told once, and it goes when the hole is filled", () => {
        const field = airfield(10, 20, 4);
        const jet = plane("jet-fighter", 11, 21, field);
        run(1);
        const placeX = at(jet).x / T;
        hole(field.pieces[1]);
        fly(jet, 60, 21);
        run(10);
        expect(isDown(jet)).toBe(true);
        expect(at(jet).x / T).toBeCloseTo(placeX, 1);
        expect(eventsOf("runway:short")).toHaveLength(1);
        mend(field.pieces[1]);
        runUntil(() => !isDown(jet), 5);
        runUntil(() => Math.abs(at(jet).x / T - 60) < 1, 60);
    });

    test("a jet in the air goes to its other airfield, though a town's airport is nearer", () => {
        const field = airfield(10, 20, 4);
        const other = airfield(100, 40, 4);
        townAirport("n-1950-airport-terminal", 60, 25);
        const jet = plane("jet-fighter", 50, 21, field);
        run(1);
        hole(field.pieces[1]);
        run(1);
        callHome(jet);
        runUntil(() => isDown(jet), 90);
        expect(homeOf(jet)).toBe(other.id);
        expect(healthOf(jet).currentHealth).toBe(healthOf(jet).maxHealth);
    });

    test("hit while it comes in, the runway sends it on", () => {
        const field = airfield(10, 20, 4);
        const other = airfield(60, 20, 4);
        const jet = plane("jet-fighter", 40, 21, field);
        callHome(jet);
        runUntil(() => at(jet).x / T < 21, 30);
        hole(field.pieces[1]);
        runUntil(() => isDown(jet), 60);
        expect(homeOf(jet)).toBe(other.id);
    });

    test("without another airfield it lands on a carrier, rides along with it and starts from it", () => {
        const field = airfield(10, 20, 4);
        const ship = game.factory.createUnit("aircraft-carrier", 90 * T, 30 * T, "factionA");
        townAirport("n-1950-airport-terminal", 60, 25);
        const jet = plane("air", 50, 21, field);
        hole(field.pieces[0]);
        run(1);
        callHome(jet);
        runUntil(() => isDown(jet), 90);
        expect(homeOf(jet)).toBe(ship.id);
        at(ship).x += 5 * T;
        step();
        expect(Math.hypot(at(jet).x - at(ship).x, at(jet).y - at(ship).y)).toBeLessThan(2 * T);
        expect(isDown(jet)).toBe(true);
        runUntil(() => fuelOf(jet).level() > 0.99, 60);
        fly(jet, 130, 30);
        runUntil(() => !isDown(jet), 5);
        runUntil(() => at(jet).x / T > 125, 60);
    });

    test("else it flies to the airport of a town: concrete takes all, gravel light and cargo planes", () => {
        const field = airfield(10, 20, 4);
        const gravel = townAirport("n-1950-civil-airfield", 40, 20);
        const concrete = townAirport("n-1950-airport-terminal", 90, 20);
        expect([gravel, concrete].map((airport) => lengthOf(airport))).toMatchObject([
            { lengthTiles: 16, surface: "gravel" }, { lengthTiles: 24, surface: "concrete" }
        ]);
        const jet = plane("jet-fighter", 50, 21, field);
        const cargo = plane("cargo-plane", 52, 24, field);
        field.pieces.forEach((piece) => hole(piece));
        run(1);
        [jet, cargo].forEach(callHome);
        runUntil(() => isDown(jet) && isDown(cargo), 90);
        expect([homeOf(jet), homeOf(cargo)]).toEqual([concrete.id, gravel.id]);
        runUntil(() => fuelOf(jet).level() > 0.99, 60);
    });

    test("a town that distrusts a side, or is another side's friend, doesn't let it land", () => {
        game.match.neutralTowns = [{ id: "town", trust: { factionA: 5 } }];
        const airport = townAirport("n-1950-airport-terminal", 60, 20, "town");
        const jet = plane("jet-fighter", 50, 21);
        const sites = () => game.supply.aircraftFuel.sitesFor(jet).map(({ id }) => id);
        expect(sites()).toEqual([]);
        game.match.neutralTowns[0].trust = { factionA: 45 };
        expect(sites()).toEqual([airport.id]);
        game.match.neutralTowns[0].trust = { factionA: 45, factionB: 80 };
        expect(sites()).toEqual([]);
    });

    test("with nowhere else it comes down on the short strip, runs off its end damaged, and stays there", () => {
        const field = airfield(10, 20, 4);
        const jet = plane("jet-fighter", 60, 21, field);
        field.pieces.slice(1).forEach((piece) => hole(piece));
        expect(lengthOf(field).lengthTiles).toBe(9);
        fuelOf(jet).amount = 70;
        runUntil(() => isDown(jet), 60);
        expect(eventsOf("runway:overrun")).toHaveLength(1);
        const { currentHealth, maxHealth } = healthOf(jet);
        expect(currentHealth / maxHealth).toBeCloseTo(1 - 0.15 - 0.45 / 2, 2);
        expect(at(jet).x / T).toBeLessThan(10); // it came in from the east and stands behind the other end
        run(20);
        expect(isDown(jet)).toBe(true);
        expect(isOnAirfield(jet, game.world)).toBe(true);
        expect(fuelOf(jet).level()).toBeGreaterThan(0.99);
        fly(jet, 60, 21);
        run(3);
        expect(isDown(jet)).toBe(true);
        field.pieces.forEach(mend);
        runUntil(() => !isDown(jet), 5);
    });
});

describe("what it is made of", () => {
    const rain = () => {
        game.tileMap.wetState = { ambient: 185, frozen: false, mudDryCarry: 0, churnCarry: 0 };
    };
    const dry = () => {
        game.tileMap.wetState = { ambient: 85, frozen: false, mudDryCarry: 0, churnCarry: 0 };
    };

    test("the Front's rolled earth is mud after rain, for light planes only, until it dries", () => {
        const front = airfield(10, 20, 4, "factionB");
        const un = airfield(10, 40, 4, "factionA");
        const geneva = airfield(60, 40, 6, "factionC");
        rain();
        expect(lengthOf(front)).toMatchObject({ lengthTiles: 6, dryLengthTiles: 18, isMud: true, surface: "earth" });
        expect(lengthOf(un)).toMatchObject({ lengthTiles: 18, isMud: false });
        expect(lengthOf(geneva)).toMatchObject({ lengthTiles: 18, isMud: false, surface: "alloy-mat" });
        const check = (id) => checkAircraftEligibilityAtAirfield(game.world, front, { id, ...gameData.units.get(id) }, "factionB", gameData.buildings, T);
        expect(check("spotter-plane").ok).toBe(true);
        expect(check("jet-fighter")).toMatchObject({ ok: false, isMud: true, missingPieces: 0 });

        const jet = plane("jet-fighter", 11, 21, front, "factionB");
        fly(jet, 60, 21, "factionB");
        run(5);
        expect(isDown(jet)).toBe(true);
        dry();
        expect(check("jet-fighter").ok).toBe(true);
        runUntil(() => !isDown(jet), 5);
    });

    test("frozen ground holds", () => {
        const front = airfield(10, 20, 4, "factionB");
        game.tileMap.wetState = { ambient: 85, frozen: true, mudDryCarry: 0, churnCarry: 0 };
        expect(lengthOf(front)).toMatchObject({ lengthTiles: 18, isMud: false });
    });

    test("Geneva's mats tear at half their health, concrete holds to a quarter", () => {
        const geneva = airfield(10, 20, 4, "factionC");
        const un = airfield(10, 40, 4, "factionA");
        hole(geneva.pieces[3], 0.45);
        hole(un.pieces[3], 0.45);
        expect([geneva, un].map((field) => lengthOf(field).brokenPieces)).toEqual([1, 0]);
    });

    test("whole mats are picked up for all that they cost, torn ones and concrete for half", () => {
        const progress = new BuildingProgressSystem(game.world, { match: game.match, tileSize: T, buildingDefs: gameData.buildings });
        game.world.addSystem(progress);
        const gain = (piece, faction) => {
            const building = piece.getComponent(BuildingComponent);
            building.costs = { steel: 10 };
            building.sellable = true;
            const before = getFactionResources(game.match, faction).steel;
            expect(progress.sell(piece)).toBe(true);
            runUntil(() => !piece.active, 30);
            return getFactionResources(game.match, faction).steel - before;
        };
        const geneva = airfield(10, 20, 2, "factionC");
        hole(geneva.pieces[1], 0.4);
        expect(gain(geneva.pieces[0], "factionC")).toBe(10);
        expect(gain(geneva.pieces[1], "factionC")).toBe(5);
        expect(gain(airfield(10, 40, 1).pieces[0], "factionA")).toBe(5);
    });
});

describe("by night", () => {
    test("without lamps a landing keeps the runway longer", () => {
        const field = airfield(10, 20, 4);
        const building = field.getComponent(BuildingComponent);
        const { runways } = game.supply.aircraftFuel;
        const day = runwaySecondsFor(18);
        expect(runways.landingSeconds(field, 18)).toBe(day);
        game.world.dayNight = { rules: {}, getClock: () => ({ sunlight: 0 }), isTileLit: () => false };
        building.lightsOn = true;
        expect(runways.landingSeconds(field, 18)).toBe(day);
        building.lightsOn = false;
        expect(runways.landingSeconds(field, 18)).toBe(day * DARK_LANDING_FACTOR);
    });
});

test("a match saved with planes waiting and landing goes on the same", () => {
    const field = airfield(10, 20, 6);
    part("airfield-hangar", 12, 18.5);
    const planes = Array.from({ length: 4 }, (_, i) => plane(i < 2 ? "jet-fighter" : "heavy-bomber", i < 2 ? 40 + i : 11, 21, field));
    run(1);
    planes.slice(0, 2).forEach(callHome);
    fly(planes.slice(2), 100, 21);
    runUntil(() => planes.some((entity) => (flightOf(entity).orbit ?? null) !== null), 30);
    const json = serializeMatch({ world: game.world, match: game.match });
    const trace = () => {
        const hashes = [];
        for (let i = 0; i < 300; i++) {
            step();
            if (i % 30 === 0) hashes.push(hashSimState(game.world));
        }
        return hashes;
    };
    const original = trace();
    const places = planes.map((entity) => [entity.id, isDown(entity), homeOf(entity)]);

    game = newGame();
    deserializeMatch(json, { world: game.world, match: game.match, verifyChecksum: false });
    recomputeBuildingPartGroups(game.world, gameData.buildings, T);
    const loaded = trace();
    expect(planes.map(({ id }) => game.world.getEntityById(id)).map((entity) => [entity.id, isDown(entity), homeOf(entity)])).toEqual(places);
    expect(loaded).toHaveLength(original.length);
    expect(planes.slice(0, 2).map(({ id }) => isDown(game.world.getEntityById(id)))).toEqual([true, true]);
});

test("the same orders give the same match", () => {
    const play = () => {
        game = newGame();
        const field = airfield(10, 20, 6);
        const planes = Array.from({ length: 5 }, (_, i) => plane("jet-fighter", 30 + 2 * i, 21, field));
        planes.forEach(callHome);
        run(30);
        return planes.map((entity) => [at(entity).fx, at(entity).fy, fuelOf(entity).amount, isDown(entity)]);
    };
    expect(play()).toEqual(play());
});

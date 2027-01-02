/** What each kind of weather does to sight, movement, fuel, aircraft, ground, growth and wind (M15). */

import fs from "fs";
import * as PIXI from "pixi.js";
import { CommandSystem } from "../../core/CommandSystem.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import { createMatchState } from "../../game/matchState.js";
import { TileMap } from "../../map/TileMap.js";
import { spellOfSlot } from "../../map/weather.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { AIR_STATES, AirUnitSystem, AircraftComponent, HelipadComponent } from "../air/AirUnits.js";
import { SuperweaponSystem } from "../combat/SuperweaponSystem.js";
import { DayNightSystem } from "../DayNightSystem.js";
import { GroundSystem } from "../GroundSystem.js";
import { AIR_DROP_REASONS, EntityFactory, FuelComponent, MovementComponent, MovementSystem, SupplySystem, TransformComponent, UnitMovementSystem, World } from "../index.js";
import { PathfindingSystem } from "../PathfindingSystem.js";
import { WeatherSystem } from "../WeatherSystem.js";
import { WindSystem } from "../WindSystem.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const T = 48;
const DT = 1 / 15;
let gameData;

beforeAll(async () => {
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

function attachSystems(world, match, biome, seed) {
    const tileMap = world.tileMapOfTest;
    const { rules } = gameData;
    const dayNight = new DayNightSystem(world, { match, tileMap, rules: rules.dayNight, factions: ["factionA", "factionB"] });
    const wind = new WindSystem(world, { getSeed: () => seed, match });
    const ground = new GroundSystem(world, tileMap.ground, { tileMap, rules: rules.wetGround });
    const weather = new WeatherSystem(world, { match, getSeed: () => seed, biome, rules: rules.weather, groundSystem: ground, dayNight });
    const pathfinding = new PathfindingSystem(world, tileMap);
    const supply = new SupplySystem(world, { match, rules: rules.supply, upgrades: rules.upgrades, tileMap });
    const air = new AirUnitSystem(world, { unitDefs: gameData.units });
    for (const system of [dayNight, wind, ground, weather, new MovementSystem(world), pathfinding, new UnitMovementSystem(world), supply, air]) {
        world.addSystem(system);
    }
    return { dayNight, wind, ground, weather, pathfinding, supply, air };
}

function newGame(kind, { biome = "temperate", timeOfDay = "day", weather = true, seed = 5 } = {}) {
    const world = new World();
    world.tileMapOfTest = new TileMap({ width: 90, height: 40, tileSize: T, biome });
    const match = createMatchState({ startingResources: gameData.rules.startingResources, timeOfDay, weather });
    match.weatherOverride = kind;
    const systems = attachSystems(world, match, biome, seed);
    return { world, match, ...systems, factory: new EntityFactory(world, gameData) };
}

const run = (game, seconds) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) game.world.stepFixedTick(DT);
};

/** Tiles driven in ten seconds, and the fuel it took. */
function drive(unitId, kind, options) {
    const game = newGame(kind, options);
    const truck = game.factory.createPlayerUnit(unitId, 5 * T, 20 * T, "factionA");
    run(game, 1);
    const [from, fuel] = [truck.getComponent(TransformComponent).x, truck.getComponent(FuelComponent).amount];
    truck.getComponent(MovementComponent).setTarget(80 * T, 20 * T);
    run(game, 10);
    return { way: truck.getComponent(TransformComponent).x - from, fuel: fuel - truck.getComponent(FuelComponent).amount };
}

describe("snow", () => {
    test("slows wheels down and makes them burn more, and tracks a little", () => {
        const loss = (id) => {
            const [clear, snow] = [drive(id, "clear", { biome: "winter" }), drive(id, "snow", { biome: "winter" })];
            return { way: snow.way / clear.way, perTile: (snow.fuel / snow.way) / (clear.fuel / clear.way) };
        };
        const wheels = loss("patrol-car");
        const tracks = loss("main-tank");
        expect(wheels.way).toBeCloseTo(0.8, 1);
        expect(wheels.perTile).toBeCloseTo(1.25, 1);
        expect(tracks.way).toBeGreaterThan(0.88);
        expect(tracks.way).toBeLessThan(0.97);
        expect(tracks.perTile).toBeCloseTo(1.1, 1);
    });

    test("covers tracks", () => {
        const game = newGame("snow", { biome: "winter" });
        run(game, 1);
        expect(game.ground.snowAmount).toBe(1);
    });
});

describe("rain", () => {
    test("makes the ground wet within a minute, which then dries to what it was", () => {
        const game = newGame("rain");
        const before = game.world.tileMapOfTest.wetState.ambient;
        run(game, 70);
        expect(game.world.tileMapOfTest.wetState.ambient).toBeGreaterThan(170);
        expect(game.weather.rainIntensity).toBe(1);
        game.match.weatherOverride = "clear";
        run(game, 300);
        expect(game.world.tileMapOfTest.wetState.ambient).toBeCloseTo(before, 0);
        expect(game.weather.rainIntensity).toBe(0);
    });

    test("lets crystal grow faster", () => {
        expect(newGame("rain").world.getWeather().effects.crystalGrowth).toBe(1.5);
        expect(newGame("clear").world.getWeather().effects.crystalGrowth).toBe(1);
    });
});

test("clouds change nothing by day, and take the moon away at night", () => {
    const light = (kind, timeOfDay) => {
        const game = newGame(kind, { timeOfDay });
        game.dayNight.setMoon(1);
        run(game, 1);
        return game.dayNight.getClock().ambientLight;
    };
    expect(light("overcast", "day")).toBe(light("clear", "day"));
    expect(light("overcast", "night")).toBeLessThan(light("clear", "night"));
});

describe("sandstorm", () => {
    test.each(["day", "night"])("halves how far everyone sees by %s, until it is over", (timeOfDay) => {
        const game = newGame("clear", { biome: "desert", timeOfDay });
        game.factory.createPlayerUnit("main-tank", 20.5 * T, 20.5 * T, "factionA");
        const reach = () => {
            let tiles = 0;
            while (game.world.canSeeTile("factionA", 20 + tiles + 1, 20)) tiles++;
            return tiles;
        };
        run(game, 1);
        const clear = reach();
        game.match.weatherOverride = "sandstorm";
        run(game, 1);
        expect(reach()).toBeLessThanOrEqual(Math.ceil(clear / 2));
        expect(reach()).toBeGreaterThan(0);
        game.match.weatherOverride = "clear";
        run(game, 1);
        expect(reach()).toBe(clear);
    });

    test("blows a strong wind", () => {
        for (let seed = 1; seed < 9; seed++) {
            const game = newGame("sandstorm", { biome: "desert", seed });
            run(game, 1);
            expect(game.wind.wind.strength).toBe("strong");
        }
    });

    function addPlane(game) {
        const pad = game.world.createEntity();
        pad.addComponent(new TransformComponent(10 * T, 10 * T));
        pad.addComponent(new HelipadComponent({ faction: "factionA" }));
        const plane = game.world.createEntity();
        plane.addComponent(new TransformComponent(10 * T, 10 * T));
        plane.addComponent(new AircraftComponent("transport-helicopter", { faction: "factionA" }, gameData.units));
        game.world.refreshEntity(pad);
        game.world.refreshEntity(plane);
        return { pad, plane, aircraft: plane.getComponent(AircraftComponent) };
    }

    test("keeps aircraft on the ground and turns back those in the air", () => {
        const game = newGame("clear", { biome: "desert" });
        const { plane, aircraft } = addPlane(game);
        expect(game.air.orderMove(plane, 40 * T, 10 * T)).toBe(true);
        run(game, 2);
        expect(aircraft.state).toBe(AIR_STATES.FLYING);
        game.match.weatherOverride = "sandstorm";
        run(game, 0.2);
        expect(aircraft.state).toBe(AIR_STATES.RETURNING_TO_PAD);
        run(game, 20);
        expect([AIR_STATES.REARMING, AIR_STATES.PARKED]).toContain(aircraft.state);
        expect(game.air.orderMove(plane, 40 * T, 10 * T)).toBe(false);
        expect(game.air.orderLoiter(plane, 40 * T, 10 * T)).toBe(false);
        game.match.weatherOverride = "clear";
        run(game, 0.2);
        expect(game.air.orderMove(plane, 40 * T, 10 * T)).toBe(true);
    });

    test("lets no plane drop fuel, and costs nothing", () => {
        const game = newGame("sandstorm", { biome: "desert" });
        game.factory.createBuilding("hq", 10 * T, 10 * T, "factionA");
        run(game, 0.2);
        const before = JSON.stringify(game.match.resources.factionA);
        expect(game.supply.requestAirDrop("factionA", 20 * T, 20 * T)).toEqual({ ok: false, reason: AIR_DROP_REASONS.SANDSTORM });
        expect(JSON.stringify(game.match.resources.factionA)).toBe(before);
    });

    test("holds the atomic bomber, which stays ready, but not the rocket", () => {
        const game = newGame("sandstorm", { biome: "desert" });
        const refused = [];
        const superweapons = new SuperweaponSystem(game.world, {
            match: game.match, tileMap: game.world.tileMapOfTest, buildingDefs: gameData.buildings, unitDefs: gameData.units,
            rules: gameData.rules.superweapons, onRefused: (event) => refused.push(event)
        });
        game.world.addSystem(superweapons);
        game.factory.createBuilding("atomic-bomber-field", 20 * T, 20 * T, "factionA");
        run(game, 1);
        const slot = superweapons.slots.get("factionA");
        slot.ready = true;
        expect(superweapons.fire("factionA", { x: 60 * T, y: 20 * T })).toEqual({ ok: false, reason: "sandstorm" });
        expect(refused).toEqual([{ sideId: "factionA", reason: "sandstorm" }]);
        expect(slot.ready).toBe(true);
        game.match.weatherOverride = "clear";
        run(game, 0.2);
        expect(superweapons.fire("factionA", { x: 60 * T, y: 20 * T }).ok).toBe(true);
    });
});

test("a match without weather leaves everything alone", () => {
    const game = newGame("sandstorm", { weather: false });
    run(game, 1);
    expect(game.world.getWeather()).toMatchObject({ kind: "clear", next: null });
    expect(game.ground.rainAmount).toBeNull();
    expect(createMatchState().weatherOn).toBe(false);
});

test("a saved match goes on with the same weather", () => {
    const seed = [...Array(200).keys()].find((n) => spellOfSlot(n, 0, "winter", gameData.rules.weather)?.kind === "snow");
    const { from } = spellOfSlot(seed, 0, "winter", gameData.rules.weather);
    const game = newGame(null, { biome: "winter", seed, timeOfDay: "cycle" });
    const tank = game.factory.createPlayerUnit("main-tank", 5 * T, 20 * T, "factionA");
    game.world.tick = from - 30;
    run(game, 5);
    expect(game.world.getWeather().kind).toBe("snow");
    const saved = serializeMatch({ world: game.world, match: game.match, seed });

    const world = new World();
    world.tileMapOfTest = new TileMap({ width: 90, height: 40, tileSize: T, biome: "winter" });
    const restored = deserializeMatch(saved, { world, commandSystem: new CommandSystem({ defaultPlayerId: "factionA" }) });
    attachSystems(world, restored.match, "winter", seed);
    expect(world.getWeather().kind).toBe("snow");
    world.stepFixedTick(DT);
    game.world.stepFixedTick(DT);
    expect(world.getWeather()).toEqual(game.world.getWeather());
    expect(hashSimState(world)).toBe(hashSimState(game.world));
    const speedOf = (inWorld) => {
        const entity = inWorld.getEntityById(tank.id);
        return inWorld.getSpeedMultiplier(entity, entity.getComponent(MovementComponent), entity.getComponent(TransformComponent));
    };
    expect(speedOf(world)).toBeCloseTo(0.92);
    expect(speedOf(world)).toBe(speedOf(game.world));
});

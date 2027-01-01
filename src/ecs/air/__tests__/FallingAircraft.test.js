/**
 * C27 and FU03: aircraft that die in the air fall, hurt what they land on and
 * leave their wreck there, whether they were shot down or ran out of fuel.
 */

import { beforeAll, beforeEach, describe, expect, test } from "@jest/globals";
import { readFile } from "node:fs/promises";
import path from "node:path";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { createMatchState } from "../../../game/matchState.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { BuildingComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { MovementSystem, UnitMovementSystem } from "../../System.js";
import { Entity } from "../../Entity.js";
import { World } from "../../World.js";
import { getEffectiveRunwayLength, recomputeBuildingPartGroups } from "../../building/BuildingParts.js";
import { OilFireComponent } from "../../combat/OilFireSystem.js";
import { TargetGrid } from "../../combat/TargetGrid.js";
import { UnitDeathSystem, WreckComponent, spawnWreck } from "../../combat/UnitDeathSystem.js";
import { FuelComponent } from "../../supply/fuel.js";
import { SupplySystem } from "../../supply/SupplySystem.js";
import { AIR_STATES, AirUnitSystem, AircraftComponent } from "../AirUnits.js";
import { DEFAULT_CRASH_RULES, FALL_CAUSES, FallingAircraftComponent, FallingAircraftSystem, isAirborne } from "../FallingAircraft.js";

const readData = async (url) => JSON.parse(await readFile(path.resolve("public", url.replace(/^\//, "")), "utf8"));
const T = 48;
const STEP = 1 / 15;
const ALL = ["spotter-plane", "armed-trainer", "jet-fighter", "swept-wing-jet", "ground-attack-plane", "transport-helicopter", "cargo-plane", "heavy-bomber"];

let gameData;
let game;

beforeAll(async () => {
    gameData = await new GameDataLoader({ fetchFn: async (url) => ({ ok: true, json: () => readData(url) }) }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

function newGame({ seed = 7 } = {}) {
    Entity.nextId = 1;
    const world = new World({ seed });
    const tileMap = new TileMap({ width: 120, height: 60, tileSize: T });
    world.tileMap = tileMap;
    const match = createMatchState({ startingCredits: 0, startingResources: gameData.rules.startingResources });
    world.match = match;
    const events = [];
    const crashes = [];
    const deaths = [];
    const falling = new FallingAircraftSystem(world, {
        rules: gameData.rules.aircraftCrashes, unitDefs: gameData.units, buildingDefs: gameData.buildings, tileMap,
        versus: gameData.warheads.get("high-explosive").versus, onCrash: (crash) => crashes.push(crash)
    });
    const supply = new SupplySystem(world, {
        match, rules: gameData.rules.supply, upgrades: gameData.rules.upgrades, tileMap,
        buildingDefs: gameData.buildings, unitDefs: gameData.units, onEvent: (event) => events.push(event)
    });
    const air = new AirUnitSystem(world, { unitDefs: Object.fromEntries(gameData.units) });
    const death = new UnitDeathSystem(world, { unitDefs: gameData.units, onUnitDeath: (each) => deaths.push({ ...each, wreckEntity: each.wreckEntity }) });
    for (const system of [new MovementSystem(world), new PathfindingSystem(world, tileMap), new UnitMovementSystem(world), air, supply, falling, death]) world.addSystem(system);
    return { world, match, tileMap, events, crashes, deaths, falling, air, factory: new EntityFactory(world, gameData) };
}

beforeEach(() => {
    game = newGame();
});

const run = (seconds, until = () => false) => {
    for (let i = 0; i < Math.round(seconds / STEP) && !until(); i++) {
        game.world.update(STEP);
        game.world.cleanupEntities();
    }
};
const unit = (type, tx, ty, side = "factionA") => game.factory.createUnit(type, tx * T, ty * T, side);
const building = (type, tx, ty, side = "factionA") => {
    const entity = game.factory.createBuilding(type, tx * T, ty * T, side);
    entity.getComponent(BuildingComponent).constructing = false;
    return entity;
};
const health = (entity) => entity.getComponent(HealthComponent);
const falls = () => [...game.world.entities].filter((e) => e.active && e.hasComponent(FallingAircraftComponent));
const wrecks = () => [...game.world.entities].filter((e) => e.active && e.hasComponent(WreckComponent));
const fallOf = (entity) => entity.getComponent(FallingAircraftComponent);
/** Shoot it down in full flight to the east; gives back what falls. */
function shootDown(type, tx = 20, ty = 20, side = "factionA") {
    const plane = unit(type, tx, ty, side);
    plane.getComponent(MovementComponent).setTarget((tx + 60) * T, ty * T);
    run(1);
    health(plane).killedBy = "factionB";
    health(plane).takeDamage(9999);
    plane.active = false; // as ProjectileSystem does
    run(STEP);
    return falls().at(-1);
}
/** Let the next crash come down on a tile, with all of its damage there. */
function dropOn(falling, tx, ty) {
    Object.assign(fallOf(falling), { x1: (tx + 0.5) * T, y1: (ty + 0.5) * T, heading: 0 });
    run(7, () => game.crashes.length > 0);
    return game.crashes[0];
}

describe("the fall", () => {
    test.each(ALL)("%s: gone as a unit at once, flies on and lands elsewhere with its wreck", (type) => {
        const falling = shootDown(type);
        expect(falling).toBeDefined();
        const fall = fallOf(falling);
        const from = { x: fall.x0, y: fall.y0 };
        expect([...game.world.entities].filter((e) => e.active && e.hasComponent(UnitComponent))).toHaveLength(0);
        expect([...new TargetGrid(game.world.entities).within(from.x, from.y, 500)]).toHaveLength(0);
        expect(wrecks()).toHaveLength(0);
        expect(fall.fallMs).toBeGreaterThanOrEqual(1000);
        expect(fall.fallMs).toBeLessThanOrEqual(6000);
        expect(fall.cause).toBe(FALL_CAUSES.SHOT);
        expect(game.deaths).toHaveLength(1);
        expect(game.deaths[0].isFalling).toBe(true);

        run(7, () => game.crashes.length > 0);
        expect(game.crashes).toHaveLength(1);
        expect(game.crashes[0].x - from.x).toBeGreaterThan(T);
        expect(Math.abs(game.crashes[0].y - from.y)).toBeLessThan((game.crashes[0].x - from.x) * 0.25);
        expect(falls()).toHaveLength(0);
        const [wreck] = wrecks();
        expect(wreck.getComponent(WreckComponent).unitType).toBe(type);
        expect(wreck.getComponent(WreckComponent).salvageValue).toBeGreaterThan(1);
        expect(wreck.getComponent(TransformComponent).x).toBeCloseTo(game.crashes[0].endX, 3);
    });

    test("one on its airfield burns where it stands", () => {
        const field = building("airfield", 20, 20);
        const plane = unit("jet-fighter", 20, 20);
        plane.getComponent(UnitComponent).parkedAirfieldId = field.id;
        run(2);
        expect(isAirborne(plane, game.world)).toBe(false);
        health(plane).takeDamage(9999);
        run(STEP);
        expect(falls()).toHaveLength(0);
        expect(wrecks()).toHaveLength(1);
    });

    test("it stays on the map", () => {
        const plane = unit("jet-fighter", 118.5, 20);
        plane.getComponent(TransformComponent).rotation = 0;
        health(plane).takeDamage(9999);
        run(STEP);
        const fall = fallOf(falls()[0]);
        expect(fall.x1).toBeLessThanOrEqual(119.5 * T);
        run(7);
        expect(game.crashes).toHaveLength(1);
    });

    test("it hits a cliff on its way instead of flying through", () => {
        for (let y = 15; y < 26; y++) for (let x = 24; x < 120; x++) game.tileMap.setHeight(x, y, 6);
        const falling = shootDown("heavy-bomber", 20, 20);
        const { x1 } = fallOf(falling);
        Object.assign(fallOf(falling), { x0: 20 * T, x1: 34 * T, groundLevel: 0 });
        expect(x1).toBeGreaterThan(24 * T);
        run(7, () => game.crashes.length > 0);
        expect(game.crashes[0].x).toBeGreaterThan(24 * T);
        expect(game.crashes[0].x).toBeLessThan(33 * T);
    });

    test("a fighter of the air layer and a support plane fall too", () => {
        const pass = game.air.launchSupportPass({ entryX: 20 * T, entryY: 20 * T, targetX: 60 * T, targetY: 20 * T, faction: "factionB", passHealth: 10 });
        pass.getComponent(AircraftComponent).managedBySuperweapon = true; // it only stands there
        const fighter = game.world.createEntity();
        fighter.addComponent(new TransformComponent(21 * T, 20 * T));
        fighter.addComponent(new HealthComponent(100));
        fighter.addComponent(new AircraftComponent("jet-fighter", { faction: "factionA", state: AIR_STATES.FLYING }));
        game.world.refreshEntity(fighter);
        run(1, () => falls().length > 0);
        expect(fallOf(falls()[0])).toMatchObject({ unitType: "a10-napalm", shotBy: "factionA" });
    });
});

describe("the landing", () => {
    test("it hurts friend, enemy and town, most in the middle", () => {
        const falling = shootDown("heavy-bomber");
        const here = unit("main-tank", 40, 30);
        const beside = unit("main-tank", 41.5, 31.2, "factionB");
        const far = unit("main-tank", 40, 36, "factionB");
        const before = [here, beside, far].map((e) => health(e).currentHealth);
        dropOn(falling, 40, 30);
        const lost = [here, beside, far].map((e, i) => before[i] - health(e).currentHealth);
        expect(lost[0]).toBeGreaterThan(lost[1]);
        expect(lost[1]).toBeGreaterThan(0);
        expect(lost[2]).toBe(0);
    });

    test("the larger the aircraft, the worse; less without fuel or bombs", () => {
        const damageOf = (type, change = () => {}) => {
            game = newGame();
            const plane = unit(type, 20, 20);
            change(plane);
            health(plane).takeDamage(9999);
            run(STEP);
            return fallOf(falls()[0]).damage;
        };
        const noFuel = (plane) => { plane.getComponent(FuelComponent).amount = 0.01; };
        expect(damageOf("spotter-plane")).toBeLessThan(damageOf("jet-fighter"));
        expect(damageOf("jet-fighter")).toBeLessThan(damageOf("cargo-plane"));
        expect(damageOf("cargo-plane")).toBeLessThan(damageOf("heavy-bomber"));
        expect(damageOf("heavy-bomber", noFuel)).toBeLessThan(damageOf("heavy-bomber"));
        const withBombs = (ammo) => (plane) => plane.addComponent(new AircraftComponent("heavy-bomber", { faction: "factionA", state: AIR_STATES.FLYING, ammo }, Object.fromEntries(gameData.units)));
        expect(damageOf("heavy-bomber", withBombs(0))).toBeLessThan(damageOf("heavy-bomber", withBombs(4)));
    });

    test("always less than its own bombs would do, with the fire after it", () => {
        for (const [type, def] of gameData.units) {
            const weapon = gameData.weapons.get(def.weapon);
            if (def.movementClass !== "air" || !weapon?.splash) continue;
            game = newGame();
            health(unit(type, 20, 20)).takeDamage(9999);
            run(STEP);
            const { fire } = gameData.rules.aircraftCrashes;
            expect(fallOf(falls()[0]).damage + fire.seconds * fire.damagePerSecond).toBeLessThan(weapon.damage * def.aircraft.maxAmmo);
        }
    });

    test("a house takes it on the roof, and the wreck lies beside it", () => {
        const house = building("power", 40, 30);
        const before = health(house).currentHealth;
        const crash = dropOn(shootDown("cargo-plane"), 40, 30);
        expect(crash.isOnRoof).toBe(true);
        expect(health(house).currentHealth).toBeLessThan(before);
        const at = wrecks()[0].getComponent(TransformComponent);
        expect(game.falling.covers(house, at.x, at.y)).toBe(false);
        expect(Math.hypot(at.x - 40 * T, at.y - 30 * T)).toBeLessThan(5 * T);
    });

    test("in open ground it leaves a crater, a furrow and a fire", () => {
        const crash = dropOn(shootDown("heavy-bomber"), 40, 30);
        expect(crash.endX - crash.x).toBeGreaterThan(3 * T);
        expect(game.tileMap.ground.getShelled(40, 30)).toBeGreaterThan(0);
        expect(game.tileMap.ground.getShelled(43, 30)).toBeGreaterThan(0);
        expect([...game.world.entities].some((e) => e.hasComponent(OilFireComponent))).toBe(true);
    });

    test("water swallows it: no wreck, no fire, no slide", () => {
        for (let y = 25; y < 36; y++) for (let x = 35; x < 50; x++) game.tileMap.setTerrain(x, y, TERRAIN.WATER);
        const crash = dropOn(shootDown("heavy-bomber"), 40, 30);
        expect(crash).toMatchObject({ isOnWater: true, wreckEntity: null, endX: crash.x });
        expect([...game.world.entities].some((e) => e.hasComponent(OilFireComponent))).toBe(false);
    });

    test("aircraft in the air are not hurt by it", () => {
        const falling = shootDown("heavy-bomber");
        const other = unit("transport-helicopter", 40, 30);
        dropOn(falling, 40, 30);
        expect(health(other).currentHealth).toBe(health(other).maxHealth);
    });

    test("idle soldiers below run aside, those with orders carry on", () => {
        const idle = unit("rifle", 24, 20, "factionB");
        const busy = unit("rifle", 24, 21, "factionB");
        busy.getComponent(MovementComponent).setTarget(25 * T, 21 * T);
        game.falling.warnSoldiers(new FallingAircraftComponent({ x1: 24.3 * T, y1: 20 * T, heading: 0, radius: 2 * T, slide: 3 * T }));
        expect(idle.getComponent(MovementComponent).isMoving).toBe(true);
        expect(Math.abs(idle.getComponent(MovementComponent).targetY - 20 * T)).toBeGreaterThan(2 * T);
        expect(busy.getComponent(MovementComponent).targetX).toBe(25 * T);
    });

    test("a runway with an aircraft's wreck on it is shut until the wreck is gone", () => {
        const field = building("airfield", 31.5, 31);
        const runway = building("runway-piece", 34.5, 31.5);
        recomputeBuildingPartGroups(game.world, gameData.buildings, T);
        const length = () => getEffectiveRunwayLength(game.world, field, gameData.buildings, T).lengthTiles;
        const whole = length();
        expect(runway.getComponent(BuildingComponent).attachedToId).toBe(field.id);
        const { x, y } = runway.getComponent(TransformComponent);
        const wreck = spawnWreck(game.world, { x, y, unitType: "jet-fighter", isAir: true });
        expect(length()).toBeLessThan(whole);
        wreck.active = false;
        expect(length()).toBe(whole);
    });

    test("a warplane on a town costs the one who shot it down a little trust, a civil one much", () => {
        const town = () => ({ id: "t1", trust: { factionB: 50 } });
        const house = building("power", 40, 30);
        house.getComponent(BuildingComponent).townId = "t1";
        game.match.neutralTowns = [town()];
        const falling = shootDown("jet-fighter");
        dropOn(falling, 40, 30);
        const little = 50 - game.match.neutralTowns[0].trust.factionB;
        expect(little).toBeGreaterThan(0);
        game.match.neutralTowns = [town()];
        game.falling.blameForTown([], fallOf({ getComponent: () => new FallingAircraftComponent({ shotBy: "factionB", isCivil: true }) }));
        expect(50 - game.match.neutralTowns[0].trust.factionB).toBeGreaterThan(little * 2);
    });
});

describe("out of fuel (FU03)", () => {
    test.each([["runway", "jet-fighter"], ["loiter", "spotter-plane"], ["hover", "transport-helicopter"]])("%s: %s falls, does not hover, and the owner hears of it once", (mode, type) => {
        const plane = unit(type, 20, 20);
        if (mode !== "hover") plane.getComponent(MovementComponent).setTarget(80 * T, 20 * T);
        run(1);
        plane.getComponent(FuelComponent).amount = 0.001;
        run(2, () => falls().length > 0);
        const fall = fallOf(falls()[0]);
        expect(fall).toMatchObject({ cause: FALL_CAUSES.NO_FUEL, fuelShare: 0, shotBy: null });
        run(7);
        expect(game.events.filter(({ type: event }) => event === "fuel:flameout")).toHaveLength(1);
        expect(game.crashes).toHaveLength(1);
        expect(Math.hypot(game.crashes[0].x - fall.x0, game.crashes[0].y - fall.y0)).toBeGreaterThan(T);
        expect([...game.world.entities].some((e) => e.hasComponent(OilFireComponent))).toBe(false);
        expect(wrecks()[0].getComponent(WreckComponent).isCold).toBe(true);
    });

    test("planes of the air layer too", () => {
        const entity = game.world.createEntity();
        entity.addComponent(new TransformComponent(20 * T, 20 * T));
        entity.addComponent(new AircraftComponent("jet-fighter", { faction: "factionA", state: AIR_STATES.FLYING }, Object.fromEntries(gameData.units)));
        entity.addComponent(new FuelComponent({ ...gameData.units.get("jet-fighter").fuel, flightMode: "runway" }));
        entity.getComponent(FuelComponent).amount = 0.001;
        game.world.refreshEntity(entity);
        run(2, () => falls().length > 0);
        expect(fallOf(falls()[0]).cause).toBe(FALL_CAUSES.NO_FUEL);
    });
});

describe("the same for everybody", () => {
    test("same seed, same crash; another seed, another place", () => {
        const crashOf = (seed) => {
            game = newGame({ seed });
            shootDown("heavy-bomber");
            run(7);
            const { x, y } = game.crashes[0];
            return [x, y, hashSimState(game.world)];
        };
        expect(crashOf(3)).toEqual(crashOf(3));
        expect(crashOf(3).slice(0, 2)).not.toEqual(crashOf(4).slice(0, 2));
    });

    test("a save in the middle of a fall goes on the same way", () => {
        shootDown("heavy-bomber");
        run(0.6);
        const saved = JSON.parse(JSON.stringify(serializeMatch({ world: game.world, match: game.match, tileMap: game.tileMap })));
        run(7);
        const [crash] = game.crashes;
        game = newGame({ seed: 99 });
        deserializeMatch(saved, { world: game.world, match: game.match, tileMap: game.tileMap });
        expect(falls()).toHaveLength(1);
        run(7);
        expect(game.crashes[0].x).toBeCloseTo(crash.x, 2);
        expect(game.crashes[0].y).toBeCloseTo(crash.y, 2);
        expect(game.crashes[0].fall.damage).toBe(crash.fall.damage);
    });

    test("the rules in the code are those of rules.json", () => {
        const { _note, ...rules } = gameData.rules.aircraftCrashes;
        expect(JSON.parse(JSON.stringify(DEFAULT_CRASH_RULES))).toEqual(rules);
    });
});

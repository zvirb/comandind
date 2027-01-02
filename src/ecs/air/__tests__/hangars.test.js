/**
 * Places for aircraft (B21, docs/gameplay/runways.md): who stands where, what hides and mends them, and what burns.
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
import { BuildingComponent, CombatComponent, HealthComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { Entity } from "../../Entity.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { StealthSystem } from "../../StealthSystem.js";
import { World } from "../../World.js";
import { checkAircraftEligibilityAtAirfield, recomputeBuildingPartGroups } from "../../building/BuildingParts.js";
import { BuildingDamageSystem, RubbleComponent } from "../../combat/BuildingDamageSystem.js";
import { BuildingFireComponent, BuildingFireSystem, igniteEntity } from "../../combat/BuildingFireSystem.js";
import { ProjectileSystem } from "../../combat/ProjectileSystem.js";
import { REPAIR_STATES, RepairSystem } from "../../combat/RepairSystem.js";
import { UnitDeathSystem } from "../../combat/UnitDeathSystem.js";
import { canAffect, isAirTarget, isInHangar } from "../../combat/targeting.js";
import { FuelComponent } from "../../supply/fuel.js";
import { SupplySystem } from "../../supply/SupplySystem.js";
import { PLACE_KINDS, aircraftAt, airfieldPlaces, freePlaceFor } from "../airfieldPlaces.js";

const readData = async (url) => JSON.parse(await readFile(path.resolve("public", url.replace(/^\//, "")), "utf8"));
const T = 48;
const STEP = 1 / 15;
const METALS = { concrete: 500, steel: 500, copper: 500, diesel: 500, plastics: 500 };

let gameData;
let game;

beforeAll(async () => {
    gameData = await new GameDataLoader({ fetchFn: async (url) => ({ ok: true, json: () => readData(url) }) }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

function newGame() {
    const world = new World();
    const tileMap = new TileMap({ width: 160, height: 60, tileSize: T });
    world.tileMap = tileMap;
    const match = createMatchState({ startingCredits: 0, startingResources: gameData.rules.startingResources });
    for (const faction of ["factionA", "factionB"]) Object.assign(getFactionResources(match, faction), METALS);
    const pathfinding = new PathfindingSystem(world, tileMap);
    const options = { buildingDefs: gameData.buildings, unitDefs: gameData.units, tileMap, tileSize: T };
    const supply = new SupplySystem(world, { ...options, match, rules: gameData.rules.supply, upgrades: gameData.rules.upgrades });
    const repairs = new RepairSystem(world, { match, rules: gameData.rules.repair, tileSize: T });
    const shots = new ProjectileSystem(world, { ...options, rules: gameData.rules });
    for (const system of [
        new MovementSystem(world), pathfinding, new UnitMovementSystem(world), supply, new CombatSystem(world, shots), shots, repairs,
        new UnitDeathSystem(world, options), new BuildingFireSystem(world, { ...options, rules: gameData.rules.fire }), new BuildingDamageSystem(world)
    ]) world.addSystem(system);
    return { world, tileMap, match, pathfinding, supply, repairs, commands: new CommandSystem(), factory: new EntityFactory(world, gameData) };
}

beforeEach(() => {
    game = newGame();
});

const at = (entity) => entity.getComponent(TransformComponent);
const unitOf = (entity) => entity.getComponent(UnitComponent);
const healthOf = (entity) => entity.getComponent(HealthComponent);
const flightOf = (entity) => entity.getComponent(FuelComponent).flight;
const isBurning = (entity) => entity.getComponent(BuildingFireComponent)?.onFire === true;
/** A lost aircraft's object may stand for something else by now: what tells is the id. */
const ids = new WeakMap();
const isLost = (entity) => !game.world.getEntityById(ids.get(entity))?.active;
const stockOf = (faction) => getFactionResources(game.match, faction);

function part(type, tx, ty, faction = "factionA") {
    const { width, height } = gameData.buildings.get(type);
    const entity = game.factory.createBuilding(type, (tx + width / 2) * T, (ty + height / 2) * T, faction);
    recomputeBuildingPartGroups(game.world, gameData.buildings, T);
    return entity;
}
/** An airfield at (10, 20) with a runway of 24 tiles to the east. */
function airfield(faction = "factionA") {
    const field = part("airfield", 10, 20, faction);
    for (let i = 0; i < 6; i++) part("runway-piece", 13 + 3 * i, 20, faction);
    return field;
}
function plane(field, x = 11, y = 21, id = "jet-fighter") {
    const entity = game.factory.createUnit(id, x * T, y * T, unitOf({ getComponent: () => field.getComponent(BuildingComponent) }).faction);
    unitOf(entity).parkedAirfieldId = field.id;
    ids.set(entity, entity.id);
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
const kindAt = (field, entity) => {
    const claim = unitOf(entity).airPlace;
    return airfieldPlaces(game.world, field, gameData.buildings, T).find(({ partId, index }) => partId === claim?.partId && index === claim?.index)?.kind ?? null;
};

describe("places", () => {
    test("the hangar fills first, then the apron, then the stand, and then there is no place for another plane", () => {
        const field = airfield();
        const stand = part("open-stand", 8, 20);
        const hangar = part("airfield-hangar", 10, 17);
        const kinds = [];
        const check = () => checkAircraftEligibilityAtAirfield(game.world, field, { id: "jet-fighter", ...gameData.units.get("jet-fighter") }, "factionA", gameData.buildings, T);
        for (let i = 0; i < 5; i++) {
            expect(check()).toMatchObject({ ok: true });
            kinds.push(freePlaceFor(game.world, field, "jet-fighter", { buildingDefs: gameData.buildings, tileSize: T }).kind);
            plane(field);
            run(0.1);
        }
        expect(kinds).toEqual([PLACE_KINDS.HANGAR, PLACE_KINDS.HANGAR, PLACE_KINDS.APRON, PLACE_KINDS.APRON, PLACE_KINDS.STAND]);
        expect(freePlaceFor(game.world, field, "jet-fighter", { buildingDefs: gameData.buildings, tileSize: T })).toBeNull();
        expect(check()).toMatchObject({ ok: false, noFreePad: true });
        run(5);
        expect(aircraftAt(game.world, hangar)).toHaveLength(2);
        expect(aircraftAt(game.world, stand)).toHaveLength(1);
        expect(aircraftAt(game.world, field, { isField: true })).toHaveLength(5);
    });

    test("it rolls into its hangar over the ground, and out again for an order", () => {
        const field = airfield();
        const hangar = part("airfield-hangar", 10, 17);
        const jet = plane(field);
        let last = { x: at(jet).x, y: at(jet).y };
        let farthest = 0;
        run(4, () => {
            farthest = Math.max(farthest, Math.hypot(at(jet).x - last.x, at(jet).y - last.y));
            last = { x: at(jet).x, y: at(jet).y };
        });
        expect(unitOf(jet).shelteredInId).toBe(hangar.id);
        expect(farthest).toBeLessThan(0.5 * T); // no jump
        order(jet, 80, 30);
        run(0.3);
        expect(isInHangar(jet)).toBe(false);
        expect(flightOf(jet).isDown).toBe(true);
        run(12);
        expect(flightOf(jet).isDown).toBe(false);
        expect(unitOf(jet).airPlace).toEqual({ partId: hangar.id, index: 0 }); // kept for it
    });
});

describe("under the roof", () => {
    test("nobody can aim at a plane in a hangar, but on the apron it is a target on the ground", () => {
        const field = airfield();
        part("airfield-hangar", 10, 17);
        const [inside, second, outside] = [plane(field), plane(field), plane(field)];
        run(5);
        expect([inside, second, outside].map(isInHangar)).toEqual([true, true, false]);
        const tank = game.factory.createUnit("light-tank", 30 * T, 40 * T, "factionB").getComponent(CombatComponent);
        expect(isAirTarget(outside)).toBe(false);
        expect(canAffect(tank, outside)).toBe(true);
        expect(canAffect(tank, inside)).toBe(false);
    });

    test("when the hangar falls, the planes in it are lost, and a sold one lets them out", () => {
        const field = airfield();
        const hangar = part("airfield-hangar", 10, 17);
        const other = part("airfield-hangar", 14, 17);
        const jets = Array.from({ length: 4 }, () => plane(field));
        run(6);
        expect(jets.every(isInHangar)).toBe(true);
        const inside = aircraftAt(game.world, hangar);
        const others = jets.filter((jet) => !inside.includes(jet));
        healthOf(hangar).takeDamage(99999);
        run(0.2);
        expect(inside.map(isLost)).toEqual([true, true]);
        other.active = false; // gone in one piece, as a sold building
        game.world.removeEntity(other);
        recomputeBuildingPartGroups(game.world, gameData.buildings, T);
        run(5);
        for (const jet of others) {
            expect(healthOf(jet).isDead).toBe(false);
            expect(isInHangar(jet)).toBe(false);
            expect(kindAt(field, jet)).toBe(PLACE_KINDS.APRON);
        }
    });

    test("a hangar that the blast of a burning plane brings down takes its planes with it and leaves rubble", () => {
        const field = airfield();
        const hangar = part("airfield-hangar", 10, 17);
        const jets = Array.from({ length: 3 }, () => plane(field));
        run(5);
        expect(jets.map(isInHangar)).toEqual([true, true, false]);
        healthOf(hangar).currentHealth = 5;
        igniteEntity(jets[2], { world: game.world, nowMs: game.world.simTimeMs, rules: game.world.buildingFireSystem.rules });
        run(14);
        expect(jets.map(isLost)).toEqual([true, true, true]);
        expect([...game.world.entities].some((entity) => entity.getComponent(RubbleComponent))).toBe(true);
    });

    test("when only the airfield falls, the hangar still hides its planes and takes them with it", () => {
        const field = airfield();
        const hangar = part("airfield-hangar", 10, 17);
        const jets = [plane(field), plane(field)];
        run(5);
        healthOf(field).takeDamage(99999);
        run(3);
        expect(jets.map(isInHangar)).toEqual([true, true]);
        order(jets[0], 20, 30);
        run(0.5);
        expect(jets.map(isInHangar)).toEqual([false, true]);
        healthOf(hangar).takeDamage(99999);
        run(0.2);
        expect(jets.map(isLost)).toEqual([false, true]);
    });

    test("one plane at a time is mended, for materials, and a damaged one gets the place of a sound one", () => {
        const field = airfield();
        part("airfield-hangar", 10, 17);
        const sound = [plane(field), plane(field)];
        const hurt = [plane(field), plane(field)];
        for (const jet of hurt) healthOf(jet).currentHealth = healthOf(jet).maxHealth * 0.6;
        const before = { ...stockOf("factionA") };
        let most = 0;
        run(6, () => {
            most = Math.max(most, [...game.repairs.states.keys()].length);
        });
        expect(hurt.every(isInHangar)).toBe(true);
        expect(sound.some(isInHangar)).toBe(false);
        run(20, () => {
            most = Math.max(most, [...game.repairs.states.keys()].length);
        });
        expect(hurt.map((jet) => healthOf(jet).getHealthPercentage())).toEqual([1, 1]);
        expect(most).toBe(1);
        expect(stockOf("factionA").steel).toBeLessThan(before.steel);
    });

    test("without materials the repair waits, and in the open nobody mends it", () => {
        const field = airfield();
        const jet = plane(field);
        healthOf(jet).currentHealth = healthOf(jet).maxHealth * 0.6;
        run(10);
        expect(healthOf(jet).getHealthPercentage()).toBeCloseTo(0.6);
        for (const metal of ["concrete", "steel", "copper", "plastics"]) stockOf("factionA")[metal] = 0;
        part("airfield-hangar", 10, 17);
        run(10);
        expect(isInHangar(jet)).toBe(true);
        expect(healthOf(jet).getHealthPercentage()).toBeLessThan(0.75);
        expect(game.repairs.states.get(jet)).toBe(REPAIR_STATES.WAITING);
        Object.assign(stockOf("factionA"), METALS);
        run(20);
        expect(healthOf(jet).getHealthPercentage()).toBe(1);
    });
});

test("the nets of the Front hide a stand and its plane until somebody comes near, hits it or sets it on fire", () => {
    new StealthSystem(game.world, { tileSize: T, unitDefs: gameData.units, buildingDefs: gameData.buildings });
    const field = airfield("factionB");
    const stand = part("open-stand", 8, 20, "factionB");
    const jets = Array.from({ length: 3 }, () => plane(field));
    run(5);
    const isSeen = (entity) => game.world.canSeeEntity("factionA", entity);
    expect([stand, ...jets].map(isSeen)).toEqual([false, true, true, false]);
    expect(game.world.canSeeEntity("factionB", jets[2])).toBe(true);
    const other = part("open-stand", 60, 40);
    expect(game.world.canSeeEntity("factionB", other)).toBe(true); // a concrete one has no nets

    const soldier = game.factory.createUnit("rifle", 9 * T, 22 * T, "factionA");
    run(0.1);
    expect(isSeen(jets[2])).toBe(true);
    game.world.removeEntity(soldier);
    run(5); // his shots showed where it stands
    expect(isSeen(jets[2])).toBe(false);
    igniteEntity(jets[2], { world: game.world, nowMs: game.world.simTimeMs, rules: game.world.buildingFireSystem.rules });
    expect(isSeen(jets[2])).toBe(true);
});

describe("fire", () => {
    test("one burning plane takes the row with it, but not those in the hangar", () => {
        const field = airfield();
        part("airfield-hangar", 10, 17);
        part("open-stand", 8, 20);
        const [first, second, ...jets] = Array.from({ length: 5 }, () => plane(field));
        run(4);
        expect([first, second].every(isInHangar)).toBe(true);
        igniteEntity(jets[0], { world: game.world, nowMs: game.world.simTimeMs, buildingDefs: gameData.buildings, rules: game.world.buildingFireSystem.rules });
        expect(isBurning(jets[0])).toBe(true);
        order(jets[0], 80, 30);
        run(3);
        expect(flightOf(jets[0]).isDown).toBe(true); // it doesn't take off in flames
        expect(healthOf(jets[0]).isDead).toBe(false);
        run(25);
        expect(jets.map(isLost)).toEqual([true, true, true]);
        expect([first, second].map(isLost)).toEqual([false, false]);
    });

    test("a shell sets a plane on the apron on fire, and none in the air", () => {
        const field = airfield();
        const [parked, flying] = [plane(field), plane(field, 60, 30)];
        run(1);
        const { buildingFireSystem } = game.world;
        healthOf(parked).currentHealth = healthOf(parked).maxHealth * 0.7;
        expect(buildingFireSystem.handleWeaponHit(parked, { damageType: "high-explosive" })).toBe(false);
        healthOf(parked).currentHealth = healthOf(flying).currentHealth = healthOf(parked).maxHealth * 0.4;
        expect(buildingFireSystem.handleWeaponHit(parked, { damageType: "high-explosive" })).toBe(true);
        expect(buildingFireSystem.handleWeaponHit(flying, { damageType: "fire" })).toBe(false);
    });

    test("the bomb store goes up with what stands beside it", () => {
        const field = airfield();
        const store = part("bomb-store", 8, 20);
        const jet = plane(field);
        run(2);
        healthOf(store).takeDamage(99999);
        run(0.2);
        expect(healthOf(jet).isDead || healthOf(jet).getHealthPercentage() < 1).toBe(true);
    });
});

test("saved with planes in the hangar, on the way to it and burning, the match goes on the same", () => {
    const field = airfield();
    part("airfield-hangar", 10, 15);
    part("open-stand", 8, 20);
    const jets = Array.from({ length: 4 }, () => plane(field));
    healthOf(jets[3]).currentHealth = healthOf(jets[3]).maxHealth * 0.7;
    run(1);
    igniteEntity(jets[2], { world: game.world, nowMs: game.world.simTimeMs, rules: game.world.buildingFireSystem.rules });
    const json = serializeMatch({ world: game.world, match: game.match });
    const stateAfter = (seconds) => {
        run(seconds);
        return jets.map(({ id }) => game.world.getEntityById(id)).map((jet) => jet && [
            Math.round(at(jet).x), Math.round(at(jet).y), healthOf(jet).currentHealth, isInHangar(jet), isBurning(jet), flightOf(jet).isDown
        ]);
    };
    const expected = [stateAfter(1), stateAfter(3), stateAfter(12)];
    expect(expected[0].map((state) => state[4])).toEqual([false, false, true, false]);
    game = newGame();
    deserializeMatch(json, { world: game.world, match: game.match, verifyChecksum: false });
    recomputeBuildingPartGroups(game.world, gameData.buildings, T);
    expect([stateAfter(1), stateAfter(3), stateAfter(12)]).toEqual(expected);
});

test("the same raid plays out the same twice", () => {
    const firstId = Entity.nextId;
    const raid = () => {
        Entity.nextId = firstId; // ids are part of the match
        game = newGame();
        const field = airfield();
        part("airfield-hangar", 10, 17);
        part("open-stand", 8, 20);
        for (let i = 0; i < 5; i++) plane(field);
        for (let i = 0; i < 3; i++) game.factory.createUnit("light-tank", (4 + i) * T, 25 * T, "factionB");
        run(30);
        return hashSimState(game.world);
    };
    expect(raid()).toBe(raid());
});

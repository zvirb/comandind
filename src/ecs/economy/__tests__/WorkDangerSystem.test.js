/**
 * Work vehicles flee from fire, come back, and avoid places where they were shot at (U31). Real data on open ground.
 */
import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { createMatchState } from "../../../game/matchState.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { Entity } from "../../Entity.js";
import { HarvesterAISystem } from "../../HarvesterAISystem.js";
import {
    AISystem, CombatSystem, EntityFactory, FuelComponent, HealthComponent, MovementComponent, MovementSystem,
    SupplySystem, TransformComponent, UnitMovementSystem, World
} from "../../index.js";
import { recordIncomingFire } from "../../combat/stances.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { HarvesterComponent, ResourceNodeComponent } from "../../ResourceComponents.js";
import { FoodHarvesterSystem } from "../FoodHarvesterSystem.js";
import { HerdSystem } from "../HerdSystem.js";
import { MetalTruckComponent, MetalTruckSystem } from "../MetalTruckSystem.js";
import { MobileMineComponent } from "../MobileMineSystem.js";
import { FlightComponent, WorkDangerSystem, isFleeing, isTooDangerous } from "../WorkDangerSystem.js";

const T = 48;
let gameData;
let game;

beforeAll(async () => {
    const fetchFn = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
    gameData = await new GameDataLoader({ fetchFn }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

function newGame({ walls = [], match = createMatchState({ startingCredits: 0, startingResources: gameData.rules.startingResources }) } = {}) {
    Entity.nextId = 1;
    const world = new World();
    const map = new TileMap({ width: 110, height: 60, tileSize: T });
    for (const [x0, y0, x1, y1] of walls) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) map.setTerrain(x, y, TERRAIN.WATER);
    const pathfinding = new PathfindingSystem(world, map);
    const factory = new EntityFactory(world, gameData);
    const harvesterAISystem = new HarvesterAISystem(world, null, map, { matchState: match, pathfinding });
    const herds = new HerdSystem(world, { match, tileMap: map, entityFactory: factory, selfDeliver: false });
    const shared = { matchState: match, harvesterAISystem, pathfinding, herds, tileMap: map, tileSize: T };
    const supply = new SupplySystem(world, { match, rules: gameData.rules.supply, upgrades: gameData.rules.upgrades, tileMap: map });
    for (const system of [
        new MovementSystem(world), pathfinding, new UnitMovementSystem(world), new CombatSystem(world), new AISystem(world),
        new WorkDangerSystem(world, { match, tileMap: map, pathfinding, rules: gameData.rules }), harvesterAISystem,
        new FoodHarvesterSystem(world, shared), new MetalTruckSystem(world, shared), supply, herds
    ]) world.addSystem(system);
    return { world, map, match, pathfinding, supply, factory, commands: new CommandSystem() };
}

beforeEach(() => { game = newGame(); });

const at = (entity) => entity.getComponent(TransformComponent);
const x = (entity) => at(entity).x / T;
const apart = (a, b) => Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y) / T;
const unit = (id, tx, ty, side = "factionA") => game.factory.createPlayerUnit(id, tx * T, ty * T, side);
const building = (id, tx, ty, side = "factionA") => Object.assign(game.factory.createBuilding(id, tx * T, ty * T, side));
const flight = (entity) => entity.getComponent(FlightComponent);
const healthOf = (entity) => entity.getComponent(HealthComponent);
const crystal = (tx, ty) => {
    const entity = game.world.createEntity();
    entity.addComponent(new TransformComponent(tx * T, ty * T));
    entity.addComponent(new ResourceNodeComponent("crystal", 5000));
    return game.world.refreshEntity(entity) ?? entity;
};
const mine = (tx, ty) => {
    const entity = unit("mobile-mine", tx, ty);
    Object.assign(entity.getComponent(MobileMineComponent), { unpacked: true, state: "unpacked", resourceType: "steel", storeCapacity: 1e6, storedAmount: 1e5 });
    return Object.assign(entity, { deployed: true });
};
const order = (type, payload, side = "factionA") => game.commands.enqueue(type, payload, { tick: game.world.tick + 1, playerId: side });
/** An enemy that holds its place and shoots at what comes near, too strong to be shot by a few guards. */
const raider = (tx, ty, id = "main-tank") => {
    const entity = unit(id, tx, ty, "factionB");
    order(COMMAND_TYPES.STANCE, { entityIds: [entity.id], stance: "hold" }, "factionB");
    return entity;
};
function run(seconds, each = () => {}) {
    for (let i = 0; i < Math.round(seconds * 15); i++) {
        game.commands.processTick(game.world.tick + 1, { world: game.world, match: game.match, pathfindingSystem: game.pathfinding, supplySystem: game.supply });
        game.world.update(1 / 15);
        each(i);
    }
}
const remove = (entity) => { game.world.removeEntity(entity); game.world.cleanupEntities(); };

test.each(["harvester", "mine-truck", "oil-tanker", "food-harvester", "supply-truck", "builder", "mobile-mine"])("%s flees from a gun to its base, and survives", (id) => {
    building("refinery", 15, 30);
    const worker = unit(id, 50, 30);
    raider(57, 30);
    run(1);
    expect(isFleeing(worker)).toBe(true);
    run(14);
    expect(worker.active).toBe(true);
    expect(x(worker)).toBeLessThan(44);
});

test("20 seconds after the last shot a harvester goes back to its field", () => {
    building("refinery", 15, 30);
    for (const ty of [28, 30, 32]) crystal(50, ty);
    const worker = unit("harvester", 48, 30);
    run(3);
    const enemy = raider(56, 30);
    run(3);
    expect(isFleeing(worker)).toBe(true);
    expect(worker.getComponent(HarvesterComponent).targetResourceNode).toBeNull();
    remove(enemy);
    game.match.knownGuns = {};
    let calmAfter = null;
    run(30, (i) => { calmAfter ??= isFleeing(worker) ? null : i / 15; });
    expect(calmAfter).toBeGreaterThan(14);
    expect(calmAfter).toBeLessThan(21);
    run(40);
    expect(x(worker)).toBeGreaterThan(35);
});

test("attacked twice at one place, it takes other work for 3 minutes, and then comes back", () => {
    building("refinery", 30, 30);
    const [near, far] = [mine(50, 30), mine(30, 52)];
    const truck = unit("mine-truck", 46, 30);
    const attack = () => {
        const enemy = raider(x(truck) + 6, at(truck).y / T);
        run(1);
        expect(isFleeing(truck)).toBe(true);
        remove(enemy);
        game.match.knownGuns = {};
    };
    run(1);
    attack();
    expect(isTooDangerous(truck, at(near), game.world.simTimeMs)).toBe(false); // once may be chance
    run(25, () => {});
    at(truck).x = 46 * T;
    at(truck).y = 30 * T;
    attack();
    expect(isTooDangerous(truck, at(near), game.world.simTimeMs)).toBe(true);
    run(25);
    expect(truck.getComponent(MetalTruckComponent).targetExtractorId ?? far.id).toBe(far.id);
    run(170);
    expect(isTooDangerous(truck, at(near), game.world.simTimeMs)).toBe(false);
});

test("a builder comes back to its place, but not before the guns there are forgotten", () => {
    building("refinery", 30, 30);
    const worker = unit("builder", 50, 30);
    const enemy = raider(57, 30);
    run(3);
    remove(enemy);
    run(24);
    expect(x(worker)).toBeLessThan(45);
    run(40);
    expect(x(worker)).toBeCloseTo(50, 0);
});

test("a loaded truck flees to the refinery, an empty one to the nearest guns", () => {
    building("refinery", 10, 30);
    unit("main-tank", 38, 20);
    const [loaded, empty] = [unit("mine-truck", 50, 30), unit("mine-truck", 50, 33)];
    Object.assign(loaded.getComponent(MetalTruckComponent), { currentLoad: 10, carriedResourceType: "steel" });
    order(COMMAND_TYPES.STANCE, { entityIds: [2], stance: "hold" });
    raider(57, 31);
    run(1);
    expect(flight(loaded).goal.x / T).toBeLessThan(12);
    expect(flight(empty).goal.x / T).toBeGreaterThan(30);
});

test("with no friends anywhere, or in a corner, it has nowhere to flee to and works on", () => {
    const worker = unit("builder", 50, 30);
    raider(56, 30);
    run(2);
    expect(healthOf(worker).currentHealth).toBeLessThan(healthOf(worker).maxHealth);
    expect(isFleeing(worker)).toBe(false); // else it leads whoever hunts it across the whole map
    expect(x(worker)).toBeCloseTo(50, 0);

    game = newGame({ walls: [[5, 5, 14, 7], [5, 13, 14, 15], [5, 5, 7, 15], [15, 5, 16, 15]] });
    building("refinery", 60, 10); // on the other side of the gun
    const cornered = unit("builder", 9.5, 10.5);
    raider(14, 10.5);
    run(2);
    expect(healthOf(cornered).currentHealth).toBeLessThan(healthOf(cornered).maxHealth);
    expect(isFleeing(cornered)).toBe(false);
});

test("with the enemy between it and its base, it gets home in a curve", () => {
    const home = building("refinery", 60, 30);
    const worker = unit("mine-truck", 40, 30);
    healthOf(worker).maxHealth = healthOf(worker).currentHealth = 1e6;
    const enemy = unit("main-tank", 45, 30, "factionB");
    order(COMMAND_TYPES.ATTACK, { entityIds: [enemy.id], targetId: worker.id }, "factionB");
    let least = Infinity;
    run(60, () => { least = Math.min(least, apart(worker, home)); });
    expect(least).toBeLessThan(8);
});

test("the player's order goes first, also into danger; a parked vehicle stays", () => {
    building("refinery", 10, 30);
    const [sent, parked] = [unit("mine-truck", 40, 30), unit("mine-truck", 50, 25)];
    order(COMMAND_TYPES.STOP, { entityIds: [parked.id] });
    raider(56, 30);
    order(COMMAND_TYPES.MOVE, { entityIds: [sent.id], x: 52 * T, y: 30 * T });
    run(4);
    expect(isFleeing(sent)).toBe(false);
    expect(x(sent)).toBeGreaterThan(44);
    expect(isFleeing(parked)).toBe(false);
});

test("an armoured harvester stays while only rifles shoot at it", () => {
    building("refinery", 10, 30);
    const worker = unit("harvester", 50, 30);
    raider(53, 30, "rifle");
    run(4);
    expect(healthOf(worker).currentHealth).toBeLessThan(healthOf(worker).maxHealth);
    expect(isFleeing(worker)).toBe(false);
    raider(x(worker) + 6, 30);
    run(2);
    expect(isFleeing(worker)).toBe(true);
});

test("a mine drives it home, slow poison doesn't, and an enemy that nobody sees doesn't either", () => {
    building("refinery", 10, 30);
    const worker = unit("mine-truck", 50, 30);
    run(1);
    for (let i = 0; i < 30; i++) { healthOf(worker).currentHealth -= 1; run(0.2); }
    expect(isFleeing(worker)).toBe(false);
    healthOf(worker).currentHealth -= 60;
    run(0.4);
    expect(isFleeing(worker)).toBe(true);

    game = newGame();
    building("refinery", 10, 30);
    game.world.canSeeEntity = () => false;
    const blind = unit("mine-truck", 50, 30);
    unit("main-tank", 57, 30, "factionB");
    run(0.4);
    expect(isFleeing(blind)).toBe(false);
});

test("a plane that shoots at it drives it home too, but nobody drives round where the plane was", () => {
    building("refinery", 10, 30);
    const worker = unit("mine-truck", 50, 30);
    const plane = unit("armed-trainer", 56, 30, "factionB");
    run(0.2);
    healthOf(worker).currentHealth -= 5;
    recordIncomingFire(worker, plane.id, "factionB", game.world.simTimeMs);
    run(0.3);
    expect(isFleeing(worker)).toBe(true);
    run(1);
    expect(game.match.knownGuns.factionA).toEqual([]);
});

test("it goes round the guns that its side knows of, unless that is more than twice as long", () => {
    const nearest = (walls) => {
        game = newGame({ walls });
        const truck = unit("builder", 20, 30);
        const gun = raider(45, 30);
        game.world.canSeeEntity = (side, entity) => entity === gun && game.world.tick < 30;
        run(1);
        truck.getComponent(MovementComponent).setTarget(70 * T, 30 * T);
        let least = Infinity;
        game.match.knownGuns.factionA[0].until = null;
        healthOf(truck).maxHealth = healthOf(truck).currentHealth = 1e6;
        gun.getComponent("CombatComponent").damage = 0;
        run(50, () => { least = Math.min(least, apart(truck, gun)); });
        return least;
    };
    expect(nearest([])).toBeGreaterThan(gameData.weapons.get("main-cannon").range);
    // Only a lane leads past it
    expect(nearest([[25, 0, 65, 26], [25, 34, 65, 59]])).toBeLessThan(5);
});

test("a supply truck waits outside the reach of the guns around an empty vehicle", () => {
    building("refinery", 10, 30);
    const truck = unit("supply-truck", 30, 30);
    const tank = unit("main-tank", 60, 30);
    tank.getComponent(FuelComponent).amount = 0;
    const gun = raider(66, 30);
    healthOf(tank).maxHealth = healthOf(tank).currentHealth = 1e6;
    healthOf(gun).maxHealth = healthOf(gun).currentHealth = 1e6;
    run(40);
    expect(x(truck)).toBeGreaterThan(36);
    expect(apart(truck, gun)).toBeGreaterThan(gameData.weapons.get("main-cannon").range);
    remove(gun);
    run(60);
    expect(tank.getComponent(FuelComponent).level()).toBeGreaterThan(0.5);
});

test("own guards within 15 tiles come to help, unless they hold", () => {
    building("refinery", 10, 30);
    const worker = unit("mine-truck", 50, 30);
    const [helper, holder, distant] = [unit("main-tank", 42, 24), unit("main-tank", 42, 36), unit("main-tank", 25, 10)];
    order(COMMAND_TYPES.STANCE, { entityIds: [holder.id], stance: "hold" });
    run(0.2);
    const enemy = raider(57, 30);
    run(6);
    expect(isFleeing(worker)).toBe(true);
    expect(apart(helper, enemy)).toBeLessThan(13);
    expect(x(holder)).toBeCloseTo(42, 0);
    expect(x(distant)).toBeCloseTo(25, 0);
});

test("saves keep the flight and the known guns, and the same match gives the same result twice", () => {
    const play = () => {
        game = newGame();
        building("refinery", 15, 30);
        for (const ty of [28, 32]) crystal(50, ty);
        mine(45, 40);
        const workers = [unit("harvester", 48, 30), unit("mine-truck", 44, 38), unit("builder", 47, 34)];
        raider(56, 31);
        run(12);
        return workers;
    };
    const first = (play(), hashSimState(game.world));
    const workers = play();
    expect(hashSimState(game.world)).toBe(first);
    const match = {};
    const loaded = new World();
    const state = deserializeMatch(serializeMatch({ world: game.world, match: game.match, seed: 7 }), { world: loaded, match });
    for (const worker of workers) expect({ ...flight(loaded.getEntityById(worker.id)), entity: null }).toEqual({ ...flight(worker), entity: null });
    expect(JSON.stringify(state)).toContain("knownGuns");
});

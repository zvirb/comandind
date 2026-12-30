/** Gate tests for EC14: herds that walk, live on farms of each tier, breed, are hunted and can run out. */

import fs from "fs";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../../rendering/GameDataLoader.js";
import { World } from "../../World.js";
import { EntityFactory } from "../../EntityFactory.js";
import { CombatSystem } from "../../System.js";
import { ProjectileSystem } from "../../combat/ProjectileSystem.js";
import { BuildingComponent, CommandComponent, HealthComponent, TransformComponent } from "../../Component.js";
import { AnimalComponent, FarmComponent, ResourceNodeComponent } from "../../ResourceComponents.js";
import { CommandSystem, COMMAND_TYPES } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { createMatchState } from "../../../game/matchState.js";
import { GROW_SECONDS, WILD_BIRTH_SECONDS, WILD_ROOM } from "../../../game/livestock.js";
import { FARM_TIERS } from "../../../game/resources.js";
import { growMap } from "../../../map/growMap.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { LinePostComponent } from "../NetworkLines.js";
import { MobileMineComponent } from "../MobileMineSystem.js";
import { HerdSystem } from "../HerdSystem.js";
import { Fences, findWalk } from "../animalWalk.js";

const T = 48;
const DT = 1 / 15;
const FARM = { x: 20, y: 20 }; // its first tile; it covers three by three
let gameData;

beforeAll(async () => {
    const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

function newGame(map = new TileMap({ width: 48, height: 48 })) {
    const world = new World();
    const match = createMatchState({ startingResources: { food: 50, concrete: 50, steel: 50, copper: 50, "clean-energy": 50 } });
    const factory = new EntityFactory(world, gameData);
    const herds = new HerdSystem(world, { match, tileMap: map, entityFactory: factory });
    world.addSystem(herds);
    world.addSystem(new CombatSystem(world));
    world.addSystem(new ProjectileSystem(world, { tileSize: T }));
    const game = {
        world, match, factory, herds, map,
        run: (seconds, each = () => {}) => {
            for (let i = 0; i < Math.round(seconds / DT); i++) {
                world.update(DT);
                each();
            }
        },
        farm(tier = 1, { x, y } = FARM, faction = "factionA") {
            const entity = factory.createBuilding("farm", (x + 1.5) * T, (y + 1.5) * T, faction);
            map.setBuildingOccupancy(entity.id, x, y, 3, 3);
            const component = entity.getComponent(FarmComponent);
            for (let i = 1; i < tier; i++) {
                component.upgrade(match.resources[faction]);
                herds.stock(entity);
            }
            return entity;
        },
        animals: (farm = null) => herds.animalsOf(farm && farm.id),
        wild: (count, x, y, age = GROW_SECONDS) => Array.from({ length: count }, (_, i) => factory.createAnimal(
            "deer", (x + i * 0.5) * T, y * T, { herd: `herd-${x}-${y}`, home: { x: x * T, y: y * T }, age, seed: i + 1 }
        )),
        food: (faction = "factionA") => match.resources[faction].food
    };
    return game;
}
const at = (entity) => entity.getComponent(TransformComponent);
const animal = (entity) => entity.getComponent(AnimalComponent);
const tileOf = (map, entity) => map.index(Math.floor(at(entity).x / T), Math.floor(at(entity).y / T));
const species = (list) => list.map((entity) => animal(entity).species).sort();

describe("in the wild", () => {
    test("a map's herd is four animals of the climate that walk about but stay together", () => {
        const game = newGame();
        game.herds.populate([{ id: "herd-p0", x: 10, y: 10, width: 2, height: 2, animalCount: 4 }], "desert");
        const herd = game.animals();
        expect(species(herd)).toEqual(["gazelle", "gazelle", "gazelle", "gazelle"]);
        const before = herd.map((entity) => [at(entity).x, at(entity).y]);
        let walked = 0;
        game.run(60, () => {
            for (const entity of herd) {
                expect(Math.hypot(at(entity).x - 11 * T, at(entity).y - 11 * T)).toBeLessThan(5 * T);
                walked += Math.hypot(at(entity).x - at(entity).prevX, at(entity).y - at(entity).prevY);
            }
        });
        expect(herd.map((entity) => [at(entity).x, at(entity).y])).not.toEqual(before);
        expect(walked).toBeGreaterThan(4 * 2 * T);
    });

    test("it runs from a unit that comes near", () => {
        const game = newGame();
        const [deer] = game.wild(1, 20, 20);
        const tank = game.factory.createUnit("main-tank", 18 * T, 20 * T, "factionA");
        game.run(4);
        expect(at(deer).x - at(tank).x).toBeGreaterThan(4 * T);
    });

    test("a herd grows slowly to its limit, and a single animal never breeds", () => {
        const game = newGame();
        game.wild(2, 10, 10);
        game.run(WILD_BIRTH_SECONDS + 1);
        expect(game.animals()).toHaveLength(3);
        game.run(WILD_BIRTH_SECONDS * 5);
        expect(game.animals()).toHaveLength(WILD_ROOM);

        const lonely = newGame();
        lonely.wild(1, 10, 10);
        lonely.run(WILD_BIRTH_SECONDS * 2);
        expect(lonely.animals()).toHaveLength(1);
    }, 20000);
});

describe("on a farm", () => {
    test("tier 1: wild animals nearby come, are fed on the open fields and breed", () => {
        const game = newGame();
        const farm = game.farm(1);
        game.wild(2, 30, 21);
        game.wild(1, 45, 45); // too far to smell the feed
        game.run(12);
        expect(game.animals(farm)).toHaveLength(2);
        game.run(30);
        const steps = [];
        game.run(20, () => steps.push(...game.animals(farm).map((entity) => Math.hypot(at(entity).x - 21.5 * T, at(entity).y - 21.5 * T))));
        expect(Math.max(...steps)).toBeLessThan(5.5 * T);
        expect(game.herds.farms.get(farm.id).pen).toBeNull();
        game.run(FARM_TIERS[1].herd.birthSeconds);
        expect(game.animals(farm)).toHaveLength(3);
        expect(at(game.animals(farm)[2]).scaleY).toBeLessThan(1);
    });

    test.each([
        [2, ["hen", "hen", "pig", "pig", "sheep", "sheep"], 16],
        [3, ["cow", "cow", "cow", "hen", "hen", "horse", "horse", "pig", "pig", "sheep", "sheep"], 27]
    ])("tier %i: brings its animals, and they never leave the pen", (tier, kinds, tiles) => {
        const game = newGame();
        const farm = game.farm(tier);
        expect(species(game.animals(farm))).toEqual(kinds);
        const { pen } = game.herds.farms.get(farm.id);
        expect(pen.tiles).toHaveLength(tiles);
        const inside = new Set(pen.tiles);
        const seen = new Set();
        const headings = new Set();
        game.run(60, () => {
            for (const entity of game.animals(farm)) {
                const tile = tileOf(game.map, entity);
                expect(inside.has(tile)).toBe(true);
                expect(at(entity).scaleX).toBeGreaterThan(0);
                headings.add(Math.round(at(entity).rotation * 100));
                seen.add(tile);
            }
        });
        expect(seen.size).toBeGreaterThan(8);
        expect(headings.size).toBeGreaterThan(4);
    });

    test("wild animals walk into the pen through its gate", () => {
        const game = newGame();
        const farm = game.farm(2);
        const [deer] = game.wild(1, 14, 21);
        const { pen } = game.herds.farms.get(farm.id);
        const inside = new Set(pen.tiles);
        let last = tileOf(game.map, deer);
        const crossings = [];
        game.run(90, () => {
            const now = tileOf(game.map, deer);
            if (inside.has(now) !== inside.has(last)) crossings.push([last, now]);
            last = now;
        });
        expect(crossings).toEqual([[pen.gate.outside, pen.gate.inside]]);
        expect(animal(deer).farmId).toBe(farm.id);
    });

    test("a better farm breeds faster and has room for more; a full one turns the oldest into food", () => {
        const born = [1, 2, 3].map((tier) => {
            const game = newGame();
            const farm = game.farm(tier);
            if (tier === 1) for (const deer of game.wild(2, 24, 18)) animal(deer).farmId = farm.id;
            const before = game.animals(farm).length;
            game.run(181);
            return game.animals(farm).length - before;
        });
        expect(born).toEqual([2, 4, 6]);

        const game = newGame();
        const farm = game.farm(2);
        const { room, birthSeconds } = FARM_TIERS[2].herd;
        game.run(birthSeconds * (room - 6) + 1);
        expect(game.animals(farm)).toHaveLength(room);
        farm.getComponent(FarmComponent).ripe = -100; // only the meat counts here
        const food = game.food();
        game.run(birthSeconds);
        expect(game.animals(farm)).toHaveLength(room);
        expect(game.food()).toBeGreaterThan(food);
    }, 20000);

    test.each([[1, 14], [2, 20], [3, 28]])("tier %i harvests %i food a minute, and smog cuts it", (tier, yieldOf) => {
        const clean = newGame();
        clean.farm(tier);
        const before = clean.food();
        clean.run(61);
        const grown = clean.food() - before;
        const smoggy = newGame();
        smoggy.match.pollution = 90;
        smoggy.farm(tier);
        const start = smoggy.food();
        smoggy.run(61);
        expect(grown).toBe(yieldOf);
        expect(smoggy.food() - start).toBe(Math.round(yieldOf / 2));
    });

    test("smog also halves the pace of breeding, and a farm without power stands still", () => {
        const game = newGame();
        game.match.pollution = 90;
        const farm = game.farm(2);
        const dark = game.farm(2, { x: 34, y: 34 });
        dark.getComponent(BuildingComponent).powered = false;
        game.run(FARM_TIERS[2].herd.birthSeconds + 1);
        expect(game.animals(farm)).toHaveLength(6);
        game.run(FARM_TIERS[2].herd.birthSeconds);
        expect(game.animals(farm)).toHaveLength(7);
        expect(game.animals(dark)).toHaveLength(6);
        expect(dark.getComponent(FarmComponent).ripe).toBe(0);
    });

    test("when a farm is gone its animals are free, and another farm can take them in", () => {
        const game = newGame();
        const farm = game.farm(2);
        const rival = game.farm(1, { x: 28, y: 20 }, "factionB");
        farm.active = false;
        game.map.clearBuildingOccupancy(farm.id);
        game.run(1);
        expect(game.animals()).not.toHaveLength(0);
        game.run(30);
        expect(game.animals(rival)).toHaveLength(FARM_TIERS[1].herd.room);
        expect(game.animals()).toHaveLength(1);
    });

    test("the pen leaves out water and buildings, and two farms never share a field", () => {
        const map = new TileMap({ width: 48, height: 48 });
        for (let y = 0; y < 48; y++) map.setTerrain(24, y, TERRAIN.WATER);
        const game = newGame(map);
        const farm = game.farm(2);
        const other = game.farm(1, { x: 16, y: 20 });
        game.run(DT);
        const { pen, wheat } = game.herds.farms.get(farm.id);
        expect(pen.tiles.some((tile) => tile % 48 === 24)).toBe(false);
        const near = game.herds.farms.get(other.id).wheat;
        expect(near.filter((tile) => wheat.includes(tile) || pen.tiles.includes(tile))).toEqual([]);
    });
});

describe("the hunt", () => {
    function hunt(game, units, target, on) {
        const orders = new CommandSystem({ defaultPlayerId: "factionA" });
        orders.enqueue(COMMAND_TYPES.ATTACK, { entityIds: units.map(({ id }) => id), targetId: target.id, hunt: on }, { tick: game.world.tick + 1 });
        orders.processTick(game.world.tick + 1, { world: game.world, match: game.match });
    }

    test("nobody shoots animals by himself", () => {
        const game = newGame();
        const [deer] = game.wild(1, 20, 20);
        game.factory.createUnit("rifle", 18 * T, 20 * T, "factionA");
        game.run(5);
        expect(deer.getComponent(HealthComponent).currentHealth).toBe(60);
    });

    test("hunters take one animal after the other, each is food for their side, and the herd runs out", () => {
        const game = newGame();
        const herd = game.wild(3, 22, 20);
        const tanks = [18, 19].map((y) => game.factory.createUnit("main-tank", 20 * T, y * T, "factionA"));
        // They stand still in this test, so the herd must too
        for (const deer of herd) Object.assign(animal(deer), { wait: 1000, fleeing: true });
        game.herds.lookOut = () => {};
        const food = game.food();
        hunt(game, tanks, herd[0], true);
        game.run(60);
        expect(game.animals()).toHaveLength(0);
        expect(game.food()).toBe(food + 3 * 4);
        expect(tanks.map((tank) => tank.getComponent(CommandComponent).currentCommand)).toEqual([null, null]);
        game.run(WILD_BIRTH_SECONDS * 2);
        expect(game.animals()).toHaveLength(0);
    });

    test("an order to shoot one animal ends with that animal", () => {
        const game = newGame();
        const herd = game.wild(3, 22, 20);
        game.herds.lookOut = () => {};
        hunt(game, [game.factory.createUnit("main-tank", 20 * T, 20 * T, "factionA")], herd[0], false);
        game.run(30);
        expect(game.animals()).toHaveLength(2);
    });
});

test("a saved match goes on exactly like the one that was not saved", () => {
    const game = newGame();
    game.farm(2);
    game.wild(3, 30, 21);
    game.run(20);
    const save = () => serializeMatch({ world: game.world, match: game.match, tileMap: game.map });
    const json = save();
    const loaded = newGame(TileMap.fromJSON(JSON.parse(json).tileMap));
    Object.assign(loaded.match, deserializeMatch(json, { world: loaded.world }).match);
    for (const entity of loaded.world.getEntitiesWith(BuildingComponent)) loaded.map.setBuildingOccupancy(entity.id, FARM.x, FARM.y, 3, 3);
    game.run(60);
    loaded.run(60);
    const herdOf = ({ world }) => JSON.parse(serializeMatch({ world })).world.entities.map(({ id, components }) => [id, components.AnimalComponent, components.TransformComponent]);
    expect(herdOf(loaded).length).toBeGreaterThan(9);
    // Animals born since have a new id in each of the two worlds of this test
    const withoutIds = (list) => list.map(([, ...rest]) => rest);
    expect(withoutIds(herdOf(loaded))).toEqual(withoutIds(herdOf(game)));
});

test("when the map grows, the pen and the herds stay on their ground", () => {
    const game = newGame();
    const farm = game.farm(2);
    const [deer] = game.wild(1, 5, 5);
    game.run(5);
    const before = { ...animal(deer).home };
    const shift = growMap(game.map, "northwest");
    game.world.shiftPosition(shift);
    expect(animal(deer).home).toEqual({ x: before.x + shift.dx * T, y: before.y + shift.dy * T });
    game.run(20);
    const { pen } = game.herds.farms.get(farm.id);
    expect(game.animals(farm).every((entity) => pen.tiles.includes(tileOf(game.map, entity)))).toBe(true);
});

test("an animal finds its way round a building and gives up where there is none", () => {
    const map = new TileMap({ width: 12, height: 12 });
    map.setBuildingOccupancy(7, 4, 0, 2, 11);
    const spot = (x, y) => ({ x: (x + 0.5) * T, y: (y + 0.5) * T });
    const way = findWalk(map, new Fences(), spot(2, 2), spot(8, 2));
    expect(way.length).toBeGreaterThan(1);
    expect(way.some(({ y }) => Math.floor(y / T) === 11)).toBe(true);
    map.setBuildingOccupancy(8, 4, 11, 2, 1);
    expect(findWalk(map, new Fences(), spot(2, 2), spot(8, 2))).toBeNull();
});

describe("fields and what is built on them", () => {
    const fieldsOf = (game, farm) => {
        const { wheat, pen } = game.herds.farms.get(farm.id);
        return new Set([...wheat, ...(pen?.tiles ?? [])]);
    };

    test("wheat and pasture leave out buildings, pipes, unpacked mines and crystals, and come back when those go", () => {
        const game = newGame();
        const farm = game.farm(2);
        game.run(DT);
        const all = fieldsOf(game, farm);
        const under = (x, y) => game.map.index(x, y);
        for (const [x, y] of [[18, 19], [18, 20], [18, 22], [21, 24]]) expect(all.has(under(x, y))).toBe(true);

        const wall = game.factory.createBuilding("power", 19 * T, 19 * T, "factionB");
        game.map.setBuildingOccupancy(wall.id, 18, 18, 2, 2);
        const crystal = game.world.createEntity();
        crystal.addComponent(new TransformComponent(18.5 * T, 22.5 * T));
        crystal.addComponent(new ResourceNodeComponent("crystal", 200, 25));
        // A pipe with posts four tiles apart also takes the ground between them
        const posts = [[19, 24], [23, 24]].map(([x, y], index) => {
            const post = game.factory.createBuilding("pipe", (x + 0.5) * T, (y + 0.5) * T, "factionA");
            post.addComponent(new LinePostComponent("pipeline", 900, 901, index, [[19, 24], [23, 24]]));
            return post;
        });
        game.run(DT);
        const left = fieldsOf(game, farm);
        for (const [x, y] of [[18, 19], [18, 22], [21, 24]]) expect(left.has(under(x, y))).toBe(false);

        for (const entity of [wall, crystal, ...posts]) entity.active = false;
        game.map.clearBuildingOccupancy(wall.id);
        game.run(DT * 2);
        expect(fieldsOf(game, farm)).toEqual(all);

        const mine = game.world.createEntity();
        mine.addComponent(new TransformComponent(18.5 * T, 20.5 * T));
        mine.addComponent(new MobileMineComponent({ unpacked: true }));
        game.run(DT);
        expect(fieldsOf(game, farm).has(under(18, 20))).toBe(false);
    });
});
test.each([
    ["temperate", "deer", "wild-boar"],
    ["desert", "gazelle", "camel"],
    ["winter", "reindeer", "musk-ox"],
    ["arctic", "reindeer", "musk-ox"],
    ["wetland", "buffalo", "tapir"],
    ["jungle", "buffalo", "tapir"],
    ["western-australia", "kangaroo", "kangaroo"]
])("%s gives equal starts and remembers the roaming wildlife for respawn", (biome, starter, roaming) => {
    const game = newGame();
    const herds = [0, 1, null, null].map((ownerPlayerId, i) => ({
        id: "herd-" + i, ownerPlayerId, x: 4 + 8 * i, y: 10, width: 2, height: 2, animalCount: 2
    }));
    game.herds.populate(herds, biome);
    const expected = [starter, starter, roaming, starter];
    expect(game.match.wildHerds.map((h) => h.species)).toEqual(expected);
    expect(game.animals().map((e) => animal(e).species)).toEqual(expected.flatMap((s) => [s, s]));
});

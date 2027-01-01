/** Which field and refinery a harvester chooses (EC34). */
import { World } from "../../World.js";
import { Entity } from "../../Entity.js";
import { BuildingComponent, MovementComponent, TransformComponent, UnitComponent, VelocityComponent } from "../../Component.js";
import { HarvesterComponent, ResourceNodeComponent } from "../../ResourceComponents.js";
import { HarvesterAISystem } from "../../HarvesterAISystem.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { MovementSystem, UnitMovementSystem } from "../../System.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { NavMap } from "../../../pathfinding/NavMap.js";
import { roadWays } from "../../../pathfinding/roadWays.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";

const T = 48;
const px = (tile) => (tile + 0.5) * T;

/** A map of clear ground; `walls` are [x0, y0, x1, y1] of water. */
function makeWorld({ size = 256, walls = [] } = {}) {
    Entity.nextId = 1;
    const world = new World();
    const tileMap = new TileMap({ width: size, height: size, tileSize: T });
    for (const [x0, y0, x1, y1] of walls) {
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tileMap.setTerrain(x, y, TERRAIN.WATER);
    }
    const match = createMatchState();
    world.addSystem(new MovementSystem(world));
    const pathfinding = new PathfindingSystem(world, tileMap);
    world.addSystem(pathfinding);
    world.addSystem(new UnitMovementSystem(world));
    const system = new HarvesterAISystem(world, null, tileMap, { matchState: match, pathfinding, tileSize: T });
    world.addSystem(system);
    const spawn = (...components) => {
        const entity = world.createEntity();
        for (const component of components) entity.addComponent(component);
        world.refreshEntity(entity);
        return entity;
    };
    return {
        world,
        system,
        match,
        tileMap,
        refinery: (x, y, side = "factionA") => spawn(new TransformComponent(px(x), px(y)), new BuildingComponent("refinery", side, 1000)),
        crystal: (x, y, amount = 1000) => spawn(new TransformComponent(px(x), px(y)), new ResourceNodeComponent("crystal", amount, 100)),
        harvester: (x, y, { load = 0, side = "factionA", speed = 140 } = {}) => {
            const entity = spawn(new TransformComponent(px(x), px(y)), new VelocityComponent(0, 0, speed),
                new UnitComponent("harvester", side, 1000), new MovementComponent(speed, { movementClass: "tracked" }),
                new HarvesterComponent(700, 500, { unloadTime: 3000 }));
            Object.assign(entity.getComponent(HarvesterComponent), { currentLoad: load, carriedResourceType: load ? "crystal" : null });
            return entity;
        },
        run: (seconds) => { for (let i = 0; i < seconds * 15; i++) world.update(1 / 15); }
    };
}
const choice = ({ system }, harvester) => system.findNextCrystal(harvester)?.entity ?? null;
const work = (harvester) => harvester.getComponent(HarvesterComponent);

describe("ways by road", () => {
    test("go round what lies between, and there is none to a closed place", () => {
        const map = new TileMap({ width: 96, height: 96, tileSize: T });
        for (let y = 0; y <= 70; y++) map.setTerrain(40, y, TERRAIN.WATER);
        for (let i = 78; i <= 90; i++) for (const [x, y] of [[i, 78], [i, 90], [78, i], [90, i]]) map.setTerrain(x, y, TERRAIN.WATER);
        const from = { x: px(30), y: px(10), movementClass: "tracked", navWidth: 1 };
        const places = [{ x: px(30), y: px(30) }, { x: px(50), y: px(10) }, { x: px(84), y: px(84) }];
        const nav = new NavMap(map);
        const [open, behind, closed] = roadWays(from, places, nav);
        expect(open / T).toBeCloseTo(20, 5);
        expect(behind / T).toBeGreaterThan(125);
        expect(behind / T).toBeLessThan(150);
        expect(closed).toBe(Infinity);
        // The one that is best with what counts against it, and no search beyond it
        const extra = [200 * T, 0, 0];
        const ways = roadWays(from, places, nav, extra);
        expect(ways[1]).toBeCloseTo(behind, 5);
        expect(roadWays({ ...from, movementClass: "air" }, places, nav)[1] / T).toBeCloseTo(20, 5);
    });
});

describe("the next field", () => {
    test("a field 150 tiles away is found and brings crystal home", () => {
        const game = makeWorld();
        game.refinery(20, 20);
        game.crystal(170, 30);
        const harvester = game.harvester(24, 24);
        game.run(3);
        expect(work(harvester).state).toBe("moving_to_resource");
        game.run(400);
        expect(getFactionResources(game.match, "factionA").crystal).toBeGreaterThan(0);
    });

    test("beyond its near surroundings only on ground that its side knows", () => {
        const game = makeWorld();
        game.refinery(20, 20);
        const far = game.crystal(170, 30);
        const harvester = game.harvester(24, 24);
        let known = false;
        game.world.hasExploredTile = (side, x, y) => side === "factionA" && x === 170 && y === 30 && known;
        expect(choice(game, harvester)).toBeNull();
        known = true;
        expect(choice(game, harvester)).toBe(far);
    });

    test("a field behind water counts with the way round it, and a closed one not at all", () => {
        const game = makeWorld({ walls: [[40, 0, 42, 200]] });
        game.refinery(28, 20);
        const behind = game.crystal(50, 20);
        const open = game.crystal(30, 75);
        const harvester = game.harvester(32, 24);
        expect(choice(game, harvester)).toBe(open);
        open.getComponent(ResourceNodeComponent).harvest(1000);
        expect(choice(game, harvester)).toBe(behind);

        const island = makeWorld({ walls: [[40, 0, 42, 255]] });
        island.refinery(28, 20);
        island.crystal(50, 20);
        const waiting = island.harvester(32, 24);
        island.run(30);
        expect(work(waiting).state).toBe("seeking");
        expect(waiting.getComponent(TransformComponent).x).toBeLessThan(40 * T);
    });

    test("it stays with its field until that is empty, and prefers one on the way home", () => {
        const game = makeWorld();
        game.refinery(60, 60);
        const own = game.crystal(60, 90);
        const nearer = game.crystal(60, 38);
        const harvester = game.harvester(60, 64);
        expect(choice(game, harvester)).toBe(nearer);
        work(harvester).lastField = { x: px(61), y: px(92) };
        expect(choice(game, harvester)).toBe(own);
        own.getComponent(ResourceNodeComponent).harvest(1000);
        expect(choice(game, harvester)).toBe(nearer);

        const between = makeWorld();
        between.refinery(60, 60);
        between.crystal(60, 145);
        const homewards = between.crystal(60, 90);
        expect(choice(between, between.harvester(60, 118))).toBe(homewards);
    });

    test("nearly full, it goes home first when the next crystal is far", () => {
        for (const [load, distance, state] of [[600, 30, "returning"], [600, 7, "moving_to_resource"], [300, 30, "moving_to_resource"]]) {
            const game = makeWorld();
            game.refinery(20, 20);
            game.crystal(40 + distance, 40);
            const harvester = game.harvester(40, 40, { load });
            game.run(0.5);
            expect([load, distance, work(harvester).state]).toEqual([load, distance, state]);
        }
    });

    test("both sides choose alike from mirrored starts, and the same game gives the same choices", () => {
        const play = () => {
            const game = makeWorld({ size: 128 });
            const sides = [["factionA", (x) => x], ["factionB", (x) => 127 - x]];
            for (const [side, at] of sides) game.refinery(at(14), at(14), side);
            for (const [, at] of sides) for (const [x, y] of [[40, 20], [41, 20], [20, 45], [20, 46]]) game.crystal(at(x), at(y));
            const harvesters = sides.map(([side, at]) => game.harvester(at(18), at(18), { side }));
            game.run(60);
            return harvesters.map((harvester) => ({ ...work(harvester).lastField, load: work(harvester).currentLoad }));
        };
        const [a, b] = play();
        expect(a.x + b.x).toBeCloseTo(128 * T, 5);
        expect(a.y + b.y).toBeCloseTo(128 * T, 5);
        expect(a.load).toBe(b.load);
        expect(play()).toEqual([a, b]);
    });

    test("a saved game knows its last field and the refinery it chose", () => {
        const game = makeWorld({ size: 128 });
        game.refinery(20, 20);
        game.crystal(40, 20);
        const before = work(game.harvester(24, 24));
        game.run(40);
        expect(before.lastField).toEqual({ x: px(40), y: px(20) });
        before.refineryChosen = true;
        const loaded = makeWorld({ size: 128 });
        deserializeMatch(serializeMatch({ world: game.world, match: game.match }), { world: loaded.world });
        const after = [...loaded.world.entities].map(work).find(Boolean);
        expect([after.lastField, after.refineryChosen, after.homeRefineryId]).toEqual([before.lastField, true, before.homeRefineryId]);
    });
});

describe("the refinery", () => {
    test("is the one where the load is unloaded soonest: a second one takes load off the first", () => {
        const game = makeWorld();
        const near = game.refinery(60, 60);
        const second = game.refinery(60, 84);
        const harvesters = [0, 1, 2, 3, 4, 5].map((i) => game.harvester(45 - i, 68, { load: 700 }));
        game.run(1);
        const chosen = harvesters.map((harvester) => work(harvester).homeRefineryId);
        expect(chosen.filter((id) => id === near.id).length).toBeGreaterThan(1);
        expect(chosen.filter((id) => id === second.id).length).toBeGreaterThan(1);
    });

    test("the nearest as the crow flies isn't taken when the way round is long", () => {
        const game = makeWorld({ walls: [[40, 0, 42, 200]] });
        game.refinery(50, 20);
        const open = game.refinery(28, 60);
        const harvester = game.harvester(32, 20, { load: 700 });
        game.run(1);
        expect(work(harvester).homeRefineryId).toBe(open.id);
    });

    test("one that the player sent it to is kept", () => {
        const game = makeWorld();
        game.refinery(60, 60);
        const far = game.refinery(100, 60);
        const harvester = game.harvester(50, 60, { load: 700 });
        Object.assign(work(harvester), { state: "returning", homeRefineryId: far.id, refineryChosen: true });
        game.run(5);
        expect(work(harvester).homeRefineryId).toBe(far.id);
    });
});

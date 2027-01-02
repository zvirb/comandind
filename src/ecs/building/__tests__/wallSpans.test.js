import fs from "node:fs";
import * as PIXI from "pixi.js";
import { COMMAND_TYPES, CommandSystem, validateCommand } from "../../../core/CommandSystem.js";
import { resolveWeapons } from "../../../data/dataValidation.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { WALL_SHAPES } from "../../../data/wallShapes.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { ReplayPlayer, ReplayRecorder } from "../../../core/ReplaySystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { createMatchState, getFactionResources } from "../../../game/matchState.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { BuildingComponent, TransformComponent } from "../../Component.js";
import { Entity } from "../../Entity.js";
import { EntityFactory } from "../../EntityFactory.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import { World } from "../../World.js";
import { BaseBuildingSystem } from "../BaseBuildingSystem.js";
import { BuildingProgressSystem } from "../BuildingProgressSystem.js";
import { WallGrid, wallPieceOf } from "../wallLinks.js";
import { WALL_REASONS, closestPost, planWallSpan, snapToWay, wayBetween } from "../wallSpans.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const T = 48;
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
const gameData = { getBuildingInfo: (id) => buildingDefs.get(id), getPlaceholderTexture: () => PIXI.Texture.EMPTY, getTileSize: () => T, getFactionColor: () => 0xffffff };
const wall = (tx, ty) => ({ kind: "wall", family: "w", tx, ty });
const gridOf = (...pieces) => {
    const grid = new WallGrid();
    for (const piece of pieces) grid.add(piece);
    return grid;
};
const kindAt = (grid, tx, ty) => WALL_SHAPES[grid.shapeAt("w", tx, ty)].kind;

describe("joining and planning", () => {
    test("a run is straight pieces between posts, and a turn is a corner", () => {
        const grid = gridOf(wall(0, 0), wall(1, 0), wall(2, 0), wall(2, 1), wall(2, 2), wall(3, 3));
        expect([[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [3, 3]].map(([x, y]) => kindAt(grid, x, y))).toEqual(["end", "straight", "corner", "straight", "bend", "end"]);
    });

    test("a gate joins at its two ends only, a gun on every side, and another kind of wall not at all", () => {
        const grid = gridOf({ kind: "gate", family: "w", tx: 1, ty: 0, width: 3, height: 1 }, { kind: "gun", family: null, tx: 8, ty: 0 }, { kind: "wall", family: "other", tx: 12, ty: 0 });
        expect([kindAt(grid, 0, 0), kindAt(grid, 4, 0), kindAt(grid, 2, 1), kindAt(grid, 8, 1), kindAt(grid, 11, 0)]).toEqual(["end", "end", "post", "end", "post"]);
    });

    test("every wall, gate and wall gun of the game is known as one", () => {
        expect(wallPieceOf("blast-wall", "factionA", buildingDefs)).toEqual({ kind: "wall", family: "blast-wall" });
        expect(wallPieceOf("blast-gate", "factionA", buildingDefs)).toEqual({ kind: "gate", family: "blast-wall" });
        expect(wallPieceOf("log-bunker", "factionB", buildingDefs).kind).toBe("gun");
        expect(wallPieceOf("wall", "factionB", buildingDefs).family).toBe("rubble-barricade");
        expect(wallPieceOf("hq", "factionA", buildingDefs)).toBeNull();
    });

    test("the pointer snaps to the nearest straight or slanted way, and not further than one stretch", () => {
        expect(snapToWay(wall(0, 0), 5, 1, 8)).toEqual({ tx: 5, ty: 0 });
        expect(snapToWay(wall(0, 0), 5, 4, 8)).toMatchObject({ tx: expect.any(Number) });
        const slanted = snapToWay(wall(0, 0), 5, 4, 8);
        expect(slanted.tx).toBe(slanted.ty);
        expect(snapToWay(wall(0, 0), 30, 0, 8)).toEqual({ tx: 9, ty: 0 });
        expect(wayBetween(wall(0, 0), { tx: 3, ty: 1 })).toBeNull();
    });

    test("a new piece joins the one post that is closest, and none when two are as close", () => {
        expect(closestPost(gridOf(wall(0, 0), wall(20, 0)), "w", { tx: 4, ty: 0 })).toMatchObject({ tx: 0 });
        expect(closestPost(gridOf(wall(0, 0), wall(8, 0)), "w", { tx: 4, ty: 0 })).toBeNull();
        expect(closestPost(gridOf(wall(0, 0)), "w", { tx: 12, ty: 0 })).toBeNull();
    });

    test("a stretch takes what stands there already, and is refused where one piece can't stand", () => {
        const ok = () => ({ valid: true });
        const plan = planWallSpan({ grid: gridOf(wall(0, 0), wall(2, 0)), family: "w", target: { tx: 4, ty: 0 }, from: wall(0, 0), check: ok });
        expect(plan.pieces.map(({ tx, role, isNew }) => [tx, role, isNew])).toEqual([[1, "section", true], [2, "section", false], [3, "section", true], [4, "post", true]]);
        const grid = gridOf(wall(0, 0));
        expect(planWallSpan({ grid, family: "w", target: { tx: 4, ty: 0 }, from: wall(0, 0), check: (x) => ({ valid: x !== 2, reason: "blocked" }) })).toMatchObject({ valid: false, reason: "blocked" });
        expect(planWallSpan({ grid, family: "w", target: { tx: 10, ty: 0 }, from: wall(0, 0), check: ok })).toMatchObject({ valid: false, reason: WALL_REASONS.TOO_LONG });
    });
});

function setUp({ progress = false, stock = { concrete: 200, steel: 200 } } = {}) {
    const match = createMatchState({ startingResources: stock });
    const world = new World();
    const tileMap = new TileMap({ width: 90, height: 40, tileSize: T });
    const refused = [];
    const pathfinding = new PathfindingSystem(world, tileMap);
    const progressSystem = progress ? new BuildingProgressSystem(world, { match, tileSize: T, buildingDefs }) : null;
    const base = new BaseBuildingSystem(world, {
        match, tileMap, entityFactory: new EntityFactory(world, gameData), buildingDefs, rules: read("rules"), pathfinding,
        progress: progressSystem, onRefused: (_, message) => refused.push(message)
    });
    for (const system of [pathfinding, progressSystem, base].filter(Boolean)) world.addSystem(system);
    const commands = new CommandSystem();
    const run = (ticks) => {
        for (let i = 0; i < ticks; i++) {
            commands.processTick(world.tick + 1, { world, match, onEvent: (event) => base.handleCommand(event) });
            world.update(1 / 15);
        }
    };
    const put = (type, tx, ty, side = "factionA") => {
        const { width, height } = buildingDefs.get(type);
        return base.putUp(type, side, { tx, ty, width, height });
    };
    const order = (payload) => {
        commands.enqueue(COMMAND_TYPES.PLACE_WALL_SPAN, { buildingType: "blast-wall", ...payload }, { tick: world.tick + 1 });
        run(1);
    };
    const ready = () => {
        const yard = base.yardOf("factionA");
        yard.ready.push("blast-wall");
        yard.readyEntries.push({ itemId: "blast-wall", payer: hq.id, paid: { concrete: 8, steel: 3 } });
    };
    const hq = put("hq", 2, 10);
    run(2);
    const walls = () => [...world.entities.values()].filter((e) => e.getComponent(BuildingComponent)?.buildingType === "blast-wall")
        .map((e) => { const { x, y } = e.getComponent(TransformComponent); return `${Math.floor(x / T)},${Math.floor(y / T)}`; }).sort();
    return { world, match, commands, tileMap, base, refused, run, put, order, ready, walls, hq, goods: () => getFactionResources(match, "factionA") };
}

describe("building a wall in a match", () => {
    test("two clicks make a wall: the finished piece first, and then a whole stretch that the base pays for", () => {
        const game = setUp();
        game.ready();
        game.order({ tileX: 10, tileY: 10 });
        expect(game.walls()).toEqual(["10,10"]);
        expect(game.base.yardOf("factionA").ready).toEqual([]);
        const before = { ...game.goods() };
        game.order({ tileX: 14, tileY: 10, fromX: 10, fromY: 10 });
        expect(game.walls()).toEqual(["10,10", "11,10", "12,10", "13,10", "14,10"]);
        expect(before.concrete - game.goods().concrete).toBe(3 * 5 + 8);
        expect(before.steel - game.goods().steel).toBe(3 * 2 + 3);
        expect(game.refused).toEqual([]);
    });

    test("a piece put down further along joins the post it lines up with, and stands alone when asked to", () => {
        const game = setUp();
        game.put("blast-wall", 10, 10);
        game.ready();
        game.order({ tileX: 10, tileY: 14 });
        expect(game.walls()).toHaveLength(5);
        game.ready();
        game.order({ tileX: 13, tileY: 10, standalone: true });
        expect(game.walls()).toHaveLength(6);
    });

    test("without a finished piece there is no new wall, and without the steel no stretch", () => {
        const game = setUp({ stock: { concrete: 200, steel: 4 } });
        game.order({ tileX: 10, tileY: 10 });
        expect(game.walls()).toEqual([]);
        game.put("blast-wall", 10, 10);
        game.order({ tileX: 14, tileY: 10, fromX: 10, fromY: 10 });
        expect(game.walls()).toEqual(["10,10"]);
        expect(game.refused.at(-1)).toMatch(/needs 5 steel more/);
        expect(game.goods().steel).toBe(4);
    });

    test("nothing is built or paid where one tile is in the water", () => {
        const game = setUp();
        game.put("blast-wall", 10, 10);
        game.tileMap.setTerrain(12, 10, TERRAIN.WATER);
        const before = { ...game.goods() };
        game.order({ tileX: 14, tileY: 10, fromX: 10, fromY: 10 });
        expect(game.walls()).toEqual(["10,10"]);
        expect(game.goods()).toEqual(before);
        expect(game.refused).toHaveLength(1);
    });

    test("a piece with a unit on its tile waits, and is paid back if it never gets its place", () => {
        const game = setUp();
        game.put("blast-wall", 10, 10);
        let inTheWay = true;
        game.base.unitsAt = (type, { tx }) => inTheWay && tx === 12 ? [{ id: 999, getComponent: () => null }] : [];
        game.base.checkUnits = (side, type, evaluation) => evaluation;
        const { concrete } = game.goods();
        const handle = () => game.base.placeWallSpan("factionA", { buildingType: "blast-wall", tileX: 14, tileY: 10, fromX: 10, fromY: 10 });
        expect(handle()).toBe(true);
        expect(game.walls()).toEqual(["10,10", "11,10", "13,10", "14,10"]);
        expect(game.base.yardOf("factionA").sites).toMatchObject([{ tx: 12, ty: 10, section: true }]);
        expect(concrete - game.goods().concrete).toBe(23);
        game.tileMap.setTerrain(12, 10, TERRAIN.WATER); // the bank gave way: it can never stand there
        inTheWay = false;
        game.base.clearSites("factionA");
        expect(game.base.yardOf("factionA").sites).toEqual([]);
        expect(concrete - game.goods().concrete).toBe(18);
        expect(game.base.yardOf("factionA").ready).toEqual([]);
    });

    test("a saved match keeps a wall that is half built, and a replay builds the same one", () => {
        const play = (orders) => {
            Entity.nextId = 1;
            const game = setUp({ progress: true });
            game.put("blast-wall", 10, 10);
            game.run(1);
            orders(game);
            return game;
        };
        const recorder = new ReplayRecorder({ seed: 7 });
        const payload = { buildingType: "blast-wall", tileX: 14, tileY: 14, fromX: 10, fromY: 10 };
        const live = play((game) => {
            recorder.recordCommand(game.commands.enqueue(COMMAND_TYPES.PLACE_WALL_SPAN, payload, { tick: game.world.tick + 1, playerId: "factionA" }));
            game.run(10);
        });
        const json = serializeMatch({ world: live.world, match: live.match, commandSystem: live.commands });
        live.run(50);
        recorder.finish({ finalTick: live.world.tick, finalHash: hashSimState(live.world) });
        expect(live.walls()).toHaveLength(5);

        const again = play(() => {});
        const player = new ReplayPlayer(recorder.toJSON());
        player.currentTick = again.world.tick;
        expect(player.runToEnd({ world: again.world, match: again.match, onEvent: (event) => again.base.handleCommand(event) }).matchesExpected).toBe(true);

        const loaded = setUp({ progress: true });
        Object.assign(loaded.match, deserializeMatch(json, { world: loaded.world, commandSystem: loaded.commands }).match);
        loaded.run(50);
        expect(loaded.walls()).toEqual(live.walls());
        expect(hashSimState(loaded.world)).toBe(hashSimState(live.world));
    });

    test("the pieces rise one after the other, and all of them finish", () => {
        const game = setUp({ progress: true });
        game.put("blast-wall", 10, 10);
        game.order({ tileX: 14, tileY: 10, fromX: 10, fromY: 10 });
        const states = () => [...game.world.entities.values()].map((e) => e.getComponent(BuildingComponent)).filter((b) => b?.buildingType === "blast-wall" && b.constructing).map((b) => b.constructionProgress);
        const rising = states();
        expect(rising).toHaveLength(4);
        expect(rising.every((value, i) => i === 0 || value < rising[i - 1])).toBe(true);
        game.run(15 * 30);
        expect(states()).toHaveLength(0);
    });
});

test("orders for a wall are checked before they count", () => {
    const check = (payload) => validateCommand({ type: COMMAND_TYPES.PLACE_WALL_SPAN, tick: 1, playerId: "factionA", seq: 0, payload: { buildingType: "blast-wall", tileX: 1, tileY: 2, ...payload } }).valid;
    expect([check({}), check({ fromX: 1, fromY: 2 }), check({ fromX: 1 }), check({ tileX: 1.5 })]).toEqual([true, true, false, false]);
});

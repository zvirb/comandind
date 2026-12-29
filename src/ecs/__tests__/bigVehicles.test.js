/** Gate tests for SZ05: big vehicles take the room they show. */
import fs from "fs";
import * as PIXI from "pixi.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { navWidthOf, movementClassOf } from "../../data/gameData.js";
import { bodyRadius } from "../../pathfinding/Crowd.js";
import {
    BuildingComponent, CommandComponent, EntityFactory, McvDeploySystem, MovementComponent, MovementSystem,
    TransformComponent, UnitMovementSystem, World, entityContainsPoint, getSelectionShapeSpec
} from "../index.js";
import { SITE_CLEAR_TIME } from "../building/siteClearing.js";
import { PathfindingSystem } from "../PathfindingSystem.js";
import { findUnitExit } from "../building/index.js";

const T = 48;
const { _note, ...units } = JSON.parse(fs.readFileSync("public/assets/data/units.json", "utf8"));
const buildings = JSON.parse(fs.readFileSync("public/assets/data/buildings.json", "utf8"));
const gameData = {
    getUnitInfo: (id) => units[id] && { id, ...units[id] },
    getBuildingInfo: (id) => buildings[id] && { id, ...buildings[id] },
    getPlaceholderTexture: () => PIXI.Texture.EMPTY,
    getTileSize: () => T,
    getFactionColor: () => 0xffffff
};

function setup({ width = 40, height = 24, walls = [] } = {}) {
    const map = new TileMap({ width, height, tileSize: T });
    for (const [x0, y0, x1, y1] of walls) {
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) map.setTerrain(x, y, TERRAIN.CLIFF);
    }
    const events = [];
    const world = new World();
    world.addSystem(new MovementSystem(world));
    const paths = world.addSystem(new PathfindingSystem(world, map));
    world.addSystem(new UnitMovementSystem(world));
    const factory = new EntityFactory(world, gameData, null);
    world.addSystem(new McvDeploySystem(world, { tileMap: map, entityFactory: factory, pathfinding: paths, onEvent: (event) => events.push(event) }));
    const make = (id, tx, ty, faction = "factionA") => {
        const entity = factory.createUnit(id, tx * T, ty * T, faction);
        entity.getComponent(MovementComponent).speed = 150;
        return entity;
    };
    return { world, map, paths, factory, events, make };
}

const at = (entity) => entity.getComponent(TransformComponent);
const move = (entity) => entity.getComponent(MovementComponent);

/** Throws if the ground the vehicle needs touches a wall or a building. */
function expectOnGround(map, entity) {
    const { x, y } = at(entity);
    const { navWidth, movementClass } = move(entity);
    const half = (navWidth * T) / 2 - 2.3;
    const from = map.worldToTile(x - half, y - half);
    const to = map.worldToTile(x + half, y + half);
    for (let ty = from.ty; ty <= to.ty; ty++) {
        for (let tx = from.tx; tx <= to.tx; tx++) {
            if (!map.isPassable(tx, ty, movementClass)) throw new Error(`${x},${y} stands on blocked tile ${tx},${ty}`);
        }
    }
}

function drive(game, entity, seconds, until = () => !move(entity).isMoving) {
    for (let i = 0; i < seconds * 15; i++) {
        game.world.update(1 / 15);
        if (!entity.active) return;
        expectOnGround(game.map, entity);
        if (until()) return;
    }
}

/** A wall across the map with one gap of `gap` tiles. */
const wall = (gap) => [[20, 0, 21, 9], [20, 10 + gap, 21, 23]];

test.each([
    ["builder", 3], ["harvester", 2], ["mobile-mine", 2], ["mine-truck", 2], ["main-tank", 1]
])("a %s takes a gap of %i tiles and refuses one that is a tile narrower", (id, tiles) => {
    expect(navWidthOf(units[id])).toBe(tiles);
    const open = setup({ walls: wall(tiles) });
    const through = open.make(id, 8, 12);
    move(through).setTarget(33 * T, 12 * T);
    drive(open, through, 40);
    expect(at(through).x).toBeGreaterThan(31 * T);

    const shut = setup({ walls: wall(tiles - 1) });
    const stays = shut.make(id, 8, 12);
    move(stays).setTarget(33 * T, 12 * T);
    drive(shut, stays, 40);
    expect(at(stays).x).toBeLessThan(20 * T);
});

test("ring, health bar and click area cover the vehicle, turned with its heading", () => {
    const { make } = setup();
    const builder = make("builder", 10, 10);
    const { x, y } = at(builder);
    const spec = getSelectionShapeSpec(builder);
    expect(spec).toMatchObject({ kind: "ellipse", rx: 102, ry: 66 });
    expect(spec.hp.offsetY).toBeLessThan(-96);
    expect(entityContainsPoint(builder, x + 90, y + 50)).toBe(true);
    expect(entityContainsPoint(builder, x, y + 90)).toBe(false);
    at(builder).rotation = Math.PI / 2;
    expect(entityContainsPoint(builder, x, y + 90)).toBe(true);
    expect(entityContainsPoint(builder, x + 90, y)).toBe(false);
    // Ordinary units keep theirs
    expect(getSelectionShapeSpec(make("main-tank", 20, 10)).rx).toBe(34);
});

test("a big vehicle keeps others off its ground", () => {
    const game = setup();
    const builder = game.make("builder", 20, 12);
    const enemy = game.make("main-tank", 8, 12, "factionB");
    move(enemy).setTarget(32 * T, 12 * T);
    let nearest = Infinity;
    for (let i = 0; i < 20 * 15; i++) {
        game.world.update(1 / 15);
        nearest = Math.min(nearest, Math.hypot(at(enemy).x - at(builder).x, at(enemy).y - at(builder).y));
    }
    expect(nearest).toBeGreaterThan(bodyRadius(move(builder), T) + bodyRadius(move(enemy), T) - 1);
    expect(at(enemy).x).toBeGreaterThan(31 * T);
});

function deploy(builder) {
    builder.getComponent(CommandComponent).issueCommand("deploy", { deployed: true });
}
const yardOf = ({ world }) => [...world.entities].find((entity) => {
    const b = entity.getComponent(BuildingComponent);
    return b?.isHeadquarters || b?.buildingType === "hq";
});

test("a builder leaves the factory, passes between two buildings and unpacks", () => {
    const game = setup({ width: 50 });
    const { world, map, paths, factory } = game;
    const stand = (id, tx, ty, w, h) => {
        const building = factory.createBuilding(id, (tx + w / 2) * T, (ty + h / 2) * T, "factionA");
        map.setBuildingOccupancy(building.id, tx, ty, w, h);
    };
    stand("factory", 4, 5, 5, 5);
    stand("refinery", 20, 5, 4, 4);
    stand("refinery", 20, 12, 4, 4); // three tiles between them
    map.setTerrain(6, 11, TERRAIN.CLIFF); // the front is not wide enough
    const { movementClass, navWidth } = { movementClass: movementClassOf(units.builder), navWidth: navWidthOf(units.builder) };
    const exit = findUnitExit({
        nav: paths.nav, building: { tx: 4, ty: 5, width: 5, height: 5 },
        movement: Object.assign(new MovementComponent(), { movementClass, navWidth }), entities: world.entities
    });
    expect(exit).not.toBeNull();
    const builder = factory.createUnit("builder", exit.x, exit.y, "factionA");
    move(builder).speed = 150;
    expectOnGround(map, builder);
    move(builder).setTarget(35 * T, 10.5 * T);
    let between = false;
    drive(game, builder, 40, () => {
        const { tx, ty } = map.worldToTile(at(builder).x, at(builder).y);
        between ||= tx === 21 && ty === 10;
        return !move(builder).isMoving;
    });
    expect(between).toBe(true);
    deploy(builder);
    world.update(1 / 15);
    expect(yardOf(game)).toBeDefined();
});

test("a factory has no exit while its way out is too narrow, and skips a spot that is taken", () => {
    const building = { tx: 10, ty: 8, width: 5, height: 5 };
    // Two tiles of room all round, then a wall
    const walls = [[7, 5, 17, 5], [7, 15, 17, 15], [7, 5, 7, 15], [17, 5, 17, 15]];
    const pen = setup({ walls });
    pen.map.setBuildingOccupancy(999, 10, 8, 5, 5);
    const movement = (id) => Object.assign(new MovementComponent(), { navWidth: navWidthOf(units[id]) });
    const exit = (game, id) => findUnitExit({ nav: game.paths.nav, building, movement: movement(id), entities: game.world.entities });
    expect(exit(pen, "builder")).toBeNull(); // does not fit
    expect(exit(pen, "main-tank")).toBeNull(); // fits, but can't get away

    const open = setup();
    const first = exit(open, "builder");
    expect(first).toEqual({ x: 12.5 * T, y: 14.5 * T });
    open.make("main-tank", 12.5, 14.5);
    expect(exit(open, "builder")).not.toEqual(first);
    expect(exit(open, "builder")).not.toBeNull();
});

test("own units drive off the building site first, an enemy on it stops the builder", () => {
    const game = setup();
    const builder = game.make("builder", 20.5, 12.5);
    const friends = [game.make("mine-truck", 23.5, 13), game.make("main-tank", 18.5, 10.5), game.make("rifle", 20.5, 14.7)];
    deploy(builder);
    for (let i = 0; i < SITE_CLEAR_TIME * 15 && !yardOf(game); i++) game.world.update(1 / 15);
    expect(yardOf(game)).toBeDefined();
    for (const friend of friends) expectOnGround(game.map, friend);

    const other = setup();
    const blocked = other.make("builder", 20.5, 12.5);
    other.make("main-tank", 18.5, 10.5, "factionB");
    deploy(blocked);
    for (let i = 0; i < 15; i++) other.world.update(1 / 15);
    expect(yardOf(other)).toBeUndefined();
    expect(other.events.map(({ reason }) => reason)).toEqual(["occupied-unit"]);
});

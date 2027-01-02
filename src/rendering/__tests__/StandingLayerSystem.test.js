import fs from "node:fs";
import * as PIXI from "pixi.js";
import { BuildingComponent, MovementComponent, SelectableComponent, SpriteComponent, TransformComponent, UnitComponent, World } from "../../ecs/index.js";
import { AnimalComponent } from "../../ecs/ResourceComponents.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { RenderingSystem } from "../../ecs/System.js";
import { TERRAIN } from "../../map/TileMap.js";
import { ChunkedTerrainRenderer } from "../ChunkedTerrainRenderer.js";
import { StandingLayerSystem, footOf } from "../StandingLayerSystem.js";

const T = 48;
const buildings = JSON.parse(fs.readFileSync("public/assets/data/buildings.json", "utf8"));
const picture = (width, height) => new PIXI.Texture({ source: PIXI.Texture.EMPTY.source, frame: new PIXI.Rectangle(0, 0, 1, 1), orig: new PIXI.Rectangle(0, 0, width, height) });

let world;
let layers;
let system;
let seen;
let camera;

const terrain = (trees = {}) => ({
    treesStand: true, treeVersion: 1, tint: 0xffffff, grid: { width: 400, height: 400 },
    treesOnTile: jest.fn((x, y) => (trees[`${x},${y}`] ? [{ texture: picture(60, 90), anchor: [0.5, 1], x: (x + 0.5) * T, y: (y + 0.5) * T, scale: 1, tint: 0xffffff }] : []))
});

function start(terrainRenderer = null) {
    world = new World();
    layers = Object.fromEntries(["buildings", "units", "effects"].map((name) => [name, new PIXI.Container({ sortableChildren: true })]));
    const application = { addToLayer: (child, name) => layers[name].addChild(child) };
    camera = { x: 0, y: 0, scale: 1, screenWidth: 960, screenHeight: 960 };
    seen = jest.fn(() => true);
    world.addSystem(new RenderingSystem(world, application));
    system = new StandingLayerSystem(world, { application, camera, terrainRenderer, teamColor: () => 0x3b82f6, isSeen: seen });
    world.addSystem(system);
}

const add = (x, y, size, layer, component, ...more) => {
    const entity = world.createEntity();
    const sprite = new PIXI.Sprite(picture(...size));
    entity.addComponent(new TransformComponent(x, y));
    entity.addComponent(new SpriteComponent(sprite, { x: 0.5, y: 0.5 }, layer));
    for (const part of [component, ...more]) entity.addComponent(part);
    world.refreshEntity(entity);
    return entity;
};
const unit = (x, y, { faction = "factionA", movementClass = "tracked" } = {}) => {
    const movement = new MovementComponent();
    movement.movementClass = movementClass;
    return add(x, y, [40, 40], "units", new UnitComponent("rifle", faction), movement, new SelectableComponent());
};
const building = (x, y, w, h) => {
    const part = new BuildingComponent("hq", "factionA");
    Object.assign(part, { footprintWidth: w * T, footprintHeight: h * T });
    return add(x, y, [w * T, h * T + 40], "units", part);
};
const spriteOf = (entity) => entity.getComponent(SpriteComponent).sprite;
const isInFront = (a, b) => {
    layers.units.sortChildren();
    return layers.units.getChildIndex(a) > layers.units.getChildIndex(b);
};
const shapes = () => system.shapes.children.filter(({ visible }) => visible);

afterEach(() => world.destroy());

const sizes = [...new Set(Object.values(buildings).filter(({ width }) => width).map(({ width, height }) => `${width}x${height}`))];
test.each(sizes)("a unit goes behind and in front of a building of %s tiles", (size) => {
    const [w, h] = size.split("x").map(Number);
    start();
    const house = building(480, 480, w, h);
    const behind = unit(480, 480 - (h * T) / 2 - 12);
    const before = unit(480, 480 + (h * T) / 2 + 12);
    const beside = unit(480 + (w * T) / 2 + 20, 480);
    world.render(1);
    expect(isInFront(spriteOf(house), spriteOf(behind))).toBe(true);
    expect(isInFront(spriteOf(before), spriteOf(house))).toBe(true);
    expect(isInFront(spriteOf(before), spriteOf(beside))).toBe(true);
});

test("a unit changes places when it drives round, and aircraft fly over everything", () => {
    start();
    const house = building(480, 480, 2, 2);
    const tank = unit(480, 400);
    const plane = unit(480, 300, { movementClass: "air" });
    world.render(1);
    expect(isInFront(spriteOf(tank), spriteOf(house))).toBe(false);
    expect(isInFront(spriteOf(plane), spriteOf(house))).toBe(true);
    tank.getComponent(TransformComponent).y = 560;
    world.tick += 2;
    world.render(1);
    expect(isInFront(spriteOf(tank), spriteOf(house))).toBe(true);
    expect(footOf(plane)).toBeGreaterThan(footOf(tank));
});

test("an animal walks between the buildings and units", () => {
    start();
    const cow = add(480, 400, [40, 40], "units", new AnimalComponent());
    const house = building(480, 480, 2, 2);
    world.render(1);
    expect(isInFront(spriteOf(house), spriteOf(cow))).toBe(true);
});

test("pads, rails and pipes lie below the units, all other buildings stand", () => {
    const factory = new EntityFactory(new World(), { getBuildingInfo: (id) => buildings[id] });
    const flat = Object.keys(buildings).filter((id) => buildings[id].width && factory.layerOf(id) === "buildings");
    expect(flat.sort()).toEqual(["airbase", "airfield", "calibration-bay", "field-workshop", "fuel-drum-trap", "helipad", "minefield", "open-stand", "pier", "pier-berth", "pipe", "rail", "rail-siding", "repair", "runway-piece", "scrapyard", "sea-cable", "sea-pipe", "smugglers-airstrip", "tactical-airfield"]);
});

test("a hidden unit shows as a faint shape in its owner's colour, and stays selectable", () => {
    start();
    building(480, 480, 3, 3);
    const hidden = unit(480, 400);
    unit(480, 640);
    world.render(1);
    expect(shapes()).toHaveLength(1);
    expect(shapes()[0]).toMatchObject({ x: 480, y: 400, tint: 0x3b82f6 });
    expect(spriteOf(hidden).visible).toBe(true);
    expect(system.shapes.eventMode).toBe("none");
    hidden.getComponent(TransformComponent).y = 700;
    world.tick += 2;
    world.render(1);
    expect(shapes()).toHaveLength(0);
});

test("a hidden enemy that is out of sight isn't given away", () => {
    start();
    building(480, 480, 3, 3);
    const enemy = unit(480, 400, { faction: "factionB" });
    seen.mockImplementation((entity) => entity !== enemy);
    world.render(1);
    expect(shapes()).toHaveLength(0);
    seen.mockImplementation(() => true);
    world.tick += 2;
    world.render(1);
    expect(shapes()).toHaveLength(1);
});

describe("trees", () => {
    const treeSprites = () => layers.units.children.filter((child) => child.crown && child.visible);

    test("stand between the soldiers, and hide who is behind the crown", () => {
        start(terrain({ "10,10": true }));
        const behind = unit(10.5 * T, 10.5 * T - 40);
        const before = unit(10.5 * T, 10.5 * T + 12);
        world.render(1);
        const [tree] = treeSprites();
        expect(isInFront(tree, spriteOf(behind))).toBe(true);
        expect(isInFront(spriteOf(before), tree)).toBe(true);
        expect(shapes()).toHaveLength(1);
        expect(shapes()[0].y).toBe(10.5 * T - 40);
    });

    test("only those on the screen have a sprite, which is used again", () => {
        const renderer = terrain({ "10,10": true, "100,100": true });
        start(renderer);
        world.render(1);
        const [first] = treeSprites();
        expect(treeSprites()).toHaveLength(1);
        const looks = renderer.treesOnTile.mock.calls.length;
        world.render(1);
        expect(renderer.treesOnTile.mock.calls).toHaveLength(looks); // nothing moved
        Object.assign(camera, { x: 95 * T, y: 95 * T });
        world.render(1);
        expect(treeSprites()).toEqual([first]);
        expect(first.x).toBe(100.5 * T);
    });

    test("are drawn again when the map or the light changes", () => {
        const renderer = terrain({ "10,10": true });
        start(renderer);
        world.render(1);
        renderer.treesOnTile.mockReturnValue([]);
        renderer.treeVersion++;
        world.render(1);
        expect(treeSprites()).toHaveLength(0);
    });
});

test("the ground picture leaves trees out when they stand", () => {
    const grid = { width: 2, height: 1, tileSize: T, biome: "temperate", tiles: Uint8Array.from([TERRAIN.TREES, TERRAIN.GROUND]) };
    const texture = picture(10, 10);
    const tileAtlas = { getPlant: jest.fn(() => ({ texture, anchor: [0.5, 1] })) };
    const renderer = new ChunkedTerrainRenderer(null, grid, { tileAtlas, treesStand: true });
    expect([...renderer._plantSteps({ x0: 0, y0: 0, width: 2, height: 1 })].length).toBeGreaterThanOrEqual(0);
    expect(tileAtlas.getPlant.mock.calls.filter(([sprite]) => sprite === "n-trees")).toHaveLength(0);
    expect(renderer.treesOnTile(0, 0).length).toBeGreaterThan(0);
    expect(renderer.treesOnTile(1, 0)).toHaveLength(0);
    renderer.setTint(0x808080);
    expect(renderer.treesOnTile(0, 0)[0].tint).not.toBe(0xffffff);
    const before = renderer.treeVersion;
    renderer.setWind({ directionIndex: 2, strengthIndex: 3, vx: 1, vy: 0 });
    expect(renderer.treeVersion).toBeGreaterThan(before);
    expect(renderer.treesOnTile(0, 0)[0].skew).toBeLessThan(0);
    renderer.destroy();
});

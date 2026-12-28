/**
 * Gate tests for EC18: mining, hauling and harvesting run in the real match,
 * on a generated map, with the real data files.
 */

import fs from "fs";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { Camera } from "../../core/Camera.js";
import {
    AIComponent, BuildingComponent, CommandComponent, MetalTruckComponent, MobileMineComponent, SpriteComponent,
    TransformComponent, UnitComponent
} from "../../ecs/index.js";
import { HarvesterComponent, ResourceNodeComponent } from "../../ecs/ResourceComponents.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { getFactionResources } from "../../game/matchState.js";
import { log } from "../../utils/logger.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const PLAYERS = [{ faction: "factionA" }, { faction: "factionB" }];
const STEP = 1 / 15;

let gameData;
let mapData;
let scene;

beforeAll(async () => {
    // jsdom doesn't export it, and the minimap draws with it
    const pixels = document.createElement("canvas").getContext("2d").createImageData(1, 1);
    global.ImageData ??= pixels.constructor;
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    mapData = await createCompetitiveGenerator(2, { seed: 5 }).generateMap({ seed: 5 });
}, 30000);

afterEach(() => {
    if (scene?.world) scene.exit();
});

function newScene() {
    const canvas = document.createElement("canvas");
    const stage = new PIXI.Container();
    return new GameScene({}, {
        application: {
            stage, view: canvas, renderer: { render: jest.fn() }, layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn()
        },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
}

function start(params = {}) {
    scene = newScene();
    scene.enter({ mapData, seed: 5, players: PLAYERS, playerFaction: "factionA", ...params });
    return scene;
}

const run = (seconds) => {
    for (let i = 0; i < seconds * 15; i++) scene.update(STEP);
};
const find = (Component, faction = "factionA") => [...scene.world.entities].find((entity) => {
    const owner = entity.getComponent(UnitComponent) || entity.getComponent(BuildingComponent);
    return entity.hasComponent(Component) && owner?.faction === faction;
});
const unit = (type, faction = "factionA") => [...scene.world.entities]
    .find((e) => e.getComponent(UnitComponent)?.unitType === type && e.getComponent(UnitComponent).faction === faction);
const steel = (faction = "factionA") => getFactionResources(scene.match, faction).steel;
const site = () => scene.terrainRenderer.grid.stripMines.find((s) => s.resourceType === "steel");

function put(entity, tx, ty) {
    const at = entity.getComponent(TransformComponent);
    at.x = (tx + 0.5) * scene.tileMap.tileSize;
    at.y = (ty + 0.5) * scene.tileMap.tileSize;
}

function order(...entities) {
    scene.selectionSystem.clearSelection();
    for (const entity of entities) scene.selectionSystem.selectEntity(entity);
    scene.orderUnpack();
    run(0.2);
}

/** Unpack the headquarters where the builder stands and the mine on the seam nearest the start. */
function openForBusiness() {
    order(unit("builder"));
    const mine = unit("mobile-mine");
    const seam = site().seamTiles.find((s) => !s.depleted);
    put(mine, seam.x, seam.y);
    order(mine);
    return mine.getComponent(MobileMineComponent);
}

test("starting units come from the data, work wherever they are made, and don't guard", () => {
    const warn = jest.spyOn(log, "warn");
    start();
    expect(warn.mock.calls.flat().join()).not.toMatch(/not found/);
    warn.mockRestore();
    const made = ["mobile-mine", "mine-truck", "harvester"].map((id) => scene.entityFactory.createUnit(id, 0, 0, "factionA"));
    expect(made[0].hasComponent(MobileMineComponent)).toBe(true);
    expect(made[1].hasComponent(MetalTruckComponent)).toBe(true);
    expect(made[2].hasComponent(HarvesterComponent)).toBe(true);
    expect([...made, unit("mobile-mine", "factionB")].some((entity) => entity.hasComponent(AIComponent))).toBe(false);
    expect(unit("mine-truck").hasComponent(MetalTruckComponent)).toBe(true);
});

test("the mine unpacks on a seam and its truck brings the steel to the stockpile on the resource bar", () => {
    start();
    const mine = openForBusiness();
    expect(find(BuildingComponent).getComponent(BuildingComponent).buildingType).toBe("hq");
    expect(mine.unpacked).toBe(true);
    const before = steel();
    run(180);
    expect(steel()).toBeGreaterThan(before);
    expect(document.querySelector("[data-resource-value=steel]").textContent).toBe(String(steel()));
    // The map data stays whole for the next match
    expect(mapData.stripMines.every((s) => s.seamTiles.every((seam) => !seam.depleted))).toBe(true);
});

test("a harvester gathers crystals and unloads them", () => {
    start();
    openForBusiness();
    const { x, y } = find(BuildingComponent).getComponent(TransformComponent);
    const harvester = scene.entityFactory.createPlayerUnit("harvester", x, y + 5 * 48, "factionA").getComponent(HarvesterComponent);
    harvester.maxCapacity = 100; // a short trip
    run(180);
    expect(getFactionResources(scene.match, "factionA").crystal).toBeGreaterThan(0);
});

test("refused orders say why", () => {
    start();
    const notice = () => document.getElementById("match-notice")?.textContent;
    scene.orderUnpack();
    expect(notice()).toMatch(/Select a builder/);
    order(unit("mobile-mine"));
    expect(notice()).toMatch(/onto a seam/);
    const mine = openForBusiness();
    order(unit("mobile-mine"));
    expect(notice()).toMatch(/stays here/);
    expect(mine.unpacked).toBe(true);
    scene.exit();
    expect(notice()).toBeUndefined();
});

test("a truck goes where the player sends it first, then back to work", () => {
    start();
    openForBusiness();
    const truck = unit("mine-truck");
    const at = truck.getComponent(TransformComponent);
    const target = { x: at.x + 6 * 48, y: at.y };
    scene.selectionSystem.clearSelection();
    scene.selectionSystem.selectEntity(truck);
    scene.selectionSystem.issueCommandToSelected("move", target);
    let closest = Infinity;
    let wentBackToWork = false; // looked at all along: the small mine may be empty by the end
    for (let i = 0; i < 60; i++) {
        run(0.5);
        if (closest < 48 && truck.getComponent(MetalTruckComponent).targetExtractorId !== null) wentBackToWork = true;
        closest = Math.min(closest, Math.hypot(at.x - target.x, at.y - target.y));
    }
    expect(closest).toBeLessThan(48);
    expect(truck.getComponent(CommandComponent).currentCommand).toBeNull();
    expect(wentBackToWork).toBe(true);
});

test("mining goes on after the map grows to the west", () => {
    start();
    const mine = openForBusiness();
    run(3);
    const { seamTileX, stripMineId } = mine;
    const crystals = scene.world.getEntitiesWith(ResourceNodeComponent).length;
    const { oldWidth } = scene.growMap("west");
    expect(scene.minimap.grid).toBe(scene.terrainRenderer.grid);
    expect(mine.seamTileX).toBe(seamTileX + oldWidth);
    const moved = scene.terrainRenderer.grid.stripMines.find((s) => s.id === stripMineId);
    expect(moved.seamTiles.some((seam) => seam.x === mine.seamTileX && seam.y === mine.seamTileY)).toBe(true);
    expect(scene.world.getEntitiesWith(ResourceNodeComponent)).toHaveLength(crystals);
    const before = steel();
    const left = () => moved.seamTiles.reduce((sum, seam) => sum + seam.amount, 0);
    const leftBefore = left();
    run(180);
    expect(steel()).toBeGreaterThan(before);
    expect(left()).toBe(leftBefore);
});

test("a saved match goes on exactly like the one that kept running", () => {
    start();
    openForBusiness();
    const { x, y } = find(BuildingComponent).getComponent(TransformComponent);
    scene.entityFactory.createPlayerUnit("harvester", x, y + 5 * 48, "factionA");
    run(40);
    const savedMatch = scene.saveMatch();
    const state = () => ({
        resources: scene.match.resources,
        places: [...scene.world.entities].sort((a, b) => a.id - b.id).map((e) => {
            const at = e.getComponent(TransformComponent);
            return [e.id, at.x, at.y];
        }),
        seams: scene.terrainRenderer.grid.stripMines.map((s) => s.seamTiles.map((seam) => seam.amount))
    });
    run(60);
    const expected = JSON.parse(JSON.stringify(state()));
    scene.exit();

    scene = newScene();
    scene.enter({ savedMatch });
    expect(find(MobileMineComponent).getComponent(MobileMineComponent).unpacked).toBe(true);
    expect(find(MobileMineComponent).hasComponent(SpriteComponent)).toBe(true);
    run(60);
    expect(state()).toEqual(expected);
});

test("entering and leaving a match 10 times leaves no system behind", () => {
    for (let i = 0; i < 10; i++) {
        start();
        run(0.4);
        const { world } = scene;
        const systems = world.systems.filter((s) => /Mine|Truck|Harvester|Field|Deploy/.test(s.constructor.name));
        expect(systems).toHaveLength(6);
        scene.exit();
        expect(systems.every((s) => s.destroyed && s.entities.size === 0)).toBe(true);
        expect(world.systems).toHaveLength(0);
        expect(scene.economy).toBeNull();
    }
    expect(document.querySelectorAll("#resource-hud, #match-notice")).toHaveLength(0);
});

test("trucks and harvesters that share one headquarters keep each other moving", () => {
    start();
    openForBusiness();
    const mine = unit("mobile-mine").getComponent(TransformComponent);
    const secondPocket = site().seamPockets?.[1]?.tiles?.[0];
    if (secondPocket) {
        const extraMine = scene.entityFactory.createPlayerUnit("mobile-mine", (secondPocket.x + 0.5) * 48, (secondPocket.y + 0.5) * 48, "factionA");
        order(extraMine);
    }
    const hq = find(BuildingComponent).getComponent(TransformComponent);
    for (let i = 0; i < 4; i++) {
        scene.entityFactory.createPlayerUnit("mine-truck", mine.x + 150 + 100 * (i % 3), mine.y + 150 + 100 * Math.floor(i / 3), "factionA");
    }
    for (let i = 0; i < 2; i++) {
        const harvester = scene.entityFactory.createPlayerUnit("harvester", hq.x - 200 + 200 * i, hq.y + 260, "factionA");
        harvester.getComponent(HarvesterComponent).maxCapacity = 100;
    }
    run(150);
    // The last stretch counts: jams build up slowly
    const { steel: before, crystal } = { ...getFactionResources(scene.match, "factionA") };
    run(90);
    const after = getFactionResources(scene.match, "factionA");
    expect(after.steel - before).toBeGreaterThan(150);
    expect(after.crystal - crystal).toBeGreaterThan(400);
});

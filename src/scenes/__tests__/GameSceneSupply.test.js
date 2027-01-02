/** Fuel in the real match: the mining economy keeps running on it, and the player's buttons work. */

import fs from "fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { FuelComponent, MobileMineComponent, SupplySourceComponent, TransformComponent, UnitComponent } from "../../ecs/index.js";
import { getFactionResources } from "../../game/matchState.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { fuelToken } from "../../ui/SupplyOverlay.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const PLAYERS = [{ faction: "factionA" }, { faction: "factionB" }];

let gameData;
let mapData;
let scene;

beforeAll(async () => {
    const pixels = document.createElement("canvas").getContext("2d").createImageData(1, 1);
    global.ImageData ??= pixels.constructor;
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    mapData = await createCompetitiveGenerator(2, { seed: 5 }).generateMap({ seed: 5 });
}, 30000);

beforeEach(() => {
    const canvas = document.createElement("canvas");
    const stage = new PIXI.Container();
    scene = new GameScene({}, {
        application: {
            stage, view: canvas, renderer: { render: jest.fn() }, layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn()
        },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
    scene.enter({ mapData, seed: 5, players: PLAYERS, playerFaction: "factionA" });
});

afterEach(() => {
    if (scene.world) scene.exit();
});

const run = (seconds) => {
    for (let i = 0; i < seconds * 15; i++) scene.update(1 / 15);
};
const unit = (type) => [...scene.world.entities]
    .find((e) => e.getComponent(UnitComponent)?.unitType === type && e.getComponent(UnitComponent).faction === "factionA");
const notice = () => document.getElementById("match-notice")?.textContent;
const select = (entity) => {
    scene.selectionSystem.clearSelection();
    if (entity) scene.selectionSystem.selectEntity(entity);
};
const unpack = (type) => {
    select(unit(type));
    scene.orderUnpack();
    run(0.2);
};
const centre = () => {
    const { camera } = scene.services;
    return { clientX: camera.screenWidth / 2, clientY: camera.screenHeight / 2, button: 0 };
};

test("a mining truck that is low fills up on its rounds and mining goes on", () => {
    unpack("builder");
    const { x, y } = scene.terrainRenderer.grid.stripMines.find((s) => s.resourceType === "steel").seamTiles.find((s) => !s.depleted);
    const mine = unit("mobile-mine");
    Object.assign(mine.getComponent(TransformComponent), { x: (x + 0.5) * scene.tileMap.tileSize, y: (y + 0.5) * scene.tileMap.tileSize });
    unpack("mobile-mine");
    expect(mine.getComponent(MobileMineComponent).unpacked).toBe(true);
    const fuel = unit("mine-truck").getComponent(FuelComponent);
    fuel.amount = fuel.capacity * 0.3;
    const before = getFactionResources(scene.match, "factionA").steel;
    let lowest = 1;
    for (let i = 0; i < 24; i++) {
        run(5);
        lowest = Math.min(lowest, fuel.level());
    }
    expect(lowest).toBeGreaterThan(0.1);
    expect(fuel.level()).toBeGreaterThan(0.5);
    expect(getFactionResources(scene.match, "factionA").steel).toBeGreaterThan(before);
}, 60000);

test("Refuel and Air drop say what they need, and a click calls the plane", () => {
    // Orders moved onto the unit card (UI03): nothing selected hides #refuel-btn/#air-drop-btn
    expect(document.getElementById("refuel-btn")).toBeNull();
    scene.orderRefuel();
    expect(notice()).toMatch(/Select a vehicle/);
    scene.orderAirDrop();
    expect(notice()).toMatch(/needs a headquarters/);

    const truck = unit("mine-truck");
    select(truck);
    scene.baseControls?.refresh();
    expect(document.getElementById("refuel-btn")).not.toBeNull();
    expect(document.getElementById("air-drop-btn")).not.toBeNull();

    unpack("builder");
    select(truck);
    scene.baseControls?.refresh();
    getFactionResources(scene.match, "factionA").steel = 19;
    document.getElementById("air-drop-btn").click();
    expect(document.getElementById("match-task-bar")?.textContent).toMatch(/click where/i);
    expect(document.getElementById("air-drop-btn")?.getAttribute("aria-pressed")).toBe("true");
    const { x, y } = truck.getComponent(TransformComponent);
    scene.services.camera.screenToWorld = () => ({ x, y });
    scene.selectionSystem.handleLeftMouseDown(centre());
    run(0.2);
    scene.baseControls?.refresh();
    const button = document.getElementById("air-drop-btn");
    expect(notice()).toMatch(/on its way/);
    expect(button.textContent).toMatch(/^Air drop [23]:\d\d$/);
    expect(getFactionResources(scene.match, "factionA").steel).toBe(5);
    button.click();
    expect(notice()).toMatch(/ready in \d+ seconds/);
    run(60);
    const crate = [...scene.world.entities].find((e) => e.getComponent(SupplySourceComponent)?.expiresAt);
    expect(crate).toBeDefined();
    scene.supplyOverlay.render(1);
});

test("right click cancels choosing the place, and does not order the selected units", () => {
    unpack("builder");
    const truck = unit("mine-truck");
    select(truck);
    scene.orderAirDrop();
    scene.selectionSystem.handleRightMouseDown({ ...centre(), button: 2 });
    scene.selectionSystem.handleLeftMouseDown(centre());
    run(0.2);
    expect(scene.match.airDropReadyAt).toBeUndefined();
});

test("the bar turns red when low, and the overlay draws every kind of vehicle", () => {
    expect(fuelToken(0.5)).toBe("status-power-warn");
    expect(fuelToken(0.1)).toBe("status-power-low");
    const truck = scene.entityFactory.createPlayerUnit("supply-truck", 400, 400, "factionA");
    select(truck);
    unit("mine-truck").getComponent(FuelComponent).amount = 0;
    run(1.2);
    expect(document.getElementById("alert-feed")?.textContent ?? "").toMatch(/Vehicles out of fuel|Low on diesel/i);
    scene.supplyOverlay.render(0.5);
});

/** Gate test for EC14 in the real match: herds from the map, the farm's upgrade button, the hunt, saving. */

import fs from "fs";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { Camera } from "../../core/Camera.js";
import { CommandComponent, TransformComponent } from "../../ecs/index.js";
import { AnimalComponent } from "../../ecs/ResourceComponents.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { addFactionResource, getFactionResources } from "../../game/matchState.js";
import { TERRAIN } from "../../map/TileMap.js";
import { GameScene } from "../GameScene.js";

const T = 48;
let gameData;
let mapData;
let scene;
let listeners;

beforeAll(async () => {
    const pixels = document.createElement("canvas").getContext("2d").createImageData(1, 1);
    global.ImageData ??= pixels.constructor;
    const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    mapData = await createCompetitiveGenerator(2, { seed: 5 }).generateMap({ seed: 5 });
}, 30000);

afterEach(() => scene?.exit());

function start(params = {}) {
    listeners = {};
    const canvas = document.createElement("canvas");
    const stage = new PIXI.Container();
    scene = new GameScene({}, {
        application: { stage, view: canvas, renderer: { render: jest.fn() }, layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn() },
        camera: new Camera(stage, 800, 600),
        inputHandler: {
            on: (event, handler) => (listeners[event] ??= []).push(handler),
            off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 })
        },
        gameData,
        textureAtlasManager: null
    });
    scene.enter({ mapData, seed: 5, players: [{ faction: "factionA" }, { faction: "factionB" }], playerFaction: "factionA", ...params });
}
const run = (seconds) => { for (let i = 0; i < seconds * 15; i++) scene.update(1 / 15); };
const wild = () => scene.economy.herds.animalsOf(null);
const place = (entity) => entity.getComponent(TransformComponent);
const food = () => getFactionResources(scene.match, "factionA").food;
const key = (name) => listeners.keydown.forEach((handler) => handler({ key: name }));

test("every start has a herd of moving animals, a farm takes it in, and its button brings the pen", () => {
    start();
    const allHerds = [...(mapData.wildHerds || []), ...(mapData.roamingHerds || [])];
    expect(wild()).toHaveLength(allHerds.reduce((sum, herd) => sum + herd.animalCount, 0));
    const herd = mapData.wildHerds[0];
    let spot = null;
    for (let r = 3; r < 9 && !spot; r++) {
        for (let y = herd.y - r; y <= herd.y + r && !spot; y++) {
            for (let x = herd.x - r; x <= herd.x + r && !spot; x++) {
                if (scene.tileMap.isBuildable(x - 3, y - 3, 9, 9)) spot = { tx: x, ty: y };
            }
        }
    }
    const farm = scene.base.putUp("farm", "factionA", { ...spot, width: 3, height: 3 });
    scene.base.putUp("power", "factionA", { tx: spot.tx - 6, ty: spot.ty, width: 3, height: 3 });
    run(60);
    expect(scene.economy.herds.animalsOf(farm.id).length).toBeGreaterThanOrEqual(4);

    scene.selectionSystem.selectEntity(farm);
    run(1);
    expect(document.querySelector("#farm-status").textContent).toMatch(/Grain Fields. Feeds \d deer/);
    document.querySelector("#farm-upgrade-btn").click();
    run(1);
    expect(document.querySelector("#match-notice").textContent).toContain("doesn't have the materials");
    addFactionResource(scene.match, "factionA", "clean-energy", 1);
    document.querySelector("#farm-upgrade-btn").click();
    run(1);
    expect(document.querySelector("#farm-status").textContent).toContain("2 sheep");
    expect(scene.economy.herds.farms.get(farm.id).pen.tiles.length).toBeGreaterThan(8);

    const animals = scene.world.getEntitiesWith(AnimalComponent).length;
    const savedMatch = scene.saveMatch();
    scene.exit();
    start({ savedMatch });
    expect(scene.world.getEntitiesWith(AnimalComponent)).toHaveLength(animals);
    run(1);
    expect(scene.economy.herds.animalsOf(farm.id).length).toBeGreaterThan(8);
}, 30000);

test("J sends the selected guns hunting, a right click shoots one animal, and an animal is never selected", () => {
    start();
    const [deer] = wild();
    const { x, y } = place(deer);
    key("j");
    expect(document.querySelector("#match-notice").textContent).toContain("with guns");
    const scout = scene.entityFactory.createPlayerUnit("rifle", x - 4 * T, y, "factionA");
    const truck = scene.entityFactory.createPlayerUnit("harvester", x - 6 * T, y, "factionA");
    run(0.1); // only an animal in sight can be clicked (FW06)
    const { selectionSystem, services: { camera } } = scene;
    camera.centerOn(x, y);
    camera.setPosition(camera.targetX, camera.targetY);
    const on = (entity) => ({ clientX: (place(entity).x - camera.x) * camera.scale, clientY: (place(entity).y - camera.y) * camera.scale, timeStamp: 1 });
    selectionSystem.handleLeftMouseDown(on(deer));
    selectionSystem.handleLeftMouseUp(on(deer));
    expect(selectionSystem.selectedEntities.size).toBe(0);

    selectionSystem.selectEntity(scout);
    selectionSystem.selectEntity(truck);
    selectionSystem.handleRightMouseDown(on(deer));
    run(0.1);
    expect(scout.getComponent(CommandComponent).commandTarget.targetId).toBe(deer.id);
    expect(truck.getComponent(CommandComponent).currentCommand).toBeNull();

    const before = food();
    key("j");
    run(90);
    expect(food()).toBeGreaterThan(before);
}, 30000);

test("a building put on young crystals takes them off the map for good", () => {
    start();
    const { economy, tileMap, terrainRenderer: { grid } } = scene;
    const tx = 20;
    let ty = 20;
    while (!tileMap.isBuildable(tx, ty, 3, 3)) ty++;
    const drawn = () => grid.tiles[(ty + 1) * grid.width + tx + 1];
    const ground = drawn();
    economy.addCrystal(tx + 1, ty + 1, { amount: 50 });
    economy.drawCrystal(tx + 1, ty + 1, false);
    expect(drawn()).toBe(TERRAIN.CRYSTAL);
    scene.base.putUp("farm", "factionA", { tx, ty, width: 3, height: 3 });
    run(1);
    expect(drawn()).toBe(ground);
    economy.drawCrystals();
    expect(drawn()).toBe(ground);
});

test("a vehicle that is held up is told by what stands near it, and a press goes there (UI98)", () => {
    start();
    const at = mapData.startingPositions[0];
    const refinery = scene.base.putUp("refinery", "factionA", { tx: at.x, ty: at.y, width: 3, height: 3 });
    const { x, y } = place(refinery);
    scene.economy.clearanceSystem.emitBlockedNotice(scene.playerId, null, { x: x + 3 * T, y }, T, 0);
    const notice = document.querySelector("#match-notice");
    expect(notice.textContent).toMatch(/^A vehicle near your .+ is held up by a traffic jam\.$/);
    scene.shortcuts.goTo({ x: 0, y: 0 });
    notice.click();
    expect(scene.shortcuts.jump).toMatchObject({ x: scene.services.camera.targetX });
    expect(scene.services.camera.targetX).toBeGreaterThan(0);
    expect(document.querySelector("#match-notice")).toBeNull();
});

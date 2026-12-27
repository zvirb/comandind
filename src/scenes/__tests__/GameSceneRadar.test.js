/** Gate test for B08: the radar map is only on the screen while the player has a working radar building. */

import fs from "fs";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { Camera } from "../../core/Camera.js";
import { BuildingComponent, TransformComponent } from "../../ecs/index.js";
import { RADAR_BUILDINGS } from "../../ecs/building/radar.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameScene } from "../GameScene.js";

let gameData;
let mapData;
let scene;

beforeAll(async () => {
    // jsdom doesn't export it, and the minimap draws with it
    const pixels = document.createElement("canvas").getContext("2d").createImageData(1, 1);
    global.ImageData ??= pixels.constructor;
    const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    mapData = await createCompetitiveGenerator(2, { seed: 5 }).generateMap({ seed: 5 });
}, 30000);

afterEach(() => scene.exit());

function start(playerFaction, params = {}) {
    const stage = new PIXI.Container();
    scene = new GameScene({}, {
        application: {
            stage, view: document.createElement("canvas"), renderer: { render: jest.fn() }, layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn()
        },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
    const enemy = playerFaction === "factionA" ? "factionB" : "factionA";
    scene.enter({ mapData, seed: 5, players: [{ faction: playerFaction }, { faction: enemy }], playerFaction, ...params });
    return enemy;
}

const put = (type, faction, tx, ty) => scene.entityFactory.createBuilding(type, tx * 48, ty * 48, faction);
function mapShown(steps = 15) {
    for (let i = 0; i < steps; i++) scene.update(1 / 15);
    scene.render(0);
    return document.getElementById("game-minimap").style.display !== "none";
}

test.each(["factionA", "factionB", "factionC"])("%s: no radar map without a finished radar that has power", (faction) => {
    const enemy = start(faction);
    expect(mapShown()).toBe(false);

    put("power-adv", enemy, 60, 60);
    put("radar", enemy, 64, 60);
    expect(mapShown()).toBe(false);

    const radar = put("radar", faction, 24, 20);
    expect(mapShown()).toBe(false); // no power
    const plant = put("power-adv", faction, 20, 20);
    expect(mapShown()).toBe(true);
    radar.getComponent(BuildingComponent).constructing = true; // going up, or being sold
    expect(mapShown(0)).toBe(false);
    radar.getComponent(BuildingComponent).constructing = false;
    expect(mapShown()).toBe(true);
    scene.world.removeEntity(plant);
    expect(mapShown()).toBe(false);
});

test("losing one of two radars keeps the map, losing the last one takes it away, and a hidden map takes no drag", () => {
    start("factionA");
    put("power-adv", "factionA", 20, 20);
    const radars = [put("radar", "factionA", 24, 20), put("radar", "factionA", 24, 24)];
    expect(mapShown()).toBe(true);
    scene.world.removeEntity(radars[0]);
    expect(mapShown()).toBe(true);
    scene.minimap.dragging = true;
    scene.progress.sell(radars[1]);
    expect(mapShown(1)).toBe(false);
    expect(scene.minimap.dragging).toBe(false);
});

test("a saved match comes back with its radar map", () => {
    start("factionA");
    put("power-adv", "factionA", 20, 20);
    put("radar", "factionA", 24, 20);
    expect(mapShown()).toBe(true);
    const savedMatch = scene.saveMatch();
    scene.exit();
    start("factionA", { savedMatch });
    expect(mapShown()).toBe(true);
});

test("an enemy that drives up to the base is spotted: a ping, a sound and a mark on the map", () => {
    start("factionA");
    scene.services.audio = { play: jest.fn(), leaveMatch: jest.fn() };
    put("power-adv", "factionA", 20, 20);
    put("radar", "factionA", 24, 20);
    const enemy = scene.entityFactory.createUnit("scout", 60 * 48, 60 * 48, "factionB");
    expect(mapShown()).toBe(true);
    expect(scene.contacts.shows(enemy)).toBe(false);
    expect(scene.contacts.pings).toEqual([]);
    Object.assign(enemy.getComponent(TransformComponent), { x: 27 * 48, y: 20 * 48 });
    expect(mapShown()).toBe(true);
    expect(scene.contacts.shows(enemy)).toBe(true);
    expect(scene.contacts.pings).toHaveLength(1);
    expect(scene.services.audio.play).toHaveBeenCalledWith("ui-radar");
});

test("each side's own 1950s radar counts too", () => {
    expect([...RADAR_BUILDINGS].sort()).toEqual(["fire-control-station", "listening-post", "radar", "radar-station"]);
});

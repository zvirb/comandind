/** Integration tests for M16 inside GameScene: HUD clock, RadarContacts, Always day, and save/load. */

import fs from "fs";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { Camera } from "../../core/Camera.js";
import { BuildingComponent, TransformComponent } from "../../ecs/index.js";
import { getRoundSteps } from "../../game/dayNight.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameScene } from "../GameScene.js";

let gameData;
let mapData;
let scene;

beforeAll(async () => {
    const pixels = document.createElement("canvas").getContext("2d").createImageData(1, 1);
    global.ImageData ??= pixels.constructor;
    const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    mapData = await createCompetitiveGenerator(2, { seed: 7 }).generateMap({ seed: 7 });
}, 30000);

afterEach(() => {
    if (scene) scene.exit();
    scene = null;
});

function start(params = {}) {
    const stage = new PIXI.Container();
    scene = new GameScene({}, {
        application: {
            stage,
            view: document.createElement("canvas"),
            renderer: { render: jest.fn() },
            layers: { terrain: new PIXI.Container(), effects: new PIXI.Container() },
            addToLayer: jest.fn()
        },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
    scene.enter({
        mapData,
        seed: 7,
        players: [{ faction: "factionA" }, { faction: "factionB" }],
        playerFaction: "factionA",
        ...params
    });
    return scene;
}

test("HUD clock updates from day to dusk to midnight and save/load keeps exact time and lighting", () => {
    const timing = getRoundSteps(gameData.rules.dayNight, 15);
    start();

    const clockEl = document.getElementById("day-night-clock");
    expect(clockEl).not.toBeNull();
    expect(clockEl.getAttribute("aria-label")).toContain("05:00 Day · Dusk in 14:00");

    // Jump to midnight via match offset and refresh.
    scene.match.timeOffsetSteps = timing.midnightStep - scene.world.tick;
    scene.dayNight.refreshNow();
    scene.updateResourceHud();
    expect(clockEl.getAttribute("aria-label")).toContain("00:00 Night · Dawn in 3:00");

    // Build a powered enemy base far from starter units (14 tiles from a forward scout).
    const scout = scene.entityFactory.createPlayerUnit("scout", 20.5 * 48, 20.5 * 48, "factionA");
    const powerPlant = scene.entityFactory.createBuilding("power-adv", 34.5 * 48, 20.5 * 48, "factionB");
    const enemyBase = scene.entityFactory.createBuilding("barracks", 37.5 * 48, 20.5 * 48, "factionB");
    powerPlant.getComponent(BuildingComponent).constructing = false;
    enemyBase.getComponent(BuildingComponent).constructing = false;
    powerPlant.getComponent(BuildingComponent).powered = true;
    enemyBase.getComponent(BuildingComponent).powered = true;

    scene.dayNight.refreshNow();
    scene.contacts.look();
    expect(scene.getTileLight(37, 20)).toBeGreaterThanOrEqual(0.5);
    expect(scene.contacts.shows(enemyBase)).toBe(true);
    expect(scout.active).toBe(true);

    // Save at midnight, exit, reload into a fresh scene, verify exact state matches.
    const tickBefore = scene.world.tick;
    const savedText = scene.dayNight.getClock().clockText;
    const savedMatch = scene.saveMatch();
    scene.exit();

    start({ savedMatch });
    expect(scene.world.tick).toBe(tickBefore);
    expect(scene.dayNight.getClock().clockText).toBe(savedText);
    expect(scene.dayNight.getClock().phase).toBe("night");
    expect(scene.getTileLight(37, 20)).toBeGreaterThanOrEqual(0.5);
    expect(scene.getTileLight(5, 5)).toBeLessThan(0.5);

    const restoredScout = [...scene.world.entities].find((e) => e.id === scout.id);
    expect(restoredScout.getComponent(TransformComponent).x).toBeCloseTo(20.5 * 48, 1);
});

test("always-day launch setting keeps full daylight and light = 1 even at midnight steps", () => {
    const timing = getRoundSteps(gameData.rules.dayNight, 15);
    start({ timeOfDay: "day" });

    scene.match.timeOffsetSteps = timing.midnightStep;
    scene.dayNight.refreshNow();
    scene.updateResourceHud();

    expect(scene.dayNight.getClock().phase).toBe("day");
    expect(scene.getTileLight(5, 5)).toBe(1);
    expect(document.getElementById("day-night-clock").getAttribute("aria-label")).toContain("12:00 · Always day");
});

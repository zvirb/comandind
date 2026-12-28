/**
 * Integration test for UI32: starting materials, chosen start position,
 * and DS19 speed chosen in Skirmish Setup actually reach GameScene.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { TransformComponent, UnitComponent } from "../../ecs/index.js";
import { loadHandmadeMapData } from "../../map/mapPool.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { buildMatchLaunchParams, createDefaultSkirmishSetup } from "../../ui/skirmishSetupModel.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});

let gameData;
let scene;

beforeAll(async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

afterEach(() => {
    if (scene?.world) scene.exit();
    scene = null;
});

test("materials, start index, and DS19 speed from Skirmish Setup reach GameScene", () => {
    const setup = createDefaultSkirmishSetup({
        mapId: "four-corners",
        seed: 2026,
        startingMaterials: "plenty",
        speedId: "very-fast"
    });
    setup.slots[0].startIndex = 2; // top-left corner in four-corners
    setup.slots[1].startIndex = 0; // bottom-left corner

    const launch = buildMatchLaunchParams(setup, {
        mapSizes: gameData.rules.mapSizes,
        baseStartingResources: gameData.rules.startingResources
    });
    const mapData = loadHandmadeMapData("four-corners");
    const tileSize = mapData.tileSize;

    const stage = new PIXI.Container();
    const inputHandler = { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) };
    scene = new GameScene({ change: jest.fn(() => Promise.resolve()) }, {
        application: {
            stage,
            view: document.createElement("canvas"),
            renderer: { render: jest.fn() },
            layers: { terrain: new PIXI.Container() },
            addToLayer: jest.fn()
        },
        camera: new Camera(stage, 1280, 720),
        inputHandler,
        gameData,
        textureAtlasManager: null
    });

    scene.enter({ ...launch, mapData });

    expect(scene.match.speed).toBe(1.5);
    expect(scene.match.resources[scene.playerId].steel).toBe(gameData.rules.startingResources.steel * 2);
    expect(scene.match.resources[scene.playerId].concrete).toBe(gameData.rules.startingResources.concrete * 2);
    expect(scene.match.resources[scene.playerId].diesel).toBe(0);

    const playerBuilder = [...scene.world.entities].find((e) => {
        const u = e.getComponent(UnitComponent);
        return u && u.playerId === scene.playerId && u.unitType === "builder";
    });
    expect(playerBuilder).toBeDefined();
    const pos = playerBuilder.getComponent(TransformComponent);
    const expected = mapData.startingPositions[2];
    expect(Math.round(pos.x / tileSize - 0.5)).toBe(expected.x);
    expect(Math.round(pos.y / tileSize - 0.5)).toBe(expected.y);
});

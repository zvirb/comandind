/** The next mission also starts when the last one was won without a headquarters or a builder left. */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { buildCampaignLaunchParams } from "../../campaign/campaignStore.js";
import { Camera } from "../../core/Camera.js";
import { UnitComponent } from "../../ecs/index.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
let scene;

function enter(gameData, params) {
    const stage = new PIXI.Container();
    scene = new GameScene({ change: async () => {} }, {
        application: {
            stage, view: document.createElement("canvas"), renderer: { render: jest.fn() },
            layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn()
        },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
    scene.enter(params);
}

const builders = () => [...scene.world.entities].filter((e) => e.active && !e.destroyed
    && e.getComponent(UnitComponent)?.isBuilder && e.getComponent(UnitComponent).playerId === scene.playerId);

afterEach(() => { if (scene?.world) scene.exit(); });

test("a builder comes with the next mission when none and no headquarters is left", async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    const gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const first = buildCampaignLaunchParams({ campaignId: "un", missionNumber: 1, rules: gameData.rules });
    const mapData = await createCompetitiveGenerator(2, { seed: first.seed, width: 64, height: 64 }).generateMap({ seed: first.seed });
    enter(gameData, { ...first, mapData });
    for (const entity of builders()) scene.world.removeEntity(entity);
    scene.update(1 / 15);
    const carryOver = scene.captureCarryOver();
    scene.exit();

    enter(gameData, buildCampaignLaunchParams({ campaignId: "un", missionNumber: 2, carryOver, rules: gameData.rules }));
    expect(builders()).toHaveLength(1);
}, 120000);

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";
import { tutorialLaunch } from "../../game/Tutorial.js";
import { playTraining } from "../../../.agents/skills/game-check/scripts/play-training.js";

test("UI14 trains from a fresh start to victory using real match orders", async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    const fetchFn = async url => ({ ok: true, json: async () => JSON.parse(fs.readFileSync("public" + url, "utf8")) });
    const gameData = await new GameDataLoader({ fetchFn }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const params = tutorialLaunch(gameData.rules.startingResources);
    const mapData = await createCompetitiveGenerator(2, { seed: params.seed }).generateMap({ seed: params.seed });
    const stage = new PIXI.Container();
    const scene = new GameScene({}, {
        application: { stage, view: document.createElement("canvas"), renderer: { render: jest.fn() },
            layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn() },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData, textureAtlasManager: null
    });
    scene.enter({ ...params, mapData });
    scene.endMatch = jest.fn();
    try {
        const advance = playTraining(scene);
        for (let i = 0; i < 13; i++) {
            expect(scene.tutorial.index).toBe(i);
            advance(i);
        }
        expect(scene.match.paused).toBe(true);
        expect(scene.endMatch).not.toHaveBeenCalled();
        advance(13);
        expect(scene.endMatch).toHaveBeenCalledWith("won", expect.objectContaining({ reason: "tutorial" }));
    } finally {
        scene.exit();
    }
    expect(document.querySelector(".field-training")).toBeNull();
}, 180000);

import fs from "fs";
import * as PIXI from "pixi.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { Camera } from "../../core/Camera.js";
import { DEFAULT_TILE_SIZE } from "../../map/TileMap.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });

test("a match starts, runs and ends with the real data files", async () => {
    const gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    const canvas = document.createElement("canvas");
    const stage = new PIXI.Container();
    const scene = new GameScene({}, {
        application: { stage, view: canvas, renderer: {}, addToLayer: (child) => stage.addChild(child) },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });

    scene.enter();
    expect(scene.projectileSystem.tileSize).toBe(DEFAULT_TILE_SIZE);
    scene.entityFactory.createPlayerUnit("main-tank", 480, 480);
    scene.entityFactory.createUnit("harvester", 480 + 3 * DEFAULT_TILE_SIZE, 480, "factionB");
    for (let i = 0; i < 30; i++) scene.world.update(1 / 15);
    scene.exit();
    expect(scene.world).toBeNull();
});

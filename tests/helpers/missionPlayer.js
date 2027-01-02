/**
 * Plays a campaign mission in the real match without drawing, with the same
 * orders that a player's clicks give. Not a test itself: the mission tests use it.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../src/core/Camera.js";
import { GameDataLoader } from "../../src/rendering/GameDataLoader.js";
import { GameScene } from "../../src/scenes/GameScene.js";
import { buildCampaignLaunchParams } from "../../src/campaign/campaignStore.js";
import { buildStartingMap } from "../../src/campaign/missions/index.js";
import { MissionHands } from "./missionHands.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });

let gameData;

export async function loadMissionData() {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    gameData ??= await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    return gameData;
}

function createScene() {
    const stage = new PIXI.Container();
    return new GameScene({}, {
        application: {
            stage, view: document.createElement("canvas"), renderer: { render: jest.fn() },
            layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn()
        },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
}

export class MissionPlayer extends MissionHands {
    static async start({ campaignId, missionNumber, difficulty = "normal", carryOver = null }) {
        await loadMissionData();
        const params = buildCampaignLaunchParams({ campaignId, missionNumber, difficulty, carryOver, rules: gameData.rules });
        const mapData = carryOver ? null : buildStartingMap(params.mission);
        const scene = createScene();
        scene.enter({ ...params, mapData, ...(mapData && { biome: mapData.biome, seed: mapData.metadata.seed }) });
        return new MissionPlayer(scene);
    }

    static async resume(savedMatch) {
        await loadMissionData();
        const scene = createScene();
        scene.enter({ savedMatch });
        return new MissionPlayer(scene);
    }
}

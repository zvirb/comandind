/**
 * Live GameScene integration test for SkirmishMatchAI (AI02, AI05, AI06, AI09, AI10).
 * Verifies a computer AI slot automatically deploys its MCV into an HQ, drives and
 * unpacks its mobile mine onto a solid seam, and queues/places its first power
 * plant while human player units remain untouched.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { BuildingComponent, MobileMineComponent, TransformComponent, UnitComponent } from "../../ecs/index.js";
import { addFactionResource } from "../../game/matchState.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});
const STEP = 1 / 15;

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

afterEach(() => {
    if (scene?.world) scene.exit();
});

function createScene() {
    const canvas = document.createElement("canvas");
    const stage = new PIXI.Container();
    return new GameScene({}, {
        application: {
            stage,
            view: canvas,
            renderer: { render: jest.fn() },
            layers: { terrain: new PIXI.Container() },
            addToLayer: jest.fn()
        },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
}

test("live Skirmish AI deploys MCV, unpacks mobile mine, and builds a power plant without touching human units", () => {
    scene = createScene();
    scene.enter({
        mapData,
        seed: 5,
        players: [
            { faction: "factionA", isHuman: true, aiDifficulty: null },
            { faction: "factionB", isHuman: false, aiDifficulty: "normal" }
        ],
        playerFaction: "factionA"
    });
    expect(scene.skirmishAI).not.toBeNull();
    expect(scene.skirmishAI.activeCount).toBe(1);

    const humanBuilder = [...scene.world.entities].find((e) => {
        const u = e.getComponent(UnitComponent);
        return u?.faction === "factionA" && u.unitType === "builder";
    });
    const humanStartX = humanBuilder.getComponent(TransformComponent).x;
    const humanStartY = humanBuilder.getComponent(TransformComponent).y;

    // Give the AI enough starting material headroom to finish a power plant quickly on any seed.
    addFactionResource(scene.match, "factionB", "steel", 40);
    addFactionResource(scene.match, "factionB", "concrete", 40);

    const run = (seconds) => {
        for (let i = 0; i < seconds * 15; i++) scene.update(STEP);
    };

    run(60);

    const aiBuildings = [...scene.world.entities]
        .filter((e) => e.active && e.getComponent(BuildingComponent)?.faction === "factionB")
        .map((e) => e.getComponent(BuildingComponent).buildingType);
    expect(aiBuildings.some((id) => id === "hq" || id === "command-trailer")).toBe(true);
    expect(aiBuildings.some((id) => id === "power" || id === "generator-pit")).toBe(true);

    // Check that AI mobile mine unpacked (or moved toward the seam).
    const aiMine = [...scene.world.entities].find((e) => {
        const u = e.getComponent(UnitComponent);
        return u?.faction === "factionB" && u.unitType === "mobile-mine";
    });
    expect(aiMine).toBeDefined();
    expect(aiMine.getComponent(MobileMineComponent).unpacked).toBe(true);

    // Human builder stayed untouched under player control.
    expect(humanBuilder.active).toBe(true);
    expect(humanBuilder.getComponent(TransformComponent).x).toBe(humanStartX);
    expect(humanBuilder.getComponent(TransformComponent).y).toBe(humanStartY);
    const humanBuildings = [...scene.world.entities]
        .filter((e) => e.active && e.getComponent(BuildingComponent)?.faction === "factionA");
    expect(humanBuildings).toHaveLength(0);
});

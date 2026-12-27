/**
 * A computer player in a real match without drawing (AI18): it builds, trains and
 * attacks by itself. One map is played here; more with
 * `AI_SEEDS=1,2,3,4,5 npx jest GameSceneAIMatch`.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { BuildingComponent, UnitComponent } from "../../ecs/index.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
const STEP = 1 / 15;
const LIMIT_SECONDS = 600;
const FACTIONS = ["factionA", "factionB", "factionC"];
const SEEDS = (process.env.AI_SEEDS || "5").split(",").map(Number);

let gameData;
let scene;

beforeAll(async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

afterEach(() => {
    if (scene?.world) scene.exit();
});

async function startMatch(seed, faction, human) {
    const mapData = await createCompetitiveGenerator(2, { seed }).generateMap({ seed });
    const stage = new PIXI.Container();
    scene = new GameScene({}, {
        application: {
            stage, view: document.createElement("canvas"), renderer: { render: jest.fn() },
            layers: { terrain: new PIXI.Container() }, addToLayer: jest.fn()
        },
        camera: new Camera(stage, 800, 600),
        inputHandler: { on: jest.fn(), off: jest.fn(), isAlive: () => true, getMousePosition: () => ({ x: 0, y: 0 }) },
        gameData,
        textureAtlasManager: null
    });
    scene.enter({
        mapData, seed, playerFaction: human,
        players: [{ faction: human, isHuman: true }, { faction, isHuman: false, aiDifficulty: "normal" }]
    });
}

test.each(SEEDS)("map %i: the computer player has a factory and 8 fighting units and attacks within 10 minutes", async (seed) => {
    const faction = FACTIONS[(seed + 2) % 3];
    await startMatch(seed, faction, FACTIONS[(seed + 3) % 3]);
    const orders = jest.spyOn(scene.commandSystem, "enqueue");
    const count = () => {
        const counts = { fighting: 0 };
        for (const entity of scene.world.entities) {
            if (!entity.active) continue;
            const building = entity.getComponent(BuildingComponent);
            const unit = entity.getComponent(UnitComponent);
            if (building?.faction === faction) counts[building.buildingType] = (counts[building.buildingType] || 0) + 1;
            if (unit?.faction === faction && gameData.units.get(unit.unitType)?.weapon) counts.fighting++;
        }
        return counts;
    };
    const attacks = () => orders.mock.calls.filter(([type, , by]) => type === "attack" && by.playerId === faction);
    let counts;
    let seconds = 0;
    do {
        for (let i = 0; i < 150; i++) scene.update(STEP);
        seconds += 10;
        counts = count();
    } while (seconds < LIMIT_SECONDS && !(counts.factory && counts.fighting >= 8 && attacks().length > 0));

    expect(counts.factory).toBe(1);
    expect(counts.fighting).toBeGreaterThanOrEqual(8);
    expect(attacks().length).toBeGreaterThan(0);
    expect(counts).toMatchObject({ barracks: 1, refinery: 1 }); // none of them twice
}, 60000);

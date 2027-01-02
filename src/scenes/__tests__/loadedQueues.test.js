/** E14: the first picture after loading a match, while buildings are making something. */

import fs from "fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { BuildingLookSystem } from "../../rendering/BuildingLookSystem.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { ProductionQueue } from "../../ecs/building/ProductionQueue.js";
import { GameScene } from "../GameScene.js";

let gameData;
let mapData;
let scene;

beforeAll(async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    mapData = await createCompetitiveGenerator(2, { seed: 7 }).generateMap({ seed: 7 });
}, 30000);

afterEach(() => scene?.exit());

function start(params) {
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
    scene.enter({ mapData, seed: 7, players: [{ faction: "factionA" }, { faction: "factionB" }], playerFaction: "factionA", ...params });
}

test("a match saved while both sides train soldiers draws its first picture without an error, and goes on with them", () => {
    start();
    const sides = scene.match.players.map(({ id }) => id);
    for (const side of sides) {
        const barracks = scene.entityFactory.createBuilding("barracks", 60 * 48, 60 * 48, side);
        const order = { itemId: "rifle", category: "unit", payer: barracks.id, costs: gameData.units.get("rifle").costs, buildTimeMs: 5000 };
        expect(scene.base.unitQueueOf(side, "build-infantry").enqueue(order).ok).toBe(true);
    }
    const savedMatch = scene.saveMatch();
    scene.exit();

    start({ savedMatch });
    const look = scene.world.systems.find((system) => system instanceof BuildingLookSystem);
    expect(() => look.render(1)).not.toThrow();
    for (const side of sides) {
        const { queue, unitQueues } = scene.match.construction[side];
        for (const loaded of [queue, ...Object.values(unitQueues)]) expect(loaded).toBeInstanceOf(ProductionQueue);
        expect(unitQueues["build-infantry"]).toMatchObject({ faction: side, producerType: "build-infantry" });
        expect(unitQueues["build-infantry"].items.map(({ itemId }) => itemId)).toEqual(["rifle"]);
    }
});

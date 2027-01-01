/**
 * M42: a match from the map editor has the opponents that were asked for, and they play.
 */
import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { BuildingComponent, UnitComponent } from "../../ecs/index.js";
import { buildEditorLaunchParams, loadEditorPlayChoice, MapEditorModel, saveEditorPlayChoice } from "../../editor/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8")) });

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

function drawnMap(starts = [[12, 12], [84, 60]]) {
    const model = new MapEditorModel({ name: "Two corners", width: 96, height: 72, biome: "temperate" });
    starts.forEach(([x, y], i) => {
        model.paintAt(x, y, { tool: "start", playerSlot: i + 1 });
        model.paintAt(x + 14, y > 36 ? y - 12 : y + 12, { tool: "crystal-green", brushSize: 1 });
    });
    return model.toPlayableMapData();
}

function play(mapData, choice) {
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
    scene.enter(buildEditorLaunchParams(mapData, choice, { seed: 7, baseStartingResources: gameData.rules.startingResources }));
    return scene;
}

const ownedBy = (side, Kind) => [...scene.world.entities]
    .filter((entity) => entity.active)
    .map((entity) => entity.getComponent(Kind))
    .filter((thing) => thing && (thing.playerId ?? thing.faction) === side);

function run(seconds) {
    for (let i = 0; i < seconds * 15; i++) scene.update(1 / 15);
}

test("one player for each start, with the chosen faction and level", () => {
    const map = drawnMap([[12, 12], [84, 60], [84, 12], [12, 60]]);
    const { players, playerCount, playerFaction } = buildEditorLaunchParams(map, { faction: "factionB", opponents: "brutal" }, { seed: 1 });
    expect(playerCount).toBe(4);
    expect(playerFaction).toBe("factionB");
    expect(players.map((p) => p.faction)).toEqual(["factionB", "factionC", "factionA", "factionB"]);
    expect(players.map((p) => p.aiDifficulty)).toEqual([null, "brutal", "brutal", "brutal"]);
    expect(players.map((p) => p.startIndex)).toEqual([0, 1, 2, 3]);
    expect(new Set(players.map((p) => p.team)).size).toBe(4);
    expect(new Set(players.map((p) => p.colorIndex)).size).toBe(4);
});

test("the choice is remembered, and is Normal at first or if what was kept makes no sense", () => {
    window.localStorage.clear();
    expect(loadEditorPlayChoice().opponents).toBe("normal");
    saveEditorPlayChoice({ faction: "factionC", opponents: "none" });
    expect(loadEditorPlayChoice()).toEqual({ faction: "factionC", opponents: "none" });
    window.localStorage.setItem("cit.editor.play", "{\"opponents\":\"open\"");
    expect(loadEditorPlayChoice().opponents).toBe("normal");
});

test("the level reaches the match, and the opponent builds within four minutes", () => {
    play(drawnMap(), { faction: "factionC", opponents: "hard" });
    expect(scene.playerFaction).toBe("factionC");
    expect(scene.skirmishAI.controllers).toHaveLength(1);
    const [{ playerId }] = scene.skirmishAI.controllers;
    expect(scene.match.players.find((p) => p.id === playerId).aiDifficulty).toBe("hard");
    run(240);
    expect(ownedBy(playerId, BuildingComponent).length).toBeGreaterThanOrEqual(2);
}, 120000);

test("without opponents the match starts, goes on, and nobody else is there", () => {
    play(drawnMap(), { faction: "factionA", opponents: "none" });
    run(20);
    expect(scene.skirmishAI?.controllers ?? []).toHaveLength(0);
    expect(ownedBy(scene.playerId, UnitComponent).length).toBeGreaterThan(0);
    expect(ownedBy("player2", UnitComponent)).toHaveLength(0);
    expect(scene.ending).toBeFalsy();
}, 60000);

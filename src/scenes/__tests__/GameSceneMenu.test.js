/**
 * Integration tests for UI10: in-match menu, Escape order, End key removal,
 * failed-save safety, and deterministic save/restore state hash.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { hashSimState } from "../../core/fixedPoint.js";
import * as saveStore from "../../core/saveStore.js";
import { loadHandmadeMapData } from "../../map/mapPool.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { closeTopDialog } from "../../ui/kit/dialog.js";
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
    jest.restoreAllMocks();
    if (scene?.world) scene.exit();
    scene = null;
    while (closeTopDialog()) { /* drain */ }
    document.body.replaceChildren();
});

function createScene() {
    const stage = new PIXI.Container();
    const handlers = new Map();
    const inputHandler = {
        on: jest.fn((event, fn) => {
            if (!handlers.has(event)) handlers.set(event, []);
            handlers.get(event).push(fn);
        }),
        off: jest.fn(),
        isAlive: () => true,
        getMousePosition: () => ({ x: 0, y: 0 }),
        emit(event, payload) {
            for (const fn of handlers.get(event) || []) fn(payload);
        }
    };
    const manager = { change: jest.fn(() => Promise.resolve()) };
    const instance = new GameScene(manager, {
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
    return { scene: instance, manager, inputHandler };
}

test("Esc cancels selection before opening menu, pauses SP, and End key does nothing", () => {
    const created = createScene();
    scene = created.scene;
    const mapData = loadHandmadeMapData("four-corners");
    scene.enter({ mapData, seed: 7, playerFaction: "factionA" });

    // End key no longer ends the match
    created.inputHandler.emit("keydown", { key: "End" });
    expect(scene.ending).toBe(false);
    expect(created.manager.change).not.toHaveBeenCalled();

    // Select a unit -> first Escape clears selection without opening menu
    const unit = [...scene.world.entities][0];
    scene.selectionSystem.selectedEntities.add(unit);
    created.inputHandler.emit("keydown", { key: "Escape" });
    expect(scene.selectionSystem.selectedEntities.size).toBe(0);
    expect(document.getElementById("ingame-menu-dialog")).toBeNull();
    expect(scene.match.paused).toBe(false);

    // Second Escape opens menu and pauses single-player match
    created.inputHandler.emit("keydown", { key: "Escape" });
    expect(document.getElementById("ingame-menu-dialog")).not.toBeNull();
    expect(scene.match.paused).toBe(true);

    // Third Escape closes menu and resumes match
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(document.getElementById("ingame-menu-dialog")).toBeNull();
    expect(scene.match.paused).toBe(false);
});

test("failed Save and exit displays plain error and stays inside the match", async () => {
    jest.spyOn(saveStore, "saveMatchSlot").mockRejectedValue(new Error("Could not save match: Quota exceeded."));
    const created = createScene();
    scene = created.scene;
    const mapData = loadHandmadeMapData("four-corners");
    scene.enter({ mapData, seed: 11, playerFaction: "factionA" });

    document.getElementById("menu-btn").click();
    document.getElementById("ingame-menu-save-exit").click();
    await new Promise((r) => setTimeout(r, 20));

    expect(created.manager.change).not.toHaveBeenCalled();
    expect(document.getElementById("ingame-menu-dialog")).not.toBeNull();
    expect(document.querySelector(".ui-dialog__status").textContent).toContain("Quota exceeded");
});

test("saving and restoring a match reproduces the exact same simulation state hash", () => {
    const createdA = createScene();
    const mapData = loadHandmadeMapData("four-corners");
    createdA.scene.enter({ mapData, seed: 33, playerFaction: "factionA" });
    for (let i = 0; i < 10; i++) createdA.scene.update(1 / 15);
    const savedJson = createdA.scene.saveMatch();
    const expectedHash = hashSimState(createdA.scene.world);
    createdA.scene.exit();

    const createdB = createScene();
    scene = createdB.scene;
    createdB.scene.enter({ savedMatch: savedJson });
    expect(hashSimState(createdB.scene.world)).toBe(expectedHash);
});

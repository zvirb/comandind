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
    createdA.scene.services.camera.zoom(0.6);
    const savedJson = createdA.scene.saveMatch();
    const expectedGround = createdA.scene.tileMap.ground.toJSON();
    const expectedHash = hashSimState(createdA.scene.world);
    createdA.scene.exit();

    const createdB = createScene();
    scene = createdB.scene;
    createdB.scene.enter({ savedMatch: savedJson });
    expect(createdB.scene.tileMap.ground.toJSON()).toEqual(expectedGround);
    expect(hashSimState(createdB.scene.world)).toBe(expectedHash);
    expect(createdB.scene.services.camera.scale).toBeCloseTo(0.6); // the player's view comes back too
});

test("periodic 5-minute autosave triggers without altering sim hash and saves on pagehide (UI20)", async () => {
    const autosaveSpy = jest.spyOn(saveStore, "saveAutosave").mockResolvedValue({ id: "autosave-1", kind: "autosave" });
    const stashSpy = jest.spyOn(saveStore, "stashUnloadAutosave").mockReturnValue(true);

    const mapData = loadHandmadeMapData("four-corners");
    const created = createScene();
    scene = created.scene;
    scene.enter({ mapData, seed: 42, playerFaction: "factionA" });

    // Before 5 minutes -> no periodic autosave
    scene.world.simTimeMs = saveStore.AUTOSAVE_INTERVAL_MS - 1000;
    scene.update(1 / 15);
    expect(autosaveSpy).not.toHaveBeenCalled();

    // Crossing 5 minutes -> capture baseline hash before autosave triggers, compare against control scene
    const snapshotBeforeAutosave = scene.saveMatch();
    scene.world.simTimeMs = saveStore.AUTOSAVE_INTERVAL_MS;
    scene.update(1 / 15);
    await new Promise((r) => setTimeout(r, 15));
    expect(autosaveSpy).toHaveBeenCalledTimes(1);
    expect(autosaveSpy.mock.calls[0][0].reason).toBe("periodic");
    const hashAfterAutosaveTick = hashSimState(scene.world);

    // pagehide triggers close autosave stash with exact deterministic payload
    window.dispatchEvent(new Event("pagehide"));
    expect(stashSpy).toHaveBeenCalledTimes(1);
    const savedPayload = stashSpy.mock.calls[0][0].payload;
    scene.exit();

    // Control world advancing the identical tick without autosaving must match hash identically
    const control = createScene();
    scene = control.scene;
    control.scene.enter({ savedMatch: snapshotBeforeAutosave });
    control.scene.nextAutosaveSimMs = Number.POSITIVE_INFINITY;
    control.scene.world.simTimeMs = saveStore.AUTOSAVE_INTERVAL_MS;
    control.scene.update(1 / 15);
    expect(hashSimState(control.scene.world)).toBe(hashAfterAutosaveTick);
    control.scene.exit();

    const createdRestored = createScene();
    scene = createdRestored.scene;
    createdRestored.scene.enter({ savedMatch: savedPayload });
    expect(hashSimState(createdRestored.scene.world)).toBe(hashAfterAutosaveTick);
});

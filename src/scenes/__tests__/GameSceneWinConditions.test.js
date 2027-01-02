/**
 * Integration tests for GM02 (Q24): GameScene win/lose detection and surrender dialog flow.
 */

import fs from "node:fs";
import * as PIXI from "pixi.js";
import { Camera } from "../../core/Camera.js";
import { SCENES } from "../../core/SceneManager.js";
import { BuildingComponent, HealthComponent, UnitComponent } from "../../ecs/index.js";
import { GameDataLoader } from "../../rendering/GameDataLoader.js";
import { GameScene } from "../GameScene.js";

const readData = async (url) => ({
    ok: true,
    json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
});
const STEP = 1 / 15;

let gameData;
let scene;

beforeAll(async () => {
    global.ImageData ??= document.createElement("canvas").getContext("2d").createImageData(1, 1).constructor;
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
});

afterEach(() => {
    if (scene?.world) scene.exit();
    scene = null;
});

function createScene(manager = { change: jest.fn(() => Promise.resolve()) }) {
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

function clearAndSeed(instance, factionEntities) {
    for (const e of [...instance.world.entities]) {
        instance.world.removeEntity(e);
    }
    instance.participatingSides.clear();
    for (const spec of factionEntities) {
        if (spec.kind === "building") {
            instance.entityFactory.createBuilding(spec.type, spec.x, spec.y, spec.faction);
        } else {
            instance.entityFactory.createUnit(spec.type, spec.x, spec.y, spec.faction);
        }
        instance.participatingSides.add(spec.faction);
    }
}

function killMatching(instance, predicate) {
    for (const entity of instance.world.entities) {
        if (predicate(entity)) {
            const hp = entity.getComponent(HealthComponent);
            hp.currentHealth = 0;
            hp.isDead = true;
            entity.active = false;
        }
    }
}

describe("GameScene win/lose conditions and surrender (GM02)", () => {
    test.each([
        ["destroy-hq", "factionB", "won"],
        ["destroy-hq", "factionA", "lost"],
        ["destroy-buildings", "factionB", "won"],
        ["destroy-all", "factionB", "won"]
    ])("%s: eliminating %s transitions to RESULTS with outcome %s", (winCondition, doomed, expectedOutcome) => {
        const created = createScene();
        scene = created.scene;
        scene.enter({
            winCondition,
            playerFaction: "factionA",
            players: [
                { faction: "factionA", isHuman: true },
                { faction: "factionB", isHuman: false }
            ]
        });

        clearAndSeed(scene, [
            { kind: "building", type: "hq", x: 100, y: 100, faction: "factionA" },
            { kind: "building", type: "power", x: 180, y: 100, faction: "factionA" },
            { kind: "unit", type: "rifle", x: 240, y: 100, faction: "factionA" },
            { kind: "building", type: "hq", x: 500, y: 500, faction: "factionB" },
            { kind: "building", type: "power", x: 580, y: 500, faction: "factionB" },
            { kind: "unit", type: "rifle", x: 640, y: 500, faction: "factionB" }
        ]);

        scene.update(STEP);
        expect(created.manager.change).not.toHaveBeenCalled();

        if (winCondition === "destroy-hq") {
            killMatching(scene, (e) => e.getComponent(BuildingComponent)?.faction === doomed && e.getComponent(BuildingComponent).buildingType === "hq");
        } else if (winCondition === "destroy-buildings") {
            killMatching(scene, (e) => e.getComponent(BuildingComponent)?.faction === doomed);
        } else {
            killMatching(scene, (e) => (
                e.getComponent(BuildingComponent)?.faction === doomed
                || e.getComponent(UnitComponent)?.faction === doomed
            ));
        }

        scene.update(STEP);
        expect(created.manager.change).toHaveBeenCalledTimes(1);
        expect(created.manager.change).toHaveBeenCalledWith(
            SCENES.RESULTS,
            expect.objectContaining({
                outcome: expectedOutcome,
                reason: winCondition,
                winCondition
            })
        );
    });

    test("Surrender button opens DS21 dialog, Escape/Keep playing cancel, and confirming Surrender while paused ends match as Defeat", () => {
        const created = createScene();
        scene = created.scene;
        scene.enter({
            winCondition: "destroy-buildings",
            playerFaction: "factionA",
            players: [
                { faction: "factionA", isHuman: true },
                { faction: "factionB", isHuman: false }
            ]
        });
        clearAndSeed(scene, [
            { kind: "building", type: "hq", x: 100, y: 100, faction: "factionA" },
            { kind: "building", type: "hq", x: 500, y: 500, faction: "factionB" }
        ]);

        const menuBtn = document.getElementById("menu-btn");
        expect(menuBtn).not.toBeNull();
        menuBtn.click();

        const surrenderBtn = document.getElementById("surrender-btn");
        expect(surrenderBtn).not.toBeNull();
        expect(surrenderBtn.textContent).toBe("Surrender");

        surrenderBtn.focus();
        // Open dialog and cancel with Keep playing.
        surrenderBtn.click();
        const dialog = document.getElementById("surrender-confirm-dialog");
        expect(dialog).not.toBeNull();
        expect(dialog.textContent).toContain("Surrender this match?");
        expect(document.activeElement.id).toBe("surrender-cancel-btn");
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, cancelable: true }));
        expect(document.activeElement.id).toBe("surrender-confirm-btn");
        document.getElementById("surrender-cancel-btn").click();
        expect(document.activeElement).toBe(surrenderBtn);
        expect(document.getElementById("surrender-confirm-dialog")).toBeNull();
        expect(created.manager.change).not.toHaveBeenCalled();

        // Open dialog and cancel with Escape (closes confirm dialog, leaves menu open).
        surrenderBtn.click();
        expect(document.getElementById("surrender-confirm-dialog")).not.toBeNull();
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
        expect(document.getElementById("surrender-confirm-dialog")).toBeNull();
        expect(created.manager.change).not.toHaveBeenCalled();

        // Confirm Surrender while paused -> unpauses and ends match immediately on next step.
        expect(scene.match.paused).toBe(true);
        document.getElementById("surrender-btn").click();
        document.getElementById("surrender-confirm-btn").click();
        expect(scene.match.paused).toBe(false);

        scene.update(STEP);
        expect(created.manager.change).toHaveBeenCalledWith(
            SCENES.RESULTS,
            expect.objectContaining({
                outcome: "lost",
                reason: "surrender",
                winner: "player2"
            })
        );
    });
});

test("a match with a set end shows the points and ends by them, also after loading a save of the last minute (GM35)", () => {
    const params = {
        playerFaction: "factionA",
        setEndMinutes: 30,
        players: [{ faction: "factionA", isHuman: true }, { faction: "factionB", isHuman: false }]
    };
    const first = createScene();
    scene = first.scene;
    scene.enter(params);
    clearAndSeed(scene, [
        { kind: "building", type: "hq", x: 400, y: 400, faction: "factionA" },
        { kind: "building", type: "power", x: 1400, y: 400, faction: "factionA" },
        { kind: "building", type: "hq", x: 2400, y: 2400, faction: "factionB" }
    ]);
    for (const entity of scene.world.entities) {
        const building = entity.getComponent(BuildingComponent);
        if (building) building.constructing = false;
    }
    const second = 15;
    for (let minute = 20; minute < 30; minute++) {
        scene.world.simTimeMs = minute * 60_000;
        for (let i = 0; i < second; i++) scene.update(STEP);
    }
    expect(document.getElementById("points-board").textContent).toMatch(/^00:59You/);
    expect(scene.match.setEnd.counts).toHaveLength(9);
    const saved = scene.saveMatch();
    scene.exit();

    const again = createScene();
    scene = again.scene;
    scene.enter({ ...params, savedMatch: saved });
    expect(scene.match.setEnd.counts).toHaveLength(9);
    scene.world.simTimeMs = 30 * 60_000;
    for (let i = 0; i < second; i++) scene.update(STEP);
    expect(again.manager.change).toHaveBeenCalledWith(SCENES.RESULTS, expect.objectContaining({
        outcome: "won", reason: "set-end", place: 1, points: expect.objectContaining({ isCounted: true })
    }));
    scene.exit();
    expect(document.getElementById("points-board")).toBeNull();
});

/**
 * Gate tests for E09: WebGL context-loss recovery and hot texture/chunk restoration.
 *
 * Covers:
 * - Simulated WEBGL_lose_context loss & restore during an active single-player match:
 *   - zero console.error calls
 *   - rendering pauses and single-player simulation auto-pauses while lost
 *   - zero lost entities and unchanged hashSimState across context loss and restore
 *   - active TextureAtlasManager pages unload & reload, rebinding AtlasSprite base + team layers in place
 *   - ChunkedTerrainRenderer drops stale chunks and rebuilds visible chunks cleanly
 *   - Minimap re-rasterizes its terrain cache and redraws
 *   - HUD reflects pause/resume and retains resource displays
 *   - post-restore simulation matches an uninterrupted control match tick-for-tick
 * - Manually paused single-player match stays paused after restore
 * - Multiplayer match pauses rendering without auto-pausing simulation
 * - TextureAtlasManager.reloadActivePages ignores released pages
 * - WebGLContextManager.destroy cleans up timers and ignores late events
 */

import fs from "fs";
import * as PIXI from "pixi.js";
import { Application } from "../../core/Application.js";
import { Camera } from "../../core/Camera.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { Entity } from "../../ecs/Entity.js";
import { GameDataLoader } from "../GameDataLoader.js";
import { TextureAtlasManager } from "../TextureAtlasManager.js";
import { WebGLContextManager } from "../WebGLContextManager.js";
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { GameScene } from "../../scenes/GameScene.js";

const TEST_MANIFEST = {
    version: 1,
    pages: [
        { image: "units-0.png", width: 64, height: 64 },
        { image: "buildings-0.png", width: 64, height: 64 },
        { image: "terrain-0.png", width: 64, height: 64 }
    ],
    frames: [
        [0, 0, 0, 16, 16, 0, 0],
        [0, 16, 0, 16, 16, 0, 0],
        [1, 0, 0, 16, 16, 0, 0],
        [2, 0, 0, 16, 16, 0, 0]
    ],
    sprites: {
        "a-main-tank": {
            group: "units",
            size: [16, 16],
            anchor: [0.5, 0.5],
            facings: 1,
            animations: {
                idle: { fps: 10, loop: true, frames: [[0]], team: [[1]] },
                move: { fps: 10, loop: true, frames: [[0]], team: [[1]] }
            }
        },
        "a-hq": {
            group: "buildings",
            size: [16, 16],
            anchor: [0.5, 0.5],
            facings: 1,
            animations: { idle: { fps: 10, loop: true, frames: [[2]] } }
        },
        "terrain-temperate": {
            group: "shared",
            size: [16, 16],
            anchor: [0, 0],
            facings: 1,
            animations: {
                ground: { fps: 1, loop: true, frames: [[3]] }
            }
        }
    }
};

function createSimulatedGl(canvas) {
    let lost = false;
    const textureObj = { id: 1 };
    const bufferObj = { id: 1 };
    const loseContextExt = {
        loseContext() {
            if (lost) return;
            lost = true;
            const event = new Event("webglcontextlost", { cancelable: true });
            canvas.dispatchEvent(event);
            return event;
        },
        restoreContext() {
            if (!lost) return;
            lost = false;
            canvas.dispatchEvent(new Event("webglcontextrestored"));
        }
    };
    const gl = {
        VIEWPORT: 0x0ba2,
        COLOR_CLEAR_VALUE: 0x0c22,
        BLEND: 0x0be2,
        BLEND_SRC_RGB: 0x80c9,
        BLEND_DST_RGB: 0x80c8,
        BLEND_SRC_ALPHA: 0x80cb,
        BLEND_DST_ALPHA: 0x80ca,
        MAX_TEXTURE_IMAGE_UNITS: 0x8872,
        MAX_TEXTURE_SIZE: 0x0d33,
        NO_ERROR: 0,
        drawingBufferWidth: 800,
        drawingBufferHeight: 600,
        isContextLost: () => lost,
        getError: () => 0,
        getExtension: (name) => (lost ? null : name === "WEBGL_lose_context" ? loseContextExt : null),
        getParameter: (param) => {
            if (param === gl.VIEWPORT) return [0, 0, 800, 600];
            if (param === gl.COLOR_CLEAR_VALUE) return [0.1, 0.1, 0.1, 1];
            if (param === gl.BLEND) return true;
            if (param === gl.MAX_TEXTURE_IMAGE_UNITS) return 16;
            if (param === gl.MAX_TEXTURE_SIZE) return 4096;
            return 1;
        },
        viewport: jest.fn(),
        clearColor: jest.fn(),
        enable: jest.fn(),
        disable: jest.fn(),
        blendFuncSeparate: jest.fn(),
        createTexture: jest.fn(() => (lost ? null : textureObj)),
        deleteTexture: jest.fn(),
        createBuffer: jest.fn(() => (lost ? null : bufferObj)),
        deleteBuffer: jest.fn()
    };
    return { gl, loseContextExt };
}

function createHarnessApplication(canvas, textureAtlasManager) {
    const { gl, loseContextExt } = createSimulatedGl(canvas);
    const stage = new PIXI.Container();
    const layers = {
        terrain: new PIXI.Container(),
        buildings: new PIXI.Container(),
        units: new PIXI.Container(),
        effects: new PIXI.Container(),
        ui: new PIXI.Container()
    };
    stage.addChild(layers.terrain, layers.buildings, layers.units, layers.effects, layers.ui);

    const renderSpy = jest.fn();
    const renderer = {
        gl,
        render: renderSpy,
        texture: { managedTextures: [] },
        background: { alpha: 1, color: 0x1a1a1a },
        runners: {
            contextChange: {
                items: new Set(),
                add(item) { this.items.add(item); },
                remove(item) { this.items.delete(item); }
            }
        }
    };
    const pixiApp = {
        canvas,
        stage,
        renderer,
        ticker: {
            started: true,
            stop() { this.started = false; },
            start() { this.started = true; }
        },
        options: { backgroundColor: 0x1a1a1a }
    };

    const application = new Application({ textureAtlasManager });
    application.app = pixiApp;
    application.renderer = renderer;
    application.stage = stage;
    application.view = canvas;
    application.layers = layers;
    application.contextManager = new WebGLContextManager(pixiApp, {
        textureAtlasManager,
        onStageRestore: () => application.invalidateStageAfterRestore(),
        retryDelays: [60_000],
        showUserFeedback: false
    });

    return { application, gl, loseContextExt, renderSpy, pixiApp };
}

async function createAtlasHarness() {
    const loadedUrls = [];
    const unloadedUrls = [];
    const sourcesByUrl = new Map();
    const loadTexture = jest.fn(async (url) => {
        loadedUrls.push(url);
        const source = new PIXI.TextureSource({ width: 64, height: 64 });
        const list = sourcesByUrl.get(url) || [];
        list.push(source);
        sourcesByUrl.set(url, list);
        return new PIXI.Texture({ source });
    });
    const unloadTexture = jest.fn(async (url) => {
        unloadedUrls.push(url);
    });
    const manager = new TextureAtlasManager({
        fetchFn: async () => ({ ok: true, json: async () => TEST_MANIFEST }),
        loadTexture,
        unloadTexture
    });
    await manager.initialize();
    return { manager, loadTexture, unloadTexture, loadedUrls, unloadedUrls, sourcesByUrl };
}

function advance(scene, ticks) {
    for (let i = 0; i < ticks; i++) {
        scene.update(1 / 15);
        scene.render(0.5);
    }
}

let gameData;
let mapData;

beforeAll(async () => {
    const pixels = document.createElement("canvas").getContext("2d").createImageData(1, 1);
    global.ImageData ??= pixels.constructor;
    const readData = async (url) => ({
        ok: true,
        json: async () => JSON.parse(fs.readFileSync(`public${url}`, "utf8"))
    });
    gameData = await new GameDataLoader({ fetchFn: readData }).loadGameData();
    gameData.getPlaceholderTexture = () => PIXI.Texture.EMPTY;
    mapData = await createCompetitiveGenerator(2, { seed: 42, biome: "temperate" }).generateMap({ seed: 42 });
}, 30000);

afterEach(() => {
    document.body.innerHTML = "";
    jest.restoreAllMocks();
});

async function startMatch(params = {}) {
    const canvas = document.createElement("canvas");
    const atlas = await createAtlasHarness();
    await atlas.manager.loadSprites(["a-main-tank", "a-hq", "terrain-temperate"]);
    const harness = createHarnessApplication(canvas, atlas.manager);
    const scene = new GameScene({}, {
        application: harness.application,
        camera: new Camera(harness.application.stage, 800, 600),
        inputHandler: {
            on: jest.fn(),
            off: jest.fn(),
            isAlive: () => true,
            getMousePosition: () => ({ x: 0, y: 0 })
        },
        gameData,
        textureAtlasManager: atlas.manager
    });
    scene.enter({
        mapData,
        seed: 42,
        biome: "temperate",
        playerFaction: "factionA",
        players: [{ faction: "factionA" }, { faction: "factionB" }],
        ...params
    });
    const tank = scene.entityFactory.createPlayerUnit("main-tank", 30 * 48, 30 * 48, "factionA");
    scene.entityFactory.createBuilding("power-adv", 20 * 48, 20 * 48, "factionA");
    scene.entityFactory.createBuilding("radar", 24 * 48, 20 * 48, "factionA");
    scene.entityFactory.createUnit("harvester", 34 * 48, 30 * 48, "factionB");
    return { scene, harness, atlas, tank };
}

describe("WebGL context-loss recovery (E09 gate)", () => {
    test("simulated WEBGL_lose_context restores atlases, chunks, minimap and HUD with zero lost entities, zero console errors, and identical sim hash", async () => {
        const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
        Entity.nextId = 1;
        const control = await startMatch();
        advance(control.scene, 40);
        const expectedHashAt40 = hashSimState(control.scene.world);
        control.scene.exit();
        control.harness.application.contextManager.destroy();

        Entity.nextId = 1;
        const { scene, harness, atlas, tank } = await startMatch();
        const minimapPutSpy = jest.spyOn(scene.minimap.terrainCtx, "putImageData");
        advance(scene, 20);

        const entityIdsBefore = [...scene.world.entities].map((e) => e.id).sort((a, b) => a - b);
        const tickBefore = scene.world.tick;
        const simHashBefore = hashSimState(scene.world);
        const tankSprite = tank.getComponent(
            tank.components.values().next() ? Array.from(tank.components.values()).find((c) => c?.sprite)?.constructor : null
        )?.sprite || harness.application.layers.units.children.find((child) => child.teamLayer);
        const oldBaseSource = tankSprite.texture.source;
        const oldTeamSource = tankSprite.teamLayer.texture.source;
        const chunksBefore = scene.terrainRenderer.stats.rebuilds;
        const minimapPutsBefore = minimapPutSpy.mock.calls.length;

        expect(scene.match.paused).toBe(false);
        expect(chunksBefore).toBeGreaterThan(0);

        // Trigger WebGL context loss
        const lostEvent = harness.loseContextExt.loseContext();
        expect(lostEvent.defaultPrevented).toBe(true);
        expect(harness.application.isContextLost()).toBe(true);
        expect(scene.match.paused).toBe(true);
        expect(scene.pauseButton.textContent).toBe("Resume");
        expect(scene.pauseBanner.style.display).toBe("block");

        // Rendering and simulation must stay frozen while lost
        const rendersBeforeLossLoop = harness.renderSpy.mock.calls.length;
        for (let i = 0; i < 15; i++) {
            scene.update(1 / 15);
            scene.render(0.5);
            harness.application.render(0.5);
        }
        expect(harness.renderSpy.mock.calls.length).toBe(rendersBeforeLossLoop);
        expect(scene.world.tick).toBe(tickBefore);
        expect(hashSimState(scene.world)).toBe(simHashBefore);
        expect([...scene.world.entities].map((e) => e.id).sort((a, b) => a - b)).toEqual(entityIdsBefore);

        // Trigger WebGL context restore and wait for full hot recovery
        harness.loseContextExt.restoreContext();
        await harness.application.contextManager.whenRestored();

        expect(harness.application.isContextLost()).toBe(false);
        expect(harness.pixiApp.ticker.started).toBe(true);
        expect(atlas.unloadTexture).toHaveBeenCalledTimes(3);
        expect(atlas.loadTexture).toHaveBeenCalledTimes(6);

        // Existing AtlasSprite base and team-layer textures point at freshly reloaded TextureSources
        expect(tankSprite.texture.source).not.toBe(oldBaseSource);
        expect(tankSprite.teamLayer.texture.source).not.toBe(oldTeamSource);
        expect(tankSprite.texture.source).toBe(atlas.sourcesByUrl.get("/assets/atlases/units-0.png")[1]);
        expect(tankSprite.teamLayer.texture.source).toBe(atlas.sourcesByUrl.get("/assets/atlases/units-0.png")[1]);

        // Terrain chunks and minimap bitmap rebuilt cleanly
        expect(scene.terrainRenderer.stats.rebuilds).toBeGreaterThan(chunksBefore);
        expect(minimapPutSpy.mock.calls.length).toBeGreaterThan(minimapPutsBefore);

        // HUD, entities, pause state and simulation hash restored identically
        expect(scene.match.paused).toBe(false);
        expect(scene.pauseButton.textContent).toBe("Pause");
        expect(scene.pauseBanner.style.display).toBe("none");
        expect([...scene.world.entities].map((e) => e.id).sort((a, b) => a - b)).toEqual(entityIdsBefore);
        expect(scene.world.tick).toBe(tickBefore);
        expect(hashSimState(scene.world)).toBe(simHashBefore);

        // Match continues deterministically and matches an uninterrupted 40-tick control run
        advance(scene, 20);
        expect(hashSimState(scene.world)).toBe(expectedHashAt40);
        expect(errorSpy).not.toHaveBeenCalled();

        scene.exit();
        harness.application.contextManager.destroy();
    });

    test("manually paused single-player match remains paused after restore", async () => {
        const { scene, harness } = await startMatch();
        advance(scene, 5);
        scene.togglePause();
        expect(scene.match.paused).toBe(true);

        harness.loseContextExt.loseContext();
        harness.loseContextExt.restoreContext();
        await harness.application.contextManager.whenRestored();

        expect(scene.match.paused).toBe(true);
        expect(scene.pauseButton.textContent).toBe("Resume");

        scene.exit();
        harness.application.contextManager.destroy();
    });

    test("multiplayer match pauses rendering on context loss without auto-pausing simulation", async () => {
        const { scene, harness } = await startMatch({ multiplayer: true });
        advance(scene, 5);
        const tickBefore = scene.world.tick;

        harness.loseContextExt.loseContext();
        expect(harness.application.isContextLost()).toBe(true);
        expect(scene.match.paused).toBe(false);

        const rendersBefore = harness.renderSpy.mock.calls.length;
        scene.update(1 / 15);
        scene.render(0.5);
        harness.application.render(0.5);
        expect(harness.renderSpy.mock.calls.length).toBe(rendersBefore);
        expect(scene.world.tick).toBe(tickBefore + 1);

        harness.loseContextExt.restoreContext();
        await harness.application.contextManager.whenRestored();
        expect(harness.application.isContextLost()).toBe(false);
        expect(scene.match.paused).toBe(false);

        scene.exit();
        harness.application.contextManager.destroy();
    });

    test("TextureAtlasManager.reloadActivePages reloads only active pages and updates AtlasSprite frames in place", async () => {
        const atlas = await createAtlasHarness();
        await atlas.manager.loadSprites(["a-main-tank", "a-hq"]);
        const sprite = atlas.manager.createAnimatedSprite("a-main-tank", "idle", { teamColor: 0x3b82f6 });
        await atlas.manager.releaseOthers(["a-main-tank"]);

        atlas.loadTexture.mockClear();
        atlas.unloadTexture.mockClear();

        const summary = await atlas.manager.reloadActivePages();
        expect(summary.reloadedPages).toBe(1);
        expect(atlas.unloadTexture).toHaveBeenCalledWith("/assets/atlases/units-0.png");
        expect(atlas.loadTexture).toHaveBeenCalledWith("/assets/atlases/units-0.png");
        expect(sprite.texture.source).toBe(atlas.sourcesByUrl.get("/assets/atlases/units-0.png")[1]);
        sprite.refreshTextures();
        expect(sprite.teamLayer.texture.source).toBe(atlas.sourcesByUrl.get("/assets/atlases/units-0.png")[1]);
        sprite.destroy({ children: true });
    });

    test("WebGLContextManager.destroy clears timers and stops late context events", async () => {
        const canvas = document.createElement("canvas");
        const atlas = await createAtlasHarness();
        const harness = createHarnessApplication(canvas, atlas.manager);
        const lostListener = jest.fn();
        harness.application.onContextLost(lostListener);
        harness.application.contextManager.destroy();

        expect(harness.application.contextManager.memoryMonitorInterval).toBeNull();
        expect(harness.application.contextManager.healthMonitorInterval).toBeNull();
        expect(harness.application.contextManager.restoreRetryTimer).toBeNull();
        expect(harness.application.contextManager.restoreTimeoutTimer).toBeNull();

        canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
        expect(lostListener).not.toHaveBeenCalled();
    });
});

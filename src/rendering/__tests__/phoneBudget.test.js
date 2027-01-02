/**
 * P11 tests: phone picture-set defaults, DPR cap, reduced pools, lazy TensorFlow
 * exclusion, 30 FPS render cap with unchanged 15 Hz sim ticks, 10 s adaptive
 * step-down, TextureAtlasManager picture-set hot-swap, Skirmish setup phone
 * warnings, and WebGL context-loss fallback to the last save.
 */

import * as PIXI from "pixi.js";
import { installDeviceProfile } from "../../core/deviceProfile.js";
import { GameLoop } from "../../core/GameLoop.js";
import { AISystem } from "../../ai/systems/AISystem.js";
import { World } from "../../ecs/World.js";
import { TextureAtlasManager } from "../TextureAtlasManager.js";
import {
    PhoneFrameWatchdog,
    checkPhoneMatchSizeWarning,
    defaultPictureSetForDevice,
    formatPictureMemorySummary,
    isWeakPhone,
    measureMatchPictureMemory,
    minFrameIntervalForCap,
    nextSmallerPictureSet,
    resolveEffectivePictureSet,
    resolveMatchPoolLimits,
    resolvePhoneAntialias,
    resolveRendererResolution
} from "../phoneBudget.js";
import { SkirmishSetupScreen } from "../../ui/SkirmishSetupScreen.js";
import { createDefaultSkirmishSetup } from "../../ui/skirmishSetupModel.js";
import { GameScene } from "../../scenes/GameScene.js";
import { SCENES } from "../../core/SceneManager.js";

function makeManifest(pictureSet, pageImage, width = 512, height = 512) {
    return {
        version: 1,
        ...(pictureSet !== "ultra" ? { pictureSet } : {}),
        pages: [{ image: pageImage, width, height }],
        frames: [[0, 0, 0, 16, 16, 0, 0]],
        sprites: {
            "a-main-tank": {
                group: "units",
                size: [16, 16],
                anchor: [0.5, 0.5],
                facings: 1,
                animations: { idle: { fps: 10, loop: true, frames: [[0]] } }
            }
        }
    };
}

function makeFakeTexture(tag) {
    const source = new PIXI.TextureSource({ width: 64, height: 64, label: tag });
    return new PIXI.Texture({ source });
}

function setPhoneViewport(coarse = true, width = 863, height = 360) {
    const origMatchMedia = window.matchMedia;
    const origInnerW = window.innerWidth;
    const origInnerH = window.innerHeight;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: height });
    window.matchMedia = jest.fn((query) => ({
        matches: coarse && query.includes("coarse"),
        media: query,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn()
    }));
    const profile = installDeviceProfile({ win: window, doc: document, setting: "auto" });
    return () => {
        profile.destroy?.();
        window.matchMedia = origMatchMedia;
        Object.defineProperty(window, "innerWidth", { configurable: true, value: origInnerW });
        Object.defineProperty(window, "innerHeight", { configurable: true, value: origInnerH });
    };
}

describe("P11 phoneBudget pure rules", () => {
    test("selects Low for phones, Very low for <= 4 GB phones, Ultra elsewhere, and respects overrides", () => {
        expect(isWeakPhone({ layout: "phone", deviceMemory: 4 })).toBe(true);
        expect(isWeakPhone({ layout: "phone", deviceMemory: 2 })).toBe(true);
        expect(isWeakPhone({ layout: "phone", deviceMemory: 8 })).toBe(false);
        expect(isWeakPhone({ layout: "phone", deviceMemory: null })).toBe(false);
        expect(isWeakPhone({ layout: "computer", deviceMemory: 2 })).toBe(false);

        expect(defaultPictureSetForDevice({ layout: "computer", deviceMemory: 4 })).toBe("ultra");
        expect(defaultPictureSetForDevice({ layout: "tablet", deviceMemory: 4 })).toBe("ultra");
        expect(defaultPictureSetForDevice({ layout: "phone", deviceMemory: 8 })).toBe("low");
        expect(defaultPictureSetForDevice({ layout: "phone", deviceMemory: null })).toBe("low");
        expect(defaultPictureSetForDevice({ layout: "phone", deviceMemory: 4 })).toBe("very-low");

        expect(resolveEffectivePictureSet({ layout: "phone", deviceMemory: 4, settingPictureSet: "auto" })).toBe("very-low");
        expect(resolveEffectivePictureSet({ layout: "phone", deviceMemory: 4, settingPictureSet: "high" })).toBe("high");
        expect(resolveEffectivePictureSet({ layout: "phone", deviceMemory: 4, settingPictureSet: "low", urlPictureSet: "ultra" })).toBe("ultra");
        expect(resolveEffectivePictureSet({ layout: "phone", deviceMemory: 8, settingPictureSet: "bogus" })).toBe("low");
    });

    test("caps renderer DPR to 2 on phones and 1.5 on weak phones while leaving desktop uncapped", () => {
        expect(resolveRendererResolution({ layout: "computer", deviceMemory: 4, devicePixelRatio: 3 })).toBe(3);
        expect(resolveRendererResolution({ layout: "tablet", deviceMemory: 4, devicePixelRatio: 2.5 })).toBe(2.5);
        expect(resolveRendererResolution({ layout: "phone", deviceMemory: 8, devicePixelRatio: 3 })).toBe(2);
        expect(resolveRendererResolution({ layout: "phone", deviceMemory: 8, devicePixelRatio: 1.75 })).toBe(1.75);
        expect(resolveRendererResolution({ layout: "phone", deviceMemory: 4, devicePixelRatio: 3 })).toBe(1.5);
        expect(resolveRendererResolution({ layout: "phone", deviceMemory: 4, devicePixelRatio: 1 })).toBe(1);

        expect(resolvePhoneAntialias({ layout: "computer" })).toBe(true);
        expect(resolvePhoneAntialias({ layout: "phone" })).toBe(false);
    });

    test("reduces pools, disables AI learning, and targets 30 FPS on phones", () => {
        const pc = resolveMatchPoolLimits({ layout: "computer" });
        const phone = resolveMatchPoolLimits({ layout: "phone", deviceMemory: 8 });
        const weak = resolveMatchPoolLimits({ layout: "phone", deviceMemory: 4 });

        expect(pc.enableLearning).toBe(true);
        expect(pc.maxRenderFps).toBe(0);
        expect(phone.enableLearning).toBe(false);
        expect(phone.maxRenderFps).toBe(30);
        expect(phone.maxCachedChunks).toBeLessThan(pc.maxCachedChunks);
        expect(phone.maxEffects).toBeLessThan(pc.maxEffects);
        expect(phone.maxScorches).toBeLessThan(pc.maxScorches);
        expect(phone.smokePuffsPerPatch).toBeLessThan(pc.smokePuffsPerPatch);
        expect(weak.maxCachedChunks).toBeLessThan(phone.maxCachedChunks);
        expect(weak.maxEffects).toBeLessThan(phone.maxEffects);
        expect(weak.maxMapMarks).toBeLessThanOrEqual(phone.maxMapMarks);
    });

    test("measures and formats picture memory summary", () => {
        const atlas = {
            pictureSet: "low",
            manifest: { pages: [{ width: 2048, height: 1024 }, { width: 1024, height: 1024 }] },
            pages: new Map([[0, {}], [1, {}]])
        };
        const terrain = { chunkTiles: 16, grid: { tileSize: 48 }, chunks: new Map([["0,0", {}], ["1,0", {}]]) };
        const renderer = { resolution: 2, width: 863, height: 360, gl: { drawingBufferWidth: 1726, drawingBufferHeight: 720 } };
        const stats = measureMatchPictureMemory({ textureAtlasManager: atlas, terrainRenderer: terrain, renderer });
        expect(stats.pagesLoaded).toBe(2);
        expect(stats.cachedChunks).toBe(2);
        expect(stats.atlasMB).toBeCloseTo((2048 * 1024 * 4 + 1024 * 1024 * 4) / 1e6, 1);
        expect(formatPictureMemorySummary(stats)).toContain("set=low");
        expect(formatPictureMemorySummary(stats)).toContain("dpr=2");
    });

    test("PhoneFrameWatchdog steps down after 10 s below threshold and notifies only once", () => {
        const dog = new PhoneFrameWatchdog({ enabled: true, thresholdFps: 28, durationMs: 10_000, warmupMs: 2000 });
        expect(dog.recordSample({ fps: 20, durationMs: 2000 })).toEqual({ stepDown: false, notify: false });
        for (let i = 0; i < 9; i++) {
            expect(dog.recordSample({ fps: 20, durationMs: 1000 })).toEqual({ stepDown: false, notify: false });
        }
        // Paused or hidden resets the streak
        expect(dog.recordSample({ fps: 20, durationMs: 1000, paused: true })).toEqual({ stepDown: false, notify: false });
        for (let i = 0; i < 9; i++) {
            expect(dog.recordSample({ fps: 20, durationMs: 1000 })).toEqual({ stepDown: false, notify: false });
        }
        expect(dog.recordSample({ fps: 20, durationMs: 1000 })).toEqual({ stepDown: true, notify: true });
        for (let i = 0; i < 10; i++) {
            const res = dog.recordSample({ fps: 18, durationMs: 1000 });
            if (i < 9) expect(res).toEqual({ stepDown: false, notify: false });
            else expect(res).toEqual({ stepDown: true, notify: false });
        }
        expect(nextSmallerPictureSet("ultra")).toBe("high");
        expect(nextSmallerPictureSet("low")).toBe("very-low");
        expect(nextSmallerPictureSet("very-low")).toBeNull();
    });

    test("checkPhoneMatchSizeWarning warns only on phones above 4 sides or 256 tiles", () => {
        expect(checkPhoneMatchSizeWarning({ layout: "computer", activeSides: 8, mapWidth: 512, mapHeight: 512 }).warn).toBe(false);
        expect(checkPhoneMatchSizeWarning({ layout: "phone", activeSides: 4, mapWidth: 256, mapHeight: 256 }).warn).toBe(false);
        const sideWarn = checkPhoneMatchSizeWarning({ layout: "phone", activeSides: 5, mapWidth: 128, mapHeight: 128 });
        expect(sideWarn.warn).toBe(true);
        expect(sideWarn.tooManySides).toBe(true);
        const mapWarn = checkPhoneMatchSizeWarning({ layout: "phone", activeSides: 2, mapWidth: 384, mapHeight: 384 });
        expect(mapWarn.warn).toBe(true);
        expect(mapWarn.tooLargeMap).toBe(true);
    });
});

describe("P11 runtime wiring", () => {
    afterEach(() => {
        document.body.replaceChildren();
    });

    test("AISystem skips TensorFlowManager initialization when enableLearning is false", () => {
        const world = new World();
        const ai = new AISystem(world, { enableLearning: false });
        expect(ai.enableLearning).toBe(false);
        expect(ai.tensorFlowManager).toBeNull();
        expect(ai.isAIInitialized).toBe(true);
        expect(ai.getSystemStatus().tensorFlow).toEqual({ enabled: false, initialized: false, backend: null });
        ai.destroy();
    });

    test("GameLoop caps render calls to 30 FPS on 60 Hz and 120 Hz rAF without changing 15 Hz sim ticks", () => {
        const origRaf = global.requestAnimationFrame;
        const origCancel = global.cancelAnimationFrame;
        global.requestAnimationFrame = () => 1;
        global.cancelAnimationFrame = () => {};

        try {
            for (const stepMs of [1000 / 60, 1000 / 120]) {
                let ticks = 0;
                let renders = 0;
                const loop = new GameLoop(() => { ticks++; }, () => { renders++; }, 15);
                loop.setMaxRenderFPS(30);
                expect(minFrameIntervalForCap(30)).toBeCloseTo(1000 / 34, 4);

                loop.isRunning = true;
                loop.lastTime = 0;
                let t = 0;
                while (t < 2000) {
                    t += stepMs;
                    loop.loop(t);
                }
                loop.stop();
                expect(ticks).toBeGreaterThanOrEqual(29);
                expect(ticks).toBeLessThanOrEqual(31);
                expect(renders).toBeGreaterThanOrEqual(58);
                expect(renders).toBeLessThanOrEqual(62);
            }
        } finally {
            global.requestAnimationFrame = origRaf;
            global.cancelAnimationFrame = origCancel;
        }
    });

    test("TextureAtlasManager.setPictureSet unloads old pages and hot-swaps active AtlasSprite", async () => {
        const manifests = {
            "/assets/atlases/low/manifest.json": makeManifest("low", "low-0.png", 512, 512),
            "/assets/atlases/very-low/manifest.json": makeManifest("very-low", "vl-0.png", 256, 256)
        };
        const textures = {
            "/assets/atlases/low/low-0.png": makeFakeTexture("low"),
            "/assets/atlases/very-low/vl-0.png": makeFakeTexture("very-low")
        };
        const fetchFn = jest.fn(async (url) => (
            manifests[url] ? { ok: true, json: async () => manifests[url] } : { ok: false, status: 404 }
        ));
        const loadTexture = jest.fn(async (url) => textures[url]);
        const unloadTexture = jest.fn(async () => {});
        const manager = new TextureAtlasManager({ fetchFn, loadTexture, unloadTexture, pictureSet: "low" });
        await manager.initialize();
        await manager.loadSprites(["a-main-tank"]);

        const sprite = manager.createAnimatedSprite("a-main-tank", "idle");
        expect(sprite.spriteId).toBe("a-main-tank");
        expect(sprite.texture.source.label).toBe("low");

        const result = await manager.setPictureSet("very-low", { reloadActive: true });
        expect(result).toEqual({ changed: true, pictureSet: "very-low" });
        expect(unloadTexture).toHaveBeenCalledWith("/assets/atlases/low/low-0.png");
        expect(loadTexture).toHaveBeenCalledWith("/assets/atlases/very-low/vl-0.png");
        expect(sprite.rebindAtlas(manager)).toBe(true);
        expect(sprite.texture.source.label).toBe("very-low");
        sprite.destroy({ children: true });
    });

    describe("a change of picture set in the middle of a match (UI98)", () => {
        const url = { low: "/assets/atlases/low/low-0.png", tiny: "/assets/atlases/very-low/vl-0.png" };
        let pages;
        let unloadTexture;
        let manager;
        let release;
        async function start(loadNew) {
            const manifests = {
                "/assets/atlases/low/manifest.json": makeManifest("low", "low-0.png", 512, 512),
                "/assets/atlases/very-low/manifest.json": makeManifest("very-low", "vl-0.png", 256, 256)
            };
            pages = { [url.low]: makeFakeTexture("low"), [url.tiny]: makeFakeTexture("very-low") };
            unloadTexture = jest.fn(async (path) => pages[path].destroy(true));
            manager = new TextureAtlasManager({
                fetchFn: async (path) => (manifests[path] ? { ok: true, json: async () => manifests[path] } : { ok: false, status: 404 }),
                loadTexture: async (path) => (path === url.tiny ? loadNew() : pages[path]),
                unloadTexture,
                pictureSet: "low"
            });
            await manager.initialize();
            await manager.loadSprites(["a-main-tank"]);
        }
        const settle = () => new Promise((resolve) => { setTimeout(resolve, 5); });

        test("the old pictures stay on the screen until the new ones are there, and nothing ever holds a dropped one", async () => {
            await start(() => new Promise((resolve) => { release = () => resolve(pages[url.tiny]); }));
            const sprite = manager.createAnimatedSprite("a-main-tank");
            const shadow = new PIXI.Sprite(manager.getFrameTexture("a-main-tank", "idle"));
            const swap = manager.setPictureSet("very-low", { reloadActive: true });
            await settle();
            expect(unloadTexture).not.toHaveBeenCalled();
            expect(manager.pictureSet).toBe("low");
            expect(sprite.texture.source.destroyed).toBe(false);
            expect(manager.createAnimatedSprite("a-main-tank")).not.toBeNull();

            release();
            expect(await swap).toEqual({ changed: true, pictureSet: "very-low" });
            expect(unloadTexture).toHaveBeenCalledWith(url.low);
            for (const drawn of [sprite, shadow]) {
                expect(drawn.texture.source.label).toBe("very-low");
                expect(drawn.texture.source.style).toBeTruthy();
            }
        });

        test("when the new pictures can't be loaded, the match keeps the ones it has", async () => {
            const silent = jest.spyOn(console, "error").mockImplementation(() => {});
            await start(() => Promise.reject(new Error("offline")));
            const sprite = manager.createAnimatedSprite("a-main-tank");
            expect(await manager.setPictureSet("very-low", { reloadActive: true })).toEqual({ changed: false, pictureSet: "low" });
            expect(unloadTexture).not.toHaveBeenCalledWith(url.low);
            expect(sprite.texture.source.style).toBeTruthy();
            silent.mockRestore();
        });
    });

    test("SkirmishSetupScreen caps phone rows to 4 sides and confirms large matches before starting", () => {
        const restore = setPhoneViewport(true, 863, 360);
        try {
            const onStart = jest.fn();
            const setup = createDefaultSkirmishSetup();
            setup.mapTiles = 384;
            const screen = new SkirmishSetupScreen(setup, {
                factions: [
                    { id: "factionA", name: "UNCC" },
                    { id: "factionB", name: "NALF" }
                ],
                mapSizes: [
                    { players: 2, tiles: 128 },
                    { players: 4, tiles: 256 },
                    { players: 6, tiles: 384 }
                ],
                onStart
            });
            screen.show();

            // Only 4 player rows shown initially + the unlock button row
            expect(document.querySelectorAll("tbody tr[data-slot]").length).toBe(4);
            const moreBtn = [...document.querySelectorAll("button")].find((b) => b.textContent.includes("More sides"));
            expect(moreBtn).toBeTruthy();

            // Warning is visible for 384x384 map
            const warningEl = document.querySelector(".skirmish-phone-warning");
            expect(warningEl.hidden).toBe(false);
            expect(warningEl.textContent).toContain("256 tiles");

            // Unlocking slots 5-8 requires confirming dialog
            moreBtn.click();
            expect(document.getElementById("skirmish-phone-sides-warning")).toBeTruthy();
            [...document.querySelectorAll("#skirmish-phone-sides-warning button")]
                .find((b) => b.textContent.includes("Show 8 sides"))
                .click();
            expect(document.querySelectorAll("tbody tr[data-slot]").length).toBe(8);

            // Starting a 384x384 match requires confirming warning dialog
            screen.startBtn.click();
            expect(onStart).not.toHaveBeenCalled();
            expect(document.getElementById("skirmish-phone-start-warning")).toBeTruthy();
            [...document.querySelectorAll("#skirmish-phone-start-warning button")]
                .find((b) => b.textContent.includes("Start anyway"))
                .click();
            expect(onStart).toHaveBeenCalledTimes(1);

            screen.destroy();
        } finally {
            restore();
        }
    });

    test("GameScene falls back to last save with notice when WebGL context recovery fails", async () => {
        const change = jest.fn(async () => {});
        const savedPayload = JSON.stringify({ meta: { params: {} }, seed: 7 });
        const scene = new GameScene({ change }, {
            application: { renderer: { render: jest.fn() }, stage: new PIXI.Container() },
            loadLatestSavePayload: jest.fn(async () => savedPayload),
            contextRestoreFallbackMs: 0
        });
        scene.world = { tick: 12 };
        scene.match = { paused: false };
        scene.params = { seed: 7, playerFaction: "factionA" };
        scene.contextLost = true;

        const recovered = await scene.recoverFromContextLossViaSave();
        expect(recovered).toBe(true);
        expect(change).toHaveBeenCalledWith(SCENES.LOADING, expect.objectContaining({
            savedMatch: savedPayload,
            _isCrashRecovery: true,
            _recoveryNotice: "Graphics memory was lost; resumed from the last save."
        }));
    });
});

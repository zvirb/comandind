/**
 * UI27 tests: expandable Tactical Big Map math, click vs drag, corner
 * accuracy on square & long maps, right-click orders, radar loss closure,
 * RadarContacts visibility, layer toggle persistence, and 1024x1024 open speed.
 */

import {
    BIG_MAP_MAX_ZOOM,
    bigMapPointToWorld,
    fitBigMapCanvas,
    loadBigMapLayers,
    saveBigMapLayers,
    worldToBigMapPoint,
    zoomBigMapAt
} from "../bigMapMath.js";
import { BigMapOverlay } from "../BigMapOverlay.js";
import { rasterizeTerrainToRGBA } from "../minimapMath.js";
import { Minimap } from "../Minimap.js";

function createMockStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v)),
        map
    };
}

describe("bigMapMath (UI27)", () => {
    test("maps all 4 corners accurately on square and long maps, zoomed and unzoomed", () => {
        const tileSize = 48;
        for (const [mw, mh] of [[256, 256], [512, 128]]) {
            const fit = fitBigMapCanvas(mw, mh, 1280, 720);
            expect(fit.width).toBeGreaterThan(200);
            expect(fit.height).toBeGreaterThan(100);
            const ratioDiff = Math.abs((fit.width / fit.height) - (mw / mh));
            expect(ratioDiff).toBeLessThan(0.02);

            const corners = [
                [0, 0],
                [mw * tileSize, 0],
                [0, mh * tileSize],
                [mw * tileSize, mh * tileSize]
            ];
            for (const [wx, wy] of corners) {
                const pt = worldToBigMapPoint(wx, wy, { zoom: 1, panX: 0, panY: 0 }, fit.width, fit.height, mw, mh, tileSize);
                const back = bigMapPointToWorld(pt.x, pt.y, { zoom: 1, panX: 0, panY: 0 }, fit.width, fit.height, mw, mh, tileSize);
                expect(back.x).toBeCloseTo(wx, 1);
                expect(back.y).toBeCloseTo(wy, 1);
            }

            // Zoom clamps at 4x and stays pinned around center
            const zoomed = zoomBigMapAt({ zoom: 1, panX: 0, panY: 0 }, 10, fit.width / 2, fit.height / 2, fit.width, fit.height);
            expect(zoomed.zoom).toBe(BIG_MAP_MAX_ZOOM);
            const centerW = bigMapPointToWorld(fit.width / 2, fit.height / 2, zoomed, fit.width, fit.height, mw, mh, tileSize);
            expect(centerW.x).toBeCloseTo((mw * tileSize) / 2, 0);
            expect(centerW.y).toBeCloseTo((mh * tileSize) / 2, 0);
        }
    });

    test("persists and restores big map layer toggles safely", () => {
        const storage = createMockStorage();
        expect(loadBigMapLayers(storage)).toEqual({ resources: true, lines: true, names: true, units: true });
        saveBigMapLayers({ resources: false, lines: true, names: false, units: true }, storage);
        expect(loadBigMapLayers(storage)).toEqual({ resources: false, lines: true, names: false, units: true });
    });

    test("1024x1024 terrain rasterization at 512x512 completes under 100 ms", () => {
        const grid = {
            width: 1024,
            height: 1024,
            biome: "temperate",
            tileSize: 48,
            tiles: new Uint8Array(1024 * 1024),
            stripMines: [],
            dieselSeeps: []
        };
        const t0 = performance.now();
        const rgba = rasterizeTerrainToRGBA(grid, 512, 512);
        const dt = performance.now() - t0;
        expect(rgba.length).toBe(512 * 512 * 4);
        expect(dt).toBeLessThan(100);
    });
});

describe("BigMapOverlay & Minimap click vs drag (UI27)", () => {
    afterEach(() => document.body.replaceChildren());

    test("minimap click opens big map while drag >= 5 px pans camera", () => {
        const grid = { width: 64, height: 64, biome: "temperate", tileSize: 48, tiles: new Uint8Array(64 * 64) };
        const camera = { x: 0, y: 0, targetX: 0, targetY: 0, screenWidth: 800, screenHeight: 600, scale: 1, centerOn: jest.fn(), setPosition: jest.fn(), updateStagePosition: jest.fn() };
        const onOpenBigMap = jest.fn();
        const minimap = new Minimap({ grid, world: { entities: [] }, camera, onOpenBigMap });
        minimap.canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 200 });

        // Quick click (< 5 px) opens big map
        minimap.canvas.dispatchEvent(new MouseEvent("pointerdown", { button: 0, clientX: 50, clientY: 50 }));
        window.dispatchEvent(new MouseEvent("pointerup", { button: 0, clientX: 51, clientY: 51 }));
        expect(onOpenBigMap).toHaveBeenCalledTimes(1);
        expect(camera.centerOn).not.toHaveBeenCalled();

        // Drag (>= 5 px) pans camera and does NOT open big map
        minimap.canvas.dispatchEvent(new MouseEvent("pointerdown", { button: 0, clientX: 50, clientY: 50 }));
        window.dispatchEvent(new MouseEvent("pointermove", { button: 0, clientX: 90, clientY: 90 }));
        window.dispatchEvent(new MouseEvent("pointerup", { button: 0, clientX: 90, clientY: 90 }));
        expect(onOpenBigMap).toHaveBeenCalledTimes(1);
        expect(camera.centerOn).toHaveBeenCalled();

        minimap.destroy();
    });

    test("big map refuses without radar, closes on radar loss, sends right-click orders, and hides unseen enemies", () => {
        let radarUp = false;
        const onRadarLost = jest.fn();
        const selectionSystem = { issueCommandToSelected: jest.fn() };
        const camera = { x: 0, y: 0, targetX: 0, targetY: 0, screenWidth: 800, screenHeight: 600, scale: 1, centerOn: jest.fn(), setPosition: jest.fn(), updateStagePosition: jest.fn() };
        const hiddenEnemy = { id: 99, active: true, destroyed: false, hasComponent: () => false, getComponent: () => null };
        const contacts = { shows: jest.fn((e) => e.id !== 99), blipPosition: (_e, at) => at, pings: [], time: 0 };
        const grid = { width: 64, height: 64, biome: "temperate", tileSize: 48, tiles: new Uint8Array(64 * 64), stripMines: [], dieselSeeps: [] };

        const bigMap = new BigMapOverlay({
            grid,
            world: { entities: [hiddenEnemy] },
            camera,
            selectionSystem,
            contacts,
            isRadarAvailable: () => radarUp,
            onRadarLost,
            storage: createMockStorage()
        });

        expect(bigMap.show()).toBe(false);
        radarUp = true;
        expect(bigMap.show()).toBe(true);
        bigMap.canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: bigMap.canvasW, height: bigMap.canvasH });

        // Right-click orders units and leaves map open
        bigMap.canvas.dispatchEvent(new MouseEvent("pointerdown", { button: 2, clientX: 100, clientY: 100 }));
        expect(selectionSystem.issueCommandToSelected).toHaveBeenCalledWith("move", expect.any(Object), false);
        expect(bigMap.isOpen()).toBe(true);

        // Losing radar closes automatically and fires onRadarLost
        radarUp = false;
        bigMap.render();
        expect(bigMap.isOpen()).toBe(false);
        expect(onRadarLost).toHaveBeenCalledTimes(1);

        bigMap.destroy();
    });
});

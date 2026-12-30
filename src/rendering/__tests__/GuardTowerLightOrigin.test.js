/**
 * Regression tests for the guard-tower roof-lamp light origin bug (M72):
 * ensures searchlight cones and lamp flares originate on each tower sprite's
 * roof lamp lens — never at the bottom steel legs / ground footprint anchor —
 * and stay properly separated from structure fire glows when burning.
 */

import fs from "fs";
import path from "path";
import * as PIXI from "pixi.js";
import { createCanvas, loadImage } from "canvas";
import { World } from "../../ecs/World.js";
import { BuildingComponent, SpriteComponent, TransformComponent } from "../../ecs/Component.js";
import { TileMap } from "../../map/TileMap.js";
import {
    TOWER_LAMP_OFFSETS_TILES,
    buildLightState,
    getDayNightClock
} from "../../game/dayNight.js";
import {
    NightLookSystem,
    computeClippedConeReachTiles,
    resolveSourceLampGeometry
} from "../NightLookSystem.js";

const T = 48;

const TOWER_SPRITES = [
    ["guard-tower", "a-1950-guard-tower"],
    ["searchlight-tower", "a-1950-searchlight-tower"],
    ["scaffold-guard-tower", "b-1950-scaffold-guard-tower"],
    ["alpine-guard-tower", "c-1950-alpine-guard-tower"]
];

function makeTower(world, { x, y, buildingType, faction = "factionA", powered = true, burning = false }) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    const b = new BuildingComponent(buildingType, faction, 200);
    b.footprintWidth = T;
    b.footprintHeight = T;
    b.powered = powered;
    b.burning = burning;
    e.addComponent(b);
    e.addComponent(new SpriteComponent(PIXI.Texture.WHITE));
    return world.refreshEntity(e);
}

/**
 * Enable the real `lightMapActive === true` code path inside JSDOM by backing
 * `document.createElement("canvas")` 2D contexts with `node-canvas`.
 */
function installRealCanvasSpy() {
    const origCreateElement = document.createElement.bind(document);
    return jest.spyOn(document, "createElement").mockImplementation((tag, options) => {
        const el = origCreateElement(tag, options);
        if (String(tag).toLowerCase() !== "canvas") return el;
        const backing = createCanvas(el.width || 1, el.height || 1);
        const backingCtx = backing.getContext("2d");
        const syncSize = () => {
            const w = Math.max(1, el.width || 1);
            const h = Math.max(1, el.height || 1);
            if (backing.width !== w) backing.width = w;
            if (backing.height !== h) backing.height = h;
        };
        el.getContext = (type) => {
            if (type !== "2d") return null;
            syncSize();
            return {
                get imageSmoothingEnabled() { return backingCtx.imageSmoothingEnabled; },
                set imageSmoothingEnabled(v) { backingCtx.imageSmoothingEnabled = v; },
                get filter() { return backingCtx.filter; },
                set filter(v) { backingCtx.filter = v; },
                get fillStyle() { return backingCtx.fillStyle; },
                set fillStyle(v) { backingCtx.fillStyle = v; },
                clearRect: (...args) => { syncSize(); return backingCtx.clearRect(...args); },
                fillRect: (...args) => { syncSize(); return backingCtx.fillRect(...args); },
                createImageData: (...args) => { syncSize(); return backingCtx.createImageData(...args); },
                putImageData: (...args) => { syncSize(); return backingCtx.putImageData(...args); },
                drawImage: (...args) => {
                    syncSize();
                    const [src, ...rest] = args;
                    if (src && src._nodeCanvas) return backingCtx.drawImage(src._nodeCanvas, ...rest);
                    return backingCtx.drawImage(src, ...rest);
                },
                createRadialGradient: (...args) => backingCtx.createRadialGradient(...args),
                createLinearGradient: (...args) => backingCtx.createLinearGradient(...args),
                save: () => backingCtx.save(),
                restore: () => backingCtx.restore(),
                beginPath: () => backingCtx.beginPath(),
                moveTo: (...args) => backingCtx.moveTo(...args),
                lineTo: (...args) => backingCtx.lineTo(...args),
                closePath: () => backingCtx.closePath(),
                fill: () => backingCtx.fill()
            };
        };
        el._nodeCanvas = backing;
        return el;
    });
}

describe("Guard tower roof-lamp light origin (M72 regression)", () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    test.each(TOWER_SPRITES)(
        "TOWER_LAMP_OFFSETS_TILES[%s] lands on the bright roof lamp lens in art/buildings/%s/sheet.png",
        async (buildingType, spriteId) => {
            const dir = path.resolve(process.cwd(), "art", "buildings", spriteId);
            const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
            const [w, h] = meta.size;
            const [ax, ay] = meta.anchor;
            const displayScale = meta.displayScale || 1;
            const offset = TOWER_LAMP_OFFSETS_TILES[buildingType];
            expect(offset).toBeDefined();

            const img = await loadImage(path.join(dir, "sheet.png"));
            const canvas = createCanvas(w, h);
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, w, h, 0, 0, w, h);
            const data = ctx.getImageData(0, 0, w, h).data;

            let minOpaqueY = h;
            let maxOpaqueY = 0;
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    if (data[(y * w + x) * 4 + 3] > 32) {
                        if (y < minOpaqueY) minOpaqueY = y;
                        if (y > maxOpaqueY) maxOpaqueY = y;
                    }
                }
            }
            expect(maxOpaqueY).toBeGreaterThan(minOpaqueY);

            const lampPxX = w * ax + (offset.dx * T) / displayScale;
            const lampPxY = h * ay + (offset.dy * T) / displayScale;

            // Must lie strictly in the upper 45% of the drawn tower sprite, far above the steel legs/anchor.
            expect(lampPxY).toBeGreaterThanOrEqual(minOpaqueY);
            expect(lampPxY).toBeLessThanOrEqual(minOpaqueY + (maxOpaqueY - minOpaqueY) * 0.45);
            expect(lampPxY).toBeLessThan(h * ay - 40);

            // At least one bright opaque lamp lens pixel sits within 3 px of the mapped offset.
            const cx = Math.round(lampPxX);
            const cy = Math.round(lampPxY);
            let foundBrightLens = false;
            for (let y = Math.max(0, cy - 3); y <= Math.min(h - 1, cy + 3); y++) {
                for (let x = Math.max(0, cx - 3); x <= Math.min(w - 1, cx + 3); x++) {
                    const o = (y * w + x) * 4;
                    if (data[o + 3] > 200 && data[o] > 220 && data[o + 1] > 220 && data[o + 2] > 200) {
                        foundBrightLens = true;
                        break;
                    }
                }
                if (foundBrightLens) break;
            }
            expect(foundBrightLens).toBe(true);
        }
    );

    test("with active lightmap, all four towers place lamp flares and searchlight cones on the roof with zero glow on the legs", () => {
        installRealCanvasSpy();

        const map = new TileMap({ width: 48, height: 24, tileSize: T });
        const world = new World();
        const towers = [
            makeTower(world, { x: 8.5 * T, y: 12.5 * T, buildingType: "guard-tower", faction: "factionA", powered: true }),
            makeTower(world, { x: 18.5 * T, y: 12.5 * T, buildingType: "searchlight-tower", faction: "factionA", powered: true }),
            makeTower(world, { x: 28.5 * T, y: 12.5 * T, buildingType: "scaffold-guard-tower", faction: "factionB", powered: false }),
            makeTower(world, { x: 38.5 * T, y: 12.5 * T, buildingType: "alpine-guard-tower", faction: "factionC", powered: true })
        ];

        const clock = getDayNightClock(0, { mode: "night", moon: 0 });
        const lighting = buildLightState({
            step: 0,
            mode: "night",
            moon: 0,
            width: map.width,
            height: map.height,
            tileSize: T,
            entities: world.entities,
            tileMap: map
        });
        const dayNight = {
            tileMap: map,
            lighting,
            lastLightSig: "guard-tower-roof-test",
            getTileLight: () => clock.ambientLight
        };

        const look = new NightLookSystem(world, {
            application: { addToLayer: jest.fn() },
            dayNight,
            tileSize: T,
            reducedMotion: true
        });
        world.addSystem(look);
        look.render(1);

        // Confirm the exact in-game lightMapActive === true branch ran.
        expect(look.lightMapSprite).not.toBeNull();
        expect(look.lightMapSprite.visible).toBe(true);

        const visibleSprites = look.sprites.slice(0, look.used).filter((s) => s.visible);

        for (const tower of towers) {
            const bType = tower.getComponent(BuildingComponent).buildingType;
            const kind = bType === "scaffold-guard-tower" ? "flare" : "searchlight";
            const src = lighting.sources.find((s) => s.entityId === tower.id && s.kind === kind);
            expect(src).toBeDefined();

            const lampX = src.x + src.lampDx;
            const lampY = src.y + src.lampDy;

            // Tight roof lens flare sits directly at the roof lamp lens.
            const lensFlare = visibleSprites.find(
                (s) => s.texture === look.glowTexture
                    && Math.hypot(s.x - lampX, s.y - lampY) < 1
            );
            expect(lensFlare).toBeDefined();
            expect(lensFlare.y).toBeLessThan(src.y - 45);

            // Searchlight towers originate their beam cone at the roof lamp housing, not at src.y.
            if (kind === "searchlight") {
                const cone = visibleSprites.find(
                    (s) => s.texture === look.coneTexture
                        && Math.hypot(s.x - lampX, s.y - lampY) < 1
                );
                expect(cone).toBeDefined();
                expect(cone.y).toBeLessThanOrEqual(src.y - 45);
            }

            // No glow or cone sprite may sit near the tower's bottom steel legs / ground anchor.
            const baseSprites = visibleSprites.filter(
                (s) => (s.texture === look.glowTexture || s.texture === look.coneTexture)
                    && Math.hypot(s.x - src.x, s.y - src.y) < 20
            );
            expect(baseSprites).toHaveLength(0);
        }

        look.destroy();
        world.destroy();
    });

    test("360-degree searchlight sweep stays pinned to the roof lamp, clips at cliffs, and separates from fire glow when burning", () => {
        installRealCanvasSpy();

        const map = new TileMap({ width: 32, height: 24, tileSize: T });
        const heights = new Int8Array(32 * 24);
        // Solid +2 cliff wall 3 tiles east of the guard tower at x = 15.
        for (let y = 0; y < 24; y++) {
            for (let x = 15; x < 32; x++) heights[y * 32 + x] = 2;
        }
        map.terrainHeight = heights;
        map.getHeight = (tx, ty) => (tx >= 0 && ty >= 0 && tx < 32 && ty < 24 ? heights[ty * 32 + tx] : 0);

        const world = new World();
        const tower = makeTower(world, { x: 11.5 * T, y: 12.5 * T, buildingType: "guard-tower", faction: "factionA", powered: true });

        const clock = getDayNightClock(0, { mode: "night", moon: 0 });
        const lighting = buildLightState({
            step: 0,
            mode: "night",
            moon: 0,
            width: map.width,
            height: map.height,
            tileSize: T,
            entities: world.entities,
            tileMap: map
        });
        const src = lighting.sources.find((s) => s.entityId === tower.id && s.kind === "searchlight");
        const lampX = src.x + src.lampDx;
        const lampY = src.y + src.lampDy;

        const dayNight = {
            tileMap: map,
            lighting,
            lastLightSig: "sweep-test",
            getTileLight: () => clock.ambientLight
        };
        const look = new NightLookSystem(world, {
            application: { addToLayer: jest.fn() },
            dayNight,
            tileSize: T,
            reducedMotion: false
        });
        world.addSystem(look);

        const sweepTimes = [0, 500, 1000, 1500, 2000, 2500];
        for (const simMs of sweepTimes) {
            world.simTimeMs = simMs;
            look.render(1);
            expect(look.lightMapSprite.visible).toBe(true);

            const angle = simMs / 1600 + src.entityId;
            const coneMaxTiles = src.radius * 1.15;
            const coneTiles = computeClippedConeReachTiles(map, src.x, src.y, src.elevation, angle, coneMaxTiles, T);
            const expected = resolveSourceLampGeometry(src, angle, coneTiles * T, T);

            const cone = look.sprites.slice(0, look.used).find((s) => s.visible && s.texture === look.coneTexture);
            expect(cone).toBeDefined();
            expect(cone.x).toBeCloseTo(lampX, 2);
            expect(cone.y).toBeCloseTo(lampY, 2);
            expect(cone.rotation).toBeCloseTo(expected.beamAngle, 4);
        }

        // Clipping east into the +2 cliff must be strictly shorter than sweeping west over open 0 ground.
        const eastReach = computeClippedConeReachTiles(map, src.x, src.y, src.elevation, 0, src.radius * 1.15, T);
        const westReach = computeClippedConeReachTiles(map, src.x, src.y, src.elevation, Math.PI, src.radius * 1.15, T);
        expect(eastReach).toBeLessThan(westReach);
        expect(eastReach).toBeLessThan(4);

        // When burning, searchlight stays on the roof while fire glow stays on the structure body/base.
        tower.getComponent(BuildingComponent).burning = true;
        const burningLighting = buildLightState({
            step: 0,
            mode: "night",
            moon: 0,
            width: map.width,
            height: map.height,
            tileSize: T,
            entities: world.entities,
            tileMap: map
        });
        dayNight.lighting = burningLighting;
        dayNight.lastLightSig = "burning-sweep-test";
        world.simTimeMs = 0;
        look.render(1);

        const visibleSprites = look.sprites.slice(0, look.used).filter((s) => s.visible);
        const searchCone = visibleSprites.find((s) => s.texture === look.coneTexture);
        const roofFlare = visibleSprites.find((s) => s.texture === look.glowTexture && Math.hypot(s.x - lampX, s.y - lampY) < 1);
        const fireHotspot = visibleSprites.find((s) => s.texture === look.glowTexture && Math.hypot(s.x - src.x, s.y - src.y) < 1);

        expect(searchCone).toBeDefined();
        expect(searchCone.y).toBeCloseTo(lampY, 2);
        expect(roofFlare).toBeDefined();
        expect(fireHotspot).toBeDefined();

        look.destroy();
        world.destroy();
    });
});

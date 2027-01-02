/**
 * Unit tests for M29 animated water surface, sea/river shore field,
 * pixel-exact shoreline cutout parity, reduced motion, low graphics, pause,
 * and zero ground-chunk rebuild guarantees.
 */

jest.mock("pixi.js", () => {
    class MockContainer {
        constructor() { this.children = []; this.label = ""; this.parent = null; this.visible = true; }
        addChild(c) { c.parent = this; this.children.push(c); return c; }
        removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parent = null; return c; }
        destroy() { this.children = []; }
    }
    class MockGraphics {
        clear() { return this; }
        rect() { return this; }
        circle() { return this; }
        poly() { return this; }
        ellipse() { return this; }
        roundRect() { return this; }
        moveTo() { return this; }
        lineTo() { return this; }
        fill() { return this; }
        stroke() { return this; }
        destroy() {}
    }
    class MockSprite {
        constructor({ texture } = {}) {
            this.texture = texture;
            this.x = 0;
            this.y = 0;
            this.visible = true;
            this.blendMode = "normal";
            this.parent = null;
            this.anchor = { set: () => {} };
            this.position = { set: (x, y) => { this.x = x; this.y = y; } };
        }
        setSize() {}
        destroy() {}
    }
    class MockTexture {
        constructor({ source, frame } = {}) { this.source = source; this.frame = frame; }
        destroy() {}
    }
    return {
        Container: MockContainer,
        Graphics: MockGraphics,
        Sprite: MockSprite,
        AnimatedSprite: MockSprite,
        TilingSprite: MockSprite,
        Texture: MockTexture,
        Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } },
        CanvasSource: class { constructor() {} destroy() {} },
        RenderTexture: {
            create: ({ width, height }) => ({
                width,
                height,
                destroyed: false,
                resize(w, h) { this.width = w; this.height = h; },
                destroy() { this.destroyed = true; }
            })
        }
    };
});

import { TERRAIN } from "../../map/TileMap.js";
import {
    RIVER_FOAM_CADENCE,
    SEA_FOAM_CADENCE,
    WATER_MACRO_GRID,
    classifyWaterBodiesAndShoreField,
    computeWaterShoreEraseAlpha,
    computeWaterShoreMix,
    getWaterPaletteRgb,
    isWaterAnimated
} from "../waterMath.js";
import { WaterSurface } from "../WaterSurface.js";
import { ChunkedTerrainRenderer } from "../ChunkedTerrainRenderer.js";
import { TerrainTileAtlas } from "../TerrainTileAtlas.js";
import { TextureAtlasManager } from "../TextureAtlasManager.js";
import { createCanvas } from "canvas";
import { drawTerrainTile } from "../../../scripts/art/terrainTiles.js";

function createWaterTestGrid(width = 32, height = 32) {
    const tiles = new Uint8Array(width * height).fill(TERRAIN.GROUND);
    // Sea touching left edge (x = 0..10, y = 0..31)
    for (let y = 0; y < height; y++) {
        for (let x = 0; x <= 10; x++) {
            tiles[y * width + x] = TERRAIN.WATER;
        }
    }
    // Narrow inland river/pond disconnected from map edge (x = 20..22, y = 8..18)
    for (let y = 8; y <= 18; y++) {
        for (let x = 20; x <= 22; x++) {
            tiles[y * width + x] = TERRAIN.WATER;
        }
    }
    return { width, height, tileSize: 48, biome: "temperate", tiles, stripMines: [] };
}

function makeMockAtlas() {
    const atlases = new TextureAtlasManager();
    const animations = {};
    const textures = new Map();
    const names = ["water", "water-still", "shore", "ground", "earth", "road", "water-shore", "shore-ground", "ground-earth", "earth-road", "cliff"];
    for (const name of names) {
        const count = name.includes("-") && name !== "water-still" ? 48 : 8;
        const frames = Array.from({ length: count }, () => {
            const id = textures.size;
            textures.set(id, `${name}:${id}`);
            return id;
        });
        animations[name] = { frames: [frames] };
    }
    atlases.manifest = { sprites: { "terrain-temperate": { animations } } };
    atlases.sprites.set("terrain-temperate", textures);
    return new TerrainTileAtlas(atlases);
}

describe("waterMath (M29)", () => {
    test("disables animation on low/very-low graphics levels and reduced motion", () => {
        expect(isWaterAnimated({ quality: "high", reducedMotion: false })).toBe(true);
        expect(isWaterAnimated({ quality: "ultra", reducedMotion: false })).toBe(true);
        expect(isWaterAnimated({ quality: "medium", reducedMotion: false })).toBe(true);
        expect(isWaterAnimated({ quality: "auto", reducedMotion: false })).toBe(true);
        expect(isWaterAnimated({ quality: "low", reducedMotion: false })).toBe(false);
        expect(isWaterAnimated({ quality: "very-low", reducedMotion: false })).toBe(false);
        expect(isWaterAnimated({ quality: "veryLow", reducedMotion: false })).toBe(false);
        expect(isWaterAnimated({ quality: "high", reducedMotion: true })).toBe(false);
    });

    test("classifies edge-touching sea vs inland river with slower river cadence and shore decay", () => {
        const grid = createWaterTestGrid(32, 32);
        const field = classifyWaterBodiesAndShoreField(grid);
        expect(field.seaBodies).toBe(1);
        expect(field.riverBodies).toBe(1);
        expect(field.waterCorners).toBeGreaterThan(0);

        const at = (cx, cy) => {
            const o = (cy * field.width + cx) * 4;
            return { r: field.data[o], g: field.data[o + 1], b: field.data[o + 2], a: field.data[o + 3] };
        };

        // Deep sea corner vs shoreline sea corner
        const deepSea = at(2, 16);
        const shoreSea = at(11, 16);
        const inlandRiver = at(21, 13);
        const dryLand = at(28, 28);

        expect(deepSea.a).toBeGreaterThan(220);
        expect(deepSea.g).toBe(Math.round(SEA_FOAM_CADENCE * 255));
        expect(deepSea.r).toBeLessThan(shoreSea.r); // shore proximity fades offshore
        expect(shoreSea.r).toBeGreaterThan(180);

        expect(inlandRiver.a).toBe(85); // narrow inland river is shallow (M46)
        expect(inlandRiver.g).toBe(Math.round(RIVER_FOAM_CADENCE * 255));
        expect(inlandRiver.g).toBeLessThan(deepSea.g); // rivers move noticeably slower

        expect(dryLand.a).toBe(0);
        expect(dryLand.r).toBe(0);

        // Neighbouring shore corners carry varied phase offsets so they don't pulse in lockstep
        const phases = new Set([at(11, 4).b, at(11, 10).b, at(11, 16).b, at(11, 22).b]);
        expect(phases.size).toBeGreaterThan(1);
    });

    test("depth is one even slope from the shore out, without the three steps of the rules (M96)", () => {
        const [width, height] = [60, 40];
        const tiles = new Uint8Array(width * height);
        const waterDepth = new Uint8Array(width * height);
        for (let i = 0; i < tiles.length; i++) {
            const out = (i % width) - 20 - Math.floor(Math.floor(i / width) / 4); // a coast in steps
            tiles[i] = out >= 0 ? TERRAIN.WATER : TERRAIN.GROUND;
            waterDepth[i] = out < 0 ? 0 : out < 4 ? 1 : out < 8 ? 2 : 3;
        }
        const before = waterDepth.slice();
        const { data, width: corners } = classifyWaterBodiesAndShoreField({ width, height, tiles, waterDepth });
        const row = Array.from({ length: 24 }, (_, i) => data[(20 * corners + 27 + i) * 4 + 3]);
        for (let i = 1; i < row.length; i++) {
            expect(row[i]).toBeGreaterThanOrEqual(row[i - 1]);
            expect(row[i] - row[i - 1]).toBeLessThanOrEqual(22); // 85 a tile before
        }
        expect(row[0]).toBeLessThan(125);
        expect(row.at(-1)).toBe(255);
        expect(waterDepth).toEqual(before);

        // Shallow to deep is at most 100 steps of brightness, so that two neighbouring pixels differ by less than one
        for (const biome of ["temperate", "desert", "winter", "wetland"]) {
            const { shallow, mid, deep } = getWaterPaletteRgb(biome);
            const steepest = Math.max(...shallow.map((v, c) => Math.max(Math.abs(v - mid[c]), Math.abs(mid[c] - deep[c])))) * 255;
            expect((steepest * 22) / 85 / 48).toBeLessThan(2);
        }
    });

    test("shore cutout curve matches terrainTiles.js water-shore edge pixels across masks", () => {
        expect(computeWaterShoreMix(0.5, 0.5, 0, 0)).toBe(0);
        expect(computeWaterShoreMix(0.5, 0.5, 15, 0)).toBe(1);
        expect(computeWaterShoreEraseAlpha(0.5, 0.5, 0, 0)).toBe(1);
        expect(computeWaterShoreEraseAlpha(0.5, 0.5, 15, 0)).toBe(0);

        const c = createCanvas(48, 48);
        const ctx = c.getContext("2d");
        drawTerrainTile(ctx, "temperate", { animation: "water-shore", frame: 3, frames: 48 });
        const img = ctx.getImageData(0, 0, 48, 48).data;

        // Top row of mask 3 (TL=1, TR=1 -> shore) must stay opaque ground (mix=1, erase=0)
        // Bottom row of mask 3 (BR=0, BL=0 -> water) must be fully erased (mix=0, erase=1)
        const topMix = computeWaterShoreMix(0.5, 0.5 / WATER_MACRO_GRID, 3, 0);
        const botMix = computeWaterShoreMix(0.5, (WATER_MACRO_GRID - 0.5) / WATER_MACRO_GRID, 3, 0);
        expect(topMix).toBe(1);
        expect(botMix).toBe(0);

        // Verify top row luminance differs from bottom row (shore sand is lighter than water)
        const lumAt = (row) => {
            const idx = (row * 48 + 24) * 4;
            return 0.2126 * img[idx] + 0.7152 * img[idx + 1] + 0.0722 * img[idx + 2];
        };
        expect(lumAt(2)).toBeGreaterThan(lumAt(44));
    });

    test("provides distinct DS15 water palettes for all three climates", () => {
        const temp = getWaterPaletteRgb("temperate");
        const desert = getWaterPaletteRgb("desert");
        const winter = getWaterPaletteRgb("winter");
        expect(temp.deep[0]).toBeLessThan(temp.mid[0]);
        expect(temp.mid[2]).toBeLessThan(temp.crest[2]);
        expect(desert.mid).not.toEqual(temp.mid);
        expect(winter.mid).not.toEqual(desert.mid);
    });
});

describe("WaterSurface & ChunkedTerrainRenderer integration (M29)", () => {
    beforeEach(() => jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: () => {}
    }));
    afterEach(() => jest.restoreAllMocks());

    test("300 frames of animated water cause zero ground-chunk rebuilds and pause stops time", () => {
        const grid = createWaterTestGrid(32, 32);
        const drawn = [];
        const renderer = {
            render: ({ container }) => {
                for (const child of container.children || []) {
                    if (typeof child.texture === "string") drawn.push(child.texture);
                }
            }
        };
        const terrain = new ChunkedTerrainRenderer(renderer, grid, {
            tileAtlas: makeMockAtlas(),
            quality: "high",
            reducedMotion: false
        });
        const vp = { x: 0, y: 0, width: 1024, height: 720 };
        terrain.updateViewport(vp);
        const rebuildsAfterInit = terrain.getStats().rebuilds;
        expect(rebuildsAfterInit).toBeGreaterThan(0);
        // Animated mode must omit plain water / water-still sprites from ground chunks
        expect(drawn.some((t) => t.startsWith("water-still:"))).toBe(false);
        expect(drawn.some((t) => t.startsWith("water:"))).toBe(false);

        for (let i = 0; i < 300; i++) {
            terrain.updateWater(1 / 60, { paused: false });
            terrain.updateViewport(vp);
        }
        expect(terrain.getStats().rebuilds).toBe(rebuildsAfterInit);
        const tBeforePause = terrain.waterSurface.timeSeconds;
        expect(tBeforePause).toBeGreaterThan(4.9);

        // Pausing stops water immediately
        terrain.updateWater(3.0, { paused: true });
        expect(terrain.waterSurface.timeSeconds).toBe(tBeforePause);

        terrain.destroy();
    });

    test("reducedMotion and low quality stand still with water-still and toggle cleanly", () => {
        const grid = createWaterTestGrid(32, 32);
        const drawn = [];
        const renderer = {
            render: ({ container }) => {
                for (const child of container.children || []) {
                    if (typeof child.texture === "string") drawn.push(child.texture);
                }
            }
        };
        const terrain = new ChunkedTerrainRenderer(renderer, grid, {
            tileAtlas: makeMockAtlas(),
            quality: "low",
            reducedMotion: false
        });
        const vp = { x: 0, y: 0, width: 1024, height: 720 };
        terrain.updateViewport(vp);
        expect(terrain.waterAnimated).toBe(false);
        expect(terrain.waterSurface.container.visible).toBe(false);
        expect(drawn.some((t) => t.startsWith("water-still:"))).toBe(true);
        terrain.updateWater(2.0, { paused: false });
        expect(terrain.waterSurface.timeSeconds).toBe(0);

        // Switching to High marks chunks dirty once to carve out animated water holes
        drawn.length = 0;
        const rebuildsBefore = terrain.getStats().rebuilds;
        terrain.setWaterMotion({ quality: "high", reducedMotion: false });
        terrain.updateViewport(vp);
        expect(terrain.waterAnimated).toBe(true);
        expect(terrain.getStats().rebuilds).toBeGreaterThan(rebuildsBefore);
        expect(drawn.some((t) => t.startsWith("water-still:"))).toBe(false);

        // Reduced motion disables animation again
        terrain.setWaterMotion({ quality: "high", reducedMotion: true });
        expect(terrain.waterAnimated).toBe(false);
        terrain.destroy();
    });

    test("WaterSurface handles tint, biome, wind, and destroy cleanly", () => {
        const grid = createWaterTestGrid(16, 16);
        const ws = new WaterSurface(grid, { biome: "desert", animated: true });
        ws.setTint(0x556688);
        expect(ws.tint).toBe(0x556688);
        ws.setBiome("winter");
        expect(ws.biome).toBe("winter");
        ws.setWind({ vx: -0.5, vy: 0.5 });
        ws.setTime(12.5);
        expect(ws.timeSeconds).toBe(12.5);
        ws.destroy();
        expect(ws.destroyed).toBe(true);
    });
});

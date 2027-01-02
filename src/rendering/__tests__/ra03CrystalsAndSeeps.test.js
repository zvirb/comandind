import fs from "node:fs";
import path from "node:path";
import { createCanvas, Image } from "canvas";
import * as PIXI from "pixi.js";
import { TERRAIN } from "../../map/TileMap.js";
import { ChunkedTerrainRenderer, crystalTransformForTile } from "../ChunkedTerrainRenderer.js";
import { StandingLayerSystem, STANDING_LAYER } from "../StandingLayerSystem.js";
import { ResourceFieldSystem, CRYSTAL_VARIANTS } from "../../ecs/economy/ResourceFieldSystem.js";
import { ResourceNodeComponent } from "../../ecs/ResourceComponents.js";
import { TransformComponent, World } from "../../ecs/index.js";

const T = 48;

function loadSheet(spriteId) {
    const dir = path.resolve(process.cwd(), "art/shared", spriteId);
    const meta = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
    const buf = fs.readFileSync(path.join(dir, "sheet.png"));
    const img = new Image();
    img.src = buf;
    const canvas = createCanvas(img.width, img.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    return { meta, img, ctx };
}

function framePixels(sheet, row, col) {
    const [w, h] = sheet.meta.size;
    return sheet.ctx.getImageData(col * w, row * h, w, h).data;
}

function countOpaque(data, threshold = 16) {
    let n = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > threshold) n++;
    return n;
}

function hasOuterEdgeAlpha(data, w, h, threshold = 2) {
    for (let x = 0; x < w; x++) {
        if (data[x * 4 + 3] > threshold) return true;
        if (data[((h - 1) * w + x) * 4 + 3] > threshold) return true;
    }
    for (let y = 0; y < h; y++) {
        if (data[y * w * 4 + 3] > threshold) return true;
        if (data[(y * w + w - 1) * 4 + 3] > threshold) return true;
    }
    return false;
}

function avgColor(data) {
    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 60) {
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
            count++;
        }
    }
    return count > 0 ? { r: r / count, g: g / count, b: b / count, count } : { r: 0, g: 0, b: 0, count: 0 };
}

describe("RA03 3D Cherenkovite & oil seep sprite sheets", () => {
    test("tiberium-field has 12 common + 12 rich stages, 8 diesel-seep frames, 2 glow frames, and 0 clipped cells", () => {
        const sheet = loadSheet("tiberium-field");
        const { size: [w, h], animations } = sheet.meta;
        expect(animations.green.frames).toBe(12);
        expect(animations.blue.frames).toBe(12);
        expect(animations["diesel-seep"].frames).toBe(8);
        expect(animations["glow-green"].frames).toBe(1);
        expect(animations["glow-blue"].frames).toBe(1);

        const rows = Object.keys(animations);
        rows.forEach((name, rowIdx) => {
            const count = animations[name].frames;
            for (let col = 0; col < count; col++) {
                const px = framePixels(sheet, rowIdx, col);
                expect(hasOuterEdgeAlpha(px, w, h)).toBe(false);
                expect(countOpaque(px, 16)).toBeGreaterThan(20);
            }
        });

        // Growth progression: stage 11 strictly larger than stage 0
        expect(countOpaque(framePixels(sheet, 0, 11))).toBeGreaterThan(countOpaque(framePixels(sheet, 0, 0)));
        expect(countOpaque(framePixels(sheet, 1, 11))).toBeGreaterThan(countOpaque(framePixels(sheet, 1, 0)));

        // GT09 palette check: common is pale cyan-blue; rich is deep violet-blue
        const common = avgColor(framePixels(sheet, 0, 11));
        const rich = avgColor(framePixels(sheet, 1, 11));
        expect(common.b).toBeGreaterThan(common.r);
        expect(common.g).toBeGreaterThan(common.r);
        expect(rich.b).toBeGreaterThan(rich.g);

        // Land diesel seep bubbles animate across frames
        const s0 = framePixels(sheet, 2, 0);
        const s4 = framePixels(sheet, 2, 4);
        let diff = 0;
        for (let i = 0; i < s0.length; i += 4) {
            if (Math.abs(s0[i] - s4[i]) + Math.abs(s0[i + 1] - s4[i + 1]) + Math.abs(s0[i + 2] - s4[i + 2]) > 20) diff++;
        }
        expect(diff).toBeGreaterThan(10);
    });

    test("marine-oil-hazard keeps all 3 animations with 0 clipped cells and animated marine-seep bubbles", () => {
        const sheet = loadSheet("marine-oil-hazard");
        const { size: [w, h], animations } = sheet.meta;
        expect(animations["marine-seep"].frames).toBe(6);
        expect(animations["burning-slick"].frames).toBe(8);
        expect(animations["oil-fire"].frames).toBe(8);

        Object.keys(animations).forEach((name, rowIdx) => {
            for (let col = 0; col < animations[name].frames; col++) {
                const px = framePixels(sheet, rowIdx, col);
                expect(hasOuterEdgeAlpha(px, w, h)).toBe(false);
                expect(countOpaque(px, 16)).toBeGreaterThan(20);
            }
        });

        const m0 = framePixels(sheet, 0, 0);
        const m3 = framePixels(sheet, 0, 3);
        let diff = 0;
        for (let i = 0; i < m0.length; i += 4) {
            if (Math.abs(m0[i] - m3[i]) + Math.abs(m0[i + 1] - m3[i + 1]) + Math.abs(m0[i + 2] - m3[i + 2]) > 20) diff++;
        }
        expect(diff).toBeGreaterThan(10);
    });
});

describe("RA03 M28 standing crystals, zero chunk redraw, GV09 glow, and animated seeps", () => {
    const picture = (w = 64, h = 64) => new PIXI.Texture({
        source: PIXI.Texture.EMPTY.source,
        frame: new PIXI.Rectangle(0, 0, 1, 1),
        orig: new PIXI.Rectangle(0, 0, w, h)
    });

    function makeMockTileAtlas() {
        const texMap = new Map();
        const getTex = (key) => {
            if (!texMap.has(key)) texMap.set(key, picture(64, 64));
            return texMap.get(key);
        };
        return {
            hasBiome: () => false,
            hasSharedSprite: (id) => id === "tiberium-field" || id === "marine-oil-hazard",
            sharedFrameCount: (id, anim) => {
                if (id === "tiberium-field") return anim === "diesel-seep" ? 8 : (anim.startsWith("glow") ? 1 : 12);
                if (id === "marine-oil-hazard") return anim === "marine-seep" ? 6 : 8;
                return 0;
            },
            getSharedSpriteMeta: (id) => id === "tiberium-field"
                ? { size: [64, 64], anchor: [0.5, 0.68], animations: { "diesel-seep": { fps: 4 } } }
                : { size: [64, 64], anchor: [0.5, 0.5], animations: { "marine-seep": { fps: 3 } } },
            getSharedSpriteTexture: (id, anim, frame) => getTex(`${id}:${anim}:${frame}`)
        };
    }

    test("crystalTransformForTile is deterministic and varies shift, turn, and scale across tiles", () => {
        const a = crystalTransformForTile(5, 7, 1, T);
        const aRepeat = crystalTransformForTile(5, 7, 1, T);
        const b = crystalTransformForTile(6, 7, 1, T);
        expect(a).toEqual(aRepeat);
        expect(b.dx).not.toBe(a.dx);
        expect(Math.abs(a.rotation)).toBeLessThanOrEqual(0.15);
        expect(a.scale).toBeGreaterThanOrEqual(0.86);
        expect(a.scale).toBeLessThanOrEqual(1.12);
    });

    test("crystal tile changes bump crystalVersion without dirtying any 16x16 terrain chunk", () => {
        const tiles = new Uint8Array(16 * 16).fill(TERRAIN.GROUND);
        tiles[5 * 16 + 5] = TERRAIN.CRYSTAL;
        const grid = { width: 16, height: 16, tileSize: T, seed: 42, tiles, richMask: new Uint8Array(16 * 16) };
        const renderer = new ChunkedTerrainRenderer(null, grid, {
            tileAtlas: makeMockTileAtlas(),
            treesStand: true
        });
        renderer.chunks.set("0,0", { key: "0,0", cx: 0, cy: 0, sprite: { tint: 0xffffff, destroy() {} }, texture: { destroy() {} } });
        const beforeVer = renderer.crystalVersion;
        renderer.dirtyChunks.clear();

        // Simulate crystal cleared/mined out on tile (5, 5)
        grid.tiles[5 * 16 + 5] = TERRAIN.GROUND;
        renderer.invalidateTile(5, 5);

        expect(renderer.crystalVersion).toBeGreaterThan(beforeVer);
        expect(renderer.dirtyChunks.size).toBe(0);
        renderer.destroy();
    });

    test("crystalOnTile returns green/blue stage with DS15 glow diameter <= 58 px and StandingLayerSystem lights it at night", () => {
        const tiles = new Uint8Array(8 * 8).fill(TERRAIN.GROUND);
        const richMask = new Uint8Array(8 * 8);
        tiles[2 * 8 + 2] = TERRAIN.CRYSTAL;
        tiles[2 * 8 + 3] = TERRAIN.CRYSTAL;
        richMask[2 * 8 + 3] = 1;
        const grid = {
            width: 8,
            height: 8,
            tileSize: T,
            seed: 7,
            tiles,
            richMask,
            dieselSeeps: [{ id: "d0", x: 4, y: 2 }],
            marineOilSeeps: [{ id: "m0", x: 1, y: 5, width: 2, height: 2 }]
        };
        const atlas = makeMockTileAtlas();
        const terrain = new ChunkedTerrainRenderer(null, grid, {
            tileAtlas: atlas,
            treesStand: true,
            getCrystalStage: (tx, ty) => (tx === 2 && ty === 2 ? 3 : 10)
        });

        const commonDesc = terrain.crystalOnTile(2, 2);
        const richDesc = terrain.crystalOnTile(3, 2);
        expect(commonDesc.isRich).toBe(false);
        expect(commonDesc.stage).toBe(3);
        expect(commonDesc.glowSize).toBeLessThanOrEqual(58);
        expect(richDesc.isRich).toBe(true);
        expect(richDesc.stage).toBe(10);
        expect(richDesc.glowColor).toBe(0x8b5cf6);

        const world = new World();
        const layers = Object.fromEntries(["buildings", "units", "effects"].map((n) => [n, new PIXI.Container({ sortableChildren: true })]));
        const application = { addToLayer: (child, name) => layers[name].addChild(child) };
        const camera = { x: 0, y: 0, scale: 1, screenWidth: 400, screenHeight: 400 };
        const standing = new StandingLayerSystem(world, { application, camera, terrainRenderer: terrain, tileSize: T });
        world.addSystem(standing);

        world.simTimeMs = 0;
        world.render(1);
        expect(standing.crystals.size).toBe(2);
        expect(standing.usedSeeps).toBe(1); // moving water draws the seep in the sea itself (M110)
        const seeps = terrain.waterSurface;
        seeps.updateViewport({ x: 0, y: 0, width: 400, height: 400 });
        expect([...seeps.uniforms.uniforms.uSeeps.slice(0, 2)]).toEqual([2 * T, 6 * T]);
        seeps.updateViewport({ x: 0, y: 0, width: 400, height: 40 });
        expect(seeps.uniforms.uniforms.uSeeps[2]).toBe(0); // out of sight
        expect(layers[STANDING_LAYER].children.length).toBe(2);

        const dayGlowAlpha = [...standing.crystals.values()][0].glow.alpha;
        terrain.setNightDarkness(1);
        world.simTimeMs = 500;
        world.render(1);
        const nightGlowAlpha = [...standing.crystals.values()][0].glow.alpha;
        expect(nightGlowAlpha).toBeGreaterThan(dayGlowAlpha);

        standing.destroy();
        terrain.destroy();
        world.destroy();
    });

    test("ResourceFieldSystem fires onStageChange when crystal crosses a growth stage boundary", () => {
        const world = new World();
        const onStageChange = jest.fn();
        const sys = new ResourceFieldSystem(world, { tileSize: T, onStageChange });
        world.addSystem(sys);

        const e = world.createEntity();
        e.addComponent(new TransformComponent(2.5 * T, 2.5 * T));
        const node = new ResourceNodeComponent("crystal", CRYSTAL_VARIANTS.green.maxAmount, 25, {
            variant: "green",
            regenerationRate: 40
        });
        node.addAmount(-150); // drops to 50 / 200 -> stage 3
        e.addComponent(node);
        world.refreshEntity(e);

        sys.update(0.1);
        expect(onStageChange).toHaveBeenCalledTimes(1);
        sys.update(0.5); // regrows +20 -> 70 / 200 -> crosses into stage 5
        expect(onStageChange.mock.calls.length).toBeGreaterThanOrEqual(2);
        world.destroy();
    });
});

/**
 * Focused integration tests for RA10 spore trees in ChunkedTerrainRenderer
 * and the M28 StandingLayerSystem (depth sorting, deterministic variant, and
 * idle/vent texture animation).
 */

import * as PIXI from "pixi.js";
import { MovementComponent, SelectableComponent, SpriteComponent, TransformComponent, UnitComponent, World } from "../../ecs/index.js";
import { RenderingSystem } from "../../ecs/System.js";
import { TERRAIN } from "../../map/TileMap.js";
import { ChunkedTerrainRenderer } from "../ChunkedTerrainRenderer.js";
import { StandingLayerSystem } from "../StandingLayerSystem.js";
import { sporeTreeAnimationName, sporeTreeVariantAt } from "../sporeTreeRendering.js";

const T = 48;
const makeTex = (label) => {
    const tex = new PIXI.Texture({
        source: PIXI.Texture.EMPTY.source,
        frame: new PIXI.Rectangle(0, 0, 1, 1),
        orig: new PIXI.Rectangle(0, 0, 160, 160)
    });
    tex._label = label;
    return tex;
};

function makeSporeAtlas(hasSpore = true) {
    const textures = new Map();
    const getTex = (anim, frame) => {
        const key = `${anim}#${frame}`;
        if (!textures.has(key)) textures.set(key, makeTex(key));
        return textures.get(key);
    };
    return {
        hasSprite: jest.fn((sprite) => hasSpore && sprite === "n-spore-tree"),
        getSpriteMeta: jest.fn(() => ({ size: [160, 160], anchor: [0.4, 0.62] })),
        getSpriteTexture: jest.fn((sprite, biome, anim, frame) => (
            hasSpore && sprite === "n-spore-tree" ? getTex(anim, frame) : null
        )),
        getPlant: jest.fn(() => null)
    };
}

describe("RA10 spore trees in M28 layer", () => {
    test("treesOnTile returns deterministic variant sprite with idle & vent frames on blossomTree tiles", () => {
        const tx = 5;
        const ty = 7;
        const grid = {
            width: 16,
            height: 16,
            tileSize: T,
            biome: "temperate",
            tiles: new Uint8Array(16 * 16).fill(TERRAIN.GROUND),
            blossomTrees: [{ id: "b-0", x: tx, y: ty, fieldIndex: 0 }]
        };
        const atlas = makeSporeAtlas(true);
        const renderer = new ChunkedTerrainRenderer(null, grid, { tileAtlas: atlas, treesStand: true });

        const list = renderer.treesOnTile(tx, ty);
        expect(list).toHaveLength(1);
        const entry = list[0];
        const expectedVariant = sporeTreeVariantAt(tx, ty, 4);
        expect(entry.sporeTree.variant).toBe(expectedVariant);
        expect(entry.sporeTree.idleFrames).toHaveLength(4);
        expect(entry.sporeTree.ventFrames).toHaveLength(6);
        expect(entry.texture._label).toBe(`${sporeTreeAnimationName(expectedVariant, "idle")}#0`);
        expect(entry.x).toBe((tx + 0.5) * T);
        expect(entry.y).toBe((ty + 0.5) * T);

        // Adjacent empty tile returns no spore tree
        expect(renderer.treesOnTile(tx + 1, ty)).toHaveLength(0);
        renderer.destroy();
    });

    test("_drawMapFeaturesOverlay skips legacy circle fallback when n-spore-tree sprite exists", () => {
        const grid = {
            width: 8,
            height: 8,
            tileSize: T,
            biome: "desert",
            tiles: new Uint8Array(64).fill(TERRAIN.GROUND),
            blossomTrees: [{ id: "b-0", x: 3, y: 3, fieldIndex: 0 }]
        };
        const makeGraphics = () => ({
            clear: jest.fn().mockReturnThis(),
            circle: jest.fn().mockReturnThis(),
            ellipse: jest.fn().mockReturnThis(),
            rect: jest.fn().mockReturnThis(),
            fill: jest.fn().mockReturnThis(),
            stroke: jest.fn().mockReturnThis()
        });

        const withArt = new ChunkedTerrainRenderer(null, grid, { tileAtlas: makeSporeAtlas(true), treesStand: true });
        const gArt = makeGraphics();
        expect(withArt._drawMapFeaturesOverlay(gArt, { x0: 0, y0: 0, width: 8, height: 8 }, T)).toBe(false);
        expect(gArt.circle).not.toHaveBeenCalled();
        withArt.destroy();

        const withoutArt = new ChunkedTerrainRenderer(null, grid, { tileAtlas: makeSporeAtlas(false), treesStand: true });
        const gFallback = makeGraphics();
        expect(withoutArt._drawMapFeaturesOverlay(gFallback, { x0: 0, y0: 0, width: 8, height: 8 }, T)).toBe(true);
        expect(gFallback.circle).toHaveBeenCalled();
        withoutArt.destroy();
    });

    test("StandingLayerSystem sorts units behind & in front of spore trees and animates idle/vent frames", () => {
        const tx = 10;
        const ty = 10;
        const grid = {
            width: 24,
            height: 24,
            tileSize: T,
            biome: "winter",
            tiles: new Uint8Array(24 * 24).fill(TERRAIN.GROUND),
            blossomTrees: [{ id: "b-0", x: tx, y: ty, fieldIndex: 0 }]
        };
        const terrainRenderer = new ChunkedTerrainRenderer(null, grid, { tileAtlas: makeSporeAtlas(true), treesStand: true });
        const world = new World();
        const layers = Object.fromEntries(["buildings", "units", "effects"].map((n) => [n, new PIXI.Container({ sortableChildren: true })]));
        const application = { addToLayer: (child, name) => layers[name].addChild(child) };
        const camera = { x: 0, y: 0, scale: 1, screenWidth: 1024, screenHeight: 1024 };
        world.addSystem(new RenderingSystem(world, application));
        const standing = new StandingLayerSystem(world, { application, camera, terrainRenderer, teamColor: () => 0x3b82f6, isSeen: () => true });
        world.addSystem(standing);

        const addUnit = (x, y) => {
            const e = world.createEntity();
            const sp = new PIXI.Sprite(makeTex("tank"));
            e.addComponent(new TransformComponent(x, y));
            e.addComponent(new SpriteComponent(sp, { x: 0.5, y: 0.5 }, "units"));
            e.addComponent(new UnitComponent("tank", "factionA"));
            const m = new MovementComponent();
            m.movementClass = "tracked";
            e.addComponent(m);
            e.addComponent(new SelectableComponent());
            world.refreshEntity(e);
            return e;
        };

        const behind = addUnit((tx + 0.5) * T, (ty - 0.8) * T);
        const front = addUnit((tx + 0.5) * T, (ty + 1.2) * T);
        world.render(1);

        expect(standing.sporeSprites.size).toBe(1);
        const [treeSprite] = standing.sporeSprites.keys();
        layers.units.sortChildren();
        const behindIdx = layers.units.getChildIndex(behind.getComponent(SpriteComponent).sprite);
        const treeIdx = layers.units.getChildIndex(treeSprite);
        const frontIdx = layers.units.getChildIndex(front.getComponent(SpriteComponent).sprite);
        expect(treeIdx).toBeGreaterThan(behindIdx);
        expect(frontIdx).toBeGreaterThan(treeIdx);

        // Stepping time through a full cycle transitions texture between idle and vent rows
        const seenLabels = new Set();
        for (let t = 0; t <= 7000; t += 250) {
            standing.animateSporeTrees(t);
            seenLabels.add(treeSprite.texture._label);
        }
        expect([...seenLabels].some((l) => l.includes("-idle#"))).toBe(true);
        expect([...seenLabels].some((l) => l.includes("-vent#"))).toBe(true);

        world.destroy();
        terrainRenderer.destroy();
    });
});

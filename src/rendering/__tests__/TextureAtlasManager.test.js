import * as PIXI from "pixi.js";
import { TextureAtlasManager } from "../TextureAtlasManager.js";
import { facingForRotation, resolveAnimation, spritePages } from "../atlasManifest.js";
import { isSpriteTest } from "../../dev/spriteTest.js";

const manifest = {
    version: 1,
    pages: [{ image: "units-0.png", width: 64, height: 64 }, { image: "units-1.png", width: 64, height: 64 }],
    frames: [
        [0, 2, 2, 4, 5, 1, 2], [0, 8, 2, 4, 5, 1, 2], [0, 14, 2, 4, 5, 1, 2], [0, 20, 2, 4, 5, 1, 2],
        [0, 2, 10, 3, 3, 4, 4], [0, 8, 10, 3, 3, 4, 4], [1, 2, 2, 6, 6, 0, 0]
    ],
    sprites: {
        "a-tank": {
            group: "units", size: [10, 12], anchor: [0.5, 0.75], facings: 2,
            animations: { move: { fps: 12, loop: true, frames: [[0, 1], [2, 3]], team: [[4, 5], [5, 4]] } }
        },
        "a-hut": {
            group: "buildings", size: [6, 6], anchor: [0.5, 0.5], facings: 1,
            animations: { idle: { fps: 10, loop: true, frames: [[6]] }, fire: { fps: 30, loop: false, frames: [[6]] } }
        }
    }
};

const okFetch = async () => ({ ok: true, json: async () => manifest });
const pageTexture = () => new PIXI.Texture({ source: new PIXI.TextureSource({ width: 64, height: 64 }) });

async function createManager(loadTexture = jest.fn(async () => pageTexture())) {
    const manager = new TextureAtlasManager({ fetchFn: okFetch, loadTexture });
    await manager.initialize();
    return manager;
}

describe("atlas manifest helpers", () => {
    test("facing 0 is up and facings run clockwise", () => {
        const { PI } = Math;
        expect([-PI / 2, 0, PI / 2, PI, -PI].map((r) => facingForRotation(r, 8))).toEqual([0, 2, 4, 6, 6]);
        expect(facingForRotation(-PI / 2 - 0.1, 8)).toBe(0);
        expect(facingForRotation(-PI / 2 - 0.5, 8)).toBe(7);
        expect(facingForRotation(7 * PI, 8)).toBe(6);
        expect(facingForRotation(1, 1)).toBe(0);
        expect(facingForRotation(NaN, 8)).toBe(0);
    });

    test("missing animations fall back to idle, then to the first one", () => {
        expect(resolveAnimation(manifest.sprites["a-hut"], "move")).toBe("idle");
        expect(resolveAnimation(manifest.sprites["a-tank"], "idle")).toBe("move");
    });

    test("spritePages lists only the pages a sprite uses", () => {
        expect(spritePages(manifest, manifest.sprites["a-tank"])).toEqual([0]);
        expect(spritePages(manifest, manifest.sprites["a-hut"])).toEqual([1]);
    });
});

describe("TextureAtlasManager", () => {
    test("loads only the pages the requested sprite needs, once", async () => {
        const loadTexture = jest.fn(async () => pageTexture());
        const manager = await createManager(loadTexture);
        expect(manager.getSpriteConfig("a-tank")).toBeNull();
        await manager.loadSprites(["a-tank", "a-unknown"]);
        await manager.loadSprites(["a-tank"]);
        expect(loadTexture.mock.calls).toEqual([["/assets/atlases/units-0.png"]]);
        expect(manager.getSpriteConfig("a-tank")).toBe(manifest.sprites["a-tank"]);
        expect(manager.createAnimatedSprite("a-hut")).toBeNull();
    });

    test("frames keep their untrimmed size and the animation its speed and anchor", async () => {
        const manager = await createManager();
        await manager.loadSprites();
        const sprite = manager.createAnimatedSprite("a-tank", "move");
        expect([sprite.texture.orig.width, sprite.texture.orig.height]).toEqual([10, 12]);
        expect([sprite.texture.trim.x, sprite.texture.trim.y]).toEqual([1, 2]);
        expect([sprite.anchor.x, sprite.anchor.y]).toEqual([0.5, 0.75]);
        expect(sprite.animationSpeed).toBeCloseTo(0.2);
        expect(sprite.playing).toBe(true);
        sprite.destroy();
    });

    test("the team layer is tinted and follows frame, facing and anchor", async () => {
        const manager = await createManager();
        await manager.loadSprites();
        const sprite = manager.createAnimatedSprite("a-tank", "move", { teamColor: 0x3b82f6 });
        const at = () => [sprite.texture.frame.x, sprite.texture.frame.y, sprite.teamLayer.texture.frame.x];
        expect(sprite.teamLayer.tint).toBe(0x3b82f6);
        expect(at()).toEqual([2, 2, 2]);
        sprite.update({ deltaTime: 5 }); // one frame at 12 fps
        expect(at()).toEqual([8, 2, 8]);
        sprite.setHeading(Math.PI / 2); // down: facing 1, same frame
        expect(at()).toEqual([20, 2, 2]);
        expect(sprite.playing).toBe(true);
        sprite.anchor.set(0, 0);
        expect(sprite.teamLayer.anchor.x).toBe(0);
        sprite.destroy({ children: true });
    });

    test("separate shadow layer loads at full ground size, mounts underneath, tracks state and cleans up (GV138 / B33)", async () => {
        const withShadow = {
            version: 1,
            pages: [{ image: "units-0.png", width: 128, height: 128 }],
            frames: [
                [0, 2, 2, 10, 10, 1, 2],
                [0, 16, 2, 10, 10, 1, 2],
                [0, 30, 2, 12, 8, 2, 1],
                [0, 46, 2, 12, 8, 3, 2]
            ],
            sprites: {
                "a-truck": {
                    group: "units",
                    size: [20, 24],
                    anchor: [0.5, 0.6],
                    facings: 2,
                    displayScale: 0.5,
                    shadowSize: [16, 12],
                    shadowAnchor: [0.25, 0.5],
                    shadowScale: 0.5,
                    animations: {
                        move: { fps: 12, loop: true, frames: [[0], [1]], shadow: [[2], [3]] }
                    }
                }
            }
        };
        const fetchFn = async () => ({ ok: true, json: async () => withShadow });
        const loadTexture = jest.fn(async () => pageTexture());
        const manager = new TextureAtlasManager({ fetchFn, loadTexture });
        await manager.initialize();
        await manager.loadSprites(["a-truck"]);

        const stage = new PIXI.Container();
        stage.sortableChildren = true;
        const sprite = manager.createAnimatedSprite("a-truck", "move");
        expect(sprite.shadowLayer).not.toBeNull();
        expect(sprite.shadowLayer.eventMode).toBe("none");
        expect([sprite.shadowLayer.texture.orig.width, sprite.shadowLayer.texture.orig.height]).toEqual([32, 24]);
        expect([sprite.shadowLayer.texture.trim.x, sprite.shadowLayer.texture.trim.y]).toEqual([4, 2]);
        expect([sprite.shadowLayer.anchor.x, sprite.shadowLayer.anchor.y]).toEqual([0.25, 0.5]);

        stage.addChild(sprite);
        stage.sortChildren();
        expect(stage.children).toHaveLength(2);
        expect(stage.getChildIndex(sprite.shadowLayer)).toBeLessThan(stage.getChildIndex(sprite));
        expect(sprite.shadowLayer.zIndex).toBeLessThan(sprite.zIndex);

        // Position, scale, alpha, shadowAlpha, visible and facing all stay in sync
        sprite.position.set(120, 240);
        sprite.alpha = 0.8;
        sprite.shadowAlpha = 0.5;
        sprite.setHeading(Math.PI / 2);
        sprite.syncShadowLayer();
        expect([sprite.shadowLayer.x, sprite.shadowLayer.y]).toEqual([120, 240]);
        expect(sprite.shadowLayer.alpha).toBeCloseTo(0.4);
        expect(sprite.shadowLayer.texture.frame.x).toBe(46);

        sprite.visible = false;
        sprite.syncShadowLayer();
        expect(sprite.shadowLayer.visible).toBe(false);

        const shadowRef = sprite.shadowLayer;
        stage.removeChild(sprite);
        expect(stage.children).toHaveLength(0);

        stage.addChild(sprite);
        expect(stage.children).toHaveLength(2);
        sprite.destroy({ children: true });
        expect(shadowRef.destroyed).toBe(true);
        expect(stage.children).toHaveLength(0);
    });

    test("a smaller picture set is read from its own folder and drawn over the same ground (P06)", async () => {
        const half = {
            ...manifest,
            pictureSet: "low",
            // The tank at half size: frame 0 is 2x3 on the page, trimmed at 0,1 of a 5x6 picture
            frames: manifest.frames.map(([page, x, y]) => [page, x, y, 2, 3, 0, 1]),
            sprites: { ...manifest.sprites, "a-tank": { ...manifest.sprites["a-tank"], pictureScale: 0.5, density: 0.5 } }
        };
        const fetchFn = jest.fn(async () => ({ ok: true, json: async () => half }));
        const loadTexture = jest.fn(async () => pageTexture());
        const manager = new TextureAtlasManager({ fetchFn, loadTexture, pictureSet: "low" });
        await manager.initialize();
        expect(fetchFn.mock.calls[0][0]).toBe("/assets/atlases/low/manifest.json");
        await manager.loadSprites(["a-tank"]);
        expect(loadTexture.mock.calls).toEqual([["/assets/atlases/low/units-0.png"]]);
        const sprite = manager.createAnimatedSprite("a-tank", "move");
        const { frame, orig, trim } = sprite.texture;
        expect([frame.width, frame.height]).toEqual([2, 3]);
        expect([orig.width, orig.height]).toEqual([10, 12]);
        expect([trim.x, trim.y, trim.width, trim.height]).toEqual([0, 2, 4, 6]);
        expect([sprite.width, sprite.height]).toEqual([10, 12]);
        sprite.destroy({ children: true });
    });

    test("a build without the picture set falls back to the nearest one it has", async () => {
        const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
        const fetchFn = jest.fn(async (url) => (url === "/assets/atlases/manifest.json" ? { ok: true, json: async () => manifest } : { ok: false, status: 404 }));
        const manager = new TextureAtlasManager({ fetchFn, loadTexture: jest.fn(async () => pageTexture()), pictureSet: "very-low" });
        await manager.initialize();
        expect(manager.pictureSet).toBe("ultra");
        expect(manager.pageUrl(0)).toBe("/assets/atlases/units-0.png");
        expect(fetchFn.mock.calls.map(([url]) => url)).toEqual(["very-low", "low", "medium", "high"].map((set) => `/assets/atlases/${set}/manifest.json`)
            .concat("/assets/atlases/manifest.json"));
        expect(warn).toHaveBeenCalledWith(expect.stringContaining("very-low"));
        warn.mockRestore();
        expect(new TextureAtlasManager({ pictureSet: "nonsense" }).pictureSet).toBe("ultra");
    });

    test("setAnimation switches speed and loop", async () => {
        const manager = await createManager();
        await manager.loadSprites();
        const sprite = manager.createAnimatedSprite("a-hut", "idle");
        expect(sprite.teamLayer).toBeNull();
        sprite.setAnimation("fire");
        expect([sprite.animation, sprite.loop, sprite.animationSpeed]).toEqual(["fire", false, 0.5]);
        sprite.destroy();
    });

    test("a page that fails to load leaves its sprites on placeholders and can be retried", async () => {
        const error = jest.spyOn(console, "error").mockImplementation(() => {});
        const loadTexture = jest.fn().mockRejectedValueOnce(new Error("offline")).mockImplementation(async () => pageTexture());
        const manager = await createManager(loadTexture);
        await manager.loadSprites(["a-tank"]);
        expect(manager.createAnimatedSprite("a-tank")).toBeNull();
        expect(error).toHaveBeenCalledTimes(1);
        await manager.loadSprites(["a-tank"]);
        expect(manager.getSpriteConfig("a-tank")).not.toBeNull();
    });

    test("no manifest, or one from another version, means no sprites", async () => {
        const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
        for (const fetchFn of [
            async () => ({ ok: false, status: 404 }),
            async () => ({ ok: true, json: async () => ({ ...manifest, version: 99 }) })
        ]) {
            const manager = new TextureAtlasManager({ fetchFn });
            await manager.initialize();
            await manager.loadSprites();
            expect(manager.getSpriteIds()).toEqual([]);
            expect(manager.createAnimatedSprite("a-tank")).toBeNull();
        }
        expect(warn).toHaveBeenCalledTimes(2);
    });
});

test("the sprite test opens only with ?debug=sprites", () => {
    expect(isSpriteTest("?debug=sprites")).toBe(true);
    expect(isSpriteTest("?debug=1")).toBe(false);
    expect(isSpriteTest("")).toBe(false);
});

test("a new match loads its own art and frees the last one's, one load after the other", async () => {
    const calls = [];
    const manager = new TextureAtlasManager({
        fetchFn: okFetch,
        loadTexture: async (url) => {
            calls.push(`load ${url.at(-5)}`);
            return pageTexture();
        },
        unloadTexture: async (url) => calls.push(`free ${url.at(-5)}`)
    });
    await manager.initialize();
    await Promise.all([manager.loadOnlySprites(["a-tank"]), manager.loadOnlySprites(["a-hut"])]);
    expect(calls).toEqual(["load 0", "free 0", "load 1"]);
    expect([manager.getSpriteConfig("a-tank"), manager.createAnimatedSprite("a-tank")]).toEqual([null, null]);
    expect(manager.getSpriteConfig("a-hut")).not.toBeNull();
    await manager.loadOnlySprites(["a-hut", "a-tank"]);
    expect(calls.slice(3)).toEqual(["load 0"]);
});

test("a match's sprites are the shared ones and those of its sides", () => {
    const manager = new TextureAtlasManager();
    const group = (id) => (id.startsWith("cameo-") ? "cameos" : (id.startsWith("terrain-") || id.startsWith("n-")) ? "shared" : "units");
    manager.manifest = {
        sprites: Object.fromEntries(["a-1950-patrol-car", "a-scout", "b-scout", "c-scout", "cameo-a-scout", "terrain-winter", "n-sea-shark", "n-arctic-musk-ox", "n-beast-wolf"].map((id) => [id, { group: group(id) }]))
    };
    expect(manager.getMatchSpriteIds({ factions: ["factionA", "factionB"], defs: [{ id: "scout" }] }))
        .toEqual(["terrain-winter", "n-sea-shark", "n-arctic-musk-ox", "n-beast-wolf", "a-1950-patrol-car", "b-scout"]);
    expect(manager.getMatchSpriteIds({ factions: ["factionA", "factionB"], defs: [{ id: "scout" }], climate: "temperate", sea: false }))
        .toEqual(["n-beast-wolf", "a-1950-patrol-car", "b-scout"]);
});

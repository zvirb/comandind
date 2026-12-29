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

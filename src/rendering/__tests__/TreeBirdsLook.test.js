import { World } from "../../ecs/World.js";
import { VisibilityGrid } from "../../fog/VisibilityGrid.js";
import { TreeBirdsLook } from "../TreeBirdsLook.js";

function makeLook(options = {}) {
    const world = new World();
    world.simTimeMs = 1300;
    const sprites = [];
    const textures = {
        createAnimatedSprite: (id) => {
            const sprite = {
                id, visible: true, position: { set: (x, y) => Object.assign(sprite, { x, y }) }, scale: { set: () => {} },
                setSmooth: () => {}, setHeading: () => {}, frameCount: () => 4, showFrame: () => {}, destroy: () => sprites.splice(sprites.indexOf(sprite), 1)
            };
            sprites.push(sprite);
            return sprite;
        }
    };
    const match = { treeBirds: { flocks: [{ id: 1, x: 20, y: 20, toX: 30, toY: 20, count: 8, big: false, from: 1000, until: 9000 }] } };
    const grid = new VisibilityGrid(48, 48);
    const onFlock = jest.fn();
    const look = new TreeBirdsLook(world, {
        match, textures, tileSize: 48, biome: "temperate", application: { addToLayer: () => {} }, onFlock,
        sight: () => ({ wholeMap: false, viewerSides: ["factionA"], grid }), ...options
    });
    return { world, match, grid, look, onFlock, birds: (...ids) => sprites.filter((s) => (ids.length ? ids : ["n-bird-pigeon", "n-bird-small"]).includes(s.id) && s.visible), sprites };
}

describe("M34: flocks on the screen", () => {
    test("through the fog they show nothing and make no sound", () => {
        const { look, sprites, onFlock } = makeLook();
        look.render();
        expect(sprites).toHaveLength(0);
        expect(onFlock).not.toHaveBeenCalled();
    });

    test("who sees the ground up to six tiles away sees and hears them, and no longer when that ends", () => {
        const { look, grid, birds, onFlock } = makeLook();
        grid.addSource("guard", "factionA", 12, 20, 4);
        look.render();
        look.render();
        expect(birds()).toHaveLength(8);
        expect(birds("n-bird-shadow")).toHaveLength(8);
        expect(onFlock).toHaveBeenCalledTimes(1);
        grid.removeSource("guard");
        look.render();
        expect(birds()).toHaveLength(0);
    });

    test("only how many are drawn depends on the graphics level", () => {
        const drawn = ["high", "low", "very-low"].map((quality) => {
            const { look, grid, birds } = makeLook({ getQuality: () => quality });
            grid.addSource("guard", "factionA", 20, 20, 4);
            look.render();
            return birds().length;
        });
        expect(drawn).toEqual([8, 4, 2]);
    });

    test("winter has crows, and pictures go when the flock has settled", () => {
        const { look, grid, match, birds, sprites } = makeLook({ biome: "winter" });
        grid.addSource("guard", "factionA", 20, 20, 4);
        look.render();
        expect(birds("n-bird-crow")).toHaveLength(8);
        match.treeBirds.flocks = [];
        look.render();
        expect(sprites).toHaveLength(0);
    });
});

/** FW04: what the fog hides isn't drawn and can't be picked, and the radar map lies under the same cover. */

jest.mock("pixi.js", () => ({ Sprite: class {}, AnimatedSprite: class {}, Container: class {}, Graphics: class {} }));

import { SelectableComponent, SpriteComponent, TransformComponent, UnitComponent, World } from "../../ecs/index.js";
import { hitTestPoint } from "../../ecs/selectionMath.js";
import { RenderingSystem } from "../../ecs/System.js";
import { FogMap } from "../FogCover.js";
import { VisibilityGrid } from "../VisibilityGrid.js";

test("a unit out of sight isn't drawn, and shows again when it comes back into view", () => {
    const world = new World();
    const unseen = new Set();
    const rendering = new RenderingSystem(world, null, (entity) => !unseen.has(entity));
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(10, 10));
    const sprite = { anchor: { set() {} }, scale: { set() {} }, visible: true };
    const component = new SpriteComponent(null);
    component.sprite = sprite;
    entity.addComponent(component);
    rendering.entities.add(entity);
    unseen.add(entity);
    rendering.render(1);
    expect(sprite.visible).toBe(false);
    unseen.clear();
    rendering.render(1);
    expect(sprite.visible).toBe(true);
});

test("a click finds what is in sight and nothing else", () => {
    const world = new World();
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(10, 10));
    entity.addComponent(new UnitComponent("line-tank", "factionB"));
    const selectable = new SelectableComponent(10);
    selectable.selectableRadius = 20;
    entity.addComponent(selectable);
    expect(hitTestPoint([entity], 12, 12)).toBe(entity);
    expect(hitTestPoint([entity], 12, 12, { accept: () => false })).toBe(null);
});

describe("the cover of the radar map", () => {
    function setup() {
        const grid = new VisibilityGrid(32, 20);
        const sight = { wholeMap: false, viewerSides: ["a"] };
        const painted = [];
        const target = { drawImage: jest.fn() };
        const map = new FogMap({ getGrid: () => grid, getSight: () => sight });
        map.canvas = {
            width: 0, height: 0,
            getContext: () => ({
                createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
                putImageData: ({ data }) => painted.push(data)
            })
        };
        return { grid, sight, painted, target, map, draw: (now) => map.draw(target, 4, 5, 180, 112, now) };
    }

    test("black, grey and clear as on the battlefield, stretched over the map", () => {
        const { grid, painted, target, map, draw } = setup();
        grid.addSource(1, "a", 5, 5, 2);
        grid.addSource(2, "a", 20, 10, 2);
        grid.removeSource(2);
        draw(0);
        const at = (x, y) => painted[0][(y * 32 + x) * 4 + 3];
        expect([at(5, 5), at(20, 10), at(30, 1)]).toEqual([0, 133, 255]);
        expect(target.drawImage).toHaveBeenCalledWith(map.canvas, 4, 5, 180, 112);
    });

    test("made again only after a change, and at most four times a second", () => {
        const { grid, painted, draw } = setup();
        draw(0);
        draw(1000);
        expect(painted).toHaveLength(1);
        grid.addSource(1, "a", 5, 5, 2);
        draw(1010);
        grid.addSource(2, "a", 15, 5, 2);
        draw(1100);
        expect(painted).toHaveLength(2);
        draw(1300);
        expect(painted).toHaveLength(3);
    });

    test("nothing is covered when the whole map shows", () => {
        const { sight, target, draw } = setup();
        sight.wholeMap = true;
        draw(0);
        expect(target.drawImage).not.toHaveBeenCalled();
    });
});

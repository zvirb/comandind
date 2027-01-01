import * as PIXI from "pixi.js";
import { World } from "../../ecs/World.js";
import { TransformComponent } from "../../ecs/Component.js";
import { FallingAircraftComponent } from "../../ecs/air/FallingAircraft.js";
import { FLIGHT_HEIGHTS } from "../../ecs/air/flightHeight.js";
import { FallingAircraftLookSystem } from "../FallingAircraftLookSystem.js";

function setUp(fall = {}, options = {}) {
    const world = new World();
    const shown = [];
    const sprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
    const looks = new FallingAircraftLookSystem(world, {
        application: { addToLayer: (each) => shown.push(each) }, makeSprite: () => sprite,
        textures: { getFrameTexture: () => PIXI.Texture.EMPTY }, ...options
    });
    world.addSystem(looks);
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(100, 400));
    entity.addComponent(new FallingAircraftComponent({ x0: 100, y0: 400, x1: 500, y1: 400, fallMs: 2000, radius: 60, ...fall }));
    world.refreshEntity(entity);
    return { world, looks, sprite, shown, entity };
}

describe("FallingAircraftLookSystem", () => {
    test("it sinks along its way down to the ground, and smoke stays behind it", () => {
        const { world, looks, sprite, shown } = setUp();
        looks.render(1);
        expect([sprite.x, sprite.y]).toEqual([100, 400 - FLIGHT_HEIGHTS.air.flying]);
        world.simTimeMs = 1000;
        looks.render(1);
        expect(sprite.x).toBe(300);
        expect(sprite.y).toBeCloseTo(400 - FLIGHT_HEIGHTS.air.flying * 0.75);
        const smoke = shown.filter((each) => each !== sprite && each.visible && each.tint !== 0);
        expect(smoke.length).toBeGreaterThan(8);
        expect(smoke.every(({ x }) => x < 310)).toBe(true);
        world.simTimeMs = 2000;
        looks.render(1);
        expect([sprite.x, sprite.y]).toEqual([500, 400]);
    });

    test("a helicopter spins, but not with reduced motion", () => {
        const turned = (options) => {
            const { world, looks, sprite } = setUp({ family: "helicopter" }, options);
            world.simTimeMs = 500;
            looks.render(1);
            return sprite.rotation;
        };
        expect(turned({})).toBeGreaterThan(1);
        expect(turned({ reducedMotion: true })).toBe(0);
    });

    test("every picture goes with the landing", () => {
        const { looks, shown, entity } = setUp();
        looks.render(1);
        expect(shown.length).toBeGreaterThan(3);
        looks.onEntityRemoved(entity);
        expect(shown.every(({ destroyed }) => destroyed)).toBe(true);
    });
});

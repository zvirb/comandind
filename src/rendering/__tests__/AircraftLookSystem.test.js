import * as PIXI from "pixi.js";
import { World } from "../../ecs/World.js";
import { MovementComponent, SpriteComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { FLIGHT_HEIGHTS, liftOf, setLift } from "../../ecs/air/flightHeight.js";
import { AircraftLookSystem } from "../AircraftLookSystem.js";
import { shotLift } from "../BattleEffectsSystem.js";
import { FLYING } from "../StandingLayerSystem.js";

function setUp({ movementClass = "air", sunlight = 1 } = {}) {
    const world = new World();
    const shown = [];
    const looks = new AircraftLookSystem(world, { application: { addToLayer: (sprite) => shown.push(sprite) }, getSunlight: () => sunlight });
    const entity = world.createEntity();
    const sprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
    const look = new SpriteComponent("x");
    look.sprite = sprite;
    const movement = new MovementComponent();
    movement.movementClass = movementClass;
    entity.addComponent(new TransformComponent(300, 400));
    entity.addComponent(new UnitComponent("scout-plane", "factionA"));
    entity.addComponent(movement);
    entity.addComponent(look);
    world.addSystem(looks);
    return { world, looks, entity, sprite, look, shown };
}

describe("AircraftLookSystem", () => {
    test("the picture is high above the ground, and its shadow lies on the ground below", () => {
        const { looks, entity, sprite, shown } = setUp();
        looks.render(1);
        expect(liftOf(entity)).toBe(FLIGHT_HEIGHTS.air.flying);
        expect(sprite.y).toBe(400 - FLIGHT_HEIGHTS.air.flying);
        expect(shown).toHaveLength(1);
        expect(shown[0].tint).toBe(0);
        expect(shown[0].zIndex).toBeLessThan(FLYING);
        expect(shown[0].y).toBeGreaterThan(400);
        expect(entity.getComponent(TransformComponent).y).toBe(400); // the match itself doesn't change
    });

    test("one that has to climb goes up with match time and stands still while the match is paused", () => {
        const { world, looks, entity } = setUp();
        looks.render(1);
        setLift(entity, 0);
        looks.render(1);
        expect(liftOf(entity)).toBe(0);
        world.simTimeMs += 500;
        looks.render(1);
        expect(liftOf(entity)).toBeCloseTo(40);
    });

    test("the shadow hides with its aircraft, is fainter at night and goes when the aircraft is gone", () => {
        const { looks, entity, look, shown } = setUp({ sunlight: 0 });
        looks.render(1);
        expect(shown[0].alpha).toBeLessThan(0.2);
        look.visible = false;
        looks.render(1);
        expect(shown[0].visible).toBe(false);
        looks.onEntityRemoved(entity);
        expect(shown[0].destroyed).toBe(true);
    });

    test("vehicles on the ground are left alone", () => {
        const { looks, entity, sprite, shown } = setUp({ movementClass: "tracked" });
        looks.render(1);
        expect(shown).toHaveLength(0);
        expect(sprite.y).toBe(0);
        expect(liftOf(entity)).toBe(0);
    });
});

describe("shots from and at aircraft", () => {
    const plane = {};
    const tank = {};
    setLift(plane, 100);

    test("they start at the height of the attacker and end at that of the target", () => {
        const way = (attacker, target, traveled) => shotLift({ attacker, target, traveled, totalDistance: 200, speedPx: 10 })[0];
        expect(way(plane, tank, 0)).toBe(100);
        expect(way(plane, tank, 100)).toBe(50);
        expect(way(plane, tank, 200)).toBe(0);
        expect(way(tank, plane, 200)).toBe(100);
        expect(way(tank, tank, 100)).toBe(0);
    });
});

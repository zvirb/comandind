import * as PIXI from "pixi.js";
import { World } from "../../ecs/World.js";
import { BuildingComponent, HealthComponent, MovementComponent, SpriteComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { FLIGHT_HEIGHTS, MIN_CLEARANCE, liftOf, setLift } from "../../ecs/air/flightHeight.js";
import { TransportComponent } from "../../ecs/transport/UnitTransportSystem.js";
import { LIFT_PHASES } from "../../ecs/air/fieldLanding.js";
import { configureGroundLift, groundLiftAt } from "../../map/groundLift.js";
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

describe("aircraft over and on plateaus (U67)", () => {
    /** Level 0, with a +3 plateau from tile 4 to 12 and a +6 mountain from tile 20 to 24. */
    const map = () => {
        const width = 30;
        const height = 16;
        const terrainHeight = new Int8Array(width * height);
        for (let y = 0; y < height; y++) {
            for (let x = 4; x < 12; x++) terrainHeight[y * width + x] = 3;
            for (let x = 20; x < 24; x++) terrainHeight[y * width + x] = 6;
        }
        return { width, height, tileSize: 48, terrainHeight };
    };

    beforeEach(() => configureGroundLift(null));

    test("one parked on a plateau airfield sits on the plateau, and its shadow lies right under it", () => {
        const { world, looks, entity, sprite, shown } = setUp();
        world.tileMap = map();
        const field = world.createEntity();
        const building = new BuildingComponent("airfield", "factionA");
        Object.assign(building, { footprintWidth: 144, footprintHeight: 96 });
        field.addComponent(new TransformComponent(300, 400));
        field.addComponent(building);
        field.addComponent(new HealthComponent(500));
        entity.getComponent(UnitComponent).parkedAirfieldId = field.id;
        looks.render(1);
        const plateau = groundLiftAt(world.tileMap, 300, 400);
        expect(plateau).toBe(48);
        expect(liftOf(entity)).toBe(plateau);
        expect(sprite.y).toBe(400 - plateau);
        expect(shown[0].y - sprite.y).toBeLessThan(10);
    });

    test("one flying towards a mountain climbs clear of it before it gets there", () => {
        const { world, looks, entity } = setUp();
        world.tileMap = map();
        const at = entity.getComponent(TransformComponent);
        at.x = 17 * 48;
        const movement = entity.getComponent(MovementComponent);
        Object.assign(movement, { isMoving: true, targetX: 28 * 48, targetY: 400, speed: 190 });
        looks.render(1);
        expect(liftOf(entity)).toBe(6 * 16 + MIN_CLEARANCE.air);
    });

    test("a transport helicopter lands on the plateau it was sent to", () => {
        const { world, looks, entity } = setUp();
        world.tileMap = map();
        const transport = new TransportComponent();
        transport.lift = { phase: LIFT_PHASES.GROUND };
        entity.addComponent(transport);
        looks.render(1);
        expect(liftOf(entity)).toBe(48);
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

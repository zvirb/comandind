import { World } from "../../World.js";
import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    MovementComponent,
    SelectableComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { hitTestBox, hitTestPoint } from "../../selectionMath.js";
import { FLIGHT_HEIGHTS, flightKindOf, isOnAirfield, liftOf, setLift, shadowOffset, stepLift, wantedLift } from "../flightHeight.js";

function makeField(world, x, y) {
    const field = world.createEntity();
    const building = new BuildingComponent("airfield", "factionC");
    Object.assign(building, { footprintWidth: 144, footprintHeight: 96 });
    field.addComponent(new TransformComponent(x, y));
    field.addComponent(building);
    field.addComponent(new HealthComponent(500));
    return field;
}

function makePlane(world, x, y, field = null) {
    const plane = world.createEntity();
    const unit = new UnitComponent("bomber", "factionC");
    unit.parkedAirfieldId = field?.id ?? null;
    const movement = new MovementComponent();
    movement.movementClass = "air";
    plane.addComponent(new TransformComponent(x, y));
    plane.addComponent(unit);
    plane.addComponent(movement);
    plane.addComponent(new CombatComponent(10, 100, 1000));
    plane.addComponent(new HealthComponent(100));
    const selectable = new SelectableComponent(10);
    selectable.setSize(240, 96);
    plane.addComponent(selectable);
    return plane;
}

describe("how high aircraft are shown", () => {
    test("every kind flies at least two tiles up, the airship highest", () => {
        const { air, bomber, airship } = FLIGHT_HEIGHTS;
        expect(Math.min(air.flying, bomber.flying, airship.flying)).toBeGreaterThanOrEqual(96);
        expect(airship.flying).toBeGreaterThan(bomber.flying);
        expect(bomber.flying).toBeGreaterThan(air.flying);
        expect(flightKindOf({ unitType: "bomber", isAirship: true })).toBe("airship");
        expect(flightKindOf({ unitType: "bomber" })).toBe("bomber");
        expect(flightKindOf({ unitType: "scout-plane" })).toBe("air");
        expect(wantedLift("bomber", true)).toBe(0);
        expect(wantedLift("airship", true)).toBeGreaterThan(0);
    });

    test("it climbs and sinks step by step and stops at the height it wants", () => {
        expect(stepLift(0, 110, 0.5)).toBe(40);
        expect(stepLift(110, 0, 0.5)).toBe(70);
        expect(stepLift(100, 110, 0.5)).toBe(110);
        expect(stepLift(50, 110, 0)).toBe(50);
    });

    test("the higher it is, the further away its shadow", () => {
        expect(shadowOffset(170).x).toBeGreaterThan(shadowOffset(110).x);
        expect(shadowOffset(0).x).toBeGreaterThan(0);
    });

    test("it only counts as parked while it stands still on its own living airfield", () => {
        const world = new World();
        const field = makeField(world, 500, 500);
        const plane = makePlane(world, 520, 510, field);
        expect(isOnAirfield(plane, world, 10000)).toBe(true);

        plane.getComponent(MovementComponent).isMoving = true;
        expect(isOnAirfield(plane, world, 10000)).toBe(false);
        plane.getComponent(MovementComponent).isMoving = false;

        plane.getComponent(CombatComponent).lastAttackTime = 9000;
        expect(isOnAirfield(plane, world, 10000)).toBe(false);
        expect(isOnAirfield(plane, world, 14000)).toBe(true);

        plane.getComponent(TransformComponent).x = 900; // hovers elsewhere, still remembers its field
        expect(isOnAirfield(plane, world, 14000)).toBe(false);
        plane.getComponent(TransformComponent).x = 520;

        field.getComponent(HealthComponent).isDead = true;
        expect(isOnAirfield(plane, world, 14000)).toBe(false);
        expect(isOnAirfield(makePlane(world, 520, 510), world, 14000)).toBe(false);
    });

    test("an aircraft is clicked and boxed where it is seen, not on the ground below", () => {
        const world = new World();
        const plane = makePlane(world, 500, 500);
        expect(liftOf(plane)).toBe(0);
        setLift(plane, 170);
        expect(hitTestPoint([plane], 500, 330)).toBe(plane);
        expect(hitTestPoint([plane], 500, 500)).toBeNull();
        const boxed = (from, to) => JSON.stringify(hitTestBox([plane], 400, from, 600, to), (key, value) => (value === plane ? "plane" : value));
        expect(boxed(300, 360)).toContain("plane");
        expect(boxed(470, 530)).not.toContain("plane");
    });
});

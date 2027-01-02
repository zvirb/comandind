/** Repairs by button, engineer and repair bay (C08, Q46). */

import fs from "fs";
import { World } from "../../World.js";
import { BuildingComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { createMatchState } from "../../../game/matchState.js";
import { REPAIR_STATES, RepairSystem, repairCost } from "../RepairSystem.js";

const T = 48;
const rules = JSON.parse(fs.readFileSync("public/assets/data/rules.json", "utf8")).repair;
const COSTS = { food: 4, concrete: 10, steel: 5, diesel: 6 }; // food and fuel are not needed again

function setup() {
    const world = new World();
    const match = createMatchState();
    Object.assign(match.resources.factionA, { concrete: 100, steel: 100, food: 0, diesel: 0 });
    const repairs = new RepairSystem(world, { match, rules, tileSize: T });
    world.addSystem(repairs);
    const add = (x, health, component) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(x * T, 0));
        entity.addComponent(new HealthComponent(100));
        entity.getComponent(HealthComponent).currentHealth = health;
        entity.addComponent(component);
        component.costs = COSTS;
        return entity;
    };
    const building = (x, health, type = "factory", faction = "factionA") => {
        const component = Object.assign(new BuildingComponent(type, faction), { footprintWidth: 2 * T, footprintHeight: 2 * T });
        return world.refreshEntity(add(x, health, component));
    };
    const unit = (x, health, type = "main-tank", movementClass = "tracked", faction = "factionA") => {
        const entity = add(x, health, new UnitComponent(type, faction));
        entity.addComponent(Object.assign(new MovementComponent(), { movementClass }));
        return world.refreshEntity(entity);
    };
    const run = (seconds) => { for (let i = 0; i < Math.round(seconds * 15); i++) world.update(1 / 15); };
    const hp = (entity) => entity.getComponent(HealthComponent).currentHealth;
    return { match, repairs, building, unit, run, hp };
}

test("the button mends a building for half of the recipe, then switches itself off", () => {
    const { match, building, run, hp } = setup();
    const factory = building(0, 0.001);
    const state = factory.getComponent(BuildingComponent);
    run(5);
    expect(hp(factory)).toBeCloseTo(0);
    expect(repairCost(factory, rules)).toEqual({ concrete: 5, steel: 3 });
    state.repairing = true;
    run(15);
    expect(hp(factory)).toBeCloseTo(50, 0);
    run(16);
    expect(hp(factory)).toBe(100);
    expect(state.repairing).toBe(false);
    expect(match.resources.factionA.concrete).toBeGreaterThanOrEqual(95);
    expect(match.resources.factionA.concrete).toBeLessThanOrEqual(96);
    expect(match.resources.factionA.steel).toBe(98); // 2.5 is owed, the half stays for next time
    expect(state.repairOwed.steel).toBeCloseTo(0.5, 1);
});

test("small repairs one after another are not free", () => {
    const { match, building, run } = setup();
    const factory = building(0, 100);
    const state = factory.getComponent(BuildingComponent);
    for (let i = 0; i < 20; i++) {
        factory.getComponent(HealthComponent).currentHealth = 90;
        state.repairing = true;
        run(4);
    }
    expect(match.resources.factionA.concrete).toBeLessThanOrEqual(91);
});

test("without materials a repair waits, and goes on when they come", () => {
    const { match, repairs, building, run, hp } = setup();
    match.resources.factionA.concrete = 0;
    const factory = building(0, 10);
    factory.getComponent(BuildingComponent).repairing = true;
    run(10);
    const stuck = hp(factory);
    expect(stuck).toBeLessThan(35);
    expect(repairs.states.get(factory)).toBe(REPAIR_STATES.WAITING);
    expect(match.resources.factionA).toMatchObject({ concrete: 0, steel: 100 });
    run(5);
    expect(hp(factory)).toBe(stuck);
    match.resources.factionA.concrete = 50;
    run(5);
    expect(hp(factory)).toBeGreaterThan(stuck);
    expect(repairs.states.get(factory)).toBe(REPAIR_STATES.WORKING);
});

test("a bay mends its own side's vehicles beside it, one at a time, and only with power", () => {
    const { building, unit, run, hp } = setup();
    const bay = building(0, 100, "repair");
    const first = unit(2, 50);
    const second = unit(-2, 50);
    const others = [unit(2.5, 50, "rifle-infantry", "infantry"), unit(2, 50, "main-tank", "tracked", "factionB"), unit(5, 50)];
    run(5);
    expect(hp(first)).toBeCloseTo(75, 0);
    expect(hp(second)).toBe(50);
    run(10);
    expect(hp(first)).toBe(100);
    expect(hp(second)).toBeGreaterThan(60);
    expect(others.map(hp)).toEqual([50, 50, 50]);
    bay.getComponent(BuildingComponent).powered = false;
    const before = hp(second);
    run(5);
    expect(hp(second)).toBe(before);
});

test("a recovery vehicle that stands still mends one standing vehicle near it, for the same materials as a bay", () => {
    const { match, unit, run, hp } = setup();
    const helper = unit(0, 50, "recovery-tank");
    helper.getComponent(UnitComponent).abilities = { fieldVehicleRepair: { radiusTiles: 2.5, healPerSecond: 10 } };
    const [first, second] = [unit(2, 50), unit(-2, 50)];
    const others = [unit(3, 50), unit(1, 50, "rifle", "infantry"), unit(1, 50, "main-tank", "tracked", "factionB")];
    helper.getComponent(MovementComponent).isMoving = true;
    run(2);
    expect(hp(first)).toBe(50);
    helper.getComponent(MovementComponent).isMoving = false;
    run(3);
    expect([hp(first), hp(second)].map(Math.round)).toEqual([80, 50]);
    first.getComponent(MovementComponent).isMoving = true; // it drives off, and the next one gets its turn
    run(2);
    expect([hp(first), hp(second)].map(Math.round)).toEqual([80, 70]);
    expect([helper, ...others].map(hp)).toEqual([50, 50, 50, 50]);
    expect(match.resources.factionA.concrete).toBeLessThan(100);
});

test("an engineer who stands beside a building mends it slowly and for free", () => {
    const { match, building, unit, run, hp } = setup();
    const factory = building(0, 50);
    const engineer = unit(2, 60, "engineer", "infantry");
    engineer.getComponent(MovementComponent).isMoving = true;
    run(3);
    expect(hp(factory)).toBe(50);
    engineer.getComponent(MovementComponent).isMoving = false;
    run(9);
    expect(hp(factory)).toBeCloseTo(60, 0);
    expect(match.resources.factionA).toMatchObject({ concrete: 100, steel: 100 });
});

test("nothing is mended while it goes up or is sold, or after it is gone", () => {
    const { building, run, hp } = setup();
    const rising = building(0, 50);
    Object.assign(rising.getComponent(BuildingComponent), { constructing: true, repairing: true });
    const dead = building(9, 50);
    dead.getComponent(BuildingComponent).repairing = true;
    dead.getComponent(HealthComponent).takeDamage(Infinity);
    run(3);
    expect([hp(rising), hp(dead)]).toEqual([50, 0]);
    expect(rising.getComponent(BuildingComponent).repairing).toBe(true); // starts when it stands
});

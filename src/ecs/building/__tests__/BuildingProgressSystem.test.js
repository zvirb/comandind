/** Buildings going up and being sold (B03, EC06). */

import { World } from "../../World.js";
import { BuildingComponent, CombatComponent, HealthComponent, TransformComponent } from "../../Component.js";
import { CombatSystem } from "../../System.js";
import { ProjectileSystem } from "../../combat/ProjectileSystem.js";
import { createMatchState } from "../../../game/matchState.js";
import { BuildingProgressSystem, refundOf } from "../BuildingProgressSystem.js";

const T = 48;
const COSTS = { concrete: 41, steel: 1 };

function setup() {
    const world = new World();
    const match = createMatchState();
    const progress = new BuildingProgressSystem(world, { match, tileSize: T, buildingDefs: new Map([["pylon", { buildMenu: false }]]) });
    world.addSystem(progress);
    const put = (tiles, type = "factory", faction = "factionA", x = 0) => {
        const entity = world.createEntity();
        const building = new BuildingComponent(type, faction);
        Object.assign(building, { footprintWidth: tiles * T, footprintHeight: T, costs: COSTS });
        entity.addComponent(new TransformComponent(x, 0));
        entity.addComponent(new HealthComponent(100));
        entity.addComponent(building);
        return world.refreshEntity(entity);
    };
    const stepsUntil = (done) => {
        let steps = 0;
        while (!done() && steps < 100) {
            world.update(1 / 15);
            steps++;
        }
        return steps / 15;
    };
    return { world, match, progress, put, stepsUntil };
}

test.each([[1, 1.2], [2, 1.8], [5, 2.4]])("a building %i tiles long rises in %f seconds and is sold in 60%% of that", (tiles, seconds) => {
    const { match, progress, put, stepsUntil } = setup();
    const entity = put(tiles);
    const building = entity.getComponent(BuildingComponent);
    progress.start(entity);
    expect(building.constructing).toBe(true);
    expect(Math.abs(stepsUntil(() => !building.constructing) - seconds)).toBeLessThan(0.1);

    const before = { ...match.resources.factionA };
    expect(progress.sell(entity)).toBe(true);
    expect(progress.sell(entity)).toBe(false); // already on its way
    expect(building.constructing).toBe(true);
    expect(Math.abs(stepsUntil(() => !entity.active) - seconds * 0.6)).toBeLessThan(0.1);
    expect(match.resources.factionA).toEqual({ ...before, concrete: before.concrete + 20 });
});

test("a building shot down while it is sold gives nothing back", () => {
    const { world, match, progress, put } = setup();
    const entity = put(2);
    const before = { ...match.resources.factionA };
    progress.sell(entity);
    entity.getComponent(HealthComponent).takeDamage(Infinity);
    for (let i = 0; i < 40; i++) world.update(1 / 15);
    expect(match.resources.factionA).toEqual(before);
});

test("parts of a line can't be sold", () => {
    const { progress, put } = setup();
    expect(progress.sell(put(1, "pylon"))).toBe(false);
});

test("half of every material comes back, rounded down", () => {
    expect(refundOf(COSTS)).toEqual({ concrete: 20 });
    expect(refundOf(undefined)).toEqual({});
});

test("a tower shoots only once it stands, but can be hit before", () => {
    const { world, progress, put } = setup();
    const fired = jest.fn();
    world.addSystem(new CombatSystem(world));
    world.addSystem(new ProjectileSystem(world, { onFire: fired }));
    const tower = put(1, "tower");
    tower.addComponent(new CombatComponent(10, 300, 5));
    world.refreshEntity(tower);
    const enemy = put(1, "tower", "factionB", 150);
    enemy.addComponent(new CombatComponent(10, 300, 5));
    world.refreshEntity(enemy);
    progress.start(tower);
    for (let i = 0; i < 10; i++) world.update(1 / 15);
    expect(fired.mock.calls.length).toBeGreaterThan(0);
    expect(fired.mock.calls.every(([{ attacker }]) => attacker === enemy)).toBe(true);
    expect(tower.getComponent(HealthComponent).currentHealth).toBeLessThan(100);
    for (let i = 0; i < 20; i++) world.update(1 / 15);
    expect(fired.mock.calls.some(([{ attacker }]) => attacker === tower)).toBe(true);
});

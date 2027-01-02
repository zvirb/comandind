/** P12: a step of the world can be worked out a piece at a time. */
import { System } from "../System.js";
import { World } from "../World.js";

function worldOf(names, seen, onUpdate = () => {}) {
    const world = new World();
    names.forEach((name, i) => {
        const system = new System(world);
        system.priority = i;
        system.update = () => {
            seen.push(name);
            onUpdate(name, world);
        };
        world.addSystem(system);
    });
    return world;
}

test("each system takes its step once, in order, and only then the step is finished", () => {
    const seen = [];
    const world = worldOf(["a", "b", "c"], seen);
    world.beginStep(1 / 15);
    world.isAhead = true;
    expect([world.tick, seen]).toEqual([1, []]);
    expect(world.goOn(0)).toBe(false);
    expect(seen).toEqual(["a"]);
    expect(world.systems.map((system) => world.hasTakenStep(system))).toEqual([true, false, false]);
    expect(world.goOn(0)).toBe(false);
    expect(world.goOn(0)).toBe(true);
    expect(seen).toEqual(["a", "b", "c"]);
    expect(world.goOn()).toBe(true);
    expect(world.systems.every((system) => world.hasTakenStep(system))).toBe(true);
    world.isAhead = false; // it is due now
    expect(world.systems.some((system) => world.hasTakenStep(system))).toBe(false);
});

test("a whole step first finishes the one that was begun", () => {
    const seen = [];
    const world = worldOf(["a", "b"], seen);
    world.beginStep(1 / 15);
    world.goOn(0);
    world.update(1 / 15);
    expect(seen).toEqual(["a", "b", "a", "b"]);
    expect(world.tick).toBe(2);
});

test("after an error the next step begins from the front, and a system that goes takes no step", () => {
    const seen = [];
    let fails = true;
    const world = worldOf(["a", "b", "c"], seen, (name) => {
        if (name === "b" && fails) throw new Error("broken");
    });
    expect(() => world.update(1 / 15)).toThrow("broken");
    fails = false;
    world.update(1 / 15);
    expect(seen).toEqual(["a", "b", "a", "b", "c"]);
    world.removeSystem(world.systems[2]);
    world.update(1 / 15);
    expect(seen.slice(5)).toEqual(["a", "b"]);
});

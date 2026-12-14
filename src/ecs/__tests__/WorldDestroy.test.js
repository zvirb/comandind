import { World } from "../World.js";

describe("World.destroy", () => {
    test("destroys every system and entity, then marks the world destroyed", () => {
        const world = new World();
        const system = { priority: 0, addEntity: jest.fn(), destroy: jest.fn() };
        world.addSystem(system);
        const entity = world.createEntity();
        const destroyEntity = jest.spyOn(entity, "destroy");

        world.destroy();

        expect(system.destroy).toHaveBeenCalledTimes(1);
        expect(destroyEntity).toHaveBeenCalledTimes(1);
        expect(world.systems).toHaveLength(0);
        expect(world.entities.size).toBe(0);
        expect(world.destroyed).toBe(true);
    });

    test("a second destroy does nothing", () => {
        const world = new World();
        const system = { priority: 0, addEntity: jest.fn(), destroy: jest.fn() };
        world.addSystem(system);
        world.destroy();
        world.destroy();
        expect(system.destroy).toHaveBeenCalledTimes(1);
    });
});

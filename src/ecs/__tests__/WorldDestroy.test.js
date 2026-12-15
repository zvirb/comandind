import { World } from "../World.js";
import { HealthComponent, TransformComponent } from "../Component.js";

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
describe("component removal", () => {
    test("removing a component or destroying its entity detaches it without errors", () => {
        const error = jest.spyOn(console, "error").mockImplementation(() => {});
        const entity = new World().createEntity();
        const health = new HealthComponent(10);
        const transform = new TransformComponent(1, 2);
        entity.addComponent(health).addComponent(transform);
        expect(health.entity).toBe(entity);

        entity.removeComponent(HealthComponent);
        expect(health.destroyed).toBe(true);
        expect(health.entity).toBeFalsy();

        entity.destroy();
        expect(transform.destroyed).toBe(true);
        expect(error).not.toHaveBeenCalled();
    });
});

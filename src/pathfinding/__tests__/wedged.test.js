/** A truck between a wall and an unpacked mine of its own side gets out again. */
import { describe, expect, test } from "@jest/globals";
import { MovementComponent, TransformComponent, UnitComponent, VelocityComponent } from "../../ecs/Component.js";
import { MetalTruckComponent } from "../../ecs/economy/MetalTruckSystem.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { MovementSystem } from "../../ecs/System.js";
import { World } from "../../ecs/World.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";

const T = 48;

/** A lane three tiles wide from top to bottom, with an unpacked mine at its left wall. The gap beside it is 11 pixels too narrow. */
function lane({ mineSide = "factionA", isUnpacked = true } = {}) {
    const world = new World();
    const tileMap = new TileMap({ width: 24, height: 30, tileSize: T });
    for (let y = 0; y < 30; y++) for (let x = 0; x < 24; x++) if (x < 10 || x > 12) tileMap.setTerrain(x, y, TERRAIN.CLIFF);
    const pathfinding = new PathfindingSystem(world, tileMap);
    world.addSystem(pathfinding);
    world.addSystem(new MovementSystem(world));
    const unit = (type, side, x, y) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(x, y));
        entity.addComponent(new VelocityComponent());
        entity.addComponent(Object.assign(new MovementComponent(), { speed: 70, movementClass: "wheeled", navWidth: 2 }));
        entity.addComponent(new UnitComponent(type, side));
        world.refreshEntity(entity);
        return entity;
    };
    const mine = unit("mobile-mine", mineSide, 10 * T + 15, 15 * T);
    mine.deployed = isUnpacked;
    const truck = unit("mine-truck", "factionA", 11.5 * T, 10 * T);
    truck.addComponent(new MetalTruckComponent());
    const order = () => truck.getComponent(MovementComponent).setTarget(11.5 * T, 24 * T);
    const y = () => truck.getComponent(TransformComponent).y / T;
    const run = (seconds) => {
        for (let i = 0; i < seconds * 10; i++) {
            // Trucks ask again after they gave up
            if (!truck.getComponent(MovementComponent).isMoving && y() < 23) order();
            world.update(0.1);
        }
    };
    order();
    return { world, pathfinding, truck, mine, run, y };
}

describe("a wedged unit", () => {
    test("waits first, then squeezes past the mine of its own side, which stays where it is", () => {
        const { run, y, mine } = lane();
        run(15);
        expect(y()).toBeLessThan(15);
        run(45);
        expect(y()).toBeGreaterThan(23);
        expect(mine.getComponent(TransformComponent)).toMatchObject({ x: 10 * T + 15, y: 15 * T });
    });

    test("never squeezes past an enemy", () => {
        const { run, y } = lane({ mineSide: "factionB" });
        run(90);
        expect(y()).toBeLessThan(15);
    });

    test("remembers after a save how long it has been wedged", () => {
        const { world, pathfinding, truck, run, y } = lane();
        run(18);
        const before = pathfinding.crowd.bodies.get(truck.id).wedge;
        expect(before.time).toBeGreaterThan(5);
        pathfinding.crowd.restoreFromJSON(JSON.parse(JSON.stringify(pathfinding.crowd.toJSON())), world);
        expect(pathfinding.crowd.bodies.get(truck.id).wedge).toEqual(before);
        expect(y()).toBeLessThan(15);
    });
});

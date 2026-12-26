import { World } from "../World.js";
import { Entity } from "../Entity.js";
import { MovementSystem, UnitMovementSystem } from "../System.js";
import { PathfindingSystem } from "../PathfindingSystem.js";
import {
    BuildingComponent, MovementComponent, TransformComponent, UnitComponent, VelocityComponent
} from "../Component.js";
import { DEFAULT_SIM_TICK_HZ } from "../../core/GameLoop.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { battlefield, mapFrom } from "../../dev/testMaps.js";

const T = 48;
const DT = 1 / DEFAULT_SIM_TICK_HZ;

function createGame(map) {
    Entity.nextId = 1;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    const pathfinding = new PathfindingSystem(world, map);
    world.addSystem(pathfinding);
    world.addSystem(new UnitMovementSystem(world));
    const unit = (tx, ty, { width = 1, speed = 240, movementClass = "tracked" } = {}) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent((tx + width / 2) * T, (ty + width / 2) * T));
        entity.addComponent(new VelocityComponent(0, 0, speed));
        entity.addComponent(new UnitComponent("main-tank", "factionA"));
        const movement = new MovementComponent();
        Object.assign(movement, { speed, navWidth: width, movementClass });
        entity.addComponent(movement);
        return world.refreshEntity(entity);
    };
    const building = (tx, ty, w, h) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent((tx + w / 2) * T, (ty + h / 2) * T));
        const component = new BuildingComponent("hq", "factionA");
        component.footprintWidth = w * T;
        component.footprintHeight = h * T;
        entity.addComponent(component);
        return world.refreshEntity(entity);
    };
    return { world, pathfinding, unit, building };
}

const at = (entity) => entity.getComponent(TransformComponent);
const mover = (entity) => entity.getComponent(MovementComponent);

/** Throws if any part of the unit's square is on ground it can't cross. */
function expectOnGround(map, entity) {
    const { x, y } = at(entity);
    const { navWidth, movementClass } = mover(entity);
    // Waypoints count as reached within 1 px, and cutting a corner can add as much again
    const half = (navWidth * T) / 2 - 2.3;
    for (let ty = Math.floor((y - half) / T); ty <= Math.floor((y + half) / T); ty++) {
        for (let tx = Math.floor((x - half) / T); tx <= Math.floor((x + half) / T); tx++) {
            if (!map.isPassable(tx, ty, movementClass)) {
                throw new Error(`Unit ${entity.id} (${navWidth} wide) at ${x},${y} is on blocked tile ${tx},${ty}`);
            }
        }
    }
}

function run(world, units, map, maxTicks, everyTick = () => {}) {
    for (let tick = 1; tick <= maxTicks; tick++) {
        world.update(DT);
        everyTick(tick);
        if (tick % 4 === 0) units.forEach((entity) => expectOnGround(map, entity));
        if (units.every((entity) => !mover(entity).isMoving)) return tick;
    }
    return Infinity;
}

describe("PathfindingSystem", () => {
    test("100 units cross a map of cliffs and lakes together, and all arrive", () => {
        const map = battlefield(128);
        const play = () => {
            const { world, pathfinding, unit } = createGame(map);
            const units = Array.from({ length: 100 }, (_, i) => unit(1 + (i % 10), 1 + Math.floor(i / 10)));
            world.update(DT);
            const goal = { x: 119 * T, y: 119 * T };
            pathfinding.calculateGroupMovement(units, goal.x, goal.y);
            world.update(DT);
            expect(pathfinding.getStats().requests).toBe(1); // one shared search
            const ticks = run(world, units, map, 4000);
            for (const entity of units) {
                expect(Math.hypot(at(entity).x - goal.x, at(entity).y - goal.y)).toBeLessThan(10 * T);
            }
            expect(pathfinding.getStats().requests).toBeLessThan(5); // and hardly anyone has to ask again
            return { ticks, hash: hashSimState(world) };
        };
        const first = play();
        // Straight across is 118 tiles each way at 5 tiles a second. Units have a size, so the block becomes a column
        const direct = (118 * Math.SQRT2 * T) / 240 / DT;
        expect(first.ticks).toBeLessThan(direct * 1.8);
        expect(play()).toEqual(first);
    }, 30000);

    test("3-tile vehicles use the 3-tile gap and never touch the 2-tile gap's walls", () => {
        const map = mapFrom(Array.from({ length: 30 }, (_, y) => {
            const open = (y >= 6 && y <= 7) || (y >= 20 && y <= 22);
            return `${".".repeat(14)}${open ? "." : "#"}${".".repeat(15)}`;
        }));
        const { world, unit } = createGame(map);
        const wide = unit(3, 5, { width: 3 });
        mover(wide).setTarget(24 * T, 6.5 * T);
        let crossedAt = null;
        const ticks = run(world, [wide], map, 3000, () => {
            if (crossedAt === null && at(wide).x > 14.5 * T) crossedAt = at(wide).y / T;
        });
        expect(ticks).toBeLessThan(3000);
        expect(crossedAt).toBeCloseTo(21.5, 1);
        expect(at(wide).x / T).toBeCloseTo(24, 1);
    });

    test("a mixed group parks without standing on one another", () => {
        const map = mapFrom(Array.from({ length: 40 }, () => ".".repeat(40)));
        const { world, pathfinding, unit } = createGame(map);
        const units = [
            ...Array.from({ length: 9 }, (_, i) => unit(1 + (i % 3), 1 + Math.floor(i / 3))),
            unit(6, 1, { width: 3 }),
            unit(6, 5, { width: 3 })
        ];
        world.update(DT);
        pathfinding.calculateGroupMovement(units, 25 * T, 25 * T);
        run(world, units, map, 1000);
        for (const wide of units.slice(9)) {
            for (const other of units.filter((entity) => entity !== wide)) {
                const gap = Math.max(Math.abs(at(wide).x - at(other).x), Math.abs(at(wide).y - at(other).y));
                expect(gap / T).toBeGreaterThan((3 + mover(other).navWidth) / 2 - 0.5);
            }
        }
    });

    test("a building placed across the way sends moving units round it; removing it opens the ground", () => {
        const map = mapFrom(Array.from({ length: 30 }, () => ".".repeat(40)));
        const { world, pathfinding, unit, building } = createGame(map);
        const tank = unit(3, 15);
        mover(tank).setTarget(35.5 * T, 15.5 * T);
        for (let i = 0; i < 8; i++) world.update(DT);
        expect(mover(tank).path).toHaveLength(1);

        const hq = building(18, 13, 5, 5);
        expect(map.getBuildingAt(18, 13)).toBe(hq.id);
        expect(run(world, [tank], map, 2000)).toBeLessThan(2000);
        expect(at(tank).x / T).toBeCloseTo(35.5, 1);

        world.removeEntity(hq);
        world.update(DT);
        expect(map.getBuildingAt(18, 13)).toBe(0);
        expect(pathfinding.nav.layer("tracked", 1).fits(20, 15)).toBe(true);
    });

    test("the same order again keeps the route, a new one replaces it, stop() ends it", () => {
        const map = mapFrom(Array.from({ length: 20 }, () => ".".repeat(40)));
        const { world, pathfinding, unit } = createGame(map);
        const tank = unit(2, 2);
        mover(tank).setTarget(30 * T, 10 * T);
        world.update(DT);
        const { path } = mover(tank);
        mover(tank).setTarget(30 * T, 10 * T);
        world.update(DT);
        expect(mover(tank).path).toBe(path);
        expect(pathfinding.getStats().requests).toBe(1);
        mover(tank).setTarget(10 * T, 15 * T);
        world.update(DT);
        expect(mover(tank).path.at(-1)).toEqual({ x: 10 * T, y: 15 * T });
        mover(tank).stop();
        world.update(DT);
        expect(pathfinding.getStats().plans).toBe(0);
    });

    test("aircraft fly straight, and without a map everything goes straight", () => {
        const map = mapFrom(Array.from({ length: 20 }, () => `${".".repeat(10)}#${".".repeat(9)}`));
        const { world, unit } = createGame(map);
        const plane = unit(2, 2, { movementClass: "air" });
        mover(plane).setTarget(18 * T, 10 * T);
        world.update(DT);
        expect(mover(plane).path).toEqual([{ x: 18 * T, y: 10 * T }]);

        const flat = createGame(null);
        const ute = flat.unit(2, 2);
        mover(ute).setTarget(18 * T, 10 * T);
        for (let i = 0; i < 300; i++) flat.world.update(DT);
        expect(at(ute).x).toBeCloseTo(18 * T, -1);
        expect(mover(ute).isMoving).toBe(false);
    });
});

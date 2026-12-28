import { World } from "../World.js";
import { Entity } from "../Entity.js";
import { MovementSystem, UnitMovementSystem } from "../System.js";
import { PathfindingSystem } from "../PathfindingSystem.js";
import { MovementComponent, TransformComponent, UnitComponent, VelocityComponent } from "../Component.js";
import { DEFAULT_SIM_TICK_HZ } from "../../core/GameLoop.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { battlefield, mapFrom } from "../../dev/testMaps.js";
import { bodyRadius } from "../../pathfinding/Crowd.js";

const T = 48;
const DT = 1 / DEFAULT_SIM_TICK_HZ;
const at = (entity) => entity.getComponent(TransformComponent);
const mover = (entity) => entity.getComponent(MovementComponent);
const open = (width, height) => mapFrom(Array.from({ length: height }, () => ".".repeat(width)));

function createGame(map) {
    Entity.nextId = 1;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    const pathfinding = new PathfindingSystem(world, map);
    world.addSystem(pathfinding);
    world.addSystem(new UnitMovementSystem(world));
    const unit = (tx, ty, { width = 1, speed = 240, movementClass = "tracked", faction = "factionA" } = {}) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent((tx + width / 2) * T, (ty + width / 2) * T));
        entity.addComponent(new VelocityComponent(0, 0, speed));
        entity.addComponent(new UnitComponent("main-tank", faction));
        const movement = new MovementComponent();
        Object.assign(movement, { speed, navWidth: width, movementClass });
        entity.addComponent(movement);
        return world.refreshEntity(entity);
    };
    const block = (count, columns, tx, ty, options) => Array.from({ length: count }, (_, i) =>
        unit(tx + (i % columns), ty + Math.floor(i / columns), options));
    const send = (units, tx, ty) => pathfinding.calculateGroupMovement(units, tx * T, ty * T);
    return { world, pathfinding, unit, block, send };
}

/** Deepest overlap of any two units, in pixels. */
function deepest(units) {
    let worst = 0;
    units.forEach((a, i) => units.slice(i + 1).forEach((b) => {
        const room = bodyRadius(mover(a), T) + bodyRadius(mover(b), T);
        worst = Math.max(worst, room - Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y));
    }));
    return worst;
}

/** Run until everyone has stopped. Nobody may overlap on the way. */
function run(world, units, maxTicks) {
    let worst = 0;
    for (let tick = 1; tick <= maxTicks; tick++) {
        world.update(DT);
        if (units.length < 100 || tick % 5 === 0) worst = Math.max(worst, deepest(units));
        if (units.every((entity) => !mover(entity).isMoving)) return { tick, worst };
    }
    return { tick: Infinity, worst };
}

describe("units keep clear of each other", () => {
    test("stress: 200 units cross a map of cliffs and lakes in both directions, all arrive, the same every time", () => {
        const play = () => {
            const { world, block, send } = createGame(battlefield(64, 20));
            const there = block(100, 10, 1, 1);
            const back = block(100, 10, 52, 52);
            world.update(DT);
            send(there, 56, 56);
            send(back, 7, 7);
            const { tick, worst } = run(world, [...there, ...back], 3000);
            expect(worst).toBeLessThan(0.5);
            expect(tick).toBeLessThan(Infinity);
            for (const entity of there) expect(at(entity).x + at(entity).y).toBeGreaterThan(80 * T);
            for (const entity of back) expect(at(entity).x + at(entity).y).toBeLessThan(48 * T);
            return hashSimState(world);
        };
        expect(play()).toEqual(play());
    }, 60000);

    test("two groups that meet in a lane one tile wide both get through", () => {
        const lane = mapFrom(Array.from({ length: 30 }, (_, y) =>
            `${".".repeat(18)}${y === 15 ? "...." : "####"}${".".repeat(18)}`));
        const { world, block, send } = createGame(lane);
        const east = block(20, 4, 8, 10);
        const west = block(20, 4, 28, 10);
        world.update(DT);
        send(east, 32, 15);
        send(west, 8, 15);
        const { tick, worst } = run(world, [...east, ...west], 3000);
        expect(worst).toBeLessThan(0.5);
        expect(tick).toBeLessThan(Infinity);
        for (const entity of east) expect(at(entity).x).toBeGreaterThan(22 * T);
        for (const entity of west) expect(at(entity).x).toBeLessThan(18 * T);
    }, 30000);

    test("a line of enemies is driven round, not through, and is not pushed", () => {
        const { world, unit, block, send } = createGame(open(40, 30));
        const line = Array.from({ length: 14 }, (_, i) => unit(20, 8 + i, { faction: "factionB" }));
        const before = line.map((entity) => [at(entity).x, at(entity).y]);
        const tanks = block(12, 4, 5, 13);
        world.update(DT);
        send(tanks, 34, 15);
        const { tick, worst } = run(world, [...line, ...tanks], 1500);
        expect(worst).toBeLessThan(0.5);
        expect(tick).toBeLessThan(Infinity);
        for (const entity of tanks) expect(at(entity).x).toBeGreaterThan(28 * T);
        expect(line.map((entity) => [at(entity).x, at(entity).y])).toEqual(before);
    });

    test("standing friends step aside in a lane; an unpacked one stays, and the unit waits until it has gone", () => {
        const lane = mapFrom(Array.from({ length: 9 }, (_, y) => (y === 4 ? "." : "#").repeat(30)));
        const game = createGame(lane);
        const parked = game.unit(10, 4);
        const tank = game.unit(2, 4);
        game.world.update(DT);
        mover(tank).setTarget(20.5 * T, 4.5 * T);
        expect(run(game.world, [parked, tank], 600).tick).toBeLessThan(600);
        expect(at(tank).x / T).toBeCloseTo(20.5, 1);
        expect(at(parked).x).toBeGreaterThan(at(tank).x);

        const other = createGame(lane);
        const mine = other.unit(10, 4);
        mine.deployed = true;
        const truck = other.unit(2, 4);
        other.world.update(DT);
        mover(truck).setTarget(20.5 * T, 4.5 * T);
        const { tick, worst } = run(other.world, [mine, truck], 400);
        expect(tick).toBe(Infinity);
        expect(worst).toBeLessThan(0.5);
        expect(at(mine).x).toBe(10.5 * T);
        other.world.removeEntity(mine);
        expect(run(other.world, [truck], 400).tick).toBeLessThan(400);
        expect(at(truck).x / T).toBeCloseTo(20.5, 1);
    });

    test("a truck asked to make room where there is none drives on instead of standing there for good", () => {
        // Between a wall in the north, an unpacked rig in the west and a tank that wants to go west
        const { world, unit, send } = createGame(mapFrom(Array.from({ length: 16 }, (_, y) =>
            (y < 6 ? "~" : ".").repeat(24))));
        const rig = unit(8.45, 6.5, { width: 2 });
        rig.deployed = true;
        const truck = unit(10.34, 6.18, { width: 2 });
        const tank = unit(12.07, 5.98);
        world.update(DT);
        send([tank], 3, 6.5);
        for (let i = 0; i < 30; i++) world.update(DT);
        expect(at(truck).x).toBeLessThan(11.4 * T);
        send([truck], 21, 14);
        const { tick } = run(world, [truck], 300);
        expect(tick).toBeLessThan(Infinity);
        expect(at(truck).x).toBeGreaterThan(17 * T);
    });

    test("a building put up over a vehicle doesn't hold it for good", () => {
        const map = open(24, 16);
        const { world, unit, send, pathfinding } = createGame(map);
        const truck = unit(9, 6, { width: 2 });
        const tank = unit(9.5, 8.4);
        // Both have made room for somebody before
        const passers = [unit(4, 6.8), unit(4, 8.4)];
        world.update(DT);
        passers.forEach((passer) => send([passer], 20, at(passer).y / T));
        run(world, passers, 200);
        expect(at(truck).x / T).toBeCloseTo(10, 0);
        map.setBuildingOccupancy(99, 8, 5, 4, 4);
        pathfinding.nav.refresh(8, 5, 11, 8);
        send([truck], 3, 7);
        send([tank], 20, 7);
        const { tick } = run(world, [truck, tank], 300);
        expect(tick).toBeLessThan(Infinity);
        expect(at(truck).x).toBeLessThan(5 * T);
        expect(at(tank).x).toBeGreaterThan(18 * T);
    });

    test("units sent one after another to the same point, as from a factory, gather round it", () => {
        const { world, unit } = createGame(open(40, 40));
        const goal = { x: 25 * T, y: 25.3 * T };
        const units = [];
        for (let i = 0; i < 30; i++) {
            units.push(unit(3, 3));
            world.update(DT);
            mover(units[i]).setTarget(goal.x, goal.y);
            for (let tick = 0; tick < 30; tick++) world.update(DT);
        }
        const { tick, worst } = run(world, units, 600);
        expect(tick).toBeLessThan(Infinity);
        expect(worst).toBeLessThan(0.5);
        for (const entity of units) expect(Math.hypot(at(entity).x - goal.x, at(entity).y - goal.y)).toBeLessThan(7 * T);
    });

    test("units sent to the same point all at once end up near it and stop", () => {
        const { world, block } = createGame(open(40, 40));
        const units = block(30, 6, 2, 2);
        world.update(DT);
        units.forEach((entity) => mover(entity).setTarget(25 * T, 25 * T));
        const { tick, worst } = run(world, units, 1000);
        expect(tick).toBeLessThan(Infinity);
        expect(worst).toBeLessThan(0.5);
        for (const entity of units) expect(Math.hypot(at(entity).x - 25 * T, at(entity).y - 25 * T)).toBeLessThan(12 * T);
    });

    test("units that start on one spot spread out, also without a map", () => {
        for (const map of [open(40, 40), null]) {
            const { world, unit } = createGame(map);
            const units = Array.from({ length: 20 }, () => unit(20, 20));
            for (let i = 0; i < 150; i++) world.update(DT);
            expect(deepest(units)).toBeLessThan(0.6);
        }
    });

    test("wide vehicles, tanks and infantry share a gap without touching", () => {
        const gap = mapFrom(Array.from({ length: 40 }, (_, y) =>
            `${".".repeat(22)}${y >= 16 && y < 20 ? ".." : "##"}${".".repeat(22)}`));
        const { world, unit, block, send } = createGame(gap);
        const east = [
            ...block(12, 4, 2, 6),
            ...block(10, 5, 2, 12, { movementClass: "infantry", speed: 160 }),
            ...[0, 1, 2].map((i) => unit(3 + 4 * i, 20, { width: 3, speed: 120 }))
        ];
        const west = [...block(12, 4, 34, 10), ...[0, 1].map((i) => unit(32 + 4 * i, 20, { width: 2, speed: 150 }))];
        world.update(DT);
        send(east, 35, 18);
        send(west, 9, 18);
        const { tick, worst } = run(world, [...east, ...west], 3000);
        expect(worst).toBeLessThan(0.5);
        expect(tick).toBeLessThan(Infinity);
    });

    test("aircraft pass over vehicles", () => {
        const { world, unit } = createGame(open(30, 10));
        const tank = unit(10, 4);
        const plane = unit(2, 4, { movementClass: "air" });
        world.update(DT);
        mover(plane).setTarget(20.5 * T, 4.5 * T);
        for (let i = 0; i < 200 && mover(plane).isMoving; i++) {
            world.update(DT);
            expect(at(plane).y).toBeCloseTo(4.5 * T, 1);
        }
        expect(mover(plane).isMoving).toBe(false);
        expect(at(tank).x).toBe(10.5 * T);
    });
});

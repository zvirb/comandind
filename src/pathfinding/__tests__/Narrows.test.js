import { World } from "../../ecs/World.js";
import { Entity } from "../../ecs/Entity.js";
import { MovementSystem, UnitMovementSystem } from "../../ecs/System.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { MovementComponent, TransformComponent, UnitComponent, VelocityComponent } from "../../ecs/Component.js";
import { mapFrom } from "../../dev/testMaps.js";
import { bodyRadius } from "../Crowd.js";

const TILE = 48;
const DT = 1 / 15;
const [WIDTH, HEIGHT, ROW] = [45, 31, 15];
const TANK = { speed: 50.4, turnRate: 120, accelTime: 1, brakeTime: 0.5 };
const TRUCK = { speed: 45, movementClass: "wheeled", turnRate: 110, accelTime: 1.2, brakeTime: 0.6 };
const SOLDIER = { speed: 34, movementClass: "infantry" };
const WIDE = { ...TANK, navWidth: 2, speed: 36 };

const at = (unit) => unit.getComponent(TransformComponent);
const movementOf = (unit) => unit.getComponent(MovementComponent);
const tanks = (count) => Array(count).fill(TANK);
const mapOf = (isOpen) => mapFrom(Array.from({ length: HEIGHT }, (_, y) => Array.from({ length: WIDTH }, (__, x) => (isOpen(x, y) ? "." : "#")).join("")));
/** Two open fields with a lane of this width and 13 tiles long between them. */
const lane = (width) => {
    const top = ROW - Math.floor(width / 2);
    return mapOf((x, y) => x < 16 || x > 28 || (y >= top && y < top + width));
};
/** Buildings of 3 by 3 tiles with streets one tile wide between them. */
const base = () => mapOf((x, y) => !(x >= 14 && x <= 32 && y >= 4 && y <= 26 && (x - 14) % 4 !== 3 && (y - 4) % 4 !== 3));

/** Two groups that are sent to each other's side. `left` and `right`: the tile where each starts. */
function swap(map, [left, right], kinds = tanks(8), { sides = ["p1", "p1"], ends = [16, 29] } = {}) {
    Entity.nextId = 1;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    const pathfinding = new PathfindingSystem(world, map);
    world.addSystem(pathfinding);
    world.addSystem(new UnitMovementSystem(world));
    const group = (x, step, list, side) => list.map((options, i) => {
        const entity = world.createEntity();
        const wide = options.navWidth ?? 1;
        const abreast = 4 / wide;
        entity.addComponent(new TransformComponent(
            (x + step * wide * Math.floor(i / abreast) + wide / 2) * TILE, (13 + (i % abreast) * wide + wide / 2) * TILE));
        entity.addComponent(new VelocityComponent(0, 0, options.speed));
        entity.addComponent(new UnitComponent("main-tank", side));
        entity.addComponent(Object.assign(new MovementComponent(), options));
        world.refreshEntity(entity);
        return entity;
    });
    const a = group(left, -1, kinds, sides[0]);
    const b = group(right, 1, [...kinds].reverse(), sides[1]);
    world.update(DT);
    pathfinding.calculateGroupMovement(a, 37 * TILE, 15 * TILE);
    pathfinding.calculateGroupMovement(b, 7 * TILE, 15 * TILE);
    const units = [...a, ...b];
    /** Seconds until `isDone`, or Infinity after `limit`. No two units may overlap meanwhile. */
    const run = (limit, isDone) => {
        for (let step = 1; step <= limit * 15; step++) {
            world.update(DT);
            if (step % 15 !== 0) continue;
            expect(deepestOverlap(units)).toBeLessThan(1);
            if (isDone()) return step / 15;
        }
        return Infinity;
    };
    const isThrough = () => a.every((unit) => at(unit).x > ends[1] * TILE) && b.every((unit) => at(unit).x < ends[0] * TILE);
    return { world, pathfinding, a, b, units, run, isThrough, narrows: pathfinding.narrows, knots: pathfinding.knots };
}

function deepestOverlap(units) {
    let deepest = 0;
    units.forEach((a, i) => units.slice(i + 1).forEach((b) => {
        const room = bodyRadius(movementOf(a), TILE) + bodyRadius(movementOf(b), TILE);
        deepest = Math.max(deepest, room - Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y));
    }));
    return deepest;
}

const PLACES = [[8, 36], [8, 35], [8, 38], [11, 36], [6, 40], [12, 33]];

describe("two groups of 8 tanks that meet, from six starting places each", () => {
    // Seconds on average before U66: 71, 69 and 53 in the lanes, 101 in the base
    test.each([[2, 71], [3, 69], [4, 53]])("a lane %i tiles wide: all through within 75 seconds, faster than %i on average", (width, before) => {
        const times = PLACES.map((places) => {
            const { run, isThrough } = swap(lane(width), places);
            return run(75, isThrough);
        });
        expect(Math.max(...times)).toBeLessThanOrEqual(75);
        expect(times.reduce((sum, time) => sum + time, 0) / times.length).toBeLessThan(before * 0.75);
    });

    test("between the buildings of a base", () => {
        const times = [34, 35, 36, 37, 38, 40].map((right) => {
            const { run, isThrough } = swap(base(), [9, right], tanks(8), { ends: [14, 33] });
            return run(75, isThrough);
        });
        expect(Math.max(...times)).toBeLessThanOrEqual(75);
        expect(times.reduce((sum, time) => sum + time, 0) / times.length).toBeLessThan(101 * 0.75);
    });
});

describe("room for two lanes", () => {
    test.each([2, 3, 4])("in a lane %i tiles wide each group keeps to its right, and nobody has to make way", (width) => {
        const { run, isThrough, a, b, knots, narrows } = swap(lane(width), [8, 36], tanks(4));
        const middle = (ROW - Math.floor(width / 2) + width / 2) * TILE;
        const isIn = (unit) => at(unit).x > 17 * TILE && at(unit).x < 28 * TILE;
        const time = run(60, () => {
            for (const unit of a) if (isIn(unit)) expect(at(unit).y).toBeGreaterThan(middle); // going right, its right is below
            for (const unit of b) if (isIn(unit)) expect(at(unit).y).toBeLessThan(middle);
            return isThrough();
        });
        expect(time).toBeLessThan(45);
        expect(knots.stats.knots).toBe(0);
        expect(narrows.stats).toMatchObject({ lanes: 8, detours: 0, waits: 0 });
    });

    test.each([2, 3, 4])("also soldiers, tanks and trucks mixed, in a lane %i tiles wide", (width) => {
        const { run, isThrough } = swap(lane(width), [8, 36], [TANK, SOLDIER, TRUCK, SOLDIER, TANK, TRUCK, SOLDIER, TANK]);
        expect(run(60, isThrough)).toBeLessThan(60);
    });

    test("units two tiles wide need four tiles for it, and wait for each other in three", () => {
        const four = swap(lane(4), [8, 36], [WIDE, WIDE, WIDE]);
        expect(four.run(60, four.isThrough)).toBeLessThan(60);
        expect(four.narrows.stats).toMatchObject({ lanes: 6, waits: 0 });
        const three = swap(lane(3), [8, 36], [WIDE, WIDE]);
        expect(three.run(90, three.isThrough)).toBeLessThan(90);
        expect(three.narrows.stats).toMatchObject({ lanes: 0, waits: 1 });
    });

    test("once through, they drive like all others again", () => {
        const { run, units, pathfinding } = swap(lane(2), [8, 36], tanks(4));
        expect(run(60, () => units.every((unit) => !movementOf(unit).isMoving))).toBeLessThan(60);
        expect(units.some(({ id }) => pathfinding.narrows.isPassing(id))).toBe(false);
    });
});

describe("room for one only", () => {
    test("with a free street beside it, one group takes that instead of waiting", () => {
        // The same lane, one tile wide, and a second one six tiles further down
        const map = mapOf((x, y) => x < 16 || x > 28 || y === 15 || y === 21);
        const { run, a, b, isThrough, narrows } = swap(map, [8, 36], tanks(4));
        const rows = [new Set(), new Set()];
        const time = run(60, () => {
            [a, b].forEach((group, i) => group.forEach((unit) => {
                if (at(unit).x > 17 * TILE && at(unit).x < 28 * TILE) rows[i].add(Math.floor(at(unit).y / TILE));
            }));
            return isThrough();
        });
        expect(time).toBeLessThan(60);
        expect(rows.map((set) => [...set]).sort((x, y) => x[0] - y[0])).toEqual([[15], [21]]);
        expect(narrows.stats).toMatchObject({ lanes: 0, detours: 1, waits: 0 });
    });

    test("without another way, the second group waits outside until the first is through", () => {
        const { run, a, b, isThrough, knots, narrows } = swap(lane(1), [8, 36], tanks(3));
        const isIn = (unit) => at(unit).x > 16 * TILE && at(unit).x < 29 * TILE;
        const time = run(75, () => {
            expect(a.some(isIn) && b.some(isIn)).toBe(false);
            return isThrough();
        });
        expect(time).toBeLessThan(75);
        expect(narrows.stats.waits).toBe(1);
        expect(knots.stats.knots).toBe(0);
    });
});

test("enemies settle nothing with each other", () => {
    const { run, narrows } = swap(lane(3), [8, 36], tanks(4), { sides: ["p1", "p2"] });
    run(20, () => false);
    expect(narrows.stats).toEqual({ lanes: 0, detours: 0, waits: 0 });
});

test("groups that go the same way, or meet in the open, drive on as they are", () => {
    const open = swap(mapOf(() => true), [8, 36]);
    open.run(30, () => false);
    expect(open.narrows.stats).toEqual({ lanes: 0, detours: 0, waits: 0 });
    const along = swap(lane(3), [8, 36], tanks(4));
    along.pathfinding.calculateGroupMovement(along.b, 41 * TILE, 15 * TILE);
    along.run(30, () => false);
    expect(along.narrows.stats).toEqual({ lanes: 0, detours: 0, waits: 0 });
});

test("a house that is built in the lane is seen at the next look", () => {
    const map = lane(4);
    const { narrows, pathfinding } = swap(map, [8, 36]);
    const layer = pathfinding.nav.layer("tracked", 1);
    expect(narrows.sectionAt(layer, 22.5 * TILE, 15.5 * TILE, 1, 0)).toMatchObject({ from: 13, to: 16, sign: 1 });
    map.setBuildingOccupancy(77, 22, 13, 1, 2);
    pathfinding.groundChanged({ x0: 22, y0: 13, x1: 22, y1: 14 });
    expect(narrows.sectionAt(pathfinding.nav.layer("tracked", 1), 22.5 * TILE, 15.5 * TILE, -1, 0)).toMatchObject({ from: 15, to: 16, sign: -1 });
});

describe("the same on every computer, and after a save", () => {
    const places = (units) => units.map((unit) => [at(unit).fx, at(unit).fy]);

    test.each([["a lane", () => lane(2)], ["a base", base]])("two runs in %s end the same", (_, map) => {
        const ends = [1, 2].map(() => {
            const { run, units } = swap(map(), [9, 36]);
            run(35, () => false);
            return places(units);
        });
        expect(ends[0]).toEqual(ends[1]);
    });

    test.each([[2, 15], [1, 25]])("a match saved while they pass a lane %i wide goes on as if nothing had been", (width, seconds) => {
        const matches = [1, 2].map(() => swap(lane(width), [8, 36], tanks(4)));
        for (const { run } of matches) run(seconds, () => false);
        const [{ pathfinding }] = matches;
        const saved = JSON.parse(JSON.stringify(pathfinding.toJSON()));
        pathfinding.restoreFromJSON(saved);
        expect(JSON.parse(JSON.stringify(pathfinding.toJSON())).narrows).toEqual(saved.narrows);
        const times = matches.map(({ run, isThrough }) => run(75, isThrough));
        expect(times[0]).toBeLessThan(75);
        expect(places(matches[0].units)).toEqual(places(matches[1].units));
    });
});

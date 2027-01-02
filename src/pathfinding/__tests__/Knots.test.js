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

const at = (unit) => unit.getComponent(TransformComponent);
const movementOf = (unit) => unit.getComponent(MovementComponent);

/** Two open fields with a lane of this width and 13 tiles long between them. */
const lane = (width) => {
    const top = ROW - Math.floor(width / 2);
    return mapFrom(Array.from({ length: HEIGHT }, (_, y) => Array.from({ length: WIDTH }, (__, x) => (
        x >= 16 && x <= 28 && (y < top || y >= top + width) ? "#" : ".")).join("")));
};

function game(map) {
    Entity.nextId = 1;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    const pathfinding = new PathfindingSystem(world, map);
    world.addSystem(pathfinding);
    world.addSystem(new UnitMovementSystem(world));
    const units = [];
    const unit = (tx, ty, options = TANK, side = "p1") => {
        const entity = world.createEntity();
        const width = options.navWidth ?? 1;
        entity.addComponent(new TransformComponent((tx + width / 2) * TILE, (ty + width / 2) * TILE));
        entity.addComponent(new VelocityComponent(0, 0, options.speed));
        entity.addComponent(new UnitComponent("main-tank", side));
        entity.addComponent(Object.assign(new MovementComponent(), options));
        world.refreshEntity(entity);
        units.push(entity);
        return entity;
    };
    const group = (x, step, kinds, side) => kinds.map((kind, i) => unit(x + step * Math.floor(i / 4), 13 + (i % 4), kind, side));
    const send = (movers, tx, ty) => pathfinding.calculateGroupMovement(movers, tx * TILE, ty * TILE);
    /** Seconds until `isDone`, or null after `limit`. No two units may overlap meanwhile. */
    const run = (limit, isDone) => {
        for (let step = 1; step <= limit * 15; step++) {
            world.update(DT);
            if (step % 15 !== 0) continue;
            expect(deepestOverlap(units)).toBeLessThan(1);
            if (isDone()) return step / 15;
        }
        return null;
    };
    return { world, pathfinding, units, unit, group, send, run };
}

function deepestOverlap(units) {
    let deepest = 0;
    units.forEach((a, i) => units.slice(i + 1).forEach((b) => {
        const room = bodyRadius(movementOf(a), TILE) + bodyRadius(movementOf(b), TILE);
        deepest = Math.max(deepest, room - Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y));
    }));
    return deepest;
}

/** Two groups that swap the ends of a lane. */
function swap(width, left, right, sides = ["p1", "p1"], prepare = () => {}) {
    const match = game(lane(width));
    const [a, b] = [match.group(8, -1, left, sides[0]), match.group(36, 1, right, sides[1])];
    match.units.forEach(prepare);
    match.world.update(DT);
    match.send(a, 37, 15);
    match.send(b, 7, 15);
    const isThrough = () => a.every((unit) => at(unit).x > 29 * TILE) && b.every((unit) => at(unit).x < 16 * TILE);
    return { ...match, a, b, isThrough };
}

const tanks = (count) => Array(count).fill(TANK);

describe("groups that block each other untangle", () => {
    test.each([[2, 3], [2, 8], [3, 3], [3, 8], [4, 3], [4, 8]])("a lane %i tiles wide, %i tanks a side: all through within 90 seconds", (width, count) => {
        const { run, isThrough } = swap(width, tanks(count), tanks(count));
        expect(run(90, isThrough)).not.toBeNull();
    });

    test.each([2, 3, 4])("soldiers, tanks and trucks mixed in a lane %i tiles wide", (width) => {
        const mix = [TANK, SOLDIER, TRUCK, SOLDIER, TANK, TRUCK, SOLDIER, TANK];
        const { run, isThrough } = swap(width, mix, [...mix].reverse());
        expect(run(90, isThrough)).not.toBeNull();
    });

    test("three groups at a crossing", () => {
        const rows = Array.from({ length: 41 }, (_, y) => Array.from({ length: 45 }, (__, x) => (
            (x >= 21 && x <= 23) || (y >= 19 && y <= 21) || x < 12 || x > 32 || y < 10 || y > 30 ? "." : "#")).join(""));
        const match = game(mapFrom(rows));
        const line = (tx, ty) => tanks(6).map((kind, i) => match.unit(tx + (i % 3), ty + Math.floor(i / 3), kind));
        const [west, east, north] = [line(5, 19), line(37, 19), line(21, 4)];
        match.world.update(DT);
        match.send(west, 39, 20);
        match.send(east, 6, 20);
        match.send(north, 22, 36);
        const isThrough = () => west.every((unit) => at(unit).x > 33 * TILE) && east.every((unit) => at(unit).x < 12 * TILE)
            && north.every((unit) => at(unit).y > 31 * TILE);
        expect(match.run(90, isThrough)).not.toBeNull();
    });

    // From the second starting place one group wedges itself at a corner
    test.each([[35, 120], [38, 120]])("inside a base: two groups that meet between the buildings, one from tile %i", (from, limit) => {
        // Buildings of 3 by 3 tiles with streets one tile wide between them
        const rows = Array.from({ length: HEIGHT }, (_, y) => Array.from({ length: WIDTH }, (__, x) => (
            x >= 14 && x <= 32 && y >= 4 && y <= 26 && (x - 14) % 4 !== 3 && (y - 4) % 4 !== 3 ? "#" : ".")).join(""));
        const match = game(mapFrom(rows));
        const [a, b] = [match.group(9, -1, tanks(8)), match.group(from, 1, tanks(8))];
        match.world.update(DT);
        match.send(a, 37, 15);
        match.send(b, 7, 15);
        expect(match.run(limit, () => a.every((unit) => at(unit).x > 33 * TILE) && b.every((unit) => at(unit).x < 14 * TILE))).not.toBeNull();
    });

    test("one group alone in a lane: its leaders don't wait for the ones they hold up", () => {
        const { run, send, group, world } = game(lane(1));
        const tail = group(8, -1, tanks(12));
        world.update(DT);
        send(tail, 37, 15);
        expect(run(90, () => tail.every((unit) => at(unit).x > 29 * TILE))).not.toBeNull();
    });
});

test("a marching group that got split up doesn't stand still with each waiting for another", () => {
    const { run, send, unit, world, pathfinding } = game(mapFrom(Array.from({ length: HEIGHT }, () => ".".repeat(WIDTH))));
    const trio = [unit(8, 14), unit(8, 16), unit(9, 15)];
    world.update(DT);
    send(trio, 40, 15);
    world.update(DT);
    [...pathfinding.groups.values()][0].maxLengthPx = 8 * TILE;
    // The third was led away: it is ahead of the others, but its way back to the route is the longest
    const lost = trio[2];
    Object.assign(at(lost), { x: 26 * TILE, y: 28 * TILE });
    const { path } = movementOf(lost);
    path.splice(0, path.length, { x: 8 * TILE, y: 28 * TILE }, { x: 8 * TILE, y: 15 * TILE }, { x: 40 * TILE, y: 15 * TILE });
    expect(run(120, () => trio.every((tank) => at(tank).x > 36 * TILE))).not.toBeNull();
});

test("a group that starts beside a wall drives round its corner, not through it", () => {
    const { run, send, group, world, units } = game(lane(2));
    const line = group(14, -1, [TANK, SOLDIER, TRUCK, SOLDIER, TANK, TRUCK, SOLDIER, TANK]);
    line.forEach((unit, i) => {
        at(unit).x = (14.5 - (i % 2)) * TILE;
        at(unit).y = (5.5 + Math.floor(i / 2)) * TILE;
    });
    world.update(DT);
    send(line, 37, 15);
    const isInWall = ({ x, y }) => x >= 16 * TILE && x < 29 * TILE && (y < 14 * TILE || y >= 16 * TILE);
    expect(run(120, () => {
        expect(units.some((unit) => isInWall(at(unit)))).toBe(false);
        return line.every((unit) => at(unit).x > 29 * TILE);
    })).not.toBeNull();
});

describe("whose order counts", () => {
    /** Run a jam until somebody makes way. */
    function untilSomeoneMakesWay(match) {
        const { run, a, b } = match;
        const isMakingWay = (unit) => movementOf(unit).makingWay;
        expect(run(60, () => [...a, ...b].some(isMakingWay))).not.toBeNull();
        return [...a, ...b].filter(isMakingWay);
    }

    /** Groups of 8 tanks that jam, because nobody looks ahead (U66). */
    const jam = () => {
        const match = swap(2, tanks(8), tanks(8));
        match.pathfinding.narrows.update = () => {};
        return match;
    };

    test("a unit that makes way keeps its target and arrives", () => {
        const match = jam();
        const targets = new Map(match.units.map((unit) => [unit.id, { x: movementOf(unit).targetX, y: movementOf(unit).targetY }]));
        for (const unit of untilSomeoneMakesWay(match)) {
            const { targetX: x, targetY: y } = movementOf(unit);
            // Two of a group may swap their places in it, so the target is one of the group's
            expect([...targets.values()]).toContainEqual({ x, y });
        }
        expect(match.run(90, () => match.units.every((unit) => !movementOf(unit).isMoving))).not.toBeNull();
        expect(match.isThrough()).toBe(true);
        expect(match.pathfinding.knots.members.size).toBe(0);
    });

    test("a new order is followed at once", () => {
        const match = jam();
        const [unit] = untilSomeoneMakesWay(match);
        const side = match.a.includes(unit) ? 5 : 40;
        movementOf(unit).setTarget(side * TILE, 26 * TILE);
        match.world.update(DT);
        match.world.update(DT);
        expect(movementOf(unit).makingWay).toBe(false);
        expect(movementOf(unit).targetY).toBe(26 * TILE);
        // It may stand in the middle of the lane, with others behind it
        expect(match.run(120, () => Math.hypot(at(unit).x - side * TILE, at(unit).y - 26 * TILE) < TILE)).not.toBeNull();
    });

    test("enemies don't make way for each other", () => {
        const { run, pathfinding } = swap(3, tanks(4), tanks(4), ["p1", "p2"]);
        run(40, () => false);
        expect(pathfinding.knots.stats.knots).toBe(0);
    });

    test("allies make way for each other like units of one side", () => {
        const match = swap(3, tanks(8), tanks(8), ["p1", "p2"], (unit) => {
            unit.getComponent(UnitComponent).team = 1;
        });
        expect(match.run(90, match.isThrough)).not.toBeNull();
    });

    test("a unit that is removed while others wait for it holds nobody up", () => {
        const match = jam();
        untilSomeoneMakesWay(match);
        const { members } = match.pathfinding.knots;
        const gone = new Set(match.units.filter((unit) => members.get(unit.id)?.first));
        for (const unit of gone) match.world.removeEntity(unit);
        const rest = match.units.filter((unit) => !gone.has(unit));
        match.units.splice(0, match.units.length, ...rest);
        match.world.update(DT);
        expect(match.run(90, () => rest.every((unit) => !movementOf(unit).isMoving))).not.toBeNull();
        expect(members.size).toBe(0);
    });
});

describe("the same on every computer, and after a save", () => {
    const places = (units) => units.map((unit) => [at(unit).fx, at(unit).fy]);

    test("two runs end the same", () => {
        const ends = [1, 2].map(() => {
            const { run, units } = swap(3, tanks(8), tanks(8));
            run(45, () => false);
            return places(units);
        });
        expect(ends[0]).toEqual(ends[1]);
    });

    test("a match saved in the middle of a jam goes on and everybody gets through", () => {
        const match = swap(2, tanks(8), tanks(8));
        match.pathfinding.narrows.update = () => {}; // nobody looks ahead (U66), so that they do jam
        expect(match.run(60, () => match.pathfinding.knots.knots.length > 0)).not.toBeNull();
        const saved = JSON.parse(JSON.stringify(match.pathfinding.toJSON()));
        const making = match.units.filter((unit) => movementOf(unit).makingWay).map((unit) => unit.id);
        match.pathfinding.restoreFromJSON(saved);
        expect(match.units.filter((unit) => movementOf(unit).makingWay).map((unit) => unit.id)).toEqual(making);
        expect(JSON.parse(JSON.stringify(match.pathfinding.toJSON())).knots).toEqual(saved.knots);
        expect(match.run(90, match.isThrough)).not.toBeNull();
    });

    test("a match saved while a knot is being looked at goes on with the same look", () => {
        const match = swap(2, tanks(8), tanks(8));
        const { pathfinding, world, units } = match;
        pathfinding.narrows.update = () => {};
        for (let step = 0; step < 60 * 15 && !pathfinding.knots.tangle; step++) world.update(DT);
        const saved = JSON.parse(JSON.stringify(pathfinding.knots.toJSON()));
        expect(saved.tangle.streams.flat().length).toBeGreaterThan(1);

        const { knots } = pathfinding;
        knots.restoreFromJSON(saved);
        expect(JSON.parse(JSON.stringify(knots.toJSON()))).toEqual(saved);
        // One who is gone by the next step is left out, and the others still get through
        const gone = units.find((unit) => unit.id === saved.tangle.streams[0][0]);
        world.removeEntity(gone);
        units.splice(units.indexOf(gone), 1);
        [match.a, match.b].filter((side) => side.includes(gone)).forEach((side) => side.splice(side.indexOf(gone), 1));
        expect(match.run(90, match.isThrough)).not.toBeNull();
    });
});

test("a knot of a hundred units is looked at one stream a step, each with a limited search", () => {
    const match = game(lane(4));
    const crowd = (x, step) => Array.from({ length: 50 }, (_, i) => match.unit(x + step * Math.floor(i / 10), 10 + (i % 10)));
    const [a, b] = [crowd(14, -1), crowd(30, 1)];
    const { knots, crowd: { bodies }, narrows } = match.pathfinding;
    narrows.update = () => {};
    match.world.update(DT);
    match.send(a, 37, 15);
    match.send(b, 7, 15);
    match.run(5, () => false);

    const streams = [a, b].flatMap((side) => [side.slice(0, 25), side.slice(25)]).map((side) => side.map(({ id }) => bodies.get(id)));
    knots.consider(streams);
    const searched = [];
    while (knots.tangle && searched.length < 10) {
        match.world.update(DT);
        searched.push(knots.searched);
    }
    expect(searched.length).toBeGreaterThan(0);
    expect(searched.length).toBeLessThanOrEqual(4);
    expect(Math.max(...searched)).toBeGreaterThan(0);
    expect(Math.max(...searched)).toBeLessThanOrEqual(12000 + 6000); // TILES_PER_KNOT, and the last search
    expect(match.run(250, () => a.every((unit) => at(unit).x > 29 * TILE) && b.every((unit) => at(unit).x < 16 * TILE))).not.toBeNull();
});

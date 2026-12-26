import { World } from "../../ecs/World.js";
import { Entity } from "../../ecs/Entity.js";
import { MovementSystem, UnitMovementSystem } from "../../ecs/System.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import {
    AIComponent, BuildingComponent, CommandComponent, MovementComponent, TransformComponent, UnitComponent, VelocityComponent
} from "../../ecs/Component.js";
import { FarmComponent } from "../../ecs/ResourceComponents.js";
import { Camera } from "../../core/Camera.js";
import { COMMAND_TYPES, CommandSystem } from "../../core/CommandSystem.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import { battlefield, mapFrom } from "../../dev/testMaps.js";
import { SIDES, TERRAIN, TILE_FLAGS, TileMap } from "../TileMap.js";
import { LARGEST_VEHICLE_WIDTH, growMap } from "../growMap.js";
import { createStripMineSite, shiftStripMineSite } from "../stripMines.js";

const T = 48;
const DT = 1 / 15;
const W = 20;
const H = 14;
const MOVED = { north: [0, 6], south: [0, 0], east: [0, 0], west: [6, 0] };

/** A map on which every tile is different enough to notice a wrong index. */
function markedMap(width, height, seed) {
    const map = new TileMap({ width, height });
    for (let i = 0; i < width * height; i++) {
        map.terrain[i] = (i * 7 + seed) % 9;
        map.elevation[i] = (i * 13 + seed) % 251;
        map.flags[i] = (i * 5 + seed) % 16;
    }
    return map;
}

const areaFor = (side, map, depth, make = (width, height) => new TileMap({ width, height })) => (
    side === "east" || side === "west" ? make(depth, map.height) : make(map.width, depth)
);

/** Can the largest tracked vehicle drive between these two tiles? */
function canDrive(map, [ax, ay], [bx, by]) {
    const layer = new NavMap(map).layer("tracked", LARGEST_VEHICLE_WIDTH);
    const a = layer.componentOf(map.index(ax, ay));
    return a >= 0 && a === layer.componentOf(map.index(bx, by));
}

describe("TileMap.grow", () => {
    test.each(SIDES)("%s: old and new ground both keep every tile", (side) => {
        const old = markedMap(W, H, 1);
        const area = areaFor(side, old, 6, (w, h) => markedMap(w, h, 4));
        const map = TileMap.fromJSON(old.toJSON());
        const shift = map.grow(side, area);

        expect([shift.dx, shift.dy]).toEqual(MOVED[side]);
        expect([shift.x, shift.y]).toEqual(MOVED[side].map((n) => n * T));
        expect([map.width, map.height]).toEqual(side === "east" || side === "west" ? [W + 6, H] : [W, H + 6]);
        const areaX = side === "east" ? W : 0;
        const areaY = side === "south" ? H : 0;
        for (const [from, ox, oy] of [[old, shift.dx, shift.dy], [area, areaX, areaY]]) {
            for (let y = 0; y < from.height; y++) {
                for (let x = 0; x < from.width; x++) {
                    for (const name of ["terrain", "elevation", "flags"]) {
                        expect(map[name][map.index(x + ox, y + oy)]).toBe(from[name][from.index(x, y)]);
                    }
                }
            }
        }
    });

    test.each(SIDES)("%s, twice in a row: buildings and units stay on their ground", (side) => {
        const map = new TileMap({ width: W, height: H });
        map.setBuildingOccupancy(5, 3, 4, 5, 2);
        map.setUnitOccupancy(8, 19, 13, "tracked");
        map.setUnitOccupancy(9, 19, 13, "air");
        map.grow(side, 6);
        map.grow(side, 6);
        const [dx, dy] = MOVED[side].map((n) => n * 2);

        const cells = [];
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) if (map.getBuildingAt(x, y) === 5) cells.push({ tx: x, ty: y });
        }
        expect(cells).toHaveLength(10);
        expect(cells[0]).toEqual({ tx: 3 + dx, ty: 4 + dy });
        expect(map.buildingFootprints.get(5)).toEqual(cells);
        expect(map.getUnitsAt(19 + dx, 13 + dy)).toEqual([8, 9]);

        // The records still work: both can leave
        map.moveUnitOccupancy(8, 0, 0);
        map.clearBuildingOccupancy(5);
        expect(map.getUnitsAt(19 + dx, 13 + dy)).toEqual([9]);
        expect(map.isBuildable(3 + dx, 4 + dy, 5, 2)).toBe(true);
    });

    test("saves ground only", () => {
        const map = new TileMap({ width: 4, height: 4 });
        map.setBuildingOccupancy(5, 1, 1);
        map.grow("west", 2);
        expect(Object.keys(map.toJSON()).sort()).toEqual(
            ["biome", "elevation", "flags", "height", "terrain", "tileSize", "version", "width"]
        );
        expect(TileMap.fromJSON(map.toJSON()).width).toBe(6);
    });

    test("refuses an area that does not fit, and changes nothing", () => {
        const map = new TileMap({ width: W, height: H });
        const before = map.hash();
        expect(() => map.grow("up", 4)).toThrow("side");
        expect(() => map.grow("east", 0)).toThrow("Invalid area");
        expect(() => map.grow("east", new TileMap({ width: 4, height: H + 1 }))).toThrow("does not fit");
        expect(() => map.grow("east", new TileMap({ width: 4, height: H, tileSize: 24 }))).toThrow("px");
        expect(map.hash()).toBe(before);
    });
});

describe("growMap seam", () => {
    const wall = (terrain) => (side) => {
        const map = new TileMap({ width: W, height: H });
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                const out = { north: y, south: H - 1 - y, west: x, east: W - 1 - x }[side];
                if (out < 2) map.setTerrain(x, y, terrain);
            }
        }
        return map;
    };

    test.each(SIDES.flatMap((side) => [[side, "CLIFF"], [side, "WATER"], [side, "TREES"]]))(
        "%s: a %s edge gets one pass the largest vehicle can cross", (side, name) => {
            const map = wall(TERRAIN[name])(side);
            const { dx, dy, seam } = growMap(map, side, 10);
            expect(seam.open).toBe(true);
            expect(seam.changed).toHaveLength(2 * LARGEST_VEHICLE_WIDTH);
            const pass = name === "WATER" ? TERRAIN.BRIDGE : TERRAIN.GROUND;
            for (const { tx, ty } of seam.changed) expect(map.getTerrain(tx, ty)).toBe(pass);
            const inNew = { north: [2, 2], south: [2, H + 4], west: [2, 2], east: [W + 4, 2] }[side];
            expect(canDrive(map, [8 + dx, 6 + dy], inNew)).toBe(true);
        }
    );

    test("ground at another height gets a ramp", () => {
        const map = new TileMap({ width: W, height: H });
        const plateau = new TileMap({ width: 10, height: H });
        plateau.elevation.fill(2);
        const { seam } = growMap(map, "east", plateau);
        expect(seam.open).toBe(true);
        for (const { tx, ty } of seam.changed) expect(map.hasFlag(tx, ty, TILE_FLAGS.RAMP)).toBe(true);
        expect(canDrive(map, [2, 2], [W + 4, 2])).toBe(true);
    });

    test("a gap that is too narrow is not enough, an open edge is left alone", () => {
        const narrow = wall(TERRAIN.CLIFF)("east");
        for (const x of [W - 2, W - 1]) for (const y of [5, 6]) narrow.setTerrain(x, y, TERRAIN.GROUND);
        expect(growMap(narrow, "east", 10).seam.changed.length).toBeGreaterThan(0);
        const open = new TileMap({ width: W, height: H });
        expect(growMap(open, "east", 10).seam).toEqual({ open: true, changed: [] });
    });

    test("never cuts through a building, and says so when there is no other way", () => {
        const map = wall(TERRAIN.CLIFF)("east");
        map.setBuildingOccupancy(5, W - 3, 0, 1, H - 3);
        const { seam } = growMap(map, "east", 10);
        expect(seam.open).toBe(true);
        expect(Math.min(...seam.changed.map(({ ty }) => ty))).toBe(H - 3);

        const full = wall(TERRAIN.CLIFF)("east");
        full.setBuildingOccupancy(5, W - 3, 0, 1, H);
        expect(growMap(full, "east", 10).seam).toEqual({ open: false, changed: [] });
    });

    test("random battlefields can be joined on every side", () => {
        for (const side of SIDES) {
            for (let seed = 1; seed <= 4; seed++) {
                expect(growMap(battlefield(64, seed), side, battlefield(64, seed + 9)).seam.open).toBe(true);
            }
        }
    });
});

describe("a running match on a growing map", () => {
    function createGame(map) {
        Entity.nextId = 1;
        const world = new World();
        world.addSystem(new MovementSystem(world));
        const pathfinding = new PathfindingSystem(world, map);
        world.addSystem(pathfinding);
        world.addSystem(new UnitMovementSystem(world));
        const add = (x, y, ...components) => {
            const entity = world.createEntity();
            for (const component of [new TransformComponent(x, y), new CommandComponent(), ...components]) {
                entity.addComponent(component);
            }
            return world.refreshEntity(entity);
        };
        const unit = (tx, ty) => {
            const movement = new MovementComponent();
            movement.speed = 240;
            return add((tx + 0.5) * T, (ty + 0.5) * T,
                new VelocityComponent(0, 0, 240), new UnitComponent("main-tank", "factionA"), movement, new AIComponent());
        };
        const building = (tx, ty, w, h) => {
            const component = new BuildingComponent("hq", "factionA");
            component.footprintWidth = w * T;
            component.footprintHeight = h * T;
            return add((tx + w / 2) * T, (ty + h / 2) * T, component, new FarmComponent(tx, ty, w, h));
        };
        return { world, pathfinding, unit, building };
    }
    const at = (entity) => entity.getComponent(TransformComponent);
    const mover = (entity) => entity.getComponent(MovementComponent);
    const orders = (entity) => entity.getComponent(CommandComponent);
    const lake = () => mapFrom(Array.from({ length: 24 }, (_, y) => (
        y > 4 && y < 20 ? "..........~~~~~~.............." : ".............................."
    )));

    test.each(SIDES)("%s, twice in a row: everything still points at the same ground", (side) => {
        const map = lake();
        const { world, unit, building } = createGame(map);
        const hq = building(3, 3, 5, 5);
        const tank = unit(12, 2);
        const target = { x: 1000, y: 500 };
        orders(tank).issueCommand("patrol", target);
        orders(tank).issueCommand("attack", { targetId: hq.id }, true);
        orders(tank).issueCommand("move", { x: 700, y: 90 }, true);
        orders(hq).issueCommand("guard", target); // the same object, stored twice
        orders(hq).rallyPoint = { x: 432, y: 96 };
        tank.getComponent(AIComponent).spawnX = 600;
        tank.getComponent(AIComponent).spawnY = 60;
        mover(tank).setTarget(1100, 900);
        world.update(DT);
        const before = { x: at(tank).x, y: at(tank).y, prevX: at(tank).prevX, path: mover(tank).path.map((p) => ({ ...p })) };
        const camera = new Camera({ scale: {} }, 400, 300);
        camera.setBounds(0, 0, map.width * T, map.height * T);
        camera.setPosition(300, 200);
        const commands = new CommandSystem();
        commands.enqueue(COMMAND_TYPES.MOVE, { entityIds: [tank.id], x: 40, y: 50 }, { tick: 90 });
        commands.enqueue(COMMAND_TYPES.PLACE_BUILDING, { buildingType: "hq", x: 48, y: 96, tileX: 1, tileY: 2 }, { tick: 91 });
        commands.enqueue(COMMAND_TYPES.STOP, { entityIds: [tank.id] }, { tick: 92 });

        for (let i = 0; i < 2; i++) {
            const shift = growMap(map, side, 6);
            world.shiftPosition(shift);
            commands.shiftPosition(shift);
            camera.shiftPosition(shift);
        }
        const [dx, dy] = MOVED[side].map((n) => n * 2);
        const [x, y] = [dx * T, dy * T];

        expect([at(hq).x, at(hq).y]).toEqual([5.5 * T + x, 5.5 * T + y]);
        expect(map.getBuildingAt(3 + dx, 3 + dy)).toBe(hq.id);
        expect(map.getBuildingAt(7 + dx, 7 + dy)).toBe(hq.id);
        expect(orders(hq).rallyPoint).toEqual({ x: 432 + x, y: 96 + y });
        expect(orders(hq).commandTarget).toEqual({ x: 1000 + x, y: 500 + y });
        const farm = hq.getComponent(FarmComponent);
        expect(farm.state).toEqual(new FarmComponent(3 + dx, 3 + dy, 5, 5).state);

        expect([at(tank).x, at(tank).y, at(tank).prevX]).toEqual([before.x + x, before.y + y, before.prevX + x]);
        expect([mover(tank).targetX, mover(tank).targetY]).toEqual([1100 + x, 900 + y]);
        expect(mover(tank).path).toEqual(before.path.map((p) => ({ x: p.x + x, y: p.y + y })));
        expect(orders(tank).commandTarget).toEqual({ x: 1000 + x, y: 500 + y });
        expect(orders(tank).commandQueue).toEqual([
            { command: "attack", target: { targetId: hq.id } },
            { command: "move", target: { x: 700 + x, y: 90 + y } }
        ]);
        expect(tank.getComponent(AIComponent).spawnX).toBe(600 + x);
        expect(tank.getComponent(AIComponent).spawnY).toBe(60 + y);

        const [move, place, stop] = commands.queue.peekForTick(99).map((cmd) => cmd.payload);
        expect(move).toMatchObject({ entityIds: [tank.id], x: 40 + x, y: 50 + y });
        expect(place).toMatchObject({ x: 48 + x, y: 96 + y, tileX: 1 + dx, tileY: 2 + dy });
        expect(stop).toEqual({ entityIds: [tank.id] });
        expect([camera.x, camera.y, camera.targetX, camera.targetY]).toEqual([300 + x, 200 + y, 300 + x, 200 + y]);
        expect(camera.bounds).toEqual({ x: 0, y: 0, width: map.width * T, height: map.height * T });
    });

    test.each(SIDES)("%s: units on the move arrive, whether they had a route yet or not", (side) => {
        const map = lake();
        const { world, pathfinding, unit, building } = createGame(map);
        const hq = building(20, 8, 5, 5);
        const driving = [unit(4, 8), unit(5, 8), unit(6, 8)];
        const waiting = unit(4, 14);
        pathfinding.calculateGroupMovement(driving, 18 * T, 12 * T);
        for (let i = 0; i < 10; i++) world.update(DT);
        // One more order, with no time to search before the map grows
        pathfinding.stepsPerTick = 0;
        mover(waiting).setTarget(17.5 * T, 16.5 * T);
        world.update(DT);
        expect(mover(waiting).path).toHaveLength(0);
        const routes = driving.map((entity) => mover(entity).path.length);

        const shift = growMap(map, side, 6);
        world.shiftPosition(shift);
        pathfinding.stepsPerTick = 16000;
        world.update(DT);
        expect(driving.map((entity) => mover(entity).path.length)).toEqual(routes); // no needless new search
        const ends = [...driving, waiting].map((entity) => [entity, mover(entity).targetX, mover(entity).targetY]);
        for (let i = 0; i < 400 && ends.some(([entity]) => mover(entity).isMoving); i++) {
            world.update(DT);
            for (const [entity] of ends) {
                const { tx, ty } = map.worldToTile(at(entity).x, at(entity).y);
                expect(map.isPassable(tx, ty, "tracked")).toBe(true);
            }
        }
        for (const [entity, x, y] of ends) {
            expect(mover(entity).isMoving).toBe(false);
            expect(Math.abs(at(entity).x - x)).toBeLessThanOrEqual(T);
            expect(Math.abs(at(entity).y - y)).toBeLessThanOrEqual(T);
        }

        // A building that goes frees the ground it stands on now
        world.removeEntity(hq);
        world.update(DT);
        expect(map.isBuildable(20 + shift.dx, 8 + shift.dy, 5, 5)).toBe(true);
    });

    test("units can be sent into the new area", () => {
        const map = lake();
        const { world, unit } = createGame(map);
        const tank = unit(28, 10);
        world.update(DT);
        world.shiftPosition(growMap(map, "east", 20));
        mover(tank).setTarget(45.5 * T, 3.5 * T);
        for (let i = 0; i < 400 && mover(tank).isMoving; i++) world.update(DT);
        expect(map.worldToTile(at(tank).x, at(tank).y)).toEqual({ tx: 45, ty: 3 });
    });
});

describe("per-tile data elsewhere", () => {
    test("seen areas and strip mines move with the ground", () => {
        const map = new TileMap({ width: W, height: H });
        const seen = new Uint8Array(W * H);
        seen[map.index(4, 5)] = 1;
        const site = createStripMineSite({ id: "mine", x: 4, y: 3, rampDirection: "west" });
        const shift = map.grow("north", 6);
        const moved = shift.tiles(seen, 2);
        expect(moved[map.index(4, 11)]).toBe(1);
        expect(moved[map.index(4, 5)]).toBe(2);
        expect(shiftStripMineSite(site, shift)).toEqual(createStripMineSite({ id: "mine", x: 4, y: 9, rampDirection: "west" }));
    });
});

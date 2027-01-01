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
import { GROW_DIRECTIONS, TERRAIN, TILE_FLAGS, TileMap } from "../TileMap.js";
import { LARGEST_VEHICLE_WIDTH, SEAM_RAMP_WIDTH, growMap } from "../growMap.js";
import { createStripMineSite, shiftStripMineSite } from "../stripMines.js";

const T = 48;
const DT = 1 / 15;
const W = 20;
const H = 14;
const DIRECTIONS = Object.keys(GROW_DIRECTIONS);
/** Tiles the old ground moves by when a W x H map doubles; twice as far the second time, so three times in all. */
const MOVED = {
    north: [10, 14], northeast: [0, 14], east: [0, 7], southeast: [0, 0],
    south: [10, 0], southwest: [20, 0], west: [20, 7], northwest: [20, 14]
};
const movedTwice = (direction) => MOVED[direction].map((n) => n * 3);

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

/** Can the largest tracked vehicle drive between these two tiles? */
function canDrive(map, [ax, ay], [bx, by]) {
    const layer = new NavMap(map).layer("tracked", LARGEST_VEHICLE_WIDTH);
    const a = layer.componentOf(map.index(ax, ay));
    return a >= 0 && a === layer.componentOf(map.index(bx, by));
}

describe("TileMap.grow", () => {
    test.each(DIRECTIONS)("%s: twice as wide and high, old and new ground both keep every tile", (direction) => {
        const old = markedMap(W, H, 1);
        const ground = markedMap(2 * W, 2 * H, 4);
        const map = TileMap.fromJSON(old.toJSON());
        const shift = map.grow(direction, ground);

        expect([shift.dx, shift.dy]).toEqual(MOVED[direction]);
        expect([shift.x, shift.y]).toEqual(MOVED[direction].map((n) => n * T));
        expect([map.width, map.height]).toEqual([2 * W, 2 * H]);
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                const [ox, oy] = [x - shift.dx, y - shift.dy];
                const [from, i] = old.inBounds(ox, oy) ? [old, old.index(ox, oy)] : [ground, ground.index(x, y)];
                for (const name of ["terrain", "elevation", "flags"]) {
                    if (map[name][map.index(x, y)] !== from[name][i]) throw new Error(`${name} is wrong at ${x},${y}`);
                }
            }
        }
    });

    test("a square map stays square, mission after mission", () => {
        const map = new TileMap({ width: 16, height: 16 });
        const sizes = ["northeast", "south", "west"].map((direction) => {
            map.grow(direction);
            return [map.width, map.height];
        });
        expect(sizes).toEqual([[32, 32], [64, 64], [128, 128]]);
    });

    test.each(DIRECTIONS)("%s, twice in a row: buildings and the ground kept free for them stay in place", (direction) => {
        const map = new TileMap({ width: W, height: H });
        map.setBuildingOccupancy(5, 3, 4, 5, 2);
        map.reserveSites("building", new Map([["a", { tx: 12, ty: 9, width: 1, height: 1 }]]));
        map.grow(direction);
        map.grow(direction);
        const [dx, dy] = movedTwice(direction);

        const cells = [];
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) if (map.getBuildingAt(x, y) === 5) cells.push({ tx: x, ty: y });
        }
        expect(cells).toHaveLength(10);
        expect(cells[0]).toEqual({ tx: 3 + dx, ty: 4 + dy });
        expect(map.buildingFootprints.get(5)).toEqual(cells);
        expect(map.isReserved(12 + dx, 9 + dy)).toBe(true);

        // The records still work: both can go
        map.clearBuildingOccupancy(5);
        map.reserveSites("building", new Map());
        expect(map.isReserved(12 + dx, 9 + dy)).toBe(false);
        expect(map.isBuildable(3 + dx, 4 + dy, 5, 2)).toBe(true);
    });

    test("saves ground only", () => {
        const map = new TileMap({ width: 4, height: 4 });
        map.setBuildingOccupancy(5, 1, 1);
        map.grow("west");
        expect(Object.keys(map.toJSON()).sort()).toEqual(
            ["biome", "elevation", "flags", "height", "terrain", "terrainHeight", "tileSize", "version", "waterDepth", "width"]
        );
        expect(TileMap.fromJSON(map.toJSON()).width).toBe(8);
    });

    test("refuses ground that does not fit, and changes nothing", () => {
        const map = new TileMap({ width: W, height: H });
        const before = map.hash();
        expect(() => map.grow("up")).toThrow("direction");
        expect(() => map.grow("east", 6)).toThrow("Invalid ground");
        expect(() => map.grow("east", new TileMap({ width: 2 * W, height: H }))).toThrow("does not fit");
        expect(() => map.grow("east", new TileMap({ width: 2 * W, height: 2 * H, tileSize: 24 }))).toThrow("px");
        expect(map.hash()).toBe(before);
    });
});

describe("growMap seam", () => {
    /** A map walled in on all four sides, two tiles thick. */
    const walled = (terrain) => {
        const map = new TileMap({ width: W, height: H });
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                if (Math.min(x, y, W - 1 - x, H - 1 - y) < 2) map.setTerrain(x, y, terrain);
            }
        }
        return map;
    };
    /** A tile at the side or corner of the map that lies in this direction. */
    const newGround = (direction, { width, height }) => {
        const [x, y] = GROW_DIRECTIONS[direction];
        return [Math.floor((width - 4) * (x + 1) / 2), Math.floor((height - 4) * (y + 1) / 2)];
    };

    test.each(DIRECTIONS.flatMap((direction) => [[direction, "CLIFF"], [direction, "WATER"], [direction, "TREES"]]))(
        "%s: a %s edge gets two passes the largest vehicle can cross", (direction, name) => {
            const map = walled(TERRAIN[name]);
            const { dx, dy, seam, seamCrossings } = growMap(map, direction);
            expect(seam.open).toBe(true);
            expect(seamCrossings.length).toBeGreaterThanOrEqual(2);
            // M70: seam crossings are opened 4 tiles wide, like plateau ramps
            expect(seam.changed).toHaveLength(4 * SEAM_RAMP_WIDTH);
            const pass = name === "WATER" ? TERRAIN.BRIDGE : TERRAIN.GROUND;
            for (const { tx, ty } of seam.changed) expect(map.getTerrain(tx, ty)).toBe(pass);
            expect(canDrive(map, [8 + dx, 6 + dy], newGround(direction, map))).toBe(true);
        }
    );

    test("ground at another height gets a ramp", () => {
        const map = new TileMap({ width: W, height: H });
        const plateau = new TileMap({ width: 2 * W, height: 2 * H });
        plateau.elevation.fill(2);
        const { seam, dy } = growMap(map, "east", plateau);
        expect(seam.open).toBe(true);
        for (const { tx, ty } of seam.changed) expect(map.hasFlag(tx, ty, TILE_FLAGS.RAMP)).toBe(true);
        expect(canDrive(map, [2, 2 + dy], [W + 4, 2])).toBe(true);
    });

    test("a gap that is too narrow is not enough, an open edge is left alone", () => {
        const narrow = walled(TERRAIN.CLIFF);
        for (const x of [W - 2, W - 1]) for (const y of [5, 6]) narrow.setTerrain(x, y, TERRAIN.GROUND);
        expect(growMap(narrow, "east").seam.changed.length).toBeGreaterThan(0);
        const open = new TileMap({ width: W, height: H });
        expect(growMap(open, "east").seam).toEqual({ open: true, changed: [] });
    });

    test("never cuts through a building, and says so when there is no other way", () => {
        const map = walled(TERRAIN.CLIFF);
        map.setBuildingOccupancy(5, W - 3, 0, 1, H); // the whole east edge
        map.setBuildingOccupancy(6, 0, 0, W - 6, 3); // the north edge, but for its right end
        const { seam, dy } = growMap(map, "northeast");
        expect(seam.open).toBe(true);
        for (const { tx, ty } of seam.changed) {
            expect(map.getBuildingAt(tx, ty)).toBe(0);
            expect(ty).toBeLessThan(2 + dy);
        }

        const full = walled(TERRAIN.CLIFF);
        full.setBuildingOccupancy(5, W - 3, 0, 1, H);
        full.setBuildingOccupancy(6, 0, 2, W - 3, 1);
        expect(growMap(full, "northeast").seam).toEqual({ open: false, changed: [] });
    });

    test.each(DIRECTIONS)("%s: random battlefields can be joined", (direction) => {
        for (let seed = 1; seed <= 4; seed++) {
            expect(growMap(battlefield(64, seed), direction, battlefield(128, seed + 9)).seam.open).toBe(true);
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

    test.each(DIRECTIONS)("%s, twice in a row: everything still points at the same ground", (direction) => {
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

        let [dx, dy] = [0, 0];
        for (let i = 0; i < 2; i++) {
            const shift = growMap(map, direction);
            world.shiftPosition(shift);
            commands.shiftPosition(shift);
            camera.shiftPosition(shift);
            dx += shift.dx;
            dy += shift.dy;
        }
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

    test.each(DIRECTIONS)("%s: units on the move arrive, whether they had a route yet or not", (direction) => {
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

        const shift = growMap(map, direction);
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
        world.shiftPosition(growMap(map, "southeast"));
        mover(tank).setTarget(45.5 * T, 33.5 * T);
        for (let i = 0; i < 400 && mover(tank).isMoving; i++) world.update(DT);
        expect(map.worldToTile(at(tank).x, at(tank).y)).toEqual({ tx: 45, ty: 33 });
    });
});

describe("per-tile data elsewhere", () => {
    test("seen areas and strip mines move with the ground", () => {
        const map = new TileMap({ width: W, height: H });
        const seen = new Uint8Array(W * H);
        seen[map.index(4, 5)] = 1;
        const site = createStripMineSite({ id: "mine", x: 4, y: 3, rampDirection: "west" });
        const shift = map.grow("northwest");
        const moved = shift.tiles(seen, 2);
        expect(moved[map.index(4 + W, 5 + H)]).toBe(1);
        expect(moved[map.index(4, 5)]).toBe(2);
        expect(shiftStripMineSite(site, shift)).toEqual(createStripMineSite({ id: "mine", x: 4 + W, y: 3 + H, rampDirection: "west" }));
    });
});

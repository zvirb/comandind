/** @jest-environment node */
import { Entity } from "../../Entity.js";
import { World } from "../../World.js";
import { AISystem, CombatSystem, MovementSystem, UnitMovementSystem } from "../../System.js";
import { PathfindingSystem } from "../../PathfindingSystem.js";
import {
    AIComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent, VelocityComponent
} from "../../Component.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { TERRAIN } from "../../../map/TileMap.js";
import { mapFrom } from "../../../dev/testMaps.js";
import { TrainComponent } from "../../economy/TransportSystem.js";
import { EscortSystem, Track, shareOutPlaces } from "../EscortSystem.js";

const T = 48;
const at = (entity) => entity.getComponent(TransformComponent);
const tiles = (a, b) => Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y) / T;

/** `open` rows of 80 tiles, with `walls` as rectangles [x0, y0, x1, y1] of rock. */
function game({ walls = [], width = 80, height = 30, withEscorts = true } = {}) {
    Entity.nextId = 1;
    const rows = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => (walls.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1) ? "#" : ".")).join(""));
    const map = mapFrom(rows);
    const world = new World();
    world.tileMap = map;
    world.addSystem(new MovementSystem(world));
    if (withEscorts) world.addSystem(new EscortSystem(world, { tileMap: map }));
    world.addSystem(new PathfindingSystem(world, map));
    world.addSystem(new UnitMovementSystem(world));
    world.addSystem(new CombatSystem(world));
    world.addSystem(new AISystem(world));
    const commands = new CommandSystem({ defaultPlayerId: "a" });
    const unit = (type, tx, ty, { side = "a", speed = 100, armed = true, health = 300, damage = 20, movementClass = "tracked" } = {}) => {
        const entity = world.createEntity();
        const [x, y] = [(tx + 0.5) * T, (ty + 0.5) * T];
        entity.addComponent(new TransformComponent(x, y));
        entity.addComponent(new VelocityComponent(0, 0, speed));
        entity.addComponent(new UnitComponent(type, side, 100, side, side, 0));
        entity.addComponent(new HealthComponent(health));
        entity.addComponent(Object.assign(new MovementComponent(), { speed, movementClass }));
        entity.addComponent(new CommandComponent());
        if (armed) {
            const ai = new AIComponent("guard");
            ai.setPost({ x, y });
            Object.assign(ai, { alertRadius: 8 * T, leashRadius: 12 * T });
            entity.addComponent(ai);
            entity.addComponent(new CombatComponent(damage, 5 * T, 1));
        }
        return world.refreshEntity(entity);
    };
    const order = (type, payload, playerId = "a") => commands.enqueue(type, payload, { tick: world.tick + 1, playerId });
    const run = (seconds, each = () => {}) => {
        for (let i = 0; i < Math.round(seconds * 15); i++) {
            commands.processTick(world.tick + 1, { world });
            world.stepFixedTick(1 / 15);
            each(world.tick);
        }
    };
    const guard = (guards, ward) => order(COMMAND_TYPES.GUARD, { entityIds: guards.map(({ id }) => id), targetId: ward.id });
    const go = (ward, tx, ty) => order(COMMAND_TYPES.MOVE, { entityIds: [ward.id], x: (tx + 0.5) * T, y: (ty + 0.5) * T });
    return { world, map, unit, order, run, guard, go };
}

/** Tiles that `guard` is ahead of `ward` along x, for units that drive east. */
const ahead = (guard, ward) => (at(guard).x - at(ward).x) / T;

test("places: one ahead, two ahead and behind, and a third ahead of many, scouts first and soldiers beside", () => {
    const guards = (...roles) => roles.map((role, i) => ({ id: i + 1, role, place: "ahead" }));
    const kinds = (list) => [...shareOutPlaces(list).entries()].sort((a, b) => a[0] - b[0]).map(([, { kind }]) => kind);
    expect(kinds(guards("tank"))).toEqual(["ahead"]);
    expect(kinds(guards("tank", "tank"))).toEqual(["ahead", "behind"]);
    expect(kinds(guards("tank", "infantry", "scout", "tank", "infantry"))).toEqual(["ahead", "side", "ahead", "behind", "side"]);
    const many = kinds(guards(...Array(12).fill("tank")));
    expect(many.filter((kind) => kind === "ahead")).toHaveLength(4);
    expect(many.filter((kind) => kind === "side")).toHaveLength(7);
    expect(kinds([{ id: 1, role: "tank", place: "close" }, { id: 2, role: "tank", place: "behind" }])).toEqual(["side", "behind"]);
});

test("a track knows places along a bend", () => {
    const track = new Track([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], T);
    expect(track.point(150)).toEqual({ x: 100, y: 50 });
    expect(track.point(50, 10)).toEqual({ x: 50, y: 10 });
    expect(track.place({ x: 95, y: 60 })).toEqual({ s: 160, aside: 5, off: 5 });
    expect(track.place({ x: -30, y: 0 }).s).toBe(-30);
});

test.each([["faster", 160], ["as fast", 100], ["slower", 80]])("a %s guard gets ahead of a truck that is on its way, and stays there", (_, speed) => {
    const { unit, run, guard, go } = game();
    const truck = unit("supply-truck", 6, 15, { armed: false });
    const tank = unit("main-tank", 4, 15, { speed });
    go(truck, 74, 15);
    run(2);
    guard([tank], truck);
    run(1);
    expect(truck.getComponent(MovementComponent).escortCap).toBe(50);
    run(14);
    expect(ahead(tank, truck)).toBeGreaterThan(2.5);
    let least = Infinity;
    run(8, () => { least = Math.min(least, ahead(tank, truck)); });
    expect(least).toBeGreaterThan(2);
    expect(ahead(tank, truck)).toBeLessThan(8);
});

test.each([2, 5, 12])("%i guards find their places without a jam, and the truck gets where it was sent", (count) => {
    const { unit, run, guard, go } = game();
    const truck = unit("supply-truck", 10, 15, { armed: false });
    const guards = Array.from({ length: count }, (_, i) => unit("main-tank", 4 + (i % 3) * 1.5, 11 + Math.floor(i / 3) * 2, { speed: 120 }));
    guard(guards, truck);
    run(3);
    go(truck, 74, 15);
    run(20);
    const along = guards.map((tank) => ahead(tank, truck));
    expect(along.filter((tiles) => tiles > 1.5).length).toBeGreaterThanOrEqual(Math.max(1, Math.round(count / 3) - 1));
    expect(Math.max(...guards.map((tank) => tiles(tank, truck)))).toBeLessThan(9);
    run(50);
    expect(at(truck).x / T).toBeCloseTo(74.5, 0);
    for (const tank of guards) expect(tiles(tank, truck)).toBeLessThan(8);
});

test("through a gap of 3 tiles, round a bend: the guard leads on the way that the truck has planned", () => {
    const { unit, run, guard, go } = game({ walls: [[30, 0, 31, 20], [30, 24, 31, 29], [50, 9, 51, 29]] });
    const truck = unit("supply-truck", 8, 10, { armed: false });
    const tank = unit("main-tank", 5, 10, { speed: 120 });
    guard([tank], truck);
    run(1);
    go(truck, 72, 20);
    const passed = [];
    run(75, () => {
        for (const [name, entity] of [["tank", tank], ["truck", truck]]) for (const x of [31, 51]) if (at(entity).x > x * T && !passed.includes(name + x)) passed.push(name + x);
    });
    expect(passed).toEqual(["tank31", "truck31", "tank51", "truck51"]);
    expect(at(truck).x / T).toBeCloseTo(72.5, 0);
});

test("over a bridge of 3 tiles with two guards nobody jams", () => {
    const { map, unit, run, guard, go } = game();
    for (let y = 0; y < map.height; y++) for (let x = 34; x < 40; x++) map.setTerrain(x, y, y >= 19 && y <= 21 ? TERRAIN.ROAD : TERRAIN.WATER);
    const truck = unit("supply-truck", 8, 10, { armed: false });
    const guards = [unit("main-tank", 5, 9, { speed: 120 }), unit("main-tank", 5, 12, { speed: 120 })];
    guard(guards, truck);
    run(1);
    go(truck, 72, 8);
    run(75);
    expect(at(truck).x / T).toBeCloseTo(72.5, 0);
    for (const tank of guards) expect(tiles(tank, truck)).toBeLessThan(8);
});

test("a guard that can't come is waited for 10 seconds and no longer", () => {
    const { unit, run, guard, go } = game({ walls: [[0, 8, 79, 8]] });
    const truck = unit("supply-truck", 8, 15, { armed: false });
    const tank = unit("main-tank", 8, 3);
    guard([tank], truck);
    go(truck, 74, 15);
    let slow = 0;
    run(30, () => { if (truck.getComponent(MovementComponent).escortCap !== null) slow++; });
    expect(slow / 15).toBeGreaterThan(8);
    expect(slow / 15).toBeLessThan(11);
});

test("the truck stops behind a guard that meets an enemy, and drives on when it has fallen", () => {
    const { world, unit, run, guard, go } = game();
    const truck = unit("supply-truck", 8, 15, { armed: false });
    const tank = unit("main-tank", 10, 15, { health: 3000 });
    const enemy = unit("main-tank", 40, 15, { side: "b", health: 300, damage: 5 });
    guard([tank], truck);
    run(1);
    go(truck, 70, 15);
    let nearest = Infinity;
    run(60, () => { if (enemy.active && !enemy.getComponent(HealthComponent)?.isDead) nearest = Math.min(nearest, tiles(truck, enemy)); else if (enemy.active) world.removeEntity(enemy); });
    expect(nearest).toBeGreaterThan(4.5); // it stood still while the enemy came nearer
    expect(enemy.active).toBe(false);
    expect(truck.getComponent(HealthComponent).currentHealth).toBe(300);
    expect(at(truck).x / T).toBeGreaterThan(50);
    expect(tiles(tank, truck)).toBeLessThan(8);
});

test("the player decides: close by, behind, and a truck that doesn't wait; and a truck that is hit isn't slowed", () => {
    const { unit, order, run, guard, go } = game();
    const truck = unit("supply-truck", 8, 15, { armed: false });
    const [one, two] = [unit("main-tank", 5, 14, { speed: 130 }), unit("main-tank", 5, 16, { speed: 130 })];
    guard([one, two], truck);
    order(COMMAND_TYPES.ESCORT, { entityIds: [one.id], place: "close" });
    order(COMMAND_TYPES.ESCORT, { entityIds: [two.id], place: "behind" });
    go(truck, 74, 15);
    run(14);
    expect(Math.abs(ahead(one, truck))).toBeLessThan(1.5);
    expect(ahead(two, truck)).toBeLessThan(-1.5);

    order(COMMAND_TYPES.ESCORT, { entityIds: [one.id], place: "ahead" });
    run(0.5);
    expect(truck.getComponent(MovementComponent).escortCap).toBe(50);
    truck.getComponent(HealthComponent).currentHealth -= 10;
    run(0.5);
    expect(truck.getComponent(MovementComponent).escortCap).toBeNull();
    order(COMMAND_TYPES.ESCORT, { entityIds: [truck.id], slows: false });
    run(5);
    expect(truck.getComponent(MovementComponent).escortCap).toBeNull();
});

test("a guard that is sent elsewhere no longer holds the truck back", () => {
    const { unit, run, guard, go } = game();
    const truck = unit("supply-truck", 8, 15, { armed: false });
    const tank = unit("main-tank", 4, 15);
    guard([tank], truck);
    go(truck, 74, 15);
    run(2);
    expect(truck.getComponent(MovementComponent).escortCap).toBe(50);
    go(tank, 4, 4);
    run(1);
    expect(truck.getComponent(MovementComponent).escortCap).toBeNull();
    run(10);
    expect(at(tank).y / T).toBeCloseTo(4.5, 0);
});

test("the same result twice", () => {
    const play = () => {
        const { world, unit, run, guard, go } = game({ walls: [[30, 0, 31, 20]] });
        const truck = unit("supply-truck", 8, 15, { armed: false });
        const guards = Array.from({ length: 5 }, (_, i) => unit(i % 2 ? "scout" : "main-tank", 4, 11 + i * 2, { speed: 110 + i * 10 }));
        unit("main-tank", 55, 15, { side: "b" });
        guard(guards, truck);
        go(truck, 74, 15);
        run(40);
        return hashSimState(world);
    };
    expect(play()).toBe(play());
});

/** 20 ambushes on a truck with two guards: from the front, the side and behind, by two to four soldiers with rockets. */
function ambushes(withEscorts) {
    const rows = [];
    for (let i = 0; i < 20; i++) {
        const from = ["front", "front", "side", "side", "behind"][i % 5];
        const { world, unit, run, guard, go } = game({ withEscorts, height: 40 });
        const truck = unit("supply-truck", 6, 20, { armed: false, health: 300 });
        const guards = [unit("main-tank", 4, 18 + (i % 3), { health: 450 }), unit("main-tank", 4, 22, { health: 450 })];
        const count = 2 + (i % 3);
        const spot = { front: [44 + (i % 4), 19], side: [40 + (i % 4), 11 - (i % 2)], behind: [16, 7] }[from];
        for (let n = 0; n < count; n++) unit("rocket", spot[0] + n * 2, spot[1] + n, { side: "b", health: 90, damage: 50, speed: 50, movementClass: "foot" });
        guard(guards, truck);
        run(1);
        go(truck, 74, 20);
        run(90, () => {
            for (const entity of world.entities) if (entity.active && entity.getComponent(HealthComponent)?.currentHealth <= 0) world.removeEntity(entity);
        });
        rows.push({ from, count, survived: truck.active, arrived: truck.active && at(truck).x > 70 * T });
    }
    return rows;
}

test("in 20 ambushes the truck survives more often than with guards that only follow", () => {
    const [before, now] = [ambushes(false), ambushes(true)];
    const sum = (rows, key) => rows.filter((row) => row[key]).length;
    expect(sum(now, "survived")).toBeGreaterThanOrEqual(sum(before, "survived") + 4);
    expect(sum(now, "arrived")).toBeGreaterThan(sum(before, "arrived"));
});

test("a tank that is guarded slows too, a ship on water, but never an aircraft: its guards fly ahead and beside it", () => {
    for (const [movementClass, slows] of [["tracked", true], ["ship", true], ["air", false]]) {
        const { map, unit, run, guard, go } = game();
        if (movementClass === "ship") for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) map.setTerrain(x, y, TERRAIN.WATER);
        const ward = unit("ward", 10, 15, { movementClass });
        const guards = [13, 17, 15].map((y) => unit("guard", 6, y, { movementClass, speed: 150 }));
        guard(guards, ward);
        go(ward, 74, 15);
        run(1);
        expect(ward.getComponent(MovementComponent).escortCap !== null).toBe(slows);
        run(10);
        const along = guards.map((one) => ahead(one, ward));
        expect(Math.max(...along)).toBeGreaterThan(2);
        if (!slows) expect(Math.min(...along)).toBeGreaterThan(-2);
    }
});

test("a train slows for a guard beside its track", () => {
    const { world, unit, run, guard } = game();
    const train = world.createEntity();
    train.addComponent(new TransformComponent(10 * T, 15 * T));
    const loco = Object.assign(new TrainComponent(), { moving: true, ownPace: 2, travelAngle: 0 });
    train.addComponent(loco);
    world.refreshEntity(train);
    const tank = unit("main-tank", 9, 17, { speed: 130 });
    guard([tank], train);
    const shares = new Set();
    run(14, () => {
        shares.add(loco.escortShare);
        at(train).x += loco.ownPace * loco.escortShare * T / 15;
    });
    expect([...shares]).toEqual(expect.arrayContaining([0.5, 1]));
    expect(loco.escortShare).toBe(1);
    expect(ahead(tank, train)).toBeGreaterThan(2);
});

test("only the unit that is guarded waits, and its guard comes to no other", () => {
    const { unit, run, guard, go } = game();
    const [one, two] = [unit("supply-truck", 10, 13, { armed: false }), unit("supply-truck", 10, 17, { armed: false })];
    const tank = unit("main-tank", 5, 13);
    guard([tank], one);
    go(one, 74, 13);
    go(two, 74, 17);
    run(4);
    expect(one.getComponent(MovementComponent).escortCap).toBe(50);
    expect(two.getComponent(MovementComponent).escortCap).toBeNull();
    expect(at(two).x).toBeGreaterThan(at(one).x + 2 * T);
});

test("around a unit that stands the guards make a ring, and the first is off before it", () => {
    const { unit, run, guard, go } = game();
    const truck = unit("supply-truck", 20, 15, { armed: false });
    const guards = [0, 1, 2, 3].map((i) => unit("main-tank", 12, 9 + i * 3));
    guard(guards, truck);
    run(12);
    for (const tank of guards) {
        expect(tiles(tank, truck)).toBeGreaterThan(2);
        expect(tiles(tank, truck)).toBeLessThan(6);
        expect(tank.getComponent(MovementComponent).isMoving).toBe(false);
    }
    go(truck, 74, 15);
    run(6);
    expect(Math.max(...guards.map((tank) => ahead(tank, truck)))).toBeGreaterThan(2);
});

test("a saved escort goes on: places, waiting and the player's choices", () => {
    const { world, unit, order, run, guard, go } = game();
    const truck = unit("supply-truck", 10, 15, { armed: false });
    const tank = unit("main-tank", 5, 15, { speed: 130 });
    guard([tank], truck);
    order(COMMAND_TYPES.ESCORT, { entityIds: [tank.id], place: "behind" });
    order(COMMAND_TYPES.ESCORT, { entityIds: [truck.id], slows: false });
    go(truck, 74, 15);
    run(3);
    const loaded = new World();
    deserializeMatch(serializeMatch({ world, match: { players: null }, seed: 7 }), { world: loaded });
    const [truck2, tank2] = [truck, tank].map(({ id }) => loaded.getEntityById(id));
    expect(truck2.getComponent(MovementComponent).slowsForGuards).toBe(false);
    for (const key of ["escortTargetId", "escortPlace", "escortWay", "escortLate"]) expect(tank2.getComponent(AIComponent)[key]).toEqual(tank.getComponent(AIComponent)[key]);
});

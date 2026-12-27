/** Gate tests for U27: vehicles turn, speed up and brake. */
import fs from "node:fs";
import * as PIXI from "pixi.js";
import { hashSimState } from "../../core/fixedPoint.js";
import { battlefield, mapFrom } from "../../dev/testMaps.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import {
    Entity, EntityFactory, MovementComponent, MovementSystem, TransformComponent, UnitMovementSystem, VelocityComponent, World
} from "../../ecs/index.js";

const T = 48;
const STEP = 1 / 15;
const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const units = read("units");
const rules = read("rules");
const gameData = {
    rules,
    getUnitInfo: (id) => units[id] && { id, ...units[id] },
    getBuildingInfo: () => null,
    getPlaceholderTexture: () => PIXI.Texture.EMPTY,
    getTileSize: () => T,
    getFactionColor: () => 0xffffff
};
const plain = { ...rules, vehicleHandling: { ...rules.vehicleHandling, factions: {} } }; // without the differences between the sides
const at = (entity) => entity.getComponent(TransformComponent);
const wheels = (entity) => entity.getComponent(MovementComponent);
const paceOf = (entity) => {
    const { vx, vy } = entity.getComponent(VelocityComponent);
    return Math.hypot(vx, vy);
};

let game;
function start(map = mapFrom(Array.from({ length: 24 }, () => ".".repeat(60))), data = { ...gameData, rules: plain }) {
    Entity.nextId = 1;
    const world = new World();
    world.addSystem(new MovementSystem(world));
    const paths = world.addSystem(new PathfindingSystem(world, map));
    world.addSystem(new UnitMovementSystem(world));
    const factory = new EntityFactory(world, data, null);
    game = { world, paths, make: (id, tx, ty, faction = "factionA") => factory.createUnit(id, tx * T, ty * T, faction) };
    return game;
}
const step = (count = 1) => { for (let i = 0; i < count; i++) game.world.update(STEP); };
const go = (entity, tx, ty) => wheels(entity).setTarget(tx * T, ty * T);
/** Seconds until `done`. */
function until(done, limit = 60) {
    for (let i = 1; i <= limit * 15; i++) {
        step();
        if (done()) return i * STEP;
    }
    return Infinity;
}

afterEach(() => game?.world.destroy());

test("a medium tank needs about 1.3 seconds to turn right round, and stands still until it nearly has", () => {
    const tank = start().make("main-tank", 20, 12);
    go(tank, 5, 12); // it looks east, the place lies west
    let drifted = 0;
    const seconds = until(() => {
        if (Math.abs(at(tank).rotation) < 1.9) drifted = Math.max(drifted, Math.abs(at(tank).x - 20 * T));
        return Math.abs(at(tank).rotation) > 3.13;
    });
    expect(seconds).toBeGreaterThan(1.2);
    expect(seconds).toBeLessThan(1.5);
    expect(drifted).toBeLessThan(1);
});

test.each([["scout", 0.25], ["main-tank", 0.45], ["heavy-tank", 0.7]])("%s reaches its full speed in about %f s", (id, seconds) => {
    const unit = start().make(id, 10, 12);
    go(unit, 50, 12);
    const time = until(() => paceOf(unit) >= wheels(unit).speed * 0.98);
    expect(time).toBeGreaterThanOrEqual(seconds - STEP);
    expect(time).toBeLessThanOrEqual(seconds + 2 * STEP);
});

test.each(["scout", "main-tank", "heavy-tank", "mine-truck"])("%s brakes and arrives without shooting past", (id) => {
    const unit = start().make(id, 10, 12);
    go(unit, 20, 12);
    let furthest = 0;
    let before = 0;
    let hardest = 0;
    until(() => {
        furthest = Math.max(furthest, at(unit).x);
        hardest = Math.max(hardest, before - paceOf(unit));
        before = paceOf(unit);
        return !wheels(unit).isMoving;
    });
    expect(furthest).toBeLessThanOrEqual(20 * T + 0.1);
    expect(at(unit).x).toBeGreaterThan(20 * T - 2);
    expect(hardest).toBeLessThan(wheels(unit).speed * 0.6); // it doesn't stop dead
});

test("a truck drives a curve, and turns where it has no room", () => {
    const truck = start().make("mine-truck", 20, 12);
    go(truck, 8, 12);
    let widest = 0;
    until(() => {
        widest = Math.max(widest, Math.abs(at(truck).y - 12 * T));
        return !wheels(truck).isMoving;
    });
    expect(widest).toBeGreaterThan(3);
    expect(at(truck).x).toBeLessThan(8 * T + 2);

    game.world.destroy();
    const lane = start(mapFrom(["#".repeat(30), ".".repeat(30), ".".repeat(30), "#".repeat(30)])).make("mine-truck", 20, 2);
    go(lane, 8, 2);
    expect(until(() => !wheels(lane).isMoving)).toBeLessThan(20);
    expect(at(lane).x).toBeLessThan(8 * T + 2);
});

test("aircraft fly a curve", () => {
    const plane = start().make("air", 20, 12);
    go(plane, 5, 12);
    let slowest = Infinity;
    until(() => {
        if (at(plane).x > 8 * T) slowest = Math.min(slowest, paceOf(plane));
        return !wheels(plane).isMoving;
    });
    expect(at(plane).x).toBeLessThan(5 * T + 6);
    expect(slowest).toBeGreaterThan(0);
});

test("the sides differ, soldiers turn at once, and a unit's own numbers come first", () => {
    const own = { ...gameData, getUnitInfo: (id) => ({ id, ...units[id], ...(id === "scout" ? { turnRate: 33 } : {}) }) };
    const { make } = start(undefined, own);
    const rate = (id, faction) => wheels(make(id, 5, 5, faction)).turnRate;
    expect(rate("main-tank", "factionA")).toBeCloseTo(126);
    expect(rate("main-tank", "factionB")).toBeCloseTo(168);
    expect(rate("main-tank", "factionC")).toBeCloseTo(180, 0);
    expect(rate("rifle", "factionA")).toBe(0);
    expect(rate("scout", "factionB")).toBe(33);
});

test("100 vehicles cross a map of cliffs and lakes, all arrive, the same every time", () => {
    const play = () => {
        const { world, paths, make } = start(battlefield(64, 20), gameData);
        const ids = ["scout", "main-tank", "heavy-tank", "light-tank"];
        const sides = ["factionA", "factionB", "factionC"];
        const all = Array.from({ length: 100 }, (_, i) => make(ids[i % 4], 1.5 + (i % 10), 1.5 + Math.floor(i / 10), sides[i % 3]));
        world.update(STEP);
        paths.calculateGroupMovement(all, 56 * T, 56 * T);
        expect(until(() => all.every((entity) => !wheels(entity).isMoving), 300)).toBeLessThan(Infinity);
        for (const entity of all) expect(at(entity).x + at(entity).y).toBeGreaterThan(80 * T);
        const hash = hashSimState(world);
        world.destroy();
        return hash;
    };
    expect(play()).toEqual(play());
}, 60000);

/** @jest-environment node */
import { CommandComponent, HealthComponent, MovementComponent } from "../../Component.js";
import { serializeMatch } from "../../../core/SaveLoad.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { MineSystem, MinefieldComponent } from "../../combat/MineSystem.js";
import { linedUpWays } from "../commandQueue.js";
import { T, at, game, orderOf, spot, tiles } from "../../../dev/groupOrderGame.js";

const waiting = (entity) => entity.getComponent(CommandComponent).commandQueue;
const from = (entity, { x, y }) => Math.hypot(at(entity).x - x, at(entity).y - y) / T;
const shift = (play, type, units, payload) => play.order(type, units, { ...payload, queued: true });
const gone = (entity) => !entity.active || entity.getComponent(HealthComponent).isDead;

test("a unit goes to each place clicked with Shift, in that order, and stays at the last", () => {
    const play = game();
    const tank = play.unit("main-tank", 5, 5);
    const places = [spot(20, 5), spot(20, 20), spot(40, 20)];
    play.order("move", [tank], places[0]);
    for (const place of places.slice(1)) shift(play, "move", [tank], place);
    const order = [];
    play.run(50, () => places.forEach((place, i) => { if (from(tank, place) < 1.3 && !order.includes(i)) order.push(i); }));
    expect(order).toEqual([0, 1, 2]);
    expect(waiting(tank)).toEqual([]);
    play.run(10);
    expect(from(tank, places[2])).toBeLessThan(0.6);
});

test("the first click with Shift sends a resting unit off at once", () => {
    const play = game();
    const tank = play.unit("main-tank", 5, 5);
    shift(play, "move", [tank], spot(20, 5));
    shift(play, "move", [tank], spot(20, 20));
    play.run(1);
    expect(tank.getComponent(MovementComponent).isMoving).toBe(true);
    expect(waiting(tank)).toHaveLength(1);
    play.run(30);
    expect(from(tank, spot(20, 20))).toBeLessThan(0.6);
});

test("a group keeps its shape at each place", () => {
    const play = game();
    const units = Array.from({ length: 6 }, (_, i) => play.unit("main-tank", 4 + (i % 3) * 2, 4 + Math.floor(i / 3) * 2));
    play.order("move", units, spot(25, 8));
    shift(play, "move", units, spot(45, 20));
    play.run(70);
    for (const unit of units) expect(from(unit, spot(45, 20))).toBeLessThan(5);
    for (const a of units) for (const b of units) if (a !== b) expect(tiles(a, b)).toBeGreaterThan(0.8);
    expect(units.every((unit) => waiting(unit).length === 0)).toBe(true);
});

test("an order without Shift takes the place of all that wait, and so does stop", () => {
    const play = game();
    const units = [play.unit("main-tank", 5, 5), play.unit("main-tank", 5, 15)];
    play.order("move", units, spot(20, 10));
    shift(play, "move", units, spot(40, 10));
    play.run(1);
    play.order("move", [units[0]], spot(5, 25));
    play.order("stop", [units[1]], {});
    play.run(40);
    expect(from(units[0], spot(5, 25))).toBeLessThan(0.6);
    expect(at(units[1]).x / T).toBeLessThan(15);
    expect(units.map((unit) => waiting(unit).length)).toEqual([0, 0]);
});

test("attack one, then another, then go back", () => {
    const play = game();
    const tank = play.unit("main-tank", 5, 10, { damage: 100 });
    const foes = [[25, 10], [25, 22]].map(([x, y]) => play.unit("main-tank", x, y, { side: "b", armed: false, speed: 0, health: 150 }));
    play.order("attack", [tank], { targetId: foes[1].id });
    shift(play, "attack", [tank], { targetId: foes[0].id });
    shift(play, "move", [tank], spot(5, 10));
    const fell = [];
    play.run(70, () => foes.forEach((foe, i) => { if (gone(foe) && !fell.includes(i)) fell.push(i); }));
    expect(fell).toEqual([1, 0]);
    expect(from(tank, spot(5, 10))).toBeLessThan(0.6);
});

test("who is gone already is left out", () => {
    const play = game();
    const tank = play.unit("main-tank", 5, 10);
    const foe = play.unit("main-tank", 60, 25, { side: "b", armed: false, speed: 0 });
    play.order("move", [tank], spot(15, 10));
    shift(play, "attack", [tank], { targetId: foe.id });
    shift(play, "move", [tank], spot(15, 20));
    play.run(1);
    play.world.removeEntity(foe);
    play.run(30);
    expect(from(tank, spot(15, 20))).toBeLessThan(0.6);
});

test("a saboteur lays one mine after another", () => {
    const play = game();
    play.world.addSystem(new MineSystem(play.world, { tileMap: play.map, tileSize: T }));
    const man = play.unit("saboteur", 5, 5, { movementClass: "infantry" });
    const places = [spot(8, 5), spot(11, 5), spot(14, 5)];
    for (const place of places) shift(play, "lay_mine", [man], place);
    play.run(60);
    const mines = [...play.world.entities].filter((entity) => entity.active && entity.hasComponent(MinefieldComponent));
    expect(mines.map((mine) => Math.floor(at(mine).x / T)).sort((a, b) => a - b)).toEqual([8, 11, 14]);
});

test("a patrol is started once the unit is there", () => {
    const play = game();
    const tank = play.unit("main-tank", 5, 5);
    play.order("move", [tank], spot(15, 5));
    shift(play, "patrol", [tank], spot(25, 5));
    play.run(3);
    expect(orderOf(tank)).toBe("move");
    play.run(15);
    expect(orderOf(tank)).toBe("patrol");
});

test("a saved match goes on with the orders that wait", () => {
    const play = game();
    const tank = play.unit("main-tank", 5, 5);
    play.order("move", [tank], spot(20, 5));
    shift(play, "move", [tank], spot(20, 20));
    play.run(3);
    const again = game({ saved: serializeMatch({ world: play.world, match: play.match }) });
    for (const one of [play, again]) one.run(35);
    const [loaded] = [...again.world.entities];
    expect(from(loaded, spot(20, 20))).toBeLessThan(0.6);
    expect(from(tank, spot(20, 20))).toBeLessThan(0.6);
});

test("the same match twice ends the same", () => {
    const hash = () => {
        const play = game();
        const units = [0, 1, 2, 3].map((i) => play.unit("main-tank", 5, 5 + i * 2));
        play.order("move", units, spot(20, 8));
        shift(play, "move", units, spot(30, 20));
        play.run(25);
        return hashSimState(play.world);
    };
    expect(hash()).toBe(hash());
});

test("one line for a group: from its middle through each place", () => {
    const play = game();
    const units = [play.unit("main-tank", 5, 5), play.unit("main-tank", 5, 9)];
    play.order("move", units, spot(20, 7));
    shift(play, "move", units, spot(40, 7));
    expect(linedUpWays(units, play.world)).toEqual([]);
    play.run(0.2);
    const ways = linedUpWays(units, play.world);
    expect(ways).toHaveLength(1);
    expect(ways[0].kind).toBe("move");
    expect(ways[0].points).toHaveLength(3);
    expect(Math.abs(ways[0].points[2][0] / T - 40.5)).toBeLessThan(1);
});

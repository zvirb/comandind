/** @jest-environment node */
import { MovementComponent, HealthComponent, AIComponent } from "../../Component.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { serializeMatch } from "../../../core/SaveLoad.js";
import { lineUp } from "../ConvoySystem.js";
import { T, at, game, orderOf, spot, tiles } from "../../../dev/groupOrderGame.js";

const convoyIn = ({ match }) => match.convoys?.list[0] ?? null;
const truckAt = (play, x, y, speed = 90) => play.unit("supply-truck", x, y, { armed: false, speed });
const tankAt = (play, x, y, speed = 120) => play.unit("main-tank", x, y, { speed });
/** `count` vehicles in a heap, every third one a tank, with different speeds. */
const heap = (play, count, x = 3, y = 9) => Array.from({ length: count }, (_, i) => (i % 3 === 0 ? tankAt : truckAt)(play, x + (i % 4) * 2, y + Math.floor(i / 4) * 2, 80 + (i * 37) % 60));
const line = (play) => convoyIn(play).order.map((id) => play.world.getEntityById(id));

test("guards drive in front, at the end and between the others", () => {
    const play = game();
    const trucks = Array.from({ length: 6 }, (_, i) => truckAt(play, 3 + i * 2, 5));
    const tanks = Array.from({ length: 4 }, (_, i) => tankAt(play, 3 + i * 2, 9));
    const order = lineUp([...trucks, ...tanks]).map((entity) => (tanks.includes(entity) ? "T" : "s")).join("");
    expect(order).toHaveLength(10);
    expect(order[0] + order.at(-1)).toBe("TT");
    expect(order).not.toMatch(/ssss/);
    expect(lineUp(trucks).map(({ id }) => id)).toEqual(trucks.map(({ id }) => id));
});

test.each([3, 8, 20])("%i vehicles of different speeds drive in one line, round a bend, and all get there", (count) => {
    const play = game({ width: 110, height: 60, walls: [[40, 0, 42, 40]] });
    const units = heap(play, count);
    play.order("convoy", units, spot(100, 15));
    let most = 0;
    let least = Infinity;
    play.run(150, () => {
        const convoy = convoyIn(play);
        if (!convoy) return;
        const [first] = line(play);
        if (at(first).x / T < 48 || at(first).x / T > 94) return;
        line(play).forEach((entity, i, all) => {
            if (i === 0) return;
            most = Math.max(most, tiles(entity, all[i - 1]));
            least = Math.min(least, tiles(entity, all[i - 1]));
        });
    });
    expect(units.filter((entity) => tiles(entity, units[0]) > count * 3.2 + 4)).toHaveLength(0);
    expect(Math.min(...units.map((entity) => Math.hypot(at(entity).x / T - 100.5, at(entity).y / T - 15.5)))).toBeLessThan(2.5);
    expect(convoyIn(play)).toBeNull();
    expect(units.every((entity) => orderOf(entity) === null && entity.getComponent(MovementComponent).escortCap === null)).toBe(true);
    expect(most).toBeLessThan(7);
    expect(least).toBeGreaterThan(0.8);
});

test("the column stays narrow and crosses a bridge one behind the other", () => {
    const play = game({ width: 100, height: 40, water: [[45, 0, 52, 18], [45, 21, 52, 39]] });
    const units = heap(play, 8);
    play.order("convoy", units, spot(90, 10));
    const across = new Set();
    play.run(110, () => {
        for (const entity of units) if (at(entity).x / T > 54) across.add(entity.id);
    });
    expect(across.size).toBe(8);
    expect(convoyIn(play)).toBeNull();
});

test("places that are added with Shift are driven to in turn, and the last one at the start makes a loop until it is stopped", () => {
    const play = game({ width: 60, height: 40 });
    const units = heap(play, 4, 5, 8);
    play.order("convoy", units, spot(40, 10));
    play.run(1);
    play.order("convoy", units, { ...spot(40, 30), queued: true });
    play.run(1);
    expect(convoyIn(play).places).toHaveLength(3);
    expect(convoyIn(play).isLoop).toBe(false);
    play.order("convoy", units, { ...spot(5, 9), queued: true });
    play.run(1);
    expect(convoyIn(play)).toMatchObject({ isLoop: true });
    const passed = [];
    play.run(200, () => {
        const { index } = convoyIn(play);
        if (passed.at(-1) !== index) passed.push(index);
    });
    expect(passed.length).toBeGreaterThan(6);
    play.order("stop", units, {});
    play.run(1);
    expect(convoyIn(play)).toBeNull();
    expect(units.every((entity) => !entity.getComponent(MovementComponent).isMoving)).toBe(true);
});

test("one that breaks down is passed, and a guard stays with it", () => {
    const play = game({ width: 110 });
    const trucks = [truckAt(play, 8, 15), truckAt(play, 5, 15), truckAt(play, 2, 15)];
    const tanks = [tankAt(play, 11, 15), tankAt(play, 11, 18), tankAt(play, 2, 18)];
    play.order("convoy", [...trucks, ...tanks], spot(100, 15));
    play.run(15);
    const broken = play.world.getEntityById(convoyIn(play).order.find((id) => id === trucks[0].id));
    Object.assign(broken.getComponent(MovementComponent), { speed: 0 });
    const stood = at(broken).x;
    play.run(100);
    expect(convoyIn(play)).toBeNull();
    expect(Math.abs(at(broken).x - stood)).toBeLessThan(T);
    for (const truck of trucks.slice(1)) expect(at(truck).x / T).toBeGreaterThan(75);
    const guards = tanks.filter((tank) => tank.getComponent(AIComponent).escortTargetId === broken.id);
    expect(guards).toHaveLength(1);
    expect(tiles(guards[0], broken)).toBeLessThan(7);
    expect(tanks.filter((tank) => at(tank).x / T > 75)).toHaveLength(2);
});

test("an ambush: the trucks drive on, the guards shoot back, and nobody stays for ever", () => {
    const play = game({ width: 110, height: 40 });
    const trucks = Array.from({ length: 3 }, (_, i) => truckAt(play, 3 + i * 2, 15));
    const tanks = Array.from({ length: 3 }, (_, i) => tankAt(play, 3 + i * 2, 18));
    const enemies = [play.unit("main-tank", 55, 13, { side: "b", damage: 15, health: 400 }), play.unit("main-tank", 57, 18, { side: "b", damage: 15, health: 400 })];
    play.order("convoy", [...trucks, ...tanks], spot(100, 15));
    play.run(150);
    expect(enemies.some((enemy) => !enemy.active || enemy.getComponent(HealthComponent).currentHealth < 200)).toBe(true);
    for (const truck of trucks.filter(({ active }) => active)) expect(at(truck).x / T).toBeGreaterThan(80);
    expect(trucks.filter(({ active }) => active).length).toBeGreaterThanOrEqual(2);
    expect(convoyIn(play)).toBeNull();
});

test("any new order takes a unit out, and the next one takes the lead", () => {
    const play = game({ width: 110 });
    const units = heap(play, 5);
    play.order("convoy", units, spot(100, 15));
    play.run(20);
    const [first, second] = line(play);
    play.order("move", [first], spot(10, 28));
    play.run(1);
    expect(convoyIn(play).order).toHaveLength(4);
    expect(convoyIn(play).leaderId).toBe(second.id);
    play.run(90);
    expect(convoyIn(play)).toBeNull();
    expect(at(second).x / T).toBeGreaterThan(97);
    expect(at(first).y / T).toBeGreaterThan(25);
});

test("with aircraft seen by day the gaps are bigger", () => {
    const gapWith = (isSeen) => {
        const play = game({ width: 160 });
        const units = heap(play, 4);
        if (isSeen) play.unit("bomber", 60, 2, { side: "b", armed: false, movementClass: "air" });
        play.order("convoy", units, spot(150, 15));
        play.run(45);
        const all = line(play);
        return tiles(all[0], all.at(-1)) / (all.length - 1);
    };
    expect(gapWith(true)).toBeGreaterThan(gapWith(false) + 1);
});

test("who can't drive doesn't come, and orders that make no sense are refused", () => {
    const play = game();
    const plane = play.unit("bomber", 5, 5, { movementClass: "air" });
    play.order("convoy", [plane], spot(40, 15));
    play.run(1);
    expect(convoyIn(play)).toBeNull();
    expect(() => play.order("convoy", [plane], { x: "no" })).toThrow();
});

test("the same match gives the same state, and a saved convoy goes on", () => {
    const drive = (isSaved) => {
        let play = game({ width: 110, walls: [[40, 0, 42, 20]] });
        play.order("convoy", heap(play, 8), spot(100, 15));
        play.run(25);
        if (isSaved) {
            const before = JSON.parse(JSON.stringify(convoyIn(play)));
            play = game({ width: 110, walls: [[40, 0, 42, 20]], saved: serializeMatch({ world: play.world, match: play.match, seed: 1 }) });
            expect(convoyIn(play)).toEqual(before);
        }
        play.run(20);
        const half = hashSimState(play.world, play.match);
        play.run(60);
        expect(convoyIn(play)).toBeNull();
        const units = [...play.world.entities];
        expect(Math.min(...units.map((entity) => at(entity).x / T))).toBeGreaterThan(70);
        return half;
    };
    expect(drive(false)).toBe(drive(false));
    drive(true);
});

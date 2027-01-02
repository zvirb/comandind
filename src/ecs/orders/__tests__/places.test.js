/** @jest-environment node */
import { serializeMatch } from "../../../core/SaveLoad.js";
import { COMMAND_TYPES, validateCommand } from "../../../core/CommandSystem.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { AIComponent, CommandComponent, HealthComponent } from "../../Component.js";
import { EmotionComponent } from "../../emotion/EmotionComponent.js";
import { snapshotCurrentOrder } from "../../emotion/panic.js";
import { placesBefore } from "../places.js";
import { T, at, game, orderOf, spot } from "../../../dev/groupOrderGame.js";

const from = (entity, { x, y }) => Math.hypot(at(entity).x - x, at(entity).y - y) / T;
const lay = (play, type, units, places) => {
    play.order(type, units, { ...places[0], places });
    play.run(0.05);
};
const five = [spot(15, 5), spot(15, 15), spot(25, 15), spot(25, 5), spot(35, 5)];
const ai = (entity) => entity.getComponent(AIComponent);
const waiting = (entity) => entity.getComponent(CommandComponent).commandQueue;

/** The places a unit reached, in order. */
function visits(play, entity, places, seconds) {
    const seen = [];
    play.run(seconds, () => places.forEach((place, i) => { if (from(entity, place) < 1.3 && seen.at(-1) !== i) seen.push(i); }));
    return seen;
}

describe.each(["attack", "guard"])("%s", (type) => {
    test.each([1, 2, 5])("%i places, one after the other", (count) => {
        const play = game();
        const tank = play.unit("main-tank", 5, 5);
        const places = five.slice(0, count);
        lay(play, type, [tank], places);
        expect(visits(play, tank, places, 70)).toEqual(places.map((_, i) => i));
        expect(from(tank, places.at(-1))).toBeLessThan(1);
        expect(waiting(tank)).toEqual([]);
        if (type === "guard") expect(orderOf(tank)).toBe("guard");
    });
});

describe("patrol", () => {
    test("one place: from here to there and back", () => {
        const play = game();
        const tank = play.unit("main-tank", 5, 5);
        lay(play, "patrol", [tank], five.slice(0, 1));
        expect(visits(play, tank, [spot(5, 5), five[0]], 30).slice(0, 4)).toEqual([0, 1, 0, 1]);
    });

    test("two places: back and forth between them, and not to where it came from", () => {
        const play = game();
        const tank = play.unit("main-tank", 5, 5);
        lay(play, "patrol", [tank], five.slice(0, 2));
        play.run(8);
        expect(visits(play, tank, [spot(5, 5), ...five.slice(0, 2)], 40)).not.toContain(0);
        expect(ai(tank).patrolLegs).toHaveLength(2);
    });

    test("five places: there and back along all of them", () => {
        const play = game();
        const tank = play.unit("main-tank", 5, 5);
        lay(play, "patrol", [tank], five);
        expect(visits(play, tank, five, 110).slice(0, 9)).toEqual([0, 1, 2, 3, 4, 3, 2, 1, 0]);
    });

    test("the last place on the first: round and round", () => {
        const play = game();
        const tank = play.unit("main-tank", 5, 5);
        lay(play, "patrol", [tank], [...five.slice(0, 4), spot(16, 6)]);
        expect(ai(tank).patrolLegs).toHaveLength(4);
        expect(visits(play, tank, five.slice(0, 4), 80).slice(0, 7)).toEqual([0, 1, 2, 3, 0, 1, 2]);
    });

    test("an enemy that drives off does not lure it far from its way", () => {
        const play = game();
        const tank = play.unit("main-tank", 15, 5);
        const scout = play.unit("scout", 24, 8, { side: "b", armed: false, speed: 95, health: 1e6 });
        lay(play, "patrol", [tank], [spot(15, 5), spot(25, 5)]);
        play.commands.enqueue("move", { entityIds: [scout.id], ...spot(75, 8) }, { tick: (play.world.tick ?? 0) + 1, playerId: "b" });
        let most = 0;
        play.run(60, () => { most = Math.max(most, at(tank).x / T); });
        expect(at(scout).x / T).toBeGreaterThan(70);
        expect(most).toBeLessThan(40);
        expect(at(tank).x / T).toBeLessThan(27);
    });

    test("a panic gives it back with all its places", () => {
        const play = game();
        const tank = play.unit("main-tank", 5, 5);
        lay(play, "patrol", [tank], five.slice(0, 3));
        expect(snapshotCurrentOrder(tank).payload.places).toEqual(five.slice(0, 3));
        lay(play, "patrol", [tank], [...five.slice(0, 3), five[0]]);
        play.run(0.1);
        expect(snapshotCurrentOrder(tank).payload.places).toEqual([...five.slice(0, 3), five[0]]);
    });
});

describe("convoy", () => {
    const column = (play) => [0, 1].map((i) => play.unit("main-tank", 5 - i * 2, 5));
    test.each([1, 2, 5])("%i places in one order", (count) => {
        const play = game();
        const units = column(play);
        lay(play, "convoy", units, five.slice(0, count));
        const [convoy] = play.match.convoys.list;
        expect(play.match.convoys.list).toHaveLength(1);
        expect(convoy).toMatchObject({ isLoop: false, index: 1 });
        expect(convoy.places).toHaveLength(count + 1);
    });

    test("closed on its first place it goes round", () => {
        const play = game();
        const units = column(play);
        lay(play, "convoy", units, [...five.slice(0, 4), five[0]]);
        expect(play.match.convoys.list[0]).toMatchObject({ isLoop: true, places: five.slice(0, 4), index: 0 });
    });
});

test("units that died while the places were laid are left out", () => {
    const play = game();
    const units = [play.unit("main-tank", 5, 5), play.unit("main-tank", 5, 9)];
    play.world.removeEntity(units[1]);
    lay(play, "attack", units, five.slice(0, 2));
    play.run(40);
    expect(from(units[0], five[1])).toBeLessThan(1);
});

test("one in panic sets out afterwards, with all places", () => {
    const play = game();
    const units = [play.unit("main-tank", 5, 5), play.unit("main-tank", 5, 9)];
    const fear = new EmotionComponent();
    fear.panickingUntilMs = 1e9;
    units[1].addComponent(fear);
    lay(play, "guard", units, five.slice(0, 3));
    play.run(0.1);
    expect(fear.savedOrder).toMatchObject({ type: "guard", payload: { places: five.slice(0, 3) } });
    expect(waiting(units[0])).toHaveLength(2);
    expect(waiting(units[1])).toHaveLength(0);
});

test("saved and loaded on the way, it goes on the same", () => {
    const play = game();
    const tanks = [play.unit("main-tank", 5, 5), play.unit("main-tank", 5, 9)];
    lay(play, "patrol", [tanks[0]], five);
    lay(play, "attack", [tanks[1]], five.slice(0, 3));
    play.run(7);
    const again = game({ saved: serializeMatch({ world: play.world, match: play.match }) });
    const [patrol, attack] = [...again.world.entities];
    expect(ai(patrol)).toMatchObject({ patrolLegs: five, patrolIsOpen: true });
    again.run(50);
    expect(from(attack, five[2])).toBeLessThan(1);
    expect(orderOf(patrol)).toBe("patrol");
});

test("the same orders on two sides of a match online end the same", () => {
    const hash = () => {
        const play = game();
        const units = [0, 1, 2].map((i) => play.unit("main-tank", 5, 5 + i * 3));
        lay(play, "patrol", units.slice(0, 2), five);
        lay(play, "guard", units.slice(2), five.slice(1, 4));
        play.run(10);
        play.order("move_place", units, { fromEnd: 0, dx: 2 * T, dy: T });
        play.order("take_back", units.slice(2), {});
        play.run(20);
        return hashSimState(play.world);
    };
    expect(hash()).toBe(hash());
});

describe("take back and move", () => {
    test("the last order in line goes, the one on its way stays", () => {
        const play = game();
        const tank = play.unit("main-tank", 5, 5);
        for (const [i, place] of five.slice(0, 3).entries()) play.order("move", [tank], { ...place, queued: i > 0 });
        play.run(0.1);
        for (const left of [1, 0, 0]) {
            play.order("take_back", [tank], {});
            play.run(0.1);
            expect(waiting(tank)).toHaveLength(left);
        }
        play.run(20);
        expect(from(tank, five[0])).toBeLessThan(0.6);
    });

    test("one that is further on than the others loses it too", () => {
        const play = game();
        const units = [play.unit("main-tank", 14, 5), play.unit("main-tank", 2, 5)];
        lay(play, "attack", units, five.slice(0, 3));
        play.run(3);
        expect(units.map((unit) => waiting(unit).length)).toEqual([1, 2]);
        play.order("take_back", units, {});
        play.run(0.05);
        expect(units.map((unit) => waiting(unit).length)).toEqual([0, 1]);
    });

    test("a convoy loses its last place, but not the one that it drives to", () => {
        const play = game();
        const units = [0, 1].map((i) => play.unit("main-tank", 5 - i * 2, 5));
        lay(play, "convoy", units, five.slice(0, 2));
        for (let i = 0; i < 3; i++) play.order("take_back", units, {});
        play.run(0.05);
        expect(play.match.convoys.list[0].places).toHaveLength(2);
    });

    test("a place that waits, the one it drives to and a leg of a patrol can all be moved", () => {
        const play = game();
        const units = [play.unit("main-tank", 5, 5), play.unit("main-tank", 5, 25)];
        play.order("move", [units[0]], five[0]);
        play.order("move", [units[0]], { ...five[1], queued: true });
        lay(play, "patrol", [units[1]], [spot(15, 25), spot(25, 25), spot(35, 25)]);
        play.run(0.5);
        play.order("move_place", [units[0]], { fromEnd: 1, dx: 0, dy: 3 * T });
        play.order("move_place", [units[0]], { fromEnd: 0, dx: 5 * T, dy: 0 });
        play.order("move_place", [units[1]], { fromEnd: 2, dx: T, dy: T });
        play.run(0.1);
        expect(placesBefore(units[0], play.world).map(({ x, y }) => ({ x, y }))).toEqual([spot(15, 8), spot(20, 15)]);
        expect(ai(units[1]).patrolLegs[0]).toEqual(spot(16, 26));
        play.run(40);
        expect(from(units[0], spot(20, 15))).toBeLessThan(0.6);
    });
});

test("nothing can wait behind a guard at the end of the line", () => {
    const play = game();
    const tank = play.unit("main-tank", 5, 5);
    lay(play, "guard", [tank], five.slice(0, 2));
    play.run(0.1);
    play.order("move", [tank], { ...five[3], queued: true });
    play.run(0.1);
    expect(waiting(tank).map(({ command }) => command)).toEqual(["guard"]);
});

test("a broken list of places is no order", () => {
    const order = (places) => validateCommand({ type: COMMAND_TYPES.PATROL, tick: 1, playerId: "a", seq: 1, payload: { entityIds: [1], x: 1, y: 1, places } }).valid;
    expect(order(five)).toBe(true);
    expect(order([{ x: 1, y: NaN }, { x: 1, y: 2 }])).toBe(false);
    expect(order(Array.from({ length: 65 }, () => ({ x: 1, y: 1 })))).toBe(false);
});

test("whoever is dead has no way", () => {
    const play = game();
    const tank = play.unit("main-tank", 5, 5);
    expect(placesBefore(tank, play.world)).toEqual([]);
    tank.getComponent(HealthComponent).isDead = true;
    expect(placesBefore(null, play.world)).toEqual([]);
});

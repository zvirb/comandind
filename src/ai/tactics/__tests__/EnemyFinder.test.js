import { EnemyFinder } from "../EnemyFinder.js";

const size = { width: 96, height: 96 };
const never = () => false;
const unit = (id, speed = 50) => ({ id, speed, x: 0, y: 0 });
const hq = { id: 9, itemId: "hq", x: 480, y: 480, health: 10, maxHealth: 10, isBuilding: true };

test("sends the fastest unit to the nearest start it hasn't seen, once", () => {
    const finder = new EnemyFinder({ starts: [{ x: 80, y: 80 }, { x: 40, y: 10 }] });
    const look = { units: [unit(1), unit(2, 90)], isExplored: never, size };
    expect(finder.scout({ ...look, simTimeMs: 0 })).toEqual({ id: 2, x: 40.5 * 48, y: 10.5 * 48 });
    expect(finder.scout({ ...look, simTimeMs: 1000 })).toBeNull();
    const isExplored = (x) => x === 40;
    expect(finder.scout({ ...look, isExplored, simTimeMs: 2000 })).toEqual({ id: 2, x: 80.5 * 48, y: 80.5 * 48 });
});

test("looks at ground it has never seen after the starts, and sends another unit when the scout is lost", () => {
    const finder = new EnemyFinder({ starts: [] });
    expect(finder.scout({ units: [unit(1)], isExplored: never, size, simTimeMs: 0 })).toMatchObject({ id: 1, x: 12.5 * 48 });
    expect(finder.scout({ units: [unit(3)], isExplored: never, size, simTimeMs: 500 })).toMatchObject({ id: 3 });
    expect(finder.scout({ units: [unit(3)], isExplored: () => true, size, simTimeMs: 900 })).toBeNull();
});

test("remembers a building out of sight until it sees that it is gone", () => {
    const finder = new EnemyFinder();
    finder.remember([hq], never);
    expect(finder.targets([])).toMatchObject([{ id: 9, x: 480 }]);
    expect(finder.targets([hq])).toHaveLength(1);
    expect(finder.scout({ units: [unit(1)], isExplored: never, size, simTimeMs: 0 })).toBeNull();
    finder.remember([], never);
    expect(finder.targets([])).toHaveLength(1);
    finder.remember([], (tx, ty) => tx === 10 && ty === 10, 1000);
    expect(finder.targets([])).toMatchObject([{ id: "near-9", type: "unit", x: 480 }]); // its place, for whoever is still on the way
    finder.remember([], never, 200000);
    expect(finder.targets([])).toHaveLength(0);
});

test("moves along when the map grows", () => {
    const finder = new EnemyFinder({ starts: [{ x: 1, y: 1 }] });
    finder.remember([hq], never);
    finder.shiftPosition({ dx: 10, dy: 0 });
    expect(finder.targets([])[0]).toMatchObject({ x: 960, y: 480 });
    expect(finder.starts).toEqual([{ x: 11, y: 1 }]);
});

test("the army goes to the start a scout did not come back from, until it has seen the place", () => {
    const finder = new EnemyFinder({ starts: [{ x: 80, y: 80 }] });
    const look = { isExplored: never, size };
    const passerby = { id: 5, type: "unit", x: 0, y: 0 };
    finder.scout({ ...look, units: [unit(1)], simTimeMs: 0 });
    expect(finder.targets([], never)).toEqual([]);
    finder.scout({ ...look, units: [unit(2)], simTimeMs: 60000, isLost: (id) => id === 1 });
    expect(finder.targets([passerby], never)).toMatchObject([{ id: 5 }, { id: "start-80,80", type: "hq", x: 80.5 * 48, y: 80.5 * 48 }]);
    expect(finder.targets([], () => true)).toEqual([]);
    finder.remember([hq], never);
    expect(finder.targets([], never)).toMatchObject([{ id: 9 }]);
});

test("a scout that is busy elsewhere is not lost, but no news for eight minutes counts as well", () => {
    const finder = new EnemyFinder({ starts: [{ x: 80, y: 80 }] });
    const look = { isExplored: never, size };
    finder.scout({ ...look, units: [unit(1)], simTimeMs: 0 });
    finder.scout({ ...look, units: [unit(2)], simTimeMs: 60000 });
    expect(finder.targets([], never)).toEqual([]);
    finder.scout({ ...look, units: [unit(2)], simTimeMs: 480000 });
    expect(finder.targets([], never)).toHaveLength(1);
});

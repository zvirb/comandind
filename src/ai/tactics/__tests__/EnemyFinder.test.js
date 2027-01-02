import { EnemyFinder, UNIT_MEMORY_MS } from "../EnemyFinder.js";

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

test("a scout spends its tank on the way to a start, not to sweep the rest of the map", () => {
    const finder = new EnemyFinder({ starts: [{ x: 80, y: 80 }] });
    expect(finder.committedScoutId).toBeNull();
    const look = { units: [unit(1)], size };
    finder.scout({ ...look, isExplored: never, simTimeMs: 0 });
    expect(finder.committedScoutId).toBe(1);
    finder.scout({ ...look, isExplored: (x) => x === 80, simTimeMs: 1000 });
    expect(finder.scoutId).toBe(1);
    expect(finder.committedScoutId).toBeNull();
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
    expect(finder.targets([passerby], never)).toMatchObject([{ id: 5 }, { id: "start-80,80", type: "hq", isBuilding: true, x: 80.5 * 48, y: 80.5 * 48 }]);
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

test("with one start left five minutes without news are enough", () => {
    const finder = new EnemyFinder({ starts: [{ x: 5, y: 5 }, { x: 80, y: 80 }] });
    const look = { isExplored: (x) => x === 5, size, units: [unit(1)] };
    finder.scout({ ...look, simTimeMs: 0 });
    finder.scout({ ...look, simTimeMs: 290000 });
    expect(finder.targets([], look.isExplored)).toEqual([]);
    finder.scout({ ...look, simTimeMs: 300000 });
    expect(finder.targets([], look.isExplored)).toMatchObject([{ id: "start-80,80" }]);
});

describe("vehicles out of sight (AI42)", () => {
    const tank = { id: 7, itemId: "light-tank", x: 960, y: 480, health: 5, maxHealth: 5, strength: 2, canAttack: true };

    test("are remembered for four minutes, and count for less and less", () => {
        const finder = new EnemyFinder();
        finder.remember([tank], never, 0);
        finder.remember([], never, 120000);
        expect(finder.targets([], never, 120000)).toMatchObject([{ id: 7, x: 960, certainty: 0.5 }]);
        expect(finder.fighters()).toMatchObject([{ id: 7, strength: 2 }]);
        finder.remember([], never, UNIT_MEMORY_MS);
        expect(finder.targets([], never, UNIT_MEMORY_MS)).toEqual([]);
        expect(finder.fighters()).toEqual([]);
    });

    test("are forgotten once the place is seen empty, aircraft at once", () => {
        const finder = new EnemyFinder();
        finder.remember([tank, { ...tank, id: 8, isFlying: true }], never, 0);
        expect(finder.fighters().map(({ id }) => id)).toEqual([7]);
        finder.remember([], () => true, 1000);
        expect(finder.fighters()).toEqual([]);
        expect(finder.targets([], never, 1000)).toMatchObject([{ id: "near-7" }]);
    });

    test("an army that finds nothing looks around the place in widening rings, then gives up", () => {
        const finder = new EnemyFinder();
        expect(finder.searchPlace(never, () => true, 0)).toBeNull();
        finder.leads = [{ id: "near-9", x: 100 * 48, y: 100 * 48, untilMs: Infinity }];
        const distances = [];
        const looked = new Set();
        for (let place; (place = finder.searchPlace((x, y) => looked.has(`${x},${y}`), () => true, 0));) {
            looked.add(place.id.slice("search-".length));
            distances.push(Math.round(Math.hypot(place.x / 48 - 100, place.y / 48 - 100) / 5));
        }
        expect(distances).toHaveLength(1 + 6 + 12 + 18 + 24 + 30 + 36 + 42);
        expect(distances).toEqual([...distances].sort((a, b) => a - b));
        expect(finder.leads).toEqual([]);
    });

    test("a place of the search that can't be reached is left out", () => {
        const finder = new EnemyFinder();
        finder.leads = [{ id: "near-9", x: 4800, y: 4800, untilMs: Infinity }];
        const first = finder.searchPlace(never, () => true, 0);
        expect(finder.searchPlace(never, () => true, 20000).id).toBe(first.id);
        expect(finder.searchPlace(never, () => true, 25000).id).not.toBe(first.id);
        expect(new EnemyFinder().searchPlace(never, never, 0)).toBeNull();
    });

    test("exhausting rings around one lead preserves a distant lead and clamps search points to map bounds", () => {
        const finder = new EnemyFinder({ starts: [{ x: 10, y: 10 }] });
        finder.leads = [
            { id: "near-builder", x: 100 * 48, y: 100 * 48, untilMs: Infinity },
            { id: "near-truck", x: 130 * 48, y: 100 * 48, untilMs: Infinity }
        ];
        const looked = new Set();
        let sawDistant = false;
        for (let i = 0; i < 400; i++) {
            const place = finder.searchPlace((x, y) => looked.has(`${x},${y}`), () => true, 0);
            if (!place) break;
            looked.add(place.id.slice("search-".length));
            if (Math.hypot(place.x / 48 - 100, place.y / 48 - 100) <= 5) sawDistant = true;
        }
        expect(sawDistant).toBe(true);
        expect(finder.leads).toEqual([]);

        // With bounds, a lead near the east border clamps ring-1 east search onto tx=254 instead of skipping out of bounds
        const edge = new EnemyFinder();
        edge.leads = [{ id: "near-edge-builder", x: 252.5 * 48, y: 128.5 * 48, untilMs: Infinity }];
        const edgePlace = edge.searchPlace((tx, ty) => tx === 252 && ty === 128, () => true, 0, { width: 256, height: 256 });
        expect(edgePlace).toMatchObject({ id: "search-254,128" });
    });

    test("impassable ring points snap inward along the ray to the obstacle edge", () => {
        const finder = new EnemyFinder();
        finder.leads = [{ id: "near-woods-builder", x: 100.5 * 48, y: 100.5 * 48, untilMs: Infinity }];
        // Ring 0 is already visible; ring 1 east point (105, 100) is woods, so snap inward to (103, 100).
        const place = finder.searchPlace(
            (tx, ty) => tx === 100 && ty === 100,
            (tx) => tx <= 103,
            0
        );
        expect(place).toMatchObject({ id: "search-103,100" });
    });
});

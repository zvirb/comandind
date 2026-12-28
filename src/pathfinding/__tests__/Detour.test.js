import { mapFrom } from "../../dev/testMaps.js";
import { Detour } from "../Detour.js";
import { NavMap } from "../NavMap.js";

const TILE = 48;
const [SMALL, BIG] = [22, 46]; // half the width of a tank and of a mine truck or a parked rig, in pixels
const point = (tx, ty) => ({ x: tx * TILE, y: ty * TILE });
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function find(rows, unit, { r, navWidth, to, parked = [], wide = false }) {
    const nav = new NavMap(mapFrom(rows));
    nav.refresh?.();
    const movement = { movementClass: "tracked", navWidth, path: [point(...to)], pathIndex: 0 };
    return new Detour(nav).find({ movement, ...unit, r, obstacles: parked, wide });
}

const OPEN = Array.from({ length: 20 }, () => ".".repeat(20));

test("a tank against a parked rig does not start its way round towards the rig", () => {
    // Seen in a match: the nearest middle of a tile was nearer to the rig, and the tank pushed against it for a minute
    const tank = point(8.5, 6.13);
    const rig = { ...point(8.48, 7.55), r: BIG };
    const path = find(OPEN, tank, { r: SMALL, navWidth: 1, to: [8.5, 16.5], parked: [rig] });
    expect(path).not.toBeNull();
    for (const step of path) expect(gap(step, rig)).toBeGreaterThanOrEqual(SMALL + BIG);
});

describe("a truck that was pushed too close to a cliff", () => {
    const rows = OPEN.map((row, y) => (y === 6 ? `${row.slice(0, 5)}#${row.slice(6)}` : row));
    const truck = point(6.3, 7.2); // two tiles wide, and the cliff at 5, 6 is in the way of that
    const rig = { ...point(9.5, 8), r: BIG };

    test("still finds a way round a parked rig", () => {
        const path = find(rows, truck, { r: BIG, navWidth: 2, to: [16, 8], parked: [rig], wide: true });
        expect(path).not.toBeNull();
        expect(path.at(-1)).toEqual(point(16, 8));
    });

    test("but none through a wall", () => {
        const walled = OPEN.map((row, y) => (y >= 5 && y <= 9 ? `${row.slice(0, 5)}#.#${row.slice(8)}` : row))
            .map((row, y) => (y === 5 || y === 9 ? `${row.slice(0, 5)}###${row.slice(8)}` : row));
        expect(find(walled, point(6.5, 7.5), { r: BIG, navWidth: 2, to: [16, 8], parked: [rig], wide: true })).toBeNull();
    });
});

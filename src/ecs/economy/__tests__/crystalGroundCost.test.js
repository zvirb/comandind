/** U87: soldiers go round crystal fields, vehicles drive through them. */
import { TileMap } from "../../../map/TileMap.js";
import { NavMap } from "../../../pathfinding/NavMap.js";
import { RoutePlanner } from "../../../pathfinding/RoutePlanner.js";
import { findRallyPoint } from "../../../ai/tactics/rallyPoint.js";
import { markCrystalGround } from "../crystalGroundCost.js";

const T = 48;
const keyOf = (tx, ty) => ty * 65536 + tx;
const field = (x0, y0, x1, y1) => {
    const crystals = new Map();
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) crystals.set(keyOf(x, y), 1);
    return crystals;
};

function setup(crystals, size = 64) {
    const map = new TileMap({ width: size, height: size, tileSize: T });
    const nav = new NavMap(map);
    nav.layer("infantry", 1); // also built before the crystals are known, as in a match
    markCrystalGround(nav, crystals);
    return { map, nav };
}

function routesOf(nav, { starts, to, slots = [], movementClass = "infantry" }) {
    const planner = new RoutePlanner(nav);
    const routes = [];
    const at = (tile) => (tile + 0.5) * T;
    planner.request({
        movementClass, width: 1, goalX: at(to[0]), goalY: at(to[1]), avoid: [],
        units: starts.map(([x, y], i) => ({
            x: at(x), y: at(y),
            ...(slots[i] ? { slotX: at(slots[i][0]), slotY: at(slots[i][1]) } : {}),
            onRoute: (route) => { routes[i] = [{ x: at(x), y: at(y) }, ...route]; }
        }))
    });
    for (let i = 0; planner.busy && i < 5000; i++) planner.update();
    return routes;
}

/** How many crystal tiles the route leads over. */
function crystalsOn(route, crystals) {
    const hit = new Set();
    for (let i = 1; i < route.length; i++) {
        const [a, b] = [route[i - 1], route[i]];
        const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4);
        for (let k = 0; k <= steps; k++) {
            const key = keyOf(Math.floor((a.x + (b.x - a.x) * k / steps) / T), Math.floor((a.y + (b.y - a.y) * k / steps) / T));
            if (crystals.has(key)) hit.add(key);
        }
    }
    return hit.size;
}
const endOf = (route) => [Math.floor(route.at(-1).x / T), Math.floor(route.at(-1).y / T)];

test("twelve soldiers go round a field, a truck drives through it", () => {
    const crystals = field(28, 24, 35, 40);
    const { nav } = setup(crystals);
    const starts = Array.from({ length: 12 }, (_, i) => [10 + i % 3, 28 + Math.floor(i / 3)]);
    const routes = routesOf(nav, { starts, to: [54, 32] });
    expect(routes.map((route) => crystalsOn(route, crystals))).toEqual(starts.map(() => 0));
    expect(crystalsOn(routesOf(nav, { starts: [[10, 32]], to: [54, 32], movementClass: "wheeled" })[0], crystals)).toBe(8);
});

test("with no way round they go through", () => {
    const crystals = field(30, 0, 33, 63);
    const { nav } = setup(crystals);
    const [route] = routesOf(nav, { starts: [[10, 32]], to: [54, 32] });
    expect(endOf(route)).toEqual([54, 32]);
    expect(crystalsOn(route, crystals)).toBeGreaterThan(0);
});

test("no place of a formation lies in crystals, but an order into them is carried out", () => {
    const crystals = field(40, 30, 43, 33);
    const { nav } = setup(crystals);
    const starts = [[10, 30], [10, 32]];
    const beside = routesOf(nav, { starts, to: [37, 31], slots: [[37, 31], [40, 31]] }).map(endOf);
    expect(beside.some(([x, y]) => crystals.has(keyOf(x, y)))).toBe(false);
    expect(endOf(routesOf(nav, { starts: [[10, 32]], to: [41, 31] })[0])).toEqual([41, 31]);
});

test("the ground follows crystals that grow and are used up, just like a map built afresh", () => {
    const { map, nav } = setup(field(20, 20, 24, 24));
    const same = () => {
        const fresh = new NavMap(map).layer("infantry", 1);
        const kept = nav.layer("infantry", 1);
        expect(Array.from(kept.cost)).toEqual(Array.from(fresh.cost));
        expect(kept.sectors.map(({ dist }) => Array.from(dist))).toEqual(fresh.sectors.map(({ dist }) => Array.from(dist)));
    };
    const { version } = nav;
    same();
    expect(markCrystalGround(nav, field(22, 20, 27, 24))).toBe(25);
    same();
    expect(markCrystalGround(nav, field(22, 20, 27, 24))).toBe(0);
    markCrystalGround(nav, new Map());
    same();
    expect(map.crystalMask.every((mark) => mark === 0)).toBe(true);
    expect(nav.version).toBe(version); // units on the way don't plan again
});

test("where every place is near crystals, the army still doesn't gather in them", () => {
    const tileMap = new TileMap({ width: 100, height: 100, tileSize: T });
    const keepClear = [];
    for (let y = 36; y <= 64; y += 7) for (let x = 24; x <= 52; x += 7) keepClear.push({ x: x * T, y: y * T });
    const { x, y } = findRallyPoint({
        yard: { x: 30 * T, y: 50 * T }, buildings: [], enemy: { x: 90 * T, y: 50 * T }, tileMap, keepClear
    });
    expect(Math.min(...keepClear.map((at) => Math.hypot(at.x - x, at.y - y) / T))).toBeGreaterThanOrEqual(3);
});

import { NavMap } from "../NavMap.js";
import { RoutePlanner, STEPS_PER_TICK } from "../RoutePlanner.js";
import { battlefield, mapFrom } from "../../dev/testMaps.js";

const T = 48;
const px = (tile, width = 1) => (tile + width / 2) * T;

/** Plan one order for units at the given anchors; returns their routes and the ticks it took. */
function plan(map, { from, to, width = 1, movementClass = "tracked", nav = new NavMap(map), avoid = [] }) {
    const planner = new RoutePlanner(nav);
    const routes = from.map(() => undefined);
    planner.request({
        movementClass,
        width,
        goalX: px(to[0], width),
        goalY: px(to[1], width),
        avoid,
        units: from.map(([x, y], i) => ({
            x: px(x, width), y: px(y, width), onRoute: (route) => { routes[i] = route; }
        }))
    });
    let ticks = 0;
    let most = 0;
    while (planner.busy && ticks < 5000) {
        most = Math.max(most, planner.update());
        ticks++;
    }
    return { routes, ticks, most, planner, nav };
}

const lengthOf = (start, route) => {
    let total = 0;
    let at = start;
    for (const point of route) {
        total += Math.hypot(point.x - at.x, point.y - at.y) / T;
        at = point;
    }
    return total;
};

/** Every tile the vehicle covers along its route, checked in small steps. */
function expectDrivable(map, start, route, width, movementClass = "tracked") {
    let at = start;
    for (const point of route) {
        const steps = Math.max(1, Math.ceil(Math.hypot(point.x - at.x, point.y - at.y) / 6));
        for (let i = 0; i <= steps; i++) {
            const cx = at.x + ((point.x - at.x) * i) / steps;
            const cy = at.y + ((point.y - at.y) * i) / steps;
            const half = (width * T) / 2 - 0.01;
            for (let y = Math.floor((cy - half) / T); y <= Math.floor((cy + half) / T); y++) {
                for (let x = Math.floor((cx - half) / T); x <= Math.floor((cx + half) / T); x++) {
                    if (!map.isPassable(x, y, movementClass)) {
                        throw new Error(`${width}-tile vehicle at ${cx},${cy} covers blocked tile ${x},${y}`);
                    }
                }
            }
        }
        at = point;
    }
}

describe("RoutePlanner", () => {
    test("open ground is one straight leg to the exact spot", () => {
        const map = mapFrom(Array.from({ length: 40 }, () => ".".repeat(40)));
        const { routes, ticks } = plan(map, { from: [[2, 3]], to: [35, 20] });
        expect(routes[0]).toEqual([{ x: px(35), y: px(20) }]);
        expect(ticks).toBe(1);
    });

    test("a 3-tile vehicle takes the 3-tile gap and never the nearer 2-tile gap", () => {
        const rows = Array.from({ length: 40 }, (_, y) => {
            const open = (y >= 10 && y <= 11) || (y >= 30 && y <= 32);
            return ".".repeat(20) + (open ? "." : "#") + ".".repeat(19);
        });
        const map = mapFrom(rows);
        const start = [5, 9];
        const crossing = (width) => {
            const { routes } = plan(map, { from: [start], to: [32, 9], width });
            const from = { x: px(start[0], width), y: px(start[1], width) };
            expectDrivable(map, from, routes[0], width);
            return Math.max(...routes[0].map(({ y }) => y / T));
        };
        expect(crossing(1)).toBeLessThan(13);
        expect(crossing(2)).toBeLessThan(13);
        expect(crossing(3)).toBeGreaterThan(30);
    });

    test("with only a 2-tile gap a 3-tile vehicle stops on its own side", () => {
        const rows = Array.from({ length: 30 }, (_, y) => `${".".repeat(14)}${y === 10 || y === 11 ? "." : "#"}${".".repeat(15)}`);
        const map = mapFrom(rows);
        const { routes } = plan(map, { from: [[3, 9]], to: [24, 9], width: 3 });
        const end = routes[0][routes[0].length - 1];
        expect(end.x / T + 1.5).toBeLessThanOrEqual(14);
        expectDrivable(map, { x: px(3, 3), y: px(9, 3) }, routes[0], 3);
    });

    test("each movement class goes its own way", () => {
        const map = mapFrom([
            "..........",
            "..........",
            ".....~....",
            ".....~....",
            ".....~...."
        ]);
        map.setTerrain(5, 0, 6); // trees: infantry only
        map.setTerrain(5, 1, 6);
        expect(plan(map, { from: [[1, 3]], to: [8, 3], movementClass: "infantry" }).routes[0].length).toBeGreaterThan(1);
        const { routes } = plan(map, { from: [[1, 3]], to: [8, 3], movementClass: "tracked" });
        expect(routes[0][routes[0].length - 1].x / T).toBeLessThan(5);
    });

    test("prefers a road when it is quicker", () => {
        const map = mapFrom([".".repeat(60), ".".repeat(60), "=".repeat(60), ".".repeat(60)]);
        const { routes } = plan(map, { from: [[1, 0]], to: [58, 0], movementClass: "wheeled" });
        expect(Math.max(...routes[0].map(({ y }) => y))).toBe(px(2));
    });

    test("1024x1024: work per tick is capped and routes are close to the shortest", () => {
        const map = battlefield(1024);
        const nav = new NavMap(map);
        for (const width of [1, 3]) {
            const { routes, ticks, most } = plan(map, { nav, from: [[2, 2]], to: [1012, 1012], width });
            const start = { x: px(2, width), y: px(2, width) };
            expectDrivable(map, start, routes[0], width);
            expect(lengthOf(start, routes[0])).toBeLessThan(1010 * Math.SQRT2 * 1.1);
            // One route or portal may finish after the budget runs out
            expect(most).toBeLessThan(STEPS_PER_TICK + 2500);
            expect(ticks).toBeLessThan(12); // under a second at 15 ticks
        }
    }, 30000);

    test("sector planning loses little against a search of the whole map", () => {
        const map = battlefield(192, 3);
        const nav = new NavMap(map);
        const planner = new RoutePlanner(nav);
        const cost = (whole) => {
            planner.request({
                movementClass: "tracked", goalX: px(180), goalY: px(180), units: [{ x: px(4), y: px(4), onRoute() {} }]
            });
            planner.startNext();
            if (whole) planner.active.corridor.fill(1);
            const { goal, units: [{ start }] } = planner.active;
            expect(goal).toBeGreaterThan(0);
            while (planner.busy) planner.update();
            return planner.field.dist[start];
        };
        expect(cost(false)).toBeLessThanOrEqual(cost(true) * 1.05);
    });

    test("a building put on the route during the search is respected", () => {
        const map = mapFrom(Array.from({ length: 80 }, () => ".".repeat(80)));
        const nav = new NavMap(map);
        const planner = new RoutePlanner(nav);
        let route;
        planner.request({
            movementClass: "tracked", goalX: px(70), goalY: px(40), units: [{ x: px(5), y: px(40), onRoute: (r) => { route = r; } }]
        });
        planner.update(50);
        expect(route).toBeUndefined();
        map.setBuildingOccupancy(1, 38, 30, 5, 20);
        nav.refresh(38, 30, 42, 49);
        while (planner.busy) planner.update();
        expectDrivable(map, { x: px(5), y: px(40) }, route, 1);
        expect(route.length).toBeGreaterThan(1);
    });

    test("units on different islands each go as near as they can", () => {
        const rows = Array.from({ length: 20 }, () => `${".".repeat(9)}~~${".".repeat(9)}`);
        const map = mapFrom(rows);
        const { routes } = plan(map, { from: [[2, 5], [16, 5]], to: [18, 15] });
        expect(routes[0][routes[0].length - 1].x).toBe(px(8));
        expect(routes[1][routes[1].length - 1]).toEqual({ x: px(18), y: px(15) });
    });

    test("goes a long way round a place to avoid, and through it when there is no other way", () => {
        // Two gaps in a wall, the near one at row 5 and the far one at row 70
        const rows = Array.from({ length: 80 }, (_, y) => `${".".repeat(30)}${y === 5 || y === 70 ? "..." : "~~~"}${".".repeat(30)}`);
        const order = { from: [[10, 5]], to: [50, 5] };
        const avoid = [{ x: px(31), y: px(5), r: 2 * T }];
        const crossing = (route) => route.some((point) => point.y > 60 * T);
        const start = { x: px(10), y: px(5) };

        const map = mapFrom(rows);
        expect(crossing(plan(map, order).routes[0])).toBe(false);
        const [round] = plan(map, { ...order, avoid }).routes;
        expect(crossing(round)).toBe(true);
        expectDrivable(map, start, round, 1);
        expect(round[round.length - 1]).toEqual({ x: px(50), y: px(5) });

        const oneGap = mapFrom(rows.map((row, y) => (y === 70 ? rows[0] : row)));
        const [through] = plan(oneGap, { ...order, avoid }).routes;
        expect(through[through.length - 1]).toEqual({ x: px(50), y: px(5) });
    });

    test("goes round a place with a longest detour only as far as that", () => {
        // The far gap makes the way about 92 tiles longer
        const rows = Array.from({ length: 80 }, (_, y) => `${".".repeat(30)}${y === 5 || y === 60 ? "..." : "~~~"}${".".repeat(30)}`);
        const way = (tiles) => plan(mapFrom(rows), { from: [[10, 5]], to: [50, 5], avoid: [{ x: px(31), y: px(5), r: 2 * T, detour: tiles * T }] }).routes[0];
        expect(way(20).some((point) => point.y > 50 * T)).toBe(false);
        expect(way(200).some((point) => point.y > 50 * T)).toBe(true);
    });
});

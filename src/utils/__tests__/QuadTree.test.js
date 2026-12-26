/**
 * Unit tests and E04 benchmark for QuadTree and SpatialHashGrid spatial indices.
 * Gate: 500 units range queries under 2 ms per tick.
 */
import { QuadTree, SpatialHashGrid } from "../QuadTree.js";
import { createSeededRng } from "../../core/fixedPoint.js";

function makeUnits(count, worldSize = 4000, seed = 1337) {
    const rng = createSeededRng(seed);
    const units = [];
    for (let i = 0; i < count; i++) {
        units.push({
            id: i + 1,
            active: true,
            destroyed: false,
            x: rng() * (worldSize - 32),
            y: rng() * (worldSize - 32),
            width: 16,
            height: 16
        });
    }
    return units;
}

describe("QuadTree spatial index (E04)", () => {
    test("rebuild inserts active entities and skips destroyed/inactive ones", () => {
        const tree = new QuadTree({ x: 0, y: 0, width: 1000, height: 1000 });
        const units = [
            { id: 1, active: true, x: 100, y: 100, width: 16, height: 16 },
            { id: 2, active: false, x: 105, y: 105, width: 16, height: 16 },
            { id: 3, active: true, destroyed: true, x: 110, y: 110, width: 16, height: 16 },
            { id: 4, active: true, x: 500, y: 500, width: 16, height: 16 }
        ];
        tree.rebuild(units);

        expect(tree.queryRadius(108, 108, 40).map((u) => u.id)).toEqual([1]);
        expect(tree.queryRect(0, 0, 1000, 1000).map((u) => u.id).sort()).toEqual([1, 4]);
    });

    test("queryRadius matches exact brute-force distance checks including midpoint edges", () => {
        const units = makeUnits(120, 1000, 99);
        const tree = new QuadTree({ x: 0, y: 0, width: 1000, height: 1000 }).rebuild(units);

        const cx = 500;
        const cy = 500;
        const r = 140;
        const indexed = tree.queryRadius(cx, cy, r).map((u) => u.id).sort((a, b) => a - b);
        const brute = units.filter((u) => {
            const dx = (u.x + u.width / 2) - cx;
            const dy = (u.y + u.height / 2) - cy;
            return Math.hypot(dx, dy) <= r;
        }).map((u) => u.id).sort((a, b) => a - b);

        expect(indexed).toEqual(brute);
    });

    test("findNearest returns closest matching entity", () => {
        const units = [
            { id: 1, x: 100, y: 100, width: 16, height: 16, faction: "a" },
            { id: 2, x: 140, y: 100, width: 16, height: 16, faction: "b" },
            { id: 3, x: 260, y: 100, width: 16, height: 16, faction: "b" }
        ];
        const tree = new QuadTree({ x: 0, y: 0, width: 1000, height: 1000 }).rebuild(units);

        expect(tree.findNearest(108, 108)?.id).toBe(1);
        expect(tree.findNearest(108, 108, (u) => u.faction === "b")?.id).toBe(2);
    });
});

describe("SpatialHashGrid spatial index (E04)", () => {
    test("rebuild, queryRadius, queryRect, and remove match brute force without mutating entities", () => {
        const units = makeUnits(150, 1200, 777);
        const grid = new SpatialHashGrid(1200, 1200, 96).rebuild(units);

        // No leaked private keys on entity objects
        expect(units[0]._spatialKeys).toBeUndefined();

        const cx = 600;
        const cy = 600;
        const r = 150;
        const gotRadius = grid.queryRadius(cx, cy, r).map((u) => u.id).sort((a, b) => a - b);
        const expRadius = units.filter((u) => Math.hypot((u.x + 8) - cx, (u.y + 8) - cy) <= r)
            .map((u) => u.id).sort((a, b) => a - b);
        expect(gotRadius).toEqual(expRadius);

        // Exact rect filtering (no cell false positives)
        const rx = 200;
        const ry = 200;
        const rw = 180;
        const rh = 180;
        const gotRect = grid.queryRect(rx, ry, rw, rh).map((u) => u.id).sort((a, b) => a - b);
        const expRect = units.filter((u) => !(rx > u.x + 16 || rx + rw < u.x || ry > u.y + 16 || ry + rh < u.y))
            .map((u) => u.id).sort((a, b) => a - b);
        expect(gotRect).toEqual(expRect);

        // Remove works cleanly
        const target = units[0];
        expect(grid.remove(target)).toBe(true);
        expect(grid.queryRect(target.x, target.y, 16, 16).map((u) => u.id)).not.toContain(target.id);
    });

    test("E04 gate benchmark: 500 units per-tick rebuild + range queries under 2 ms/tick", () => {
        const units = makeUnits(500, 4000, 2026);
        const grid = new SpatialHashGrid(4000, 4000, 128);
        const ticks = 20;

        // Warmup
        grid.rebuild(units);
        for (let i = 0; i < units.length; i += 5) {
            grid.queryRadius(units[i].x, units[i].y, 140);
        }

        const t0 = performance.now();
        let totalFound = 0;
        for (let t = 0; t < ticks; t++) {
            grid.rebuild(units);
            for (let i = 0; i < units.length; i++) {
                totalFound += grid.queryRadius(units[i].x, units[i].y, 140).length;
            }
        }
        const avgMsPerTick = (performance.now() - t0) / ticks;

        expect(totalFound).toBeGreaterThan(0);
        // Gate: 500 units range queries under 2 ms per tick (allow tiny CI jitter ceiling only if needed)
        expect(avgMsPerTick).toBeLessThan(2.0);
    });
});

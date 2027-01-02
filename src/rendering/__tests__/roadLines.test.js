/** @jest-environment node */
import { TERRAIN } from "../../map/TileMap.js";
import { roadLinesOf, roadPlanOf, traceRoadLines } from "../roadLines.js";

const W = 64;
const H = 64;
function roads(...rects) {
    const tiles = new Uint8Array(W * H).fill(TERRAIN.GROUND);
    for (const [x0, y0, x1, y1] of rects) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles[y * W + x] = TERRAIN.ROAD;
    return tiles;
}
/** The sharpest turn from one piece of a line to the next, in degrees. */
function sharpest({ x, y }) {
    let most = 0;
    for (let i = 2; i < x.length; i++) {
        const a = Math.atan2(y[i - 1] - y[i - 2], x[i - 1] - x[i - 2]);
        const b = Math.atan2(y[i] - y[i - 1], x[i] - x[i - 1]);
        most = Math.max(most, Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * 180 / Math.PI);
    }
    return most;
}

describe("roads as lines (M104)", () => {
    test("a straight road is one line in its middle, from end to end, with half its width", () => {
        const [line, ...more] = traceRoadLines(roads([10, 20, 40, 22]), W, H);
        expect(more).toEqual([]);
        expect(line.openStart && line.openEnd).toBe(true);
        const ends = [line.x[0], line.x.at(-1)].sort((a, b) => a - b);
        expect(ends[0]).toBeLessThan(11);
        expect(ends[1]).toBeGreaterThan(40);
        for (const y of line.y) expect(Math.abs(y - 21.5)).toBeLessThan(0.3);
        expect(line.half[line.half.length >> 1]).toBeCloseTo(1.5, 0);
    });

    test("a road that climbs the map in steps is a straight slope", () => {
        const steps = [];
        for (let i = 0; i < 20; i++) steps.push([10 + i * 2, 10 + i, 12 + i * 2, 12 + i]);
        const lines = traceRoadLines(roads(...steps), W, H);
        expect(lines).toHaveLength(1);
        const { x, y } = lines[0];
        const mid = x.length >> 1;
        const slope = (y[mid + 12] - y[mid - 12]) / (x[mid + 12] - x[mid - 12]);
        expect(slope).toBeCloseTo(0.5, 1);
        expect(sharpest(lines[0])).toBeLessThan(15);
    });

    test("a bend is a curve", () => {
        const lines = traceRoadLines(roads([10, 10, 30, 12], [28, 10, 30, 40]), W, H);
        expect(lines).toHaveLength(1);
        expect(sharpest(lines[0])).toBeLessThan(30);
    });

    test("at a crossing both roads go through, at a T the branch ends at the road it meets", () => {
        const cross = traceRoadLines(roads([5, 30, 58, 32], [30, 5, 32, 58]), W, H);
        expect(cross).toHaveLength(2);
        for (const line of cross) expect(line.openStart && line.openEnd).toBe(true);
        const tee = traceRoadLines(roads([5, 30, 58, 32], [30, 32, 32, 58]), W, H);
        expect(tee).toHaveLength(2);
        const branch = tee.find((line) => Math.abs(line.y[0] - line.y.at(-1)) > 15);
        expect(branch.openStart !== branch.openEnd).toBe(true);
    });

    test("a ring road is closed, and single tiles and an empty map do no harm", () => {
        const ring = traceRoadLines(roads([10, 10, 40, 11], [10, 39, 40, 40], [10, 10, 11, 40], [39, 10, 40, 40]), W, H);
        expect(ring).toHaveLength(1);
        expect(ring[0].closed).toBe(true);
        expect(traceRoadLines(roads(), W, H)).toEqual([]);
        expect(() => traceRoadLines(roads([0, 0, 0, 0], [63, 63, 63, 63], [20, 20, 29, 29]), W, H)).not.toThrow();
    });

    test("lines are kept until a road tile changes", () => {
        const grid = { tiles: roads([10, 20, 40, 22]), width: W, height: H };
        const first = roadLinesOf(grid);
        grid.tiles[5] = TERRAIN.WATER;
        expect(roadLinesOf(grid)).toBe(first);
        grid.tiles[21 * W + 41] = TERRAIN.ROAD;
        expect(roadLinesOf(grid)).not.toBe(first);
    });
});

describe("roads and starts (M106)", () => {
    const passes = (lines, x, y) => lines.some((line) => line.x.some((lx, i) => Math.hypot(lx - x, line.y[i] - y) < 0.6));

    test("a road that was cut at a start runs on into it from both sides", () => {
        const tiles = roads([5, 20, 26, 22], [35, 20, 55, 22]);
        const { lines, yards } = roadPlanOf({ tiles, width: W, height: H, startingPositions: [{ x: 30, y: 21 }] });
        expect(yards).toEqual([{ x: 30.5, y: 21.5 }]);
        expect(lines.filter((line) => passes([line], 30.5, 21.5))).toHaveLength(2);
    });

    test("a road that passes close by gets one way in, one far off none", () => {
        const tiles = roads([5, 20, 55, 22]);
        const near = roadPlanOf({ tiles, width: W, height: H, startingPositions: [{ x: 30, y: 26 }] });
        expect(near.lines).toHaveLength(2);
        expect(passes(near.lines, 30.5, 26.5)).toBe(true);
        const far = roadPlanOf({ tiles, width: W, height: H, startingPositions: [{ x: 30, y: 40 }] });
        expect(far.lines).toHaveLength(1);
        expect(far.yards).toEqual([]);
    });
});

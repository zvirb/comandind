/** Laying a line with the mouse: suggested path, dragging it, and post by post. */

import { LineTool } from "../lineTool.js";

/** Stands in for BaseBuildingSystem.planLine: buildings 1 and 2 at x 2 and 30, posts only where the player pinned them. */
const ends = { 1: { x: 2, y: 5 }, 2: { x: 30, y: 5 } };
const plan = ({ fromId, toId, via }) => {
    const points = [ends[fromId], ...via.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 })), ends[toId]];
    return { ok: true, points: fromId < toId ? points : points.reverse() };
};

test.each([[1, 2], [2, 1]])("dragging the path pins tiles in the order they lie, from building %i to %i", (from, to) => {
    const tool = new LineTool("power-line", plan);
    tool.press(from, ends[from]);
    tool.press(to, ends[to]);
    expect(tool.plan.ok).toBe(true);
    const [first, second] = from === 1 ? [10, 20] : [20, 10];
    tool.press(null, { x: second, y: 5 });
    tool.drag({ x: second, y: 9 });
    tool.release();
    const middle = tool.plan.points.length === 3 && { x: (ends[from].x + second) / 2, y: 7 };
    tool.press(null, middle);
    tool.drag({ x: first, y: 2 });
    tool.release();
    expect(tool.via).toEqual([[first, 2], [second, 9]]);
    expect(tool.drag({ x: 1, y: 1 })).toBe(false);
    // Taking hold of a pinned tile moves it instead of adding one
    tool.press(null, { x: second + 0.5, y: 9.5 });
    tool.drag({ x: second, y: 8 });
    expect(tool.via).toEqual([[first, 2], [second, 8]]);
});

test("by hand every click sets a post, and undo takes one step back at a time", () => {
    const tool = new LineTool("power-line", plan);
    tool.setManual(true);
    expect(tool.press(null, { x: 9, y: 9 })).toBe(false); // starts at a building
    tool.press(1, ends[1]);
    tool.press(null, { x: 12.4, y: 6.1 });
    tool.press(null, { x: 21, y: 5 });
    tool.press(2, ends[2]);
    expect(tool.order).toEqual({ kind: "power-line", fromId: 1, toId: 2, via: [[12, 6], [21, 5]], manual: true });
    expect([1, 2, 3, 4, 5].map(() => tool.undo())).toEqual([true, true, true, true, false]);
});

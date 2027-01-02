/** What the overlay of convoys and scouts shows (U50). */
import { MovementComponent, TransformComponent } from "../../ecs/Component.js";
import { areaOutline, convoyLines, dashed } from "../GroupOrderOverlay.js";

const length = (lines) => lines.reduce((sum, [x1, y1, x2, y2]) => sum + Math.hypot(x2 - x1, y2 - y1), 0);
const leaderAt = (x, y, path = []) => {
    const movement = new MovementComponent();
    if (path.length > 0) {
        movement.setTarget(path.at(-1).x, path.at(-1).y);
        movement.path = path;
    }
    const transform = new TransformComponent(x, y);
    return { getComponent: (type) => (type === MovementComponent ? movement : transform) };
};
const places = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];

test("a convoy shows the way that it drives now, then its next places in order", () => {
    const leader = leaderAt(50, 0, [{ x: 75, y: 20 }, { x: 100, y: 0 }]);
    const { now, later, marks } = convoyLines({ places, index: 1, isLoop: false }, leader);
    expect(now[0]).toEqual([50, 0, 75, 20]);
    expect(now.at(-1).slice(2)).toEqual([100, 0]);
    expect(later).toEqual([[100, 0, 100, 100]]);
    expect(marks.map(({ label }) => label)).toEqual(["1", "2"]);
    expect(convoyLines({ places, index: 2, isLoop: false }, leader).marks.map(({ label }) => label)).toEqual(["2"]);
});

test("a loop shows all its places and closes", () => {
    const { later, marks } = convoyLines({ places, index: 1, isLoop: true }, leaderAt(50, 0));
    expect(marks.map(({ label }) => label)).toEqual(["1", "2", "3"]);
    expect(later).toEqual([[100, 0, 100, 100], [100, 100, 0, 0], [0, 0, 100, 0]]);
});

test("dashes stay on their line, and areas are round or square", () => {
    const pieces = dashed([[0, 0, 100, 0]], 10, 10);
    expect(pieces).toHaveLength(5);
    expect(length(pieces)).toBeCloseTo(50);
    expect(Math.max(...pieces.map(([, , x]) => x))).toBeLessThanOrEqual(100);
    expect(areaOutline({ box: { x0: 1, y0: 2, x1: 3, y1: 4 } }, 48)).toEqual([[48, 96], [192, 96], [192, 240], [48, 240]]);
    for (const [x, y] of areaOutline({ round: { x: 5, y: 5, r: 2 } }, 48)) expect(Math.hypot(x - 240, y - 240)).toBeCloseTo(96);
});

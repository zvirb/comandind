/** @jest-environment node */
import { paintWornPatch, planTracks, wearOf } from "../wornTracks.js";

/** `count` trucks that drive the same way one after the other. */
function drive(count, { surface = "mud", from = 0, to = 960 } = {}) {
    const pieces = [];
    for (let i = 0; i < count; i++) {
        for (let x = from; x < to; x += 24) pieces.push({ x: x + (i * 7) % 24, y: 200 + (i * 11) % 20, kind: "truck", surface, alphaFactor: 1, timeMs: i * 20000 + x * 5 });
    }
    return pieces;
}
const at = (marks, x) => marks.filter(({ piece }) => Math.abs(piece.x - x) < 24).reduce((sum, { strength }) => sum + strength, 0);

describe("wheel tracks that don't pile up (M105)", () => {
    test.each(["mud", "sand", "snow", "grass"])("one truck on %s leaves its marks in full and wears nothing", (surface) => {
        const { marks, patches } = planTracks(drive(1, { surface }));
        expect(marks).toHaveLength(40);
        expect(marks.every(({ strength }) => strength === 1)).toBe(true);
        expect(patches).toEqual([]);
    });

    test("after many trucks the marks are faint, and the ground below is worn", () => {
        const one = at(planTracks(drive(1)).marks, 480);
        const five = planTracks(drive(5));
        const hundred = planTracks(drive(100));
        expect(at(five.marks, 480)).toBeLessThan(one * 1.1);
        expect(at(hundred.marks, 480)).toBeLessThan(one * 0.7);
        expect(hundred.patches.some(({ x, wear }) => Math.abs(x - 480) < 24 && wear > 0.95)).toBe(true);
        expect(wearOf(1)).toBe(0);
    });

    test("a worn track fades when nobody uses it", () => {
        const old = drive(8).map((piece) => ({ ...piece, alphaFactor: 0.15 }));
        expect(planTracks(old).patches).toEqual([]);
    });

    test("two chunks that know the land around them draw the same there", () => {
        const all = drive(12);
        const seen = planTracks(all.filter(({ x }) => x > 300 && x < 700));
        const whole = planTracks(all);
        const middle = ({ marks }) => marks.filter(({ piece }) => piece.x > 410 && piece.x < 590).map(({ piece, strength }) => [piece.x, piece.y, strength]);
        expect(middle(seen)).toEqual(middle(whole));
    });

    test("a patch of worn ground has no edge", () => {
        const size = 48;
        const pixels = paintWornPatch([120, 100, 80], size);
        for (let i = 0; i < size; i++) expect(pixels[i * 4 + 3] + pixels[i * size * 4 + 3]).toBeLessThan(6);
        expect(pixels[(size * size / 2 + size / 2) * 4 + 3]).toBe(255);
    });
});

import { clampZoom, zoomAboutPoint, DEFAULT_MIN_ZOOM, DEFAULT_MAX_ZOOM } from "../../src/core/cameraMath.js";

describe("clampZoom", () => {
    test("keeps values inside the range", () => {
        expect(clampZoom(1.25, 0.5, 2)).toBe(1.25);
    });

    test("clamps below min and above max", () => {
        expect(clampZoom(0.01, 0.5, 2)).toBe(0.5);
        expect(clampZoom(50, 0.5, 2)).toBe(2);
    });

    test("uses defaults when no range is given", () => {
        expect(clampZoom(-3)).toBe(DEFAULT_MIN_ZOOM);
        expect(clampZoom(99)).toBe(DEFAULT_MAX_ZOOM);
    });

    test("non-finite input falls back to the current scale", () => {
        expect(clampZoom(NaN, 0.5, 2, 1.5)).toBe(1.5);
        expect(clampZoom(Infinity, 0.5, 2, 0.75)).toBe(0.75);
        expect(clampZoom(undefined, 0.5, 2, 9)).toBe(2);
    });
});

describe("zoomAboutPoint", () => {
    const worldUnder = (cam, sx, sy) => ({ x: cam.x + sx / cam.scale, y: cam.y + sy / cam.scale });

    test("world point under the cursor stays fixed", () => {
        const cam = { x: 100, y: 50, scale: 1 };
        const before = worldUnder(cam, 300, 200);
        const pos = zoomAboutPoint(cam, 2, 300, 200);
        const after = worldUnder({ ...pos, scale: 2 }, 300, 200);
        expect(after.x).toBeCloseTo(before.x);
        expect(after.y).toBeCloseTo(before.y);
    });

    test("zooming about the origin leaves position unchanged", () => {
        expect(zoomAboutPoint({ x: 10, y: 20, scale: 1 }, 0.5, 0, 0)).toEqual({ x: 10, y: 20 });
    });
});

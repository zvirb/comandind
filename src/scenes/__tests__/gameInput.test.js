import { keyScroll, edgeScrollVelocity, KEY_SCROLL_SPEED, EDGE_SCROLL_SPEED } from "../gameInput.js";

describe("keyScroll", () => {
    test.each([
        ["ArrowLeft", "x", -1], ["a", "x", -1], ["A", "x", -1],
        ["ArrowRight", "x", 1], ["d", "x", 1],
        ["ArrowUp", "y", -1], ["w", "y", -1],
        ["ArrowDown", "y", 1], ["S", "y", 1]
    ])("%s scrolls %s by %i", (key, axis, sign) => {
        expect(keyScroll(key)).toEqual({ axis, value: sign * KEY_SCROLL_SPEED });
    });

    test("other keys do not scroll", () => {
        expect(keyScroll("p")).toBeNull();
        expect(keyScroll("End")).toBeNull();
    });
});

describe("edgeScrollVelocity", () => {
    const W = 800;
    const H = 600;

    test("centre does not scroll", () => {
        expect(edgeScrollVelocity(400, 300, W, H)).toEqual({ x: 0, y: 0 });
    });

    test("corners scroll on both axes", () => {
        expect(edgeScrollVelocity(10, 10, W, H)).toEqual({ x: -EDGE_SCROLL_SPEED, y: -EDGE_SCROLL_SPEED });
        expect(edgeScrollVelocity(790, 590, W, H)).toEqual({ x: EDGE_SCROLL_SPEED, y: EDGE_SCROLL_SPEED });
    });

    test("threshold edge is exclusive", () => {
        expect(edgeScrollVelocity(50, 300, W, H).x).toBe(0);
        expect(edgeScrollVelocity(49, 300, W, H).x).toBe(-EDGE_SCROLL_SPEED);
    });
});

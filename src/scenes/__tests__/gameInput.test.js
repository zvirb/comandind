import * as gameInput from "../gameInput.js";
import { keyScroll, edgeScrollVelocity, resolveEscapeAction, KEY_SCROLL_SPEED, EDGE_SCROLL_SPEED } from "../gameInput.js";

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

    test("END_MATCH_KEY is removed (UI10)", () => {
        expect(gameInput.END_MATCH_KEY).toBeUndefined();
    });
});

describe("resolveEscapeAction (UI10)", () => {
    test("cancels modes in strict priority order before opening the menu", () => {
        expect(resolveEscapeAction({ settingsOpen: true, confirmOpen: true, menuOpen: true, placing: true, hasSelection: true })).toBe("close-settings");
        expect(resolveEscapeAction({ confirmOpen: true, menuOpen: true, placing: true, hasSelection: true })).toBe("close-confirm");
        expect(resolveEscapeAction({ menuOpen: true, placing: true, hasSelection: true })).toBe("close-menu");
        expect(resolveEscapeAction({ placing: true, activeTool: true, bigMapOpen: true, hasSelection: true })).toBe("cancel-placing");
        expect(resolveEscapeAction({ activeTool: true, bigMapOpen: true, hasSelection: true })).toBe("cancel-tool");
        expect(resolveEscapeAction({ bigMapOpen: true, hasSelection: true })).toBe("close-big-map");
        expect(resolveEscapeAction({ hasSelection: true })).toBe("clear-selection");
        expect(resolveEscapeAction({})).toBe("open-menu");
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
        expect(edgeScrollVelocity(16, 300, W, H).x).toBe(0);
        expect(edgeScrollVelocity(15, 300, W, H).x).toBe(-EDGE_SCROLL_SPEED);
    });
});

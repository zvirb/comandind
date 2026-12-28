import * as gameInput from "../gameInput.js";
import { edgeScrollVelocity, resolveEscapeAction, EDGE_SCROLL_SPEED } from "../gameInput.js";

test("END_MATCH_KEY is removed (UI10)", () => {
    expect(gameInput.END_MATCH_KEY).toBeUndefined();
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

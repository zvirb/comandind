/**
 * @jest-environment jsdom
 */
import { CursorController, edgeScrollCursor, resolveMatchCursor } from "../cursorResolver.js";
import { CURSORS, cursorCss } from "../../theme/cursors.js";

describe("DS07 match cursor system (UI13)", () => {
    test("edgeScrollCursor maps all 8 directions and returns null inside the screen", () => {
        expect(edgeScrollCursor(0, 0)).toBeNull();
        expect(edgeScrollCursor(0, -1)).toBe("scroll-n");
        expect(edgeScrollCursor(1, -1)).toBe("scroll-ne");
        expect(edgeScrollCursor(1, 0)).toBe("scroll-e");
        expect(edgeScrollCursor(1, 1)).toBe("scroll-se");
        expect(edgeScrollCursor(0, 1)).toBe("scroll-s");
        expect(edgeScrollCursor(-1, 1)).toBe("scroll-sw");
        expect(edgeScrollCursor(-1, 0)).toBe("scroll-w");
        expect(edgeScrollCursor(-1, -1)).toBe("scroll-nw");
    });

    test("resolveMatchCursor obeys every tier of DS07 section 3 priority order", () => {
        // 1. Over UI wins over everything
        expect(resolveMatchCursor({
            overUi: true,
            isPanning: true,
            edgeScroll: "scroll-n",
            mode: "attack-move",
            hasSelectedUnits: true,
            rightClickOrder: "attack",
            hoveredSelectable: true
        })).toBe("default");

        // 2. Pan wins over edge scroll, modes, and orders
        expect(resolveMatchCursor({
            isPanning: true,
            edgeScroll: "scroll-e",
            mode: "sell",
            hasSelectedUnits: true,
            rightClickOrder: "attack"
        })).toBe("pan");

        // 2b. Edge scroll wins over active mode and unit orders
        expect(resolveMatchCursor({
            edgeScroll: "scroll-nw",
            mode: "repair",
            hasSelectedUnits: true,
            rightClickOrder: "attack"
        })).toBe("scroll-nw");

        // 3. Active mode wins over right-click orders
        for (const mode of ["sell", "repair", "rally", "target", "attack-move", "guard"]) {
            expect(resolveMatchCursor({
                mode,
                hasSelectedUnits: true,
                rightClickOrder: "attack"
            })).toBe(mode);
        }
        expect(resolveMatchCursor({ mode: "sell", modeBlocked: true })).toBe("blocked");
        expect(resolveMatchCursor({ mode: "repair", modeBlocked: true })).toBe("blocked");
        expect(resolveMatchCursor({ mode: "attack-move", modeBlocked: true, explored: true })).toBe("blocked");

        // 4. Units selected: right-click order cursors
        for (const order of ["capture", "attack", "harvest", "enter", "deploy", "waypoint", "blocked", "move", "rally"]) {
            expect(resolveMatchCursor({ hasSelectedUnits: true, rightClickOrder: order })).toBe(order);
        }
        expect(resolveMatchCursor({ hasSelectedUnits: true, rightClickOrder: "burn" })).toBe("attack");
        expect(resolveMatchCursor({ hasSelectedUnits: true, shiftKey: true })).toBe("waypoint");
        expect(resolveMatchCursor({ hasSelectedUnits: true })).toBe("move");

        // 5. Nothing selected: select over selectable, default otherwise
        expect(resolveMatchCursor({ hoveredSelectable: true })).toBe("select");
        expect(resolveMatchCursor({ hoveredSelectable: false })).toBe("default");
    });

    test("unexplored ground never leaks enemies, selectables, or impassable terrain", () => {
        expect(resolveMatchCursor({
            hasSelectedUnits: true,
            rightClickOrder: "attack",
            explored: false
        })).toBe("move");
        expect(resolveMatchCursor({
            hasSelectedUnits: true,
            rightClickOrder: "blocked",
            explored: false,
            shiftKey: true
        })).toBe("waypoint");
        expect(resolveMatchCursor({
            mode: "attack-move",
            modeBlocked: true,
            explored: false
        })).toBe("attack-move");
        expect(resolveMatchCursor({
            mode: "target",
            modeBlocked: true,
            explored: false
        })).toBe("target");
        expect(resolveMatchCursor({
            hasSelectedUnits: true,
            rightClickOrder: "rally",
            explored: false
        })).toBe("rally");
        expect(resolveMatchCursor({
            hoveredSelectable: true,
            explored: false
        })).toBe("default");
    });

    test("cursorCss caches output per cursor id and CursorController only writes style when changed", () => {
        for (const id of Object.keys(CURSORS)) {
            const first = cursorCss(id);
            const second = cursorCss(id);
            expect(second).toBe(first);
        }

        let styleWrites = 0;
        let currentStyle = "";
        const canvas = { style: {} };
        Object.defineProperty(canvas.style, "cursor", {
            get: () => currentStyle,
            set: (val) => {
                styleWrites += 1;
                currentStyle = val;
            }
        });

        let targetUnderPointer = "attack";
        const controller = new CursorController({
            canvas,
            resolve: () => targetUnderPointer
        });

        expect(controller.update()).toBe("attack");
        expect(styleWrites).toBe(1);
        expect(currentStyle).toBe(cursorCss("attack"));

        // Repeated frame with same target does not touch style.cursor
        expect(controller.update()).toBe("attack");
        expect(styleWrites).toBe(1);

        // Still pointer: target moves away on the next frame
        targetUnderPointer = "move";
        expect(controller.update()).toBe("move");
        expect(styleWrites).toBe(2);
        expect(currentStyle).toBe(cursorCss("move"));

        controller.destroy();
        expect(currentStyle).toBe("");
    });
});

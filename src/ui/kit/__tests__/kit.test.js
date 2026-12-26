import { button, dropdown, slider, stepIndex, tabs, toggle } from "../controls.js";
import { cameo, cameoState } from "../cameo.js";
import { dashes, markerProgress, outlineArcs } from "../worldOverlays.js";

const press = (node, key) => node.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

// jsdom has no canvas; the tile only needs somewhere to draw.
beforeEach(() => jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null));

describe("controls", () => {
    test("an icon-only button is named for screen readers and tooltips", () => {
        const node = button({ label: "Repair mode", iconId: "repair", iconOnly: true, pressed: true });
        expect(node.getAttribute("aria-label")).toBe("Repair mode");
        expect(node.title).toBe("Repair mode");
        expect(node.getAttribute("aria-pressed")).toBe("true");
        expect(node.textContent).toBe("");
    });

    test("arrow keys wrap round, Home and End jump", () => {
        expect(stepIndex("ArrowRight", 4, 5)).toBe(0);
        expect(stepIndex("ArrowUp", 0, 5)).toBe(4);
        expect(stepIndex("Home", 3, 5)).toBe(0);
        expect(stepIndex("End", 0, 5)).toBe(4);
        expect(stepIndex("a", 0, 5)).toBeNull();
    });

    test("tabs move with the keyboard and keep one tab stop", () => {
        const onSelect = jest.fn();
        const list = tabs({ label: "Build", items: [{ id: "a", label: "A" }, { id: "b", label: "B" }], onSelect });
        document.body.replaceChildren(list);
        press(list.children[0], "ArrowRight");
        expect(onSelect).toHaveBeenCalledWith("b");
        expect(document.activeElement).toBe(list.children[1]);
        expect([...list.children].map((t) => t.tabIndex)).toEqual([-1, 0]);
        expect(list.children[1].getAttribute("aria-selected")).toBe("true");
    });

    test("a toggle flips and reports", () => {
        const onChange = jest.fn();
        const node = toggle({ label: "Superweapons", onChange });
        node.click();
        expect(node.getAttribute("aria-checked")).toBe("true");
        node.click();
        expect(onChange.mock.calls).toEqual([[true], [false]]);
    });

    test("a slider shows its number", () => {
        const onChange = jest.fn();
        const node = slider({ label: "Music", value: 70, onChange });
        const input = node.querySelector("input");
        expect(node.querySelector("output").textContent).toBe("70%");
        input.value = "35";
        input.dispatchEvent(new Event("input"));
        expect(onChange).toHaveBeenCalledWith(35);
        expect(input.getAttribute("aria-valuetext")).toBe("35%");
    });

    test("a dropdown is chosen from by keyboard, and Esc keeps the old choice", () => {
        const onSelect = jest.fn();
        const node = dropdown({ label: "Size", options: [{ id: "s", label: "Small" }, { id: "l", label: "Large" }], onSelect });
        const trigger = node.querySelector("button");
        const list = node.querySelector("ul");
        press(trigger, "ArrowDown");
        expect(list.hidden).toBe(false);
        press(trigger, "ArrowDown");
        press(trigger, "Escape");
        expect(list.hidden).toBe(true);
        expect(trigger.textContent).toBe("Small");
        expect(onSelect).not.toHaveBeenCalled();

        press(trigger, "ArrowDown");
        press(trigger, "ArrowDown");
        trigger.click(); // what Enter does on a button
        expect(onSelect).toHaveBeenCalledWith("l");
        expect(trigger.getAttribute("aria-label")).toBe("Size: Large");
    });
});

describe("build tile", () => {
    test("the most important look wins", () => {
        const all = { cost: 900, credits: 0, lowPower: true, progress: 0.5, held: true, ready: true, unlocked: false };
        expect(cameoState(all)).toBe("locked");
        expect(cameoState({ ...all, unlocked: true })).toBe("ready");
        expect(cameoState({ ...all, unlocked: true, ready: false })).toBe("held");
        expect(cameoState({ ...all, unlocked: true, ready: false, held: false })).toBe("building");
        expect(cameoState({ cost: 900, credits: 0, lowPower: true })).toBe("low-power");
        expect(cameoState({ cost: 900, credits: 899 })).toBe("poor");
        expect(cameoState({ cost: 900, credits: 900 })).toBe("available");
    });

    test("in production it shows the percentage and queue, not the cost", () => {
        const node = cameo({ name: "Main battle tank", cost: 900, hotkey: "D", progress: 0.629, queue: 3 });
        const text = (part) => node.querySelector(`.ui-cameo__${part}`).textContent;
        expect(text("band")).toBe("62%");
        expect(text("queue")).toBe("×3");
        expect(text("cost")).toBe("");
        expect(node.getAttribute("aria-label")).toBe("Main battle tank, 900 credits, in production, 3 queued");
    });

    test("a locked tile says what is missing and ignores clicks", () => {
        const onClick = jest.fn();
        const node = cameo({ name: "Artillery", cost: 800, unlocked: false, needs: "radar", onClick });
        node.click();
        expect(node.textContent).toContain("Needs radar");
        expect(node.getAttribute("aria-disabled")).toBe("true");
        expect(onClick).not.toHaveBeenCalled();
    });
});

describe("world overlays", () => {
    test("dashes stay on the line, whatever the offset", () => {
        for (const offset of [0, 5, 13, 200]) {
            const parts = dashes(0, 0, 100, 0, 8, 6, offset);
            expect(parts.length).toBeGreaterThan(5);
            for (const [x1, y1, x2, y2] of parts) {
                expect(x1).toBeGreaterThanOrEqual(0);
                expect(x2).toBeLessThanOrEqual(100);
                expect(x2 - x1).toBeGreaterThan(0);
                expect(x2 - x1).toBeLessThanOrEqual(8);
                expect([y1, y2]).toEqual([0, 0]);
            }
        }
        expect(dashes(5, 5, 5, 5)).toEqual([]);
    });

    test("markers end on time, and hold one size with reduced motion", () => {
        expect(markerProgress("move", 225)).toEqual({ t: 0.5, done: false, size: 0.5 });
        expect(markerProgress("move", 450).done).toBe(true);
        expect(markerProgress("attack", 0, true).size).toBe(markerProgress("attack", 500, true).size);
    });

    test("overlapping circles get one outline round all of them", () => {
        const big = { x: 0, y: 0, r: 10 };
        const total = (circles) => outlineArcs(circles).reduce((sum, { from, to }) => sum + to - from, 0);
        expect(total([big])).toBeCloseTo(Math.PI * 2);
        expect(total([big, big])).toBeCloseTo(Math.PI * 2);
        expect(outlineArcs([big, { x: 3, y: 0, r: 4 }])).toEqual([{ ...big, from: 0, to: Math.PI * 2 }]);
        const pair = outlineArcs([big, { x: 10, y: 0, r: 10 }]);
        expect(total([big, { x: 10, y: 0, r: 10 }])).toBeCloseTo((8 / 3) * Math.PI);
        for (const { x, r, from, to } of pair) {
            const other = x === 0 ? 10 : 0;
            const middle = (from + to) / 2;
            expect(Math.hypot(x + Math.cos(middle) * r - other, Math.sin(middle) * r)).toBeGreaterThan(10);
        }
    });
});

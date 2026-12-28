import { button, computeDropdownPlacement, dropdown, slider, stepIndex, tabs, toggle } from "../controls.js";
import { cameo, cameoState, formatCostTooltip, getMissingResources, isRecipeCost, resourceDisplayName } from "../cameo.js";
import { dashes, markerProgress, outlineArcs } from "../worldOverlays.js";
import { FACTION_SKINS, STATUS_COLORS, contrast } from "../../../theme/colors.js";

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

    test("controls with disabledReason stay focusable with aria-disabled and suppress activation", () => {
        const onClick = jest.fn();
        const btn = button({ label: "Multiplayer", disabled: true, disabledReason: "Lobby server not enabled", onClick });
        const iconBtn = button({ label: "Air drop", iconId: "deploy", iconOnly: true, disabledReason: "Needs airfield", onClick });
        const sw = toggle({ label: "Naval map", disabledReason: "Requires sea tiles", onChange: onClick });
        const dd = dropdown({ label: "Era", options: [{ id: "1950", label: "1950s" }], disabledReason: "Locked in campaign", onSelect: onClick });
        const ddTrigger = dd.querySelector("button");
        const ddList = dd.querySelector("ul");

        document.body.replaceChildren(btn, iconBtn, sw, dd);

        for (const node of [btn, iconBtn, sw, ddTrigger]) {
            expect(node.disabled).toBe(false);
            expect(node.getAttribute("aria-disabled")).toBe("true");
            node.focus();
            expect(document.activeElement).toBe(node);
            node.click();
            press(node, "Enter");
            press(node, " ");
        }

        expect(btn.title).toBe("Lobby server not enabled");
        expect(btn.getAttribute("data-disabled-reason")).toBe("Lobby server not enabled");
        expect(iconBtn.title).toBe("Air drop — Needs airfield");
        expect(sw.title).toBe("Requires sea tiles");
        expect(sw.getAttribute("aria-checked")).toBe("false");
        expect(ddTrigger.title).toBe("Locked in campaign");
        expect(dd.classList.contains("is-disabled")).toBe(true);
        expect(ddList.hidden).toBe(true);
        expect(onClick).not.toHaveBeenCalled();
    });

    test("disabled tabs remain keyboard-focusable to read reasons without switching selection", () => {
        const onSelect = jest.fn();
        const list = tabs({
            label: "Build",
            items: [
                { id: "base", label: "Base" },
                { id: "ships", label: "Ships", disabledReason: "Build a naval yard first" },
                { id: "air", label: "Air" }
            ],
            selected: "base",
            onSelect
        });
        document.body.replaceChildren(list);
        const [baseTab, shipsTab, airTab] = list.children;

        expect(shipsTab.getAttribute("aria-disabled")).toBe("true");
        expect(shipsTab.title).toBe("Build a naval yard first");
        expect(shipsTab.getAttribute("data-disabled-reason")).toBe("Build a naval yard first");

        press(baseTab, "ArrowRight");
        expect(document.activeElement).toBe(shipsTab);
        expect(baseTab.getAttribute("aria-selected")).toBe("true");
        expect(shipsTab.getAttribute("aria-selected")).toBe("false");
        expect(onSelect).not.toHaveBeenCalled();

        shipsTab.click();
        press(shipsTab, "Enter");
        press(shipsTab, " ");
        expect(baseTab.getAttribute("aria-selected")).toBe("true");
        expect(onSelect).not.toHaveBeenCalled();

        press(shipsTab, "ArrowRight");
        expect(document.activeElement).toBe(airTab);
        expect(airTab.getAttribute("aria-selected")).toBe("true");
        expect(onSelect).toHaveBeenCalledWith("air");
    });

    test("dropdown prevents scrollbar mousedown/pointerdown from blur-closing the list", () => {
        const onSelect = jest.fn();
        const node = dropdown({
            label: "Map",
            options: Array.from({ length: 12 }, (_, i) => ({ id: `m${i}`, label: `Map ${i + 1}` })),
            onSelect
        });
        document.body.replaceChildren(node);
        const trigger = node.querySelector("button");
        const list = node.querySelector("ul");

        trigger.focus();
        trigger.click();
        expect(list.hidden).toBe(false);

        const md = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
        list.dispatchEvent(md);
        expect(md.defaultPrevented).toBe(true);
        expect(list.hidden).toBe(false);

        const pd = new Event("pointerdown", { bubbles: true, cancelable: true });
        list.dispatchEvent(pd);
        expect(pd.defaultPrevented).toBe(true);
        expect(list.hidden).toBe(false);
    });

    test("dropdown flips upward and clamps height near viewport bottom (1280x720 and 125% scale)", () => {
        const nearBottom = computeDropdownPlacement({
            triggerRect: { top: 650, bottom: 682 },
            listHeight: 280,
            viewportHeight: 720
        });
        expect(nearBottom.openUp).toBe(true);
        expect(nearBottom.maxHeight).toBe(280);

        const scaledTight = computeDropdownPlacement({
            triggerRect: { top: 520, bottom: 552 },
            listHeight: 600,
            viewportHeight: 576 // 720 / 1.25 effective CSS px at 125% scale
        });
        expect(scaledTight.openUp).toBe(true);
        expect(scaledTight.maxHeight).toBe(510);

        const nearTop = computeDropdownPlacement({
            triggerRect: { top: 40, bottom: 72 },
            listHeight: 200,
            viewportHeight: 720
        });
        expect(nearTop.openUp).toBe(false);
        expect(nearTop.maxHeight).toBe(200);

        const origInnerHeight = window.innerHeight;
        Object.defineProperty(window, "innerHeight", { value: 576, configurable: true });
        try {
            const node = dropdown({
                label: "Speed",
                options: Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, label: `Speed ${i}` }))
            });
            document.body.replaceChildren(node);
            const trigger = node.querySelector("button");
            const list = node.querySelector("ul");
            jest.spyOn(trigger, "getBoundingClientRect").mockReturnValue({ top: 520, bottom: 552, left: 0, right: 160, width: 160, height: 32 });
            Object.defineProperty(list, "scrollHeight", { value: 320, configurable: true });

            trigger.click();
            expect(list.classList.contains("is-up")).toBe(true);
            expect(list.style.maxHeight).toBe("320px");

            press(trigger, "Escape");
            expect(list.classList.contains("is-up")).toBe(false);
            expect(list.style.maxHeight).toBe("");
        } finally {
            Object.defineProperty(window, "innerHeight", { value: origInnerHeight, configurable: true });
        }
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

    test("multi-resource recipe cameos check local stock and mark missing materials", () => {
        const cost = { steel: 15, concrete: 10, copper: 5 };
        expect(isRecipeCost(cost)).toBe(true);
        expect(isRecipeCost(900)).toBe(false);
        expect(getMissingResources(cost, { steel: 20, concrete: 4 })).toEqual([
            { id: "concrete", need: 10, have: 4, missing: 6 },
            { id: "copper", need: 5, have: 0, missing: 5 }
        ]);

        expect(cameoState({ cost, stock: { steel: 15, concrete: 10, copper: 5 } })).toBe("available");
        expect(cameoState({ cost, stock: { steel: 15, concrete: 9, copper: 5 } })).toBe("poor");
        expect(cameoState({ cost, stock: { steel: 0, concrete: 0, copper: 0 }, lowPower: true })).toBe("low-power");

        const node = cameo({ name: "Radar", cost, stock: { steel: 20, concrete: 4, copper: 5 }, hotkey: "R" });
        expect(node.classList.contains("is-poor")).toBe(true);
        const chips = [...node.querySelectorAll(".ui-cameo__res")];
        expect(chips).toHaveLength(3);
        expect(chips.map((c) => [c.dataset.resource, c.classList.contains("is-missing")])).toEqual([
            ["steel", false],
            ["concrete", true],
            ["copper", false]
        ]);
        expect(chips[0].querySelector("svg")).not.toBeNull();
        expect(node.getAttribute("aria-label")).toBe(
            "Radar, 15 steel, 10 concrete, 5 copper, not enough concrete (need 10, have 4)"
        );
    });

    test("cameo supports PRIMARY badge, On hold state, and B15 cancel slot", () => {
        const onClick = jest.fn();
        const onCancel = jest.fn();
        const node = cameo({
            name: "Line Tank",
            cost: { steel: 20 },
            stock: { steel: 30 },
            progress: 0.4,
            held: true,
            queue: 2,
            primary: true,
            onClick,
            onCancel
        });
        expect(node.classList.contains("is-held")).toBe(true);
        expect(node.querySelector(".ui-cameo__band").textContent).toBe("On hold");
        expect(node.querySelector(".ui-cameo__primary").textContent).toBe("PRIMARY");
        expect(node.getAttribute("aria-label")).toContain("primary");
        expect(node.getAttribute("aria-label")).toContain("2 queued");

        const cancelBtn = node.querySelector(".ui-cameo__cancel");
        expect(cancelBtn).not.toBeNull();
        expect(cancelBtn.getAttribute("aria-label")).toBe("Cancel Line Tank");
        cancelBtn.click();
        expect(onCancel).toHaveBeenCalledTimes(1);
        expect(onClick).not.toHaveBeenCalled();

        press(cancelBtn, "Enter");
        expect(onCancel).toHaveBeenCalledTimes(2);
        expect(onClick).not.toHaveBeenCalled();
    });

    test("renders name and prices below the picture frame without '!' prefixes (UI54)", () => {
        const heavyCost = {
            food: 8, concrete: 12, steel: 36, diesel: 28,
            copper: 22, crystal: 7, "dirty-energy": 2, "clean-energy": 2
        };
        const node = cameo({
            name: "Heavy tank",
            cost: heavyCost,
            stock: { food: 10, concrete: 12, steel: 0, diesel: 28, copper: 5, crystal: 7, "dirty-energy": 2, "clean-energy": 0 },
            otherStock: { steel: 238 },
            showName: true
        });
        expect(node.querySelector(".ui-cameo__frame .ui-cameo__cost")).toBeNull();
        const children = [...node.children].map((el) => el.className.split(" ")[0]);
        expect(children).toEqual(["ui-cameo__frame", "ui-cameo__name", "ui-cameo__cost"]);
        expect(node.querySelector(".ui-cameo__name").textContent).toBe("Heavy tank");
        expect(node.textContent).not.toContain("!");

        const chips = [...node.querySelectorAll(".ui-cameo__res")];
        expect(chips).toHaveLength(8);
        for (const chip of chips) {
            expect(chip.querySelector(".ui-cameo__num")).not.toBeNull();
        }
        const steelChip = node.querySelector("[data-resource=steel]");
        expect(steelChip.classList.contains("is-missing")).toBe(true);
        expect(steelChip.title).toBe("Steel 0 of 36, 238 in other bases");
        expect(node.querySelector("[data-resource=concrete]").classList.contains("is-missing")).toBe(false);
    });

    test("formatCostTooltip reports have/need and other bases when > 0 (UI54)", () => {
        expect(resourceDisplayName("crystal")).toBe("Cherenkovite");
        expect(resourceDisplayName("dirty-energy")).toBe("Dirty energy");
        expect(
            formatCostTooltip({ concrete: 12, steel: 3 }, { concrete: 12, steel: 0 }, { concrete: 50, steel: 238 })
        ).toBe("Concrete 12 of 12, 50 in other bases\nSteel 0 of 3, 238 in other bases");
        expect(
            formatCostTooltip({ steel: 3 }, { steel: 0 }, { steel: 0 })
        ).toBe("Steel 0 of 3");

        const node = cameo({
            name: "Pylon",
            cost: { steel: 3, copper: 2 },
            stock: { steel: 0, copper: 2 },
            otherStock: { steel: 238, copper: 0 }
        });
        expect(node.title).toBe("Pylon\nSteel 0 of 3, 238 in other bases\nCopper 2 of 2");
    });

    test("cameo text, missing figures and icons meet >=4.5:1 WCAG contrast on all 3 faction skins (UI54)", () => {
        for (const [faction, skin] of Object.entries(FACTION_SKINS)) {
            for (const surface of ["hud-surface-sunken", "hud-surface"]) {
                expect(contrast(skin["hud-ink-primary"], skin[surface])).toBeGreaterThanOrEqual(4.5);
                expect(contrast(STATUS_COLORS["status-power-warn"], skin[surface])).toBeGreaterThanOrEqual(4.5);
                expect(contrast(skin["hud-ink-secondary"], skin[surface])).toBeGreaterThanOrEqual(4.5);
            }
            expect(faction).toMatch(/^faction[ABC]$/);
        }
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

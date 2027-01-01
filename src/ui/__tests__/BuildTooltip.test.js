/**
 * @jest-environment jsdom
 */
import {
    BuildTooltip,
    TOOLTIP_SHOW_DELAY_MS,
    buildTooltipModel,
    computeTooltipPosition,
    describeMatchups,
    describeReach
} from "../BuildTooltip.js";

describe("BuildTooltip (UI04)", () => {
    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
        document.body.innerHTML = "";
    });

    test("buildTooltipModel lists full recipe with missing resources marked and base stock", () => {
        const model = buildTooltipModel({
            name: "Main tank",
            category: "unit",
            cost: { food: 4, concrete: 0, steel: 20, diesel: 8, copper: 5, "dirty-energy": 2 },
            stock: { food: 10, steel: 12, diesel: 8, copper: 1, "dirty-energy": 4 },
            otherStock: { steel: 6, copper: 0 },
            def: { id: "main-tank", class: "vehicle", cost: 900, weapon: "cannon" },
            gameData: {
                weapons: new Map([["cannon", { warhead: "armour-piercing", targets: ["ground"] }]]),
                warheads: new Map([["armour-piercing", { versus: { none: 0.45, heavy: 1.25, light: 1, wood: 1 } }]])
            }
        });

        expect(model.recipe.map((r) => [r.id, r.have, r.need, r.missing, r.other])).toEqual([
            ["food", 10, 4, false, 0],
            ["steel", 12, 20, true, 6],
            ["diesel", 8, 8, false, 0],
            ["copper", 1, 5, true, 0],
            ["dirty-energy", 4, 2, false, 0]
        ]);
        expect(model.buildTimeSeconds).toBeGreaterThan(0);
        expect(model.role).toBe("Vehicle · Combat");
        expect(model.strongAgainst).toEqual(["Heavy armour"]);
        expect(model.weakAgainst).toEqual(["Infantry"]);
    });

    test("describeMatchups handles anti-air weapons and buildings without weapons", () => {
        expect(describeMatchups({ weapon: "aa" }, {
            weapons: new Map([["aa", { targets: ["air"] }]])
        })).toEqual({ strongAgainst: ["Aircraft"], weakAgainst: ["Ground targets"] });

        expect(describeMatchups({ power: 100 })).toEqual({ strongAgainst: [], weakAgainst: [] });
    });

    test("describeReach says how far it sees and shoots, and what needs a scout", () => {
        const gameData = { weapons: { "main-cannon": { range: 8 }, rifle: { range: 4.8 } } };
        expect(describeReach({ sight: 7, weapon: "rifle" }, gameData)).toBe("Sees 7 tiles, shoots 4.8 tiles");
        expect(describeReach({ sight: 6, weapon: "main-cannon" }, gameData)).toBe("Sees 6 tiles, shoots 8 tiles: scouts let it use its full range");
        expect(describeReach({ sight: 5 })).toBe("Sees 5 tiles");
        expect(describeReach(null)).toBe("");
    });

    test("computeTooltipPosition places box beside panel, flips when near edge, and never overlaps panel", () => {
        const rightPanel = { left: 960, right: 1260, top: 100, bottom: 500 };
        const posLeft = computeTooltipPosition(
            { top: 180, left: 970, right: 1060 },
            rightPanel,
            { width: 248, height: 180 },
            { width: 1280, height: 720 }
        );
        expect(posLeft.left + 248).toBeLessThanOrEqual(rightPanel.left);
        expect(posLeft.top).toBe(180);

        const leftPanel = { left: 20, right: 320, top: 100, bottom: 500 };
        const posRight = computeTooltipPosition(
            { top: 640, left: 30, right: 120 },
            leftPanel,
            { width: 248, height: 180 },
            { width: 1280, height: 720 }
        );
        expect(posRight.left).toBeGreaterThanOrEqual(leftPanel.right);
        expect(posRight.top + 180).toBeLessThanOrEqual(720 - 8);
    });

    test("opens within 80 ms, swaps immediately between tiles, and hides on leave", () => {
        expect(TOOLTIP_SHOW_DELAY_MS).toBeLessThanOrEqual(80);
        const tooltip = new BuildTooltip();
        const tileA = document.createElement("button");
        const tileB = document.createElement("button");
        const panel = document.createElement("div");

        tooltip.schedule(tileA, buildTooltipModel({ name: "Power plant", cost: { steel: 12 }, stock: { steel: 4 } }), panel);
        expect(tooltip.el.hidden).toBe(true);

        jest.advanceTimersByTime(TOOLTIP_SHOW_DELAY_MS);
        expect(tooltip.el.hidden).toBe(false);
        expect(tooltip.el.textContent).toContain("Power plant");
        expect(tooltip.el.querySelector("[data-tooltip-resource='steel']").classList.contains("is-missing")).toBe(true);

        // Moving from tile A to tile B stays open with 0 ms delay
        tooltip.hideSoon();
        tooltip.schedule(tileB, buildTooltipModel({ name: "Barracks", cost: { concrete: 10 }, stock: { concrete: 20 } }), panel);
        expect(tooltip.el.hidden).toBe(false);
        expect(tooltip.el.textContent).toContain("Barracks");

        // Leaving the panel hides it after the grace window
        tooltip.hideSoon();
        jest.advanceTimersByTime(100);
        expect(tooltip.el.hidden).toBe(true);
        tooltip.destroy();
    });
});

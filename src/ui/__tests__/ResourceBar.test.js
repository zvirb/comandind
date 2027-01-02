/**
 * Unit & DOM tests for UI01: resource visibility rules, 30 s empty linger,
 * multi-base display, compact formatting, 4-step smog, stacked power bars,
 * trade/energy drawer, and temporary bottom unit-order bar.
 */

import fs from "node:fs";
import { RESOURCE_IDS } from "../../data/gameData.js";
import {
    ResourceIncomeTracker,
    evaluateResourceVisibility,
    formatResourceAmount,
    smogStep,
    tradeableResources
} from "../resourceVisibility.js";
import { ResourceBar } from "../ResourceBar.js";

const rules = JSON.parse(fs.readFileSync("public/assets/data/rules.json", "utf8"));
const resources = rules.resources;

afterEach(() => {
    document.body.replaceChildren();
});

describe("resourceVisibility rules (UI01)", () => {
    test("hides locked resources even when they have stock and income, but not those that can be traded from the start", () => {
        const result = evaluateResourceVisibility({
            resources,
            techTier: 1,
            stocks: { diesel: 50, crystal: 20, plastics: 10, helium: 5, "clean-energy": 8, food: 10 },
            incomePerMin: { diesel: 12, crystal: 6, plastics: 4, helium: 2, "clean-energy": 3 },
            activeSources: { diesel: true, crystal: true }
        });
        const byId = Object.fromEntries(result.items.map((item) => [item.id, item]));
        expect(byId.diesel.visible).toBe(true);
        expect(byId.crystal.visible).toBe(true);
        expect(byId.plastics.visible).toBe(false);
        expect(byId.plastics.state).toBe("locked");
        expect(byId.helium.visible).toBe(false);
        expect(byId["clean-energy"].visible).toBe(false);
        expect(byId.food.visible).toBe(true);
        expect(byId.food.state).toBe("active");
    });

    test("shows unlocked resources with income, with stock only, and hides with neither", () => {
        const result = evaluateResourceVisibility({
            resources,
            techTier: 2,
            stocks: { food: 25, concrete: 0, steel: 0, diesel: 0, copper: 0, crystal: 0 },
            incomePerMin: { concrete: 15 },
            activeSources: { diesel: true }
        });
        const byId = Object.fromEntries(result.items.map((item) => [item.id, item]));
        expect(byId.food.visible).toBe(true);       // stock only
        expect(byId.concrete.visible).toBe(true);   // income only
        expect(byId.diesel.visible).toBe(true);     // active source only
        expect(byId.steel.visible).toBe(false);     // neither
        expect(byId.copper.visible).toBe(false);    // neither
        expect(byId.crystal.visible).toBe(false);   // neither
    });

    test("keeps depleted resource visible as empty for 30 s then hides it", () => {
        const seenVisible = new Set();
        const emptySinceMs = {};

        // Seen with stock at t=0
        let res = evaluateResourceVisibility({
            resources, techTier: 1, stocks: { steel: 10 }, seenVisible, emptySinceMs, nowMs: 0
        });
        expect(res.items.find((i) => i.id === "steel")).toMatchObject({ visible: true, state: "active" });

        // Runs out at t=1000
        res = evaluateResourceVisibility({
            resources, techTier: 1, stocks: { steel: 0 }, seenVisible, emptySinceMs, nowMs: 1000
        });
        expect(res.items.find((i) => i.id === "steel")).toMatchObject({ visible: true, state: "empty" });

        // Still visible at 29999 ms later
        res = evaluateResourceVisibility({
            resources, techTier: 1, stocks: { steel: 0 }, seenVisible, emptySinceMs, nowMs: 30999
        });
        expect(res.items.find((i) => i.id === "steel")).toMatchObject({ visible: true, state: "empty" });

        // Hidden at exactly 30000 ms later
        res = evaluateResourceVisibility({
            resources, techTier: 1, stocks: { steel: 0 }, seenVisible, emptySinceMs, nowMs: 31000
        });
        expect(res.items.find((i) => i.id === "steel")).toMatchObject({ visible: false, state: "expired" });
    });

    test("formats big numbers compactly and maps smog to 4 steps", () => {
        expect(formatResourceAmount(0)).toBe("0");
        expect(formatResourceAmount(250)).toBe("250");
        expect(formatResourceAmount(12400)).toBe("12.4k");
        expect(formatResourceAmount(1500000)).toBe("1.5M");

        expect(smogStep(0).step).toBe(1);
        expect(smogStep(30).step).toBe(2);
        expect(smogStep(60).step).toBe(3);
        expect(smogStep(85).step).toBe(4);
    });

    test("diesel, copper and crystal can be traded before the tier that costs them", () => {
        expect(tradeableResources(resources, 1)).toEqual(["food", "concrete", "steel", "diesel", "copper", "crystal"]);
        expect(tradeableResources(resources, 2)).toEqual(["food", "concrete", "steel", "diesel", "copper", "crystal"]);
        expect(tradeableResources(resources, 3)).toContain("plastics");
        expect(tradeableResources(resources, 3)).toContain("helium");
    });

    test("ResourceIncomeTracker ignores spends and computes positive rolling income/min", () => {
        const tracker = new ResourceIncomeTracker(60000);
        tracker.sample({ food: 10 }, 0);
        tracker.sample({ food: 25 }, 10000); // +15
        tracker.sample({ food: 20 }, 20000); // -5 spend ignored
        expect(tracker.incomePerMin(20000).food).toBe(15);
        expect(tracker.incomePerMin(75000).food).toBe(0);
    });
});

describe("ResourceBar DOM (UI01)", () => {
    test("a press on the mark of a shortage asks for its warning (UI95)", () => {
        const onShortage = jest.fn();
        const bar = new ResourceBar({ resources, onShortage });
        const power = { state: "ok", used: 1, made: 2 };
        bar.update({ pool: { steel: 3, food: 20 }, techTier: 1, power: { local: power, global: power }, shortageResources: new Set(["steel", "power"]) });
        bar.chips.food.btn.click();
        expect(onShortage).not.toHaveBeenCalled();
        bar.chips.steel.btn.click();
        expect(onShortage).toHaveBeenLastCalledWith("steel");
        bar.powerBar.click();
        expect(onShortage).toHaveBeenLastCalledWith("power");
        expect([bar.marksShortage("steel"), bar.marksShortage("ammo")]).toEqual([true, false]);
        expect(bar.marksShortage("power")).toBe(true);
        document.documentElement.dataset.layout = "phone";
        expect(bar.marksShortage("power")).toBe(false);
        delete document.documentElement.dataset.layout;
    });

    test("renders one-row bar with no select boxes, canonical order, enter highlight, multi-base local/global, and power LOW badge", () => {
        const bar = new ResourceBar({
            faction: "factionB",
            resources,
            hasBases: true,
            hasEconomy: true
        });
        expect(bar.barEl.querySelectorAll("select").length).toBe(0);
        expect(bar.barEl.dataset.faction).toBe("factionB");

        // First render: food & steel visible
        bar.update({
            pool: { food: 12400, steel: 50, concrete: 0 },
            localBase: { goods: { food: 320, steel: 20, concrete: 0 } },
            baseCount: 2,
            techTier: 2,
            nowMs: 1000,
            pollution: 65,
            power: {
                local: { text: "none", fill: 0, state: "none" },
                global: { text: "120 / 80", fill: 1, state: "low" }
            },
            armyCount: 14,
            simTimeSeconds: 522
        });

        const chipOrder = [...bar.barEl.querySelectorAll("[data-resource-id]")].map((n) => n.dataset.resourceId);
        expect(chipOrder).toEqual(RESOURCE_IDS);

        const foodChip = bar.barEl.querySelector("[data-resource-id='food']");
        expect(foodChip.hidden).toBe(false);
        expect(foodChip.querySelector("[data-local-value='food']").textContent).toBe("320");
        expect(foodChip.querySelector("[data-resource-value='food']").textContent).toBe("12.4k");
        expect(foodChip.classList.contains("is-entering")).toBe(false);

        // Smog step 3 (65/100 Acid Smog)
        const smog = document.getElementById("smog-badge");
        expect(smog.dataset.smogStep).toBe("3");
        expect(smog.getAttribute("aria-label")).toContain("Acid Smog");

        // Power rows: local none, global LOW badge
        const localRow = bar.barEl.querySelector("[data-power-scope='local']");
        const globalRow = bar.barEl.querySelector("[data-power-scope='global']");
        expect(localRow.dataset.state).toBe("none");
        expect(localRow.querySelector(".resource-bar__power-val").textContent).toBe("–");
        // A dash, not a word: the bar has no room for sentences (UI92)
        expect(bar.barEl.textContent).not.toMatch(/none|nothing/i);
        // Figures shrink step by step until the bar fits, and no further
        const fits = [];
        Object.defineProperty(bar.barEl, "clientWidth", { value: 800, configurable: true });
        Object.defineProperty(bar.barEl, "scrollWidth", { configurable: true, get: () => { fits.push(bar.barEl.dataset.fit); return fits.length < 2 ? 900 : 780; } });
        bar.fitKey = "";
        bar._fit();
        expect(fits).toHaveLength(2);
        expect(bar.barEl.dataset.fit).toBe(fits[1]);
        expect(globalRow.dataset.state).toBe("low");
        expect(globalRow.querySelector(".resource-bar__low-badge").hidden).toBe(false);

        // New resource (crystal) appears at fixed position with entering highlight
        bar.update({
            pool: { food: 12400, steel: 50, crystal: 12 },
            localBase: { goods: { food: 320, steel: 20, crystal: 12 } },
            baseCount: 2,
            techTier: 2,
            nowMs: 2000,
            power: {
                local: { text: "40 / 100", fill: 0.4, state: "ok" },
                global: { text: "40 / 100", fill: 0.4, state: "ok" }
            }
        });
        const crystalChip = bar.barEl.querySelector("[data-resource-id='crystal']");
        expect(crystalChip.hidden).toBe(false);
        expect(crystalChip.classList.contains("is-entering")).toBe(true);
        expect(globalRow.querySelector(".resource-bar__low-badge").hidden).toBe(true);
        bar.destroy();
    });

    test("resource click opens the trade drawer listing unlocked hidden commodities", () => {
        const onTrade = jest.fn();
        const bar = new ResourceBar({
            faction: "factionA",
            resources,
            hasBases: true,
            hasEconomy: true,
            onTrade
        });
        bar.update({
            pool: { food: 20 },
            techTier: 2,
            tradeRatio: 3,
            nowMs: 0
        });
        expect(bar.drawerEl.hidden).toBe(true);
        bar.barEl.querySelector("[data-resource-id='food']").click();
        expect(bar.drawerEl.hidden).toBe(false);

        const giveOptions = [...bar.giveSelect.options].map((o) => o.value);
        // copper and crystal have 0 stock & no income (hidden from bar), yet MUST appear in trade drawer
        expect(giveOptions).toContain("copper");
        expect(giveOptions).toContain("crystal");
        expect(giveOptions).not.toContain("plastics"); // tier 3 still locked

        bar.giveSelect.value = "food";
        bar.receiveSelect.value = "copper";
        document.getElementById("trade-btn").click();
        expect(onTrade).toHaveBeenCalledWith("food", "copper");

        // Energy is made at the power plants, not here
        expect(document.getElementById("convert-dirty-btn")).toBeNull();
        expect(document.getElementById("convert-clean-btn")).toBeNull();

        // Second click toggles closed
        bar.barEl.querySelector("[data-resource-id='food']").click();
        expect(bar.drawerEl.hidden).toBe(true);
        bar.destroy();
    });

    test("a resource that is short is bought with what there is most of, and the drawer says why a trade can't be made", () => {
        const onTrade = jest.fn();
        const bar = new ResourceBar({ faction: "factionA", resources, onTrade });
        bar.update({ pool: { food: 9, steel: 40, diesel: 1 }, techTier: 1, tradeRatio: 4 });
        bar.barEl.querySelector("[data-resource-id='diesel']").click();
        expect([bar.giveSelect.value, bar.receiveSelect.value]).toEqual(["steel", "diesel"]);
        expect(document.getElementById("trade-note").textContent).toBe("4 steel give 1 diesel. This base has 40 steel.");
        document.getElementById("trade-btn").click();
        expect(onTrade).toHaveBeenCalledWith("steel", "diesel");

        bar.update({ pool: { food: 9, steel: 3, diesel: 11 }, techTier: 1, tradeRatio: 4 });
        expect(document.getElementById("trade-btn").disabled).toBe(true);
        bar.destroy();
    });

    test("unit-order bar shows only actions valid for selected units", () => {
        const bar = new ResourceBar({ faction: "factionC", resources, hasEconomy: true });
        bar.update({
            pool: { food: 10 },
            techTier: 1,
            orders: { canUnpack: false, canRefuel: false, canHunt: false, canAirDrop: false }
        });
        expect(bar.orderBarEl.hidden).toBe(true);

        bar.update({
            pool: { food: 10 },
            techTier: 1,
            orders: { canUnpack: true, canRefuel: false, canHunt: true, canAirDrop: false }
        });
        expect(bar.orderBarEl.hidden).toBe(false);
        expect(document.getElementById("unpack-btn").hidden).toBe(false);
        expect(document.getElementById("hunt-btn").hidden).toBe(false);
        expect(document.getElementById("refuel-btn").hidden).toBe(true);
        expect(document.getElementById("air-drop-btn").hidden).toBe(true);
        bar.destroy();
    });
});

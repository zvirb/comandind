/**
 * @jest-environment jsdom
 */
import fs from "fs";
import path from "path";
import { RESOURCE_IDS } from "../../data/gameData.js";
import { ResourceBar } from "../ResourceBar.js";
import { formatCompactPair, formatPowerCompact } from "../topBarCopy.js";

const locale = JSON.parse(
    fs.readFileSync(path.resolve("public/locales/en/top-bar.json"), "utf8")
);

describe("UI55 self-explanatory top bar", () => {
    afterEach(() => {
        document.body.innerHTML = "";
    });

    test("every top bar item has a non-empty entry in public/locales/en/top-bar.json", () => {
        for (const id of RESOURCE_IDS) {
            expect(locale.resources[id]?.name?.length).toBeGreaterThan(0);
            expect(locale.resources[id]?.use?.length).toBeGreaterThan(0);
        }
        for (const key of ["smog", "powerLocal", "powerGlobal", "army", "clock", "wind", "weather"]) {
            expect(locale.indicators[key]?.name?.length).toBeGreaterThan(0);
            expect(locale.indicators[key]?.use?.length).toBeGreaterThan(0);
        }
        for (const key of ["pause", "report", "menu", "editor"]) {
            expect(locale.controls[key]?.name?.length).toBeGreaterThan(0);
            expect(locale.controls[key]?.use?.length).toBeGreaterThan(0);
        }
        expect(locale.scopes.thisBase).toBe("This base");
        expect(locale.scopes.allBases).toBe("All bases");
    });

    test("formatCompactPair and formatPowerCompact produce zero gap at 0, 99, and 12345", () => {
        for (const n of [0, 99, 12345]) {
            expect(formatCompactPair(n, n)).toBe(`${n}/${n}`);
            expect(formatCompactPair(n, n)).not.toMatch(/\s/);
            expect(formatPowerCompact({ text: `${n} / ${n}`, state: "ok" })).toBe(`${n}/${n}`);
            expect(formatPowerCompact({ text: `${n} / ${n}`, state: "ok" })).not.toMatch(/\s/);
        }
        expect(formatPowerCompact({ text: "none", state: "none" })).toBe("none");
    });

    test("replaces L/G with SVG icons using This base / All bases, supports keyboard explanations, and highlights shortages", () => {
        const bar = new ResourceBar({
            faction: "factionA",
            hasBases: true,
            resources: {
                food: { name: "Food", kind: "stored", color: "#eab308" },
                steel: { name: "Steel", kind: "stored", color: "#94a3b8" }
            },
            onReport: () => {}
        });
        bar.update({
            pool: { food: 42, steel: 10 },
            localBase: { goods: { food: 12, steel: 3 } },
            baseCount: 2,
            techTier: 1,
            pollution: 18,
            power: {
                local: { text: "0 / 0", fill: 0, state: "ok" },
                global: { text: "100 / 150", fill: 0.67, state: "ok" }
            },
            armyCount: 5,
            simTimeSeconds: 95,
            shortageResources: ["steel"]
        });

        // No literal L/G labels; inline SVGs used instead
        const localRow = document.querySelector("[data-power-scope='local']");
        const globalRow = document.querySelector("[data-power-scope='global']");
        expect(localRow.querySelector("svg")).not.toBeNull();
        expect(globalRow.querySelector("svg")).not.toBeNull();
        expect(localRow.querySelector(".resource-bar__power-label").textContent).toBe("");
        expect(globalRow.querySelector(".resource-bar__power-label").textContent).toBe("");
        expect(localRow.getAttribute("aria-label")).toContain("This base");
        expect(globalRow.getAttribute("aria-label")).toContain("All bases");
        expect(localRow.querySelector(".resource-bar__power-val").textContent).toBe("0/0");

        // Every indicator is keyboard reachable
        for (const sel of ["#smog-badge", "[data-power-scope='local']", "[data-power-scope='global']", "#army-count", "#day-night-clock", "#wind-hud"]) {
            expect(document.querySelector(sel).tabIndex).toBeGreaterThanOrEqual(0);
        }

        // Focusing opens the explanation popover with plain English text
        localRow.dispatchEvent(new FocusEvent("focus"));
        const tip = document.getElementById("top-bar-tip");
        expect(tip.hidden).toBe(false);
        expect(tip.textContent).toContain("This base");
        expect(tip.textContent).toContain("0/0");

        // Shortage resource chip is marked with warning state
        const steelChip = document.querySelector("[data-resource-id='steel']");
        expect(steelChip.classList.contains("is-shortage")).toBe(true);
        expect(steelChip.dataset.shortage).toBe("true");
        steelChip.dispatchEvent(new FocusEvent("focus"));
        expect(tip.textContent).toContain("waiting for this resource");

        localRow.dispatchEvent(new FocusEvent("blur"));
        steelChip.dispatchEvent(new FocusEvent("blur"));
        expect(tip.hidden).toBe(true);
        bar.destroy();
    });
});

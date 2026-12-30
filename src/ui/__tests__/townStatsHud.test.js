/**
 * @jest-environment jsdom
 *
 * UI65 tests: exact figure reconciliation, cause for every fall in people,
 * 9 colour-blind-safe map overlays, building/home inspector, 5-minute alert
 * cooldown, hourly charts, and < 1 ms/frame budget for a 90-building city.
 */

import { TownStatsHud } from "../TownStatsHud.js";
import {
    ALERT_COOLDOWN_SEC,
    OVERLAY_LAYERS,
    buildHistoryChartSvg,
    buildMapOverlay,
    buildTownStatsSummary,
    collectTownAlerts,
    inspectTownBuilding
} from "../townStatsModel.js";

function makeCity(count = 90) {
    const buildings = [];
    for (let i = 0; i < count; i += 1) {
        const isHome = i % 2 === 0;
        buildings.push({
            id: `b-${i}`,
            category: isHome ? "homes" : "workFarmsAndStores",
            role: isHome ? "house" : (i % 10 === 1 ? "factory" : "shop"),
            x: (i % 15) * 4,
            y: Math.floor(i / 15) * 4,
            width: 2,
            height: 2,
            capacity: isHome ? 5 : 0,
            occupants: isHome ? 4 : 0,
            workers: isHome ? 0 : 4,
            workersFilled: isHome ? 0 : 3,
            dirty: i % 10 === 1,
            waterCovered: i % 5 !== 0 ? 85 : 20,
            lit: i % 7 !== 0,
            schoolCovered: i % 3 !== 0 ? 80 : 30,
            healthCovered: i % 4 !== 0 ? 75 : 25,
            drainsCovered: 70,
            safetyCovered: 65,
            mood: 62,
            familyName: `Family ${i}`,
            input: "Grain",
            output: "Bread"
        });
    }
    return {
        id: "t-city",
        name: "Riverton",
        x: 30,
        y: 30,
        startPeople: 180,
        came: 18,
        born: 7,
        left: 9,
        died: 4,
        food: 420,
        foodUsePerSec: 0.5,
        lit: true,
        mood: 62,
        money: 1240,
        freeJobs: 14,
        filledJobs: 78,
        flows: {
            food: { made: 95, used: 80, bought: 12, sold: 5 },
            money: { made: 60, used: 40, bought: 15, sold: 45 }
        },
        historySeries: {
            people: [160, 168, 174, 180, 192],
            food: [500, 480, 460, 440, 420],
            money: [980, 1050, 1110, 1180, 1240]
        },
        buildings
    };
}

describe("UI65 TownStatsHud and view-model", () => {
    beforeEach(() => {
        document.body.innerHTML = "";
    });

    test("figures reconcile exactly and every fall in people has a plain why sentence", () => {
        const s = buildTownStatsSummary(makeCity(12));
        expect(s.people).toBe(180 + 18 + 7 - 9 - 4);
        expect(s.cards.people.reconciled).toBe(true);
        expect(s.cards.people.why.length).toBeGreaterThan(10);

        const falling = buildTownStatsSummary({
            startPeople: 100,
            came: 0,
            born: 1,
            left: 12,
            died: 3,
            food: 5,
            foodUsePerSec: 1,
            freeJobs: 0,
            mood: 30
        });
        expect(falling.people).toBe(86);
        expect(falling.cards.people.net).toBeLessThan(0);
        expect(falling.cards.people.why).toMatch(/food/i);
    });

    test("all 9 overlays are distinct, colour-blind safe, and one-at-a-time", () => {
        expect(OVERLAY_LAYERS).toHaveLength(9);
        const ids = OVERLAY_LAYERS.map((l) => l.id);
        expect(ids).toEqual(["water", "light", "drains", "school", "health", "safety", "work", "mood", "smoke"]);
        const patterns = new Set(OVERLAY_LAYERS.map((l) => l.pattern));
        expect(patterns.size).toBe(9);

        const city = makeCity(10);
        const ov = buildMapOverlay(city, "smoke");
        expect(ov.cells.some((c) => !c.ok && c.symbol === "!")).toBe(true);
        expect(ov.cells.some((c) => c.ok && c.symbol === "✓")).toBe(true);

        const hud = new TownStatsHud();
        hud.render(city);
        hud.setOverlay("water");
        expect(hud.activeOverlayId).toBe("water");
        hud.setOverlay("health");
        expect(hud.activeOverlayId).toBe("health");
        hud.setOverlay("health");
        expect(hud.activeOverlayId).toBeNull();
    });

    test("home and building inspectors show family/work/school/lacks and inputs/outputs", () => {
        const city = makeCity(4);
        const home = inspectTownBuilding(city.buildings[0], city);
        expect(home.kind).toBe("home");
        expect(home.familyName).toBe("Family 0");
        expect(home.members).toBe(4);
        expect(home.workplace).toBeTruthy();

        const works = inspectTownBuilding(city.buildings[1], city);
        expect(works.kind).toBe("building");
        expect(works.input).toBe("Grain");
        expect(works.output).toBe("Bread");
    });

    test("alerts deduplicate per cause for 5 minutes (300s) and prioritize first cause first", () => {
        const cooldownMap = new Map();
        const town = {
            id: "t-low",
            food: 1,
            foodUsePerSec: 1,
            lit: false,
            startPeople: 50,
            left: 10,
            x: 10,
            y: 10
        };
        const first = collectTownAlerts(town, { nowSec: 0, cooldownMap });
        expect(first.length).toBeGreaterThanOrEqual(2);
        expect(first[0].cause).toBe("food-out");

        const repeat = collectTownAlerts(town, { nowSec: 120, cooldownMap });
        expect(repeat).toEqual([]);

        const afterCooldown = collectTownAlerts(town, { nowSec: ALERT_COOLDOWN_SEC + 1, cooldownMap });
        expect(afterCooldown.length).toBeGreaterThanOrEqual(2);
    });

    test("renders hourly SVG charts and updates a 90-building city in < 1 ms/frame", () => {
        const city = makeCity(90);
        const svg = buildHistoryChartSvg(city.historySeries.people, { label: "People" });
        expect(svg).toContain("<polyline");

        const t0 = performance.now();
        for (let i = 0; i < 50; i += 1) {
            buildTownStatsSummary(city);
            buildMapOverlay(city, "water");
        }
        const perFrameMs = (performance.now() - t0) / 50;
        expect(perFrameMs).toBeLessThan(1.0);
    });
});

/**
 * DOM tests for UI11 DS21 ResultsScreen.
 */

import { ResultsScreen } from "../ResultsScreen.js";

const SAMPLE_STATS = {
    playerId: "player1",
    playerFaction: "factionB",
    players: [
        {
            id: "player1",
            faction: "factionB",
            colorIndex: 1,
            isHuman: true,
            unitsBuilt: 14,
            unitsLost: 5,
            unitsDestroyed: 19,
            materialsGathered: {
                food: 120, concrete: 210, steel: 185, diesel: 90, copper: 60,
                crystal: 45, plastics: 20, helium: 10, "dirty-energy": 40, "clean-energy": 0
            },
            totalMaterialsGathered: 780,
            tierReachedMs: { 1: 0, 2: 95000, 3: 240000, 4: null }
        },
        {
            id: "player2",
            faction: "factionA",
            colorIndex: 0,
            isHuman: false,
            aiDifficulty: "normal",
            unitsBuilt: 20,
            unitsLost: 19,
            unitsDestroyed: 5,
            materialsGathered: {
                food: 90, concrete: 160, steel: 140, diesel: 40, copper: 25,
                crystal: 10, plastics: 0, helium: 0, "dirty-energy": 30, "clean-energy": 0
            },
            totalMaterialsGathered: 495,
            tierReachedMs: { 1: 0, 2: 110000, 3: null, 4: null }
        }
    ],
    samples: [
        { timeMs: 0, income: { player1: 0, player2: 0 }, armyValue: { player1: 300, player2: 300 } },
        { timeMs: 60000, income: { player1: 420, player2: 310 }, armyValue: { player1: 950, player2: 800 } },
        { timeMs: 120000, income: { player1: 610, player2: 240 }, armyValue: { player1: 1650, player2: 400 } }
    ]
};

beforeEach(() => {
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

afterEach(() => {
    document.body.replaceChildren();
    delete document.documentElement.dataset.faction;
});

describe("ResultsScreen (UI11)", () => {
    test("renders Victory stats, applies faction skin, switches tabs, and focuses Play again", () => {
        const onPlayAgain = jest.fn();
        const onMainMenu = jest.fn();
        const screen = new ResultsScreen({
            outcome: "won",
            reason: "destroy-buildings",
            durationMs: 312000,
            mapName: "Four Corners",
            seed: 42,
            playerFaction: "factionB",
            stats: SAMPLE_STATS
        }, { onPlayAgain, onMainMenu });
        screen.show();

        expect(document.documentElement.dataset.faction).toBe("factionB");
        expect(document.querySelector(".results-header").textContent).toContain("Victory");
        expect(document.querySelector(".results-header").textContent).toContain("All buildings destroyed");
        expect(document.querySelector(".results-header").textContent).toContain("05:12");
        expect(document.querySelector(".results-table").textContent).toContain("780");
        expect(document.querySelector(".results-table").textContent).toContain("01:35");
        expect(document.querySelectorAll(".results-swatch")).toHaveLength(2);

        const playAgainBtn = [...document.querySelectorAll("button")].find((b) => b.textContent === "Play again");
        expect(document.activeElement).toBe(playAgainBtn);

        // Switch to Materials tab
        const materialsTab = [...document.querySelectorAll("[role=\"tab\"]")].find((t) => t.textContent === "Materials");
        materialsTab.click();
        expect(document.querySelector(".results-table").textContent).toContain("Blueglass");
        expect(document.querySelector(".results-table").textContent).toContain("185");
        expect(document.querySelector(".results-res-head svg")).not.toBeNull();

        // Switch to Graphs tab
        const graphsTab = [...document.querySelectorAll("[role=\"tab\"]")].find((t) => t.textContent === "Graphs");
        graphsTab.click();
        const polylines = document.querySelectorAll(".results-chart svg polyline");
        expect(polylines).toHaveLength(4); // 2 charts x 2 players

        playAgainBtn.click();
        expect(onPlayAgain).toHaveBeenCalledTimes(1);
        [...document.querySelectorAll("button")].find((b) => b.textContent === "Main menu").click();
        expect(onMainMenu).toHaveBeenCalledTimes(1);
        screen.destroy();
    });

    test.each([
        ["lost", "surrender", "Defeat", "Surrendered"],
        ["draw", "mutual-destruction", "Draw", "Mutual destruction"],
        ["left", "left", "You left the match", "Left early"]
    ])("shows accurate heading for %s / %s", (outcome, reason, title, badge) => {
        const screen = new ResultsScreen({ outcome, reason, durationMs: 45000 });
        screen.show();
        expect(document.querySelector(".results-header").textContent).toContain(title);
        expect(document.querySelector(".results-header").textContent).toContain(badge);
        screen.destroy();
    });

    test("Inspect battlefield toggles overlay and returns on button click or Escape", () => {
        const screen = new ResultsScreen({ outcome: "won", durationMs: 60000, stats: SAMPLE_STATS });
        screen.show();

        const inspectBtn = [...document.querySelectorAll("button")].find((b) => b.textContent === "Inspect battlefield");
        inspectBtn.click();
        expect(document.getElementById("results-screen").classList.contains("is-inspecting")).toBe(true);
        expect(document.querySelector(".results-return-bar").hidden).toBe(false);

        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
        expect(document.getElementById("results-screen").classList.contains("is-inspecting")).toBe(false);
        expect(document.querySelector(".results-return-bar").hidden).toBe(true);

        inspectBtn.click();
        [...document.querySelectorAll("button")].find((b) => b.textContent === "Return to results").click();
        expect(document.getElementById("results-screen").classList.contains("is-inspecting")).toBe(false);
        screen.destroy();
    });
});

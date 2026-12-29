/**
 * DOM tests for CM04: DS21 CampaignScreen and ResultsScreen campaign controls.
 */

import { CampaignScreen } from "../CampaignScreen.js";
import { ResultsScreen } from "../ResultsScreen.js";
import { createInitialCampaignProgress } from "../../campaign/campaignStore.js";

beforeEach(() => {
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

afterEach(() => {
    document.body.replaceChildren();
    delete document.documentElement.dataset.faction;
    delete document.documentElement.dataset.lastFaction;
});

describe("CampaignScreen (CM04)", () => {
    test("shows all three 4-mission campaigns, SVG growing map, focuses primary action, and restores theme on Back", () => {
        document.documentElement.dataset.lastFaction = "factionC";
        const progress = createInitialCampaignProgress();
        const onStartMission = jest.fn();
        const onBack = jest.fn();

        const screen = new CampaignScreen(progress, { onStartMission, onBack });
        screen.show();

        const tabs = [...document.querySelectorAll("[data-campaign-tab]")];
        expect(tabs).toHaveLength(3);
        expect(tabs.map((t) => t.getAttribute("data-campaign-tab"))).toEqual(["un", "front", "geneva"]);
        expect(document.getElementById("campaign-screen").textContent).toContain("The Red Ring");
        expect(document.getElementById("campaign-screen").textContent).toContain("Our Ground");
        expect(document.getElementById("campaign-screen").textContent).toContain("The Clean-Up");

        expect(document.querySelectorAll("[data-mission]")).toHaveLength(4);
        expect(document.querySelectorAll("svg.campaign-grow-map rect")).toHaveLength(4);
        expect(document.activeElement.id).toBe("campaign-primary-btn");
        expect(document.activeElement.textContent).toBe("Start campaign");
        expect(document.documentElement.dataset.faction).toBe("factionA");

        // Primary starts UN Mission 1.
        document.activeElement.click();
        expect(onStartMission).toHaveBeenCalledWith({ campaignId: "un", missionNumber: 1, difficulty: "normal" });

        // ArrowRight moves to Front tab (locked) and disables primary with reason.
        const unTab = document.querySelector("[data-campaign-tab=\"un\"]");
        unTab.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
        expect(document.querySelector("[data-campaign-tab=\"front\"]").getAttribute("aria-selected")).toBe("true");
        expect(document.documentElement.dataset.faction).toBe("factionB");
        const lockedPrimary = document.getElementById("campaign-primary-btn");
        expect(lockedPrimary.getAttribute("aria-disabled")).toBe("true");
        expect(lockedPrimary.getAttribute("data-disabled-reason")).toMatch(/The Red Ring/);
        const lockedDiffBtn = document.querySelector("#campaign-difficulty-control button");
        expect(lockedDiffBtn.getAttribute("aria-disabled")).toBe("true");

        // Escape calls onBack and restores the previous Main Menu faction skin.
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
        expect(onBack).toHaveBeenCalledTimes(1);
        expect(document.documentElement.dataset.faction).toBe("factionC");

        screen.destroy();
    });

    test("supports Continue on active save and Replay from saved start on earlier unlocked mission", () => {
        const progress = createInitialCampaignProgress();
        progress.campaigns.un.completedMissions = [1, 2, 3, 4];
        progress.campaigns.un.unlockedMission = 4;
        progress.campaigns.un.completed = true;
        progress.campaigns.front.unlocked = true;
        progress.campaigns.front.unlockedMission = 2;
        progress.campaigns.front.currentMission = 2;
        progress.campaigns.front.difficulty = "hard";
        progress.campaigns.front.completedMissions = [1];
        progress.campaigns.front.wonDifficultyByMission = { 1: "normal" };
        progress.campaigns.front.hasActiveSave = true;
        progress.campaigns.front.activeMission = 2;
        progress.campaigns.front.activePlayTimeMs = 185000;

        const onContinue = jest.fn();
        const onStartMission = jest.fn();
        const onDifficultyChange = jest.fn();
        const screen = new CampaignScreen(progress, { onContinue, onStartMission, onDifficultyChange });
        screen.show();

        // Auto-selects the first unlocked incomplete campaign (Front).
        expect(document.querySelector("[data-campaign-tab=\"front\"]").getAttribute("aria-selected")).toBe("true");
        expect(document.querySelector("[data-mission=\"1\"]").textContent).toContain("Won · Normal");
        const primary = document.getElementById("campaign-primary-btn");
        expect(primary.textContent).toBe("Continue (Mission 2)");
        primary.click();
        expect(onContinue).toHaveBeenCalledWith({ campaignId: "front", difficulty: "hard" });

        // Change difficulty via DS08 dropdown.
        const diffBtn = document.querySelector("#campaign-difficulty-control button");
        diffBtn.click();
        const brutalOpt = [...document.querySelectorAll("#campaign-difficulty-control li[role=\"option\"]")]
            .find((li) => li.textContent === "Brutal");
        brutalOpt.click();
        expect(onDifficultyChange).toHaveBeenCalledWith({ campaignId: "front", difficulty: "brutal" });

        // Select completed Mission 1 and replay from its saved start on the new difficulty.
        document.querySelector("[data-mission=\"1\"]").click();
        const replay = document.getElementById("campaign-replay-btn");
        expect(replay.textContent).toBe("Replay from saved start");
        replay.click();
        expect(onStartMission).toHaveBeenCalledWith({ campaignId: "front", missionNumber: 1, difficulty: "brutal" });

        screen.destroy();
    });
});

describe("ResultsScreen campaign buttons (CM04 / CM13)", () => {
    test("renders Next mission / Restart mission / Next campaign labels, Campaign button and defeat difficulty dropdown", () => {
        const onCampaign = jest.fn();
        const onPlayAgain = jest.fn();
        const onDifficultyChange = jest.fn();

        const win1 = new ResultsScreen({
            outcome: "won",
            reason: "mission-goals",
            campaign: { campaignId: "un", missionNumber: 1, difficulty: "hard" }
        }, { onCampaign, onPlayAgain, onDifficultyChange });
        win1.show();
        expect(document.querySelector(".results-header").textContent).toContain("Objectives complete");
        expect(document.getElementById("results-difficulty-control")).toBeNull();
        expect(document.activeElement.textContent).toBe("Next mission");
        [...document.querySelectorAll("button")].find((b) => b.textContent === "Campaign").click();
        expect(onCampaign).toHaveBeenCalledTimes(1);
        win1.destroy();

        const lose = new ResultsScreen({
            outcome: "lost",
            reason: "base-lost",
            campaign: { campaignId: "un", missionNumber: 2, difficulty: "hard" }
        }, { onCampaign, onPlayAgain, onDifficultyChange });
        lose.show();
        expect(document.querySelector(".results-header").textContent).toContain("Base lost");
        expect(document.activeElement.textContent).toBe("Restart mission");
        const diffBtn = document.querySelector("#results-difficulty-control button");
        expect(diffBtn).not.toBeNull();
        diffBtn.click();
        const easyOpt = [...document.querySelectorAll("#results-difficulty-control li[role=\"option\"]")]
            .find((li) => li.textContent === "Easy");
        easyOpt.click();
        expect(onDifficultyChange).toHaveBeenCalledWith("easy");
        lose.destroy();

        const win4 = new ResultsScreen({
            outcome: "won",
            reason: "mission-goals",
            campaign: { campaignId: "un", missionNumber: 4 }
        }, { onCampaign, onPlayAgain });
        win4.show();
        expect(document.activeElement.textContent).toBe("Next campaign");
        win4.destroy();
    });

    test("shows tactical hint and one-click lower-difficulty button after two losses at the same place (CM14)", () => {
        const onDifficultyChange = jest.fn();
        const lose = new ResultsScreen({
            outcome: "lost",
            reason: "base-lost",
            campaign: { campaignId: "un", missionNumber: 2, difficulty: "hard" },
            defeatAid: {
                placeKey: "2:clear-spotter",
                lossesAtPlace: 2,
                showAid: true,
                hint: "Repair the two damaged power plants first.",
                currentDifficulty: "hard",
                lowerDifficulty: "normal"
            }
        }, { onDifficultyChange });
        lose.show();

        const aid = document.getElementById("results-defeat-aid");
        expect(aid).not.toBeNull();
        expect(aid.textContent).toContain("Repair the two damaged power plants first.");
        const lowerBtn = document.getElementById("results-lower-difficulty-btn");
        expect(lowerBtn.textContent).toBe("Lower to Normal from here on");
        lowerBtn.click();
        expect(onDifficultyChange).toHaveBeenCalledWith("normal");
        expect(document.querySelector("#results-difficulty-control button span").textContent).toBe("Normal");
        expect(lowerBtn.disabled).toBe(true);
        lose.destroy();
    });
});

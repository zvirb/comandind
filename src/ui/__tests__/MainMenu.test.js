/**
 * Tests for UI06: DS21/DS22/DS23 Main Menu screen.
 */

import { SettingsScreen } from "../SettingsScreen.js";
import { MainMenu } from "../MainMenu.js";

describe("MainMenu (UI06)", () => {
    afterEach(() => {
        document.body.replaceChildren();
    });

    test("renders required entries including Campaign by default, and focuses Skirmish", () => {
        const onStart = jest.fn();
        const onCampaign = jest.fn();
        const onTutorial = jest.fn();
        const onSettings = jest.fn();
        const onMapEditor = jest.fn();
        const menu = new MainMenu(null, null, onStart, { onCampaign, onSettings, onMapEditor, onTutorial });
        menu.show();

        const buttons = [...document.querySelectorAll(".mainmenu-stack button")];
        const byLabel = (text) => buttons.find((b) => b.textContent === text);
        const labels = buttons.map((b) => b.textContent);
        expect(labels).toEqual([
            "Skirmish",
            "Campaign",
            "Multiplayer",
            "Map editor",
            "Tutorial",
            "Settings",
            "Credits and licences",
            "Report a problem"
        ]);
        expect(document.activeElement.textContent).toBe("Skirmish");

        document.activeElement.click();
        expect(onStart).toHaveBeenCalledTimes(1);
        byLabel("Campaign").click();
        expect(onCampaign).toHaveBeenCalledTimes(1);
        byLabel("Tutorial").click();
        expect(onTutorial).toHaveBeenCalledTimes(1);

        byLabel("Settings").click();
        expect(onSettings).toHaveBeenCalledTimes(1);

        const multiplayer = byLabel("Multiplayer");
        expect(multiplayer.disabled).toBe(true);
        expect(document.getElementById(multiplayer.getAttribute("aria-describedby")).textContent).toMatch(/development/);
        byLabel("Map editor").click();
        expect(onMapEditor).toHaveBeenCalledTimes(1);
        expect(document.querySelector(".mainmenu-version").textContent).toMatch(/^v\d+\./);

        // Credits dialog opens and closes cleanly on Escape
        byLabel("Credits and licences").click();
        expect(document.getElementById("credits-dialog")).not.toBeNull();
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
        expect(document.getElementById("credits-dialog")).toBeNull();
        expect(document.activeElement.textContent).toBe("Credits and licences");
        menu.destroy();
    });

    test("nested dialogs contain Tab and close one at a time", () => {
        const press = (key, shiftKey = false) => window.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, cancelable: true }));
        const menu = new MainMenu(null, null, jest.fn());
        menu.show();
        menu.openCredits();
        const done = document.activeElement;
        press("Tab");
        expect(document.activeElement).toBe(done);
        const settings = new SettingsScreen({ onClose: () => settings.destroy() });
        settings.show();
        const initial = document.activeElement;
        press("Tab");
        expect(document.activeElement).not.toBe(initial);
        expect(settings.root.contains(document.activeElement)).toBe(true);
        press("Tab", true);
        expect(document.activeElement).toBe(initial);
        press("Escape");
        expect(document.activeElement).toBe(done);
        press("Escape");
        expect(document.activeElement).toBe(menu.creditsTrigger);
        menu.destroy();
    });

    test("backing out of setup discards its preview skin", () => {
        const { dataset } = document.documentElement;
        dataset.lastFaction = "factionC";
        dataset.faction = "factionB";
        const menu = new MainMenu(null, null, jest.fn());
        expect(dataset.faction).toBe("factionC");
        menu.destroy();
        delete dataset.lastFaction;
        delete dataset.faction;
    });

    test("hides Campaign when campaignEnabled is false", () => {
        const menu = new MainMenu(null, null, jest.fn(), { campaignEnabled: false });
        menu.show();
        const labels = [...document.querySelectorAll(".mainmenu-stack button")].map((b) => b.textContent);
        expect(labels).not.toContain("Campaign");
        menu.destroy();
    });

    test("wires Load game button and Continue metadata via setSaves (UI20)", () => {
        const onLoad = jest.fn();
        const onContinue = jest.fn();
        const menu = new MainMenu(null, null, jest.fn(), { onLoad, onContinue });
        menu.show();

        const loadBtn = document.getElementById("mainmenu-load-btn");
        expect(loadBtn).not.toBeNull();
        expect(loadBtn.getAttribute("aria-disabled")).toBe("true");

        menu.setSaves([
            { id: "slot-1", name: "Evening Match", mapName: "Four Corners", playTimeMs: 120000, savedAt: new Date(2026, 11, 29, 12, 0).getTime() }
        ]);
        const enabledLoadBtn = document.getElementById("mainmenu-load-btn");
        expect(enabledLoadBtn.getAttribute("aria-disabled")).toBeNull();
        enabledLoadBtn.click();
        expect(onLoad).toHaveBeenCalledTimes(1);

        const cont = document.getElementById("mainmenu-continue-btn");
        expect(cont.textContent).toContain("Evening Match");
        expect(cont.textContent).toContain("Four Corners");
        cont.click();
        expect(onContinue).toHaveBeenCalledTimes(1);
        menu.destroy();
    });
});

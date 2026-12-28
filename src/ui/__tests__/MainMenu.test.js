/**
 * Tests for UI06: DS21/DS22/DS23 Main Menu screen.
 */

import { MainMenu } from "../MainMenu.js";

describe("MainMenu (UI06)", () => {
    afterEach(() => {
        document.body.replaceChildren();
    });

    test("renders required entries, hides Campaign until CM04, and focuses Skirmish", () => {
        const onStart = jest.fn();
        const onSettings = jest.fn();
        const menu = new MainMenu(null, null, onStart, { onSettings });
        menu.show();

        const labels = [...document.querySelectorAll(".mainmenu-stack button")].map((b) => b.textContent);
        expect(labels).toEqual([
            "Skirmish",
            "Multiplayer",
            "Map editor",
            "Settings",
            "Credits and licences",
            "Report a problem",
            "Quit"
        ]);
        expect(labels).not.toContain("Campaign");
        expect(document.activeElement.textContent).toBe("Skirmish");

        document.activeElement.click();
        expect(onStart).toHaveBeenCalledTimes(1);

        [...document.querySelectorAll("button")].find((b) => b.textContent === "Settings").click();
        expect(onSettings).toHaveBeenCalledTimes(1);

        // Credits dialog opens and closes cleanly on Escape
        [...document.querySelectorAll("button")].find((b) => b.textContent === "Credits and licences").click();
        expect(document.getElementById("credits-dialog")).not.toBeNull();
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
        expect(document.getElementById("credits-dialog")).toBeNull();
        expect(document.activeElement.textContent).toBe("Skirmish");

        menu.destroy();
    });

    test("shows Campaign when campaignEnabled is true (CM04)", () => {
        const menu = new MainMenu(null, null, jest.fn(), { campaignEnabled: true, onCampaign: jest.fn() });
        menu.show();
        const labels = [...document.querySelectorAll(".mainmenu-stack button")].map((b) => b.textContent);
        expect(labels).toContain("Campaign");
        menu.destroy();
    });
});

/**
 * @jest-environment jsdom
 */
import { describe, expect, test, beforeEach, afterEach, jest } from "@jest/globals";
import { dropdown } from "../kit/controls.js";
import {
    SKIRMISH_PRESETS,
    applySkirmishPreset,
    createDefaultSkirmishSetup,
    detectSkirmishPreset,
    getActiveSlots
} from "../skirmishSetupModel.js";
import { SkirmishSetupScreen } from "../SkirmishSetupScreen.js";
import { MapEditorScreen } from "../../editor/MapEditorScreen.js";
import { forgetPlaces } from "../kit/keepPlace.js";

function setPhoneLayout(on) {
    if (on) {
        document.documentElement.dataset.layout = "phone";
        Object.defineProperty(window, "innerWidth", { configurable: true, value: 863 });
        Object.defineProperty(window, "innerHeight", { configurable: true, value: 360 });
    } else {
        delete document.documentElement.dataset.layout;
        Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
        Object.defineProperty(window, "innerHeight", { configurable: true, value: 720 });
    }
}

describe("UI63 phone menus, setup, controls and editor notice", () => {
    beforeEach(() => {
        document.body.innerHTML = "";
        forgetPlaces();
        setPhoneLayout(true);
    });

    afterEach(() => {
        document.body.innerHTML = "";
        setPhoneLayout(false);
        forgetPlaces();
    });

    test("skirmish presets detect and apply cleanly while preserving player faction and colour", () => {
        const setup = createDefaultSkirmishSetup();
        setup.slots[0].faction = "factionC";
        setup.slots[0].colorIndex = 5;
        expect(SKIRMISH_PRESETS.length).toBeGreaterThanOrEqual(4);
        expect(detectSkirmishPreset(setup)).toBe("1v1");

        applySkirmishPreset(setup, "2v2");
        expect(detectSkirmishPreset(setup)).toBe("2v2");
        expect(getActiveSlots(setup)).toHaveLength(4);
        expect(setup.slots[0].team).toBe("1");
        expect(setup.slots[1].team).toBe("1");
        expect(setup.slots[2].team).toBe("2");
        expect(setup.slots[0].faction).toBe("factionC");
        expect(setup.slots[0].colorIndex).toBe(5);

        applySkirmishPreset(setup, "sea");
        expect(detectSkirmishPreset(setup)).toBe("sea");
        expect(setup.skirmishMode).toBe("across-the-water");
        expect(getActiveSlots(setup)).toHaveLength(2);

        setup.slots[1].type = "brutal";
        expect(detectSkirmishPreset(setup)).toBe("custom");
    });

    test("dropdown() on phone skips inline height clamping, allows touch pointerdown scrolling, keeps open during list interaction, and closes on outside pointerdown", () => {
        const onSelect = jest.fn();
        const dd = dropdown({
            label: "Faction",
            options: [
                { id: "a", label: "UNCC" },
                { id: "b", label: "NALF" },
                { id: "c", label: "GEC" }
            ],
            selected: "a",
            onSelect
        });
        document.body.appendChild(dd);
        const trigger = dd.querySelector("button");
        const list = dd.querySelector("ul");
        const secondOption = list.querySelectorAll("li")[1];

        trigger.click();
        expect(list.hidden).toBe(false);
        expect(list.style.maxHeight).toBe("");
        expect(list.classList.contains("is-up")).toBe(false);

        const touchDown = new Event("pointerdown", { bubbles: true, cancelable: true });
        touchDown.pointerType = "touch";
        secondOption.dispatchEvent(touchDown);
        expect(touchDown.defaultPrevented).toBe(false);

        // Trigger blur during touch scroll inside the list must not dismiss the sheet.
        trigger.dispatchEvent(new Event("blur"));
        expect(list.hidden).toBe(false);

        secondOption.click();
        expect(onSelect).toHaveBeenCalledWith("b");
        expect(list.hidden).toBe(true);

        // Re-open and tap outside to dismiss.
        trigger.click();
        expect(list.hidden).toBe(false);
        const outside = document.createElement("div");
        document.body.appendChild(outside);
        const outsideDown = new Event("pointerdown", { bubbles: true, cancelable: true });
        outside.dispatchEvent(outsideDown);
        expect(list.hidden).toBe(true);
    });

    test("SkirmishSetupScreen splits setup into Players, Map and Rules pages on phone with Preset and Start match on every page and preserves page", () => {
        const onStart = jest.fn();
        const setup = createDefaultSkirmishSetup();
        const screen = new SkirmishSetupScreen(setup, {
            factions: [
                { id: "factionA", name: "UNCC" },
                { id: "factionB", name: "NALF" },
                { id: "factionC", name: "GEC" }
            ],
            mapSizes: [{ maxPlayers: 2, tiles: 128 }, { maxPlayers: 4, tiles: 256 }],
            onStart
        });
        screen.show();

        const root = document.getElementById("skirmish-setup-screen");
        expect(root.dataset.phonePage).toBe("players");
        expect(root.querySelector(".skirmish-phone-bar")).not.toBeNull();
        expect(root.querySelector(".skirmish-preset-wrap button")).not.toBeNull();
        expect(root.querySelector(".skirmish-footer .ui-button--primary").textContent).toBe("Start match");

        expect(root.querySelector("[data-setup-section='players']")).not.toBeNull();
        expect(root.querySelectorAll("[data-setup-section='map']").length).toBeGreaterThanOrEqual(2);
        expect(root.querySelectorAll("[data-setup-section='rules']").length).toBeGreaterThanOrEqual(2);

        const tabs = [...root.querySelectorAll(".skirmish-phone-tabs [role='tab']")];
        expect(tabs.map((t) => t.textContent)).toEqual(["Players", "Map", "Rules"]);

        tabs[1].click();
        expect(root.dataset.phonePage).toBe("map");
        expect(root.querySelector(".skirmish-preset-wrap button")).not.toBeNull();
        expect(root.querySelector(".skirmish-footer .ui-button--primary").textContent).toBe("Start match");

        tabs[2].click();
        expect(root.dataset.phonePage).toBe("rules");
        expect(root.querySelector(".skirmish-preset-wrap button")).not.toBeNull();

        // Hide and recreate to verify keepPlace remembers the active phone page.
        screen.destroy();
        const reopened = new SkirmishSetupScreen(setup, {
            factions: [{ id: "factionA", name: "UNCC" }],
            mapSizes: [{ maxPlayers: 2, tiles: 128 }],
            onStart
        });
        reopened.show();
        expect(document.getElementById("skirmish-setup-screen").dataset.phonePage).toBe("rules");
        reopened.destroy();
    });

    test("MapEditorScreen shows larger-screen notice on phone with Back button wired to onBack", () => {
        const onBack = jest.fn();
        const editor = new MapEditorScreen({ onBack });
        editor.show();

        const notice = document.querySelector(".maped-phone-notice");
        expect(notice).not.toBeNull();
        expect(notice.textContent).toMatch(/larger screen/i);
        const backBtn = document.getElementById("editor-phone-back-btn");
        expect(backBtn).not.toBeNull();
        expect(document.activeElement).toBe(backBtn);
        backBtn.click();
        expect(onBack).toHaveBeenCalledTimes(1);
        editor.destroy();
    });
});

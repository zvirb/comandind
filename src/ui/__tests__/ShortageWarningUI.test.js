/**
 * UI tests for EC52: AlertFeed resource icon & help text, ResourceBar pulsing
 * shortage chip, jump-and-select via click & Space, and SettingsScreen dropdown.
 */

import { AlertFeed } from "../AlertFeed.js";
import { AlertManager } from "../alertModel.js";
import { ResourceBar } from "../ResourceBar.js";
import { SettingsScreen } from "../SettingsScreen.js";
import { createSettings, loadSettings } from "../settingsStore.js";
import { MatchShortcuts } from "../../scenes/matchShortcuts.js";

function createMockStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v))
    };
}

describe("EC52: Shortage warning UI & settings", () => {
    afterEach(() => {
        document.body.replaceChildren();
    });

    test("AlertFeed displays icon, title, count detail, help text, and jumps + selects stopped entities", () => {
        const manager = new AlertManager({ now: () => 1000 });
        manager.upsertShortage({
            key: "1:diesel",
            title: "Low on diesel",
            detail: "3 vehicles stopped.",
            help: "Build an oil rig or trade for diesel.",
            iconId: "res-diesel",
            x: 480,
            y: 320,
            entityIds: [11, 12, 13],
            warningId: "low-diesel",
            severity: "warn"
        });
        const onJump = jest.fn();
        const feed = new AlertFeed({ onJump });
        feed.render(manager.getVisible());

        const toast = document.querySelector(".alert-toast");
        expect(toast.querySelector(".alert-toast__icon")).toBeTruthy();
        expect(toast.querySelector(".alert-toast__title").textContent).toBe("Low on diesel");
        expect(toast.querySelector(".alert-toast__detail").textContent).toBe("3 vehicles stopped.");
        expect(toast.querySelector(".alert-toast__help").textContent).toBe("Build an oil rig or trade for diesel.");

        // Updating count edits the same toast in place without creating a second toast
        manager.upsertShortage({
            key: "1:diesel",
            title: "Low on diesel",
            detail: "5 vehicles stopped.",
            help: "Build an oil rig or trade for diesel.",
            iconId: "res-diesel",
            x: 480,
            y: 320,
            entityIds: [11, 12, 13, 14, 15],
            warningId: "low-diesel",
            severity: "warn"
        });
        feed.render(manager.getVisible());
        expect(document.querySelectorAll(".alert-toast")).toHaveLength(1);
        expect(document.querySelector(".alert-toast__detail").textContent).toBe("5 vehicles stopped.");

        document.querySelector(".alert-toast__main").click();
        expect(onJump).toHaveBeenCalledWith(
            { x: 480, y: 320 },
            expect.objectContaining({ entityIds: [11, 12, 13, 14, 15] })
        );
        feed.destroy();
    });

    test("ResourceBar keeps shorted resource visible with pulsing .is-shortage class and marks low power bar", () => {
        const bar = new ResourceBar({
            resources: {
                food: { name: "Food", tier: 1, color: "#eab308" },
                diesel: { name: "Crude Diesel", tier: 2, color: "#d97706" }
            }
        });
        bar.update({
            pool: { food: 40, diesel: 0 },
            techTier: 1,
            power: {
                local: { text: "40 / 20", fill: 1, state: "low" },
                global: { text: "40 / 20", fill: 1, state: "low" }
            },
            shortageResources: new Set(["diesel", "power"])
        });

        const dieselChip = bar.chips.diesel.btn;
        expect(dieselChip.hidden).toBe(false);
        expect(dieselChip.classList.contains("is-shortage")).toBe(true);
        expect(bar.powerBar.classList.contains("is-shortage")).toBe(true);
        bar.destroy();
    });

    test("MatchShortcuts Space key jumps to shortage alert and selects stopped entities", () => {
        const camera = { targetX: 0, targetY: 0, screenWidth: 800, screenHeight: 600, sidebarWidthPx: 0, scale: 1, centerOn: jest.fn(), setPosition: jest.fn() };
        const selectEntitiesByIds = jest.fn();
        const scene = { world: { simTimeMs: 1000 }, services: { camera }, selectEntitiesByIds, showNotice: jest.fn() };
        const shortcuts = new MatchShortcuts(scene);
        shortcuts.alert({ x: 300, y: 400, entityIds: [7, 8] });
        shortcuts.goToAlert();
        expect(camera.centerOn).toHaveBeenCalledWith(300, 400);
        expect(selectEntitiesByIds).toHaveBeenCalledWith([7, 8]);
    });

    test("SettingsScreen Sound tab persists Shortage warnings mode (voice / text / off)", () => {
        const storage = createMockStorage();
        expect(createSettings().sound.shortageWarnings).toBe("voice");
        const screen = new SettingsScreen({ storage, initialTab: "sound" });
        screen.show();
        const trigger = document.querySelector("button[aria-label^='Shortage warnings:']");
        expect(trigger).toBeTruthy();
        expect(trigger.getAttribute("aria-label")).toBe("Shortage warnings: Voice and text");
        screen.settings.sound.shortageWarnings = "text";
        screen.persistAndNotify();
        expect(loadSettings(storage).sound.shortageWarnings).toBe("text");
        screen.settings.sound.shortageWarnings = "off";
        screen.persistAndNotify();
        expect(loadSettings(storage).sound.shortageWarnings).toBe("off");
        screen.destroy();
    });
});

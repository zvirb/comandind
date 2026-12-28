/**
 * Persistence and interaction tests for UI09: Settings screen & store.
 */

import { AUDIO_STORAGE_KEY, DEFAULT_BUS_VOLUMES, loadAudioSettings } from "../../audio/audioSettings.js";
import {
    DEFAULT_HOTKEYS,
    SETTINGS_STORAGE_KEY,
    createSettings,
    loadSettings,
    rebindHotkey,
    resetSettingsSection,
    saveSettings,
    swapHotkeys
} from "../settingsStore.js";
import { SettingsScreen } from "../SettingsScreen.js";

function createMockStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v)),
        map
    };
}

describe("settingsStore (UI09)", () => {
    test("sanitizes, clamps, persists, and recovers cleanly from corrupt JSON", () => {
        const storage = createMockStorage();
        const custom = createSettings({
            controls: { scrollSpeed: 99, edgeScroll: false },
            sound: { muted: true, volumes: { master: 0.4, music: -2, effects: 0.9 } },
            display: { uiScale: 1.25, quality: "medium", showFps: true },
            accessibility: { reducedMotion: true, colorVision: "deuteranopia" }
        });
        expect(custom.controls.scrollSpeed).toBe(2);
        expect(custom.sound.volumes.music).toBe(0);
        expect(custom.display.uiScale).toBe(1.25);

        expect(saveSettings(custom, storage)).toBe(true);
        const reloaded = loadSettings(storage);
        expect(reloaded).toEqual(custom);

        // Mirrors sound settings into AU01 AudioEngine storage key
        const audio = loadAudioSettings(storage);
        expect(audio.muted).toBe(true);
        expect(audio.volumes.master).toBe(0.4);
        expect(audio.volumes.effects).toBe(0.9);
        expect(storage.getItem(AUDIO_STORAGE_KEY)).toBeTruthy();

        // Corrupt JSON falls back cleanly to defaults
        storage.setItem(SETTINGS_STORAGE_KEY, "{not-valid-json");
        const recovered = loadSettings(storage);
        expect(recovered.controls.scrollSpeed).toBe(1);
        expect(recovered.sound.volumes).toEqual(DEFAULT_BUS_VOLUMES);
    });

    test("detects hotkey conflicts without overwriting and swaps cleanly", () => {
        const settings = createSettings();
        const conflict = rebindHotkey(settings, "stop", DEFAULT_HOTKEYS.pause);
        expect(conflict).toEqual({ ok: false, conflict: "pause", keyCode: DEFAULT_HOTKEYS.pause });
        expect(settings.hotkeys.stop).toBe(DEFAULT_HOTKEYS.stop);

        swapHotkeys(settings, "stop", "pause");
        expect(settings.hotkeys.stop).toBe(DEFAULT_HOTKEYS.pause);
        expect(settings.hotkeys.pause).toBe(DEFAULT_HOTKEYS.stop);

        const ok = rebindHotkey(settings, "attackMove", "Shift+KeyZ");
        expect(ok.ok).toBe(true);
        expect(settings.hotkeys.attackMove).toBe("Shift+KeyZ");

        const reset = resetSettingsSection(settings, "hotkeys");
        expect(reset.hotkeys).toEqual(DEFAULT_HOTKEYS);
    });
});

describe("SettingsScreen DOM (UI09, DS21)", () => {
    afterEach(() => {
        document.body.replaceChildren();
        document.documentElement.style.fontSize = "";
        delete document.documentElement.dataset.motion;
    });

    test("persists sliders, applies UI scale, handles hotkey conflict swap, and closes on Escape", () => {
        const storage = createMockStorage();
        const onClose = jest.fn();
        const screen = new SettingsScreen({ storage, onClose });
        screen.show();

        // Focus starts on Done button (DS21)
        const doneBtn = [...document.querySelectorAll("button")].find((b) => b.textContent === "Done");
        expect(document.activeElement).toBe(doneBtn);

        // Adjust scroll speed slider -> persists
        const scrollSlider = document.querySelector("input[aria-label='Scroll speed']");
        scrollSlider.value = "150";
        scrollSlider.dispatchEvent(new Event("input"));
        expect(loadSettings(storage).controls.scrollSpeed).toBe(1.5);

        // Switch to Sound tab and adjust music volume
        const soundTab = [...document.querySelectorAll("[role='tab']")].find((t) => t.textContent === "Sound");
        soundTab.click();
        const musicSlider = document.querySelector("input[aria-label='Music volume']");
        musicSlider.value = "40";
        musicSlider.dispatchEvent(new Event("input"));
        expect(loadSettings(storage).sound.volumes.music).toBe(0.4);
        expect(loadAudioSettings(storage).volumes.music).toBe(0.4);

        // Switch to Hotkeys tab, rebind Stop to KeyP (conflicts with Pause), then Swap
        const hotkeysTab = [...document.querySelectorAll("[role='tab']")].find((t) => t.textContent === "Hotkeys");
        hotkeysTab.click();
        const stopBtn = document.querySelector("[data-action='stop'] button");
        stopBtn.click();
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "p", code: "KeyP", cancelable: true }));
        expect(document.querySelector(".settings-conflict-bar")).not.toBeNull();
        const swapBtn = [...document.querySelectorAll(".settings-conflict-bar button")].find((b) => b.textContent === "Swap");
        swapBtn.click();
        expect(loadSettings(storage).hotkeys.stop).toBe("KeyP");
        expect(loadSettings(storage).hotkeys.pause).toBe("KeyS");

        // Switch to Display tab and change UI scale -> updates root font size
        const displayTab = [...document.querySelectorAll("[role='tab']")].find((t) => t.textContent === "Display");
        displayTab.click();
        const scaleBtn = document.querySelector("button[aria-label^='Interface size']");
        scaleBtn.click();
        const scale125 = [...document.querySelectorAll("ul[aria-label='Interface size'] li")].find((li) => li.textContent === "125%");
        scale125.click();
        expect(document.documentElement.style.fontSize).toBe("20px");
        expect(loadSettings(storage).display.uiScale).toBe(1.25);

        // Escape closes settings
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
        expect(onClose).toHaveBeenCalledTimes(1);

        screen.destroy();
    });
});

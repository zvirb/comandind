/**
 * UI60 tests: pointer + viewport device classification, live finger/mouse
 * switching without jumping layout, synthetic post-tap mouse filtering,
 * turning/resizing, Controls: Automatic/Touch/Mouse setting, and replacing
 * old user-agent guesses in UIManager and BrowserCompatibilityChecker.
 */

import {
    CONTROL_MODES,
    classifyDeviceLayout,
    createDeviceProfile,
    installDeviceProfile,
    resolveActiveControls,
    sanitizeControlMode
} from "../deviceProfile.js";
import { BrowserCompatibilityChecker } from "../../rendering/BrowserCompatibilityChecker.js";
import { SettingsScreen } from "../../ui/SettingsScreen.js";
import { UIManager } from "../../ui/UIManager.js";
import { createSettings, loadSettings, saveSettings } from "../../ui/settingsStore.js";

function makeFakeWindow({
    coarse = false,
    width = 1280,
    height = 720,
    withPointerEvent = false
} = {}) {
    const listeners = new Map();
    const mediaListeners = new Set();
    let currentCoarse = coarse;
    const coarseMql = {
        get matches() { return currentCoarse; },
        media: "(pointer: coarse)",
        addEventListener(type, fn) { if (type === "change") mediaListeners.add(fn); },
        removeEventListener(type, fn) { if (type === "change") mediaListeners.delete(fn); }
    };
    const root = { dataset: {} };
    const doc = { documentElement: root };
    const win = {
        innerWidth: width,
        innerHeight: height,
        screen: { width, height },
        document: doc,
        matchMedia: (q) => (q === "(pointer: coarse)" ? coarseMql : { matches: false, addEventListener() {}, removeEventListener() {} }),
        addEventListener(type, fn) {
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type).add(fn);
        },
        removeEventListener(type, fn) {
            listeners.get(type)?.delete(fn);
        },
        dispatch(type, event = {}) {
            for (const fn of [...(listeners.get(type) || [])]) fn(event);
        },
        setCoarse(next) {
            currentCoarse = Boolean(next);
            for (const fn of [...mediaListeners]) fn({ matches: currentCoarse });
        },
        resize(nextW, nextH) {
            win.innerWidth = nextW;
            win.innerHeight = nextH;
            win.screen.width = nextW;
            win.screen.height = nextH;
            win.dispatch("resize", {});
        }
    };
    if (withPointerEvent) {
        win.PointerEvent = class PointerEvent {};
    }
    return { win, doc, root };
}

function makeMockStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v)),
        map
    };
}

describe("UI60 device classification and live profile", () => {
    test("classifies computer, tablet, and phone strictly by pointer precision and short side", () => {
        expect(classifyDeviceLayout({ coarse: false, width: 390, height: 844 })).toBe("computer");
        expect(classifyDeviceLayout({ coarse: false, width: 1280, height: 720 })).toBe("computer");
        expect(classifyDeviceLayout({ coarse: true, width: 1024, height: 768 })).toBe("tablet");
        expect(classifyDeviceLayout({ coarse: true, width: 768, height: 1024 })).toBe("tablet");
        expect(classifyDeviceLayout({ coarse: true, width: 600, height: 960 })).toBe("tablet");
        expect(classifyDeviceLayout({ coarse: true, width: 863, height: 360 })).toBe("phone");
        expect(classifyDeviceLayout({ coarse: true, width: 390, height: 844 })).toBe("phone");
        expect(classifyDeviceLayout({ coarse: true, width: 599, height: 1200 })).toBe("phone");
    });

    test("never trusts navigator.userAgent for layout or UIManager/BrowserCompatibilityChecker", () => {
        const uaSpy = jest.spyOn(navigator, "userAgent", "get");
        const mmOrig = window.matchMedia;
        try {
            uaSpy.mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile");
            window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
            const checker = new BrowserCompatibilityChecker();
            expect(checker.isMobile()).toBe(false);
            expect(UIManager.prototype.detectMobile()).toBe(false);

            uaSpy.mockReturnValue("Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
            const fake = makeFakeWindow({ coarse: true, width: 1024, height: 768 });
            const profile = createDeviceProfile({ win: fake.win, doc: fake.doc });
            expect(profile.getLayout()).toBe("tablet");
            expect(profile.getControls()).toBe("touch");
            profile.destroy();

            window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
            expect(checker.isMobile()).toBe(true);
            expect(UIManager.prototype.detectMobile()).toBe(true);
        } finally {
            uaSpy.mockRestore();
            window.matchMedia = mmOrig;
        }
    });

    test("switches controls immediately between finger and mouse while keeping layout fixed", () => {
        let clock = 1000;
        const { win, doc, root } = makeFakeWindow({ coarse: true, width: 1024, height: 768, withPointerEvent: true });
        const profile = createDeviceProfile({ win, doc, now: () => clock });
        const seen = [];
        profile.subscribe((state) => seen.push(state));

        expect(profile.getLayout()).toBe("tablet");
        expect(profile.getControls()).toBe("touch");
        expect(root.dataset.layout).toBe("tablet");
        expect(root.dataset.controls).toBe("touch");

        // Real mouse pointer switches controls to mouse without altering layout.
        win.dispatch("pointermove", { pointerType: "mouse", clientX: 400, clientY: 300 });
        expect(profile.getControls()).toBe("mouse");
        expect(profile.getLayout()).toBe("tablet");
        expect(root.dataset.controls).toBe("mouse");
        expect(seen).toHaveLength(1);

        // Finger switches immediately back to touch.
        win.dispatch("touchstart", { touches: [{ clientX: 120, clientY: 200 }] });
        expect(profile.getControls()).toBe("touch");
        expect(profile.getLayout()).toBe("tablet");
        expect(seen).toHaveLength(2);

        // Synthetic post-tap mouse events are ignored (even after 800 ms when PointerEvent exists).
        win.dispatch("mousemove", { clientX: 122, clientY: 201 });
        expect(profile.getControls()).toBe("touch");
        win.dispatch("mousemove", { clientX: 0, clientY: 0 });
        expect(profile.getControls()).toBe("touch");
        clock += 2000;
        win.dispatch("mousemove", { clientX: 500, clientY: 300 });
        expect(profile.getControls()).toBe("touch");
        win.dispatch("pointermove", { pointerType: "mouse", clientX: 500, clientY: 300, sourceCapabilities: { firesTouchEvents: true } });
        expect(profile.getControls()).toBe("touch");

        // Real pointermove mouse event after touch switches back cleanly.
        win.dispatch("pointermove", { pointerType: "mouse", clientX: 520, clientY: 310 });
        expect(profile.getControls()).toBe("mouse");
        expect(seen).toHaveLength(3);
        profile.destroy();
    });

    test("updates orientation and layout when rotating or crossing the 600 px short side", () => {
        const { win, doc } = makeFakeWindow({ coarse: true, width: 863, height: 360 });
        const profile = createDeviceProfile({ win, doc });
        const events = [];
        profile.subscribe((s) => events.push({ layout: s.layout, orientation: s.orientation }));

        expect(profile.getState()).toMatchObject({ layout: "phone", orientation: "landscape", controls: "touch" });
        win.resize(360, 863);
        expect(profile.getState()).toMatchObject({ layout: "phone", orientation: "portrait" });
        win.resize(720, 863);
        expect(profile.getState()).toMatchObject({ layout: "tablet", orientation: "portrait" });
        win.setCoarse(false);
        expect(profile.getState()).toMatchObject({ layout: "computer", controls: "mouse" });
        expect(events).toEqual([
            { layout: "phone", orientation: "portrait" },
            { layout: "tablet", orientation: "portrait" },
            { layout: "computer", orientation: "portrait" }
        ]);
        profile.destroy();
    });

    test("blocks contextmenu on game canvas under touch controls only", () => {
        const { win, doc } = makeFakeWindow({ coarse: true, width: 863, height: 360 });
        const profile = createDeviceProfile({ win, doc });
        const preventCanvas = jest.fn();
        win.dispatch("contextmenu", { target: { tagName: "CANVAS" }, preventDefault: preventCanvas });
        expect(preventCanvas).toHaveBeenCalledTimes(1);

        const preventInput = jest.fn();
        win.dispatch("contextmenu", { target: { tagName: "INPUT" }, preventDefault: preventInput });
        expect(preventInput).not.toHaveBeenCalled();

        profile.setSetting("mouse");
        const preventMouse = jest.fn();
        win.dispatch("contextmenu", { target: { tagName: "CANVAS" }, preventDefault: preventMouse });
        expect(preventMouse).not.toHaveBeenCalled();
        profile.destroy();
    });

    test("Controls preference supports Automatic, Touch, Mouse and persists via settingsStore & SettingsScreen", () => {
        expect(CONTROL_MODES).toEqual(["auto", "touch", "mouse"]);
        expect(sanitizeControlMode("invalid")).toBe("auto");
        expect(resolveActiveControls({ setting: "touch", lastInput: "mouse", coarse: false })).toBe("touch");
        expect(resolveActiveControls({ setting: "mouse", lastInput: "touch", coarse: true })).toBe("mouse");
        expect(resolveActiveControls({ setting: "auto", lastInput: null, coarse: true })).toBe("touch");
        expect(resolveActiveControls({ setting: "auto", lastInput: "mouse", coarse: true })).toBe("mouse");

        const storage = makeMockStorage();
        const saved = createSettings({ controls: { mode: "touch" } });
        expect(saveSettings(saved, storage)).toBe(true);
        expect(loadSettings(storage).controls.mode).toBe("touch");

        const profile = installDeviceProfile({ win: window, doc: document, setting: "auto" });
        const screen = new SettingsScreen({ storage, initialTab: "controls", doc: document });
        try {
            screen.show();
            const controlsBtn = document.querySelector('button[aria-label^="Controls:"]');
            expect(controlsBtn).toBeTruthy();
            expect(controlsBtn.textContent).toContain("Touch");

            controlsBtn.click();
            const mouseOpt = [...document.querySelectorAll('li[role="option"]')].find((li) => li.textContent === "Mouse");
            expect(mouseOpt).toBeTruthy();
            mouseOpt.click();
            expect(loadSettings(storage).controls.mode).toBe("mouse");
            expect(profile.getSetting()).toBe("mouse");
            expect(profile.getControls()).toBe("mouse");
            expect(document.documentElement.dataset.controls).toBe("mouse");

            const resetBtn = [...document.querySelectorAll("button")].find((b) => b.textContent === "Reset this page");
            resetBtn.click();
            document.getElementById("settings-reset-confirm").click();
            expect(loadSettings(storage).controls.mode).toBe("auto");
            expect(profile.getSetting()).toBe("auto");
        } finally {
            screen.destroy();
        }
    });
});

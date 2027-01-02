/**
 * UI62 / DS30 section 5 unit tests: phone HUD geometry, coverage shares,
 * panel locking, priority resources, hold-for-hint without hotkeys, fullscreen
 * + landscape + wake lock session helpers, Army/Box strip controls, and
 * phone actions / stocks drawer.
 */

import { jest } from "@jest/globals";
import { KeyMap } from "../../core/keyMap.js";
import { MatchWakeLock, enterPhoneMatchDisplay } from "../../core/phoneMatchSession.js";
import { CardStrip } from "../CardStrip.js";
import { InGameMenu } from "../InGameMenu.js";
import { PanelManager } from "../PanelManager.js";
import { ResourceBar } from "../ResourceBar.js";
import {
    PANEL_STORAGE_KEY,
    computeHudCoverageShare,
    defaultPanelRect,
    phonePanelRect,
    rectsOverlap
} from "../panelLayout.js";
import { selectPhoneTopResources } from "../resourceVisibility.js";
import { HOLD_HINT_DELAY_MS, installTouchHoldHints, stripKeyHints } from "../touchHoldHint.js";

function flushMicrotasks() {
    return new Promise((resolve) => setTimeout(resolve, 0));
}

afterEach(() => {
    delete document.documentElement.dataset.layout;
    delete document.documentElement.dataset.controls;
    document.body.replaceChildren();
    jest.useRealTimers();
    jest.restoreAllMocks();
    localStorage.clear();
});

describe("phonePanelRect & HUD coverage shares (UI62)", () => {
    const viewports = [
        [863, 360],
        [740, 360],
        [412, 839],
        [360, 640]
    ];

    test.each(viewports)("keeps all phone panels on-screen, non-overlapping, and under 20%% idle / 45%% open at %dx%d", (vw, vh) => {
        const bar = phonePanelRect("resource-bar", vw, vh);
        const map = phonePanelRect("map", vw, vh);
        const alerts = phonePanelRect("alerts", vw, vh);
        const strip = phonePanelRect("strip", vw, vh);
        const card = phonePanelRect("card", vw, vh);

        for (const r of [bar, map, alerts, strip, card]) {
            expect(r.x).toBeGreaterThanOrEqual(0);
            expect(r.y).toBeGreaterThanOrEqual(0);
            expect(r.x + r.width).toBeLessThanOrEqual(vw);
            expect(r.y + r.height).toBeLessThanOrEqual(vh);
        }

        // Top-left bar never overlaps radar or alert
        expect(rectsOverlap(bar, map)).toBe(false);
        expect(rectsOverlap(bar, alerts)).toBe(false);
        expect(rectsOverlap(alerts, map)).toBe(false);
        expect(rectsOverlap(strip, alerts)).toBe(false);

        if (vw >= vh) {
            // Landscape: strip (bottom-left) and card (bottom-right) sit side by side
            expect(rectsOverlap(strip, card)).toBe(false);
            expect(rectsOverlap(card, map)).toBe(false);
        }

        const idleShare = computeHudCoverageShare([bar, map, strip], vw, vh);
        const openRects = vw >= vh ? [bar, map, strip, card] : [bar, map, card];
        const openShare = computeHudCoverageShare(openRects, vw, vh);

        expect(idleShare).toBeLessThanOrEqual(0.20);
        expect(openShare).toBeLessThanOrEqual(0.45);
    });

    test("clamps phone panels inside safe-area notch insets", () => {
        const insets = { top: 24, right: 32, bottom: 20, left: 32 };
        const bar = phonePanelRect("resource-bar", 863, 360, insets);
        const map = phonePanelRect("map", 863, 360, insets);
        const strip = phonePanelRect("strip", 863, 360, insets);

        expect(bar.x).toBeGreaterThanOrEqual(36);
        expect(bar.y).toBeGreaterThanOrEqual(28);
        expect(map.x + map.width).toBeLessThanOrEqual(863 - 36);
        expect(strip.y + strip.height).toBeLessThanOrEqual(360 - 24);
    });

    test("keeps desktop 1280x720 defaultPanelRect unchanged", () => {
        const bar = defaultPanelRect("resource-bar", 1280, 720, 1);
        expect(bar.height).toBe(32);
        expect(bar.y).toBe(4);
    });

    test("PanelManager locks drag/resize/close and leaves localStorage untouched on phone", () => {
        document.documentElement.dataset.layout = "phone";
        const win = { innerWidth: 863, innerHeight: 360, addEventListener: jest.fn(), removeEventListener: jest.fn() };
        const pm = new PanelManager({ storage: localStorage, win, doc: document });
        const mapEl = document.createElement("div");
        const barEl = document.createElement("div");
        pm.register({ id: "map", element: mapEl, closable: true, resizable: true });
        pm.register({ id: "resource-bar", element: barEl, closable: false, resizable: false });

        const beforeMap = pm.getPanelState("map").rect;
        pm.beginDrag("map");
        pm.moveDrag("map", -200, 100);
        pm.endDrag("map");
        pm.beginResize("map");
        pm.moveResize("map", 120, 120);
        pm.endResize("map");
        pm.nudgePanel("map", -50, 50);
        expect(pm.closePanel("map")).toBe(false);
        expect(pm.getPanelState("map").rect).toEqual(beforeMap);
        expect(pm.getPanelState("map").pinned).toBe(true);
        expect(localStorage.getItem(PANEL_STORAGE_KEY)).toBeNull();
        pm.destroy();
    });
});

describe("selectPhoneTopResources (UI62)", () => {
    test("picks at most four resources and puts shortages first", () => {
        const items = [
            { id: "food", visible: true, unlocked: true, stock: 100 },
            { id: "concrete", visible: true, unlocked: true, stock: 120 },
            { id: "steel", visible: true, unlocked: true, stock: 90 },
            { id: "diesel", visible: true, unlocked: true, stock: 40 },
            { id: "crystal", visible: true, unlocked: true, stock: 50 },
            { id: "copper", visible: true, unlocked: true, stock: 20 }
        ];
        const top = selectPhoneTopResources({
            items,
            pool: { food: 100, concrete: 120, steel: 90, diesel: 40, crystal: 50, copper: 20 },
            shortageSet: new Set(["copper", "crystal"]),
            maxCount: 4
        });
        expect(top).toHaveLength(4);
        expect(top.slice(0, 2)).toEqual(["crystal", "copper"]);
        expect(top.slice(2)).toEqual(["concrete", "steel"]);
    });
});

describe("touchHoldHint & key-free hints (UI62)", () => {
    test("stripKeyHints strips hotkeys and rewrites mouse words", () => {
        expect(stripKeyHints("Power range (O)")).toBe("Power range");
        expect(stripKeyHints("Open match menu (Esc)")).toBe("Open match menu");
        expect(stripKeyHints("Barracks — right-click or press × to cancel")).toBe("Barracks — Tap × to cancel");
        expect(stripKeyHints("Base 1. Double click to go there")).toBe("Base 1. Tap twice to go there");
    });

    test("KeyMap.hint omits shortcut suffix when touch or phone is active", () => {
        const km = new KeyMap();
        expect(km.hint("Power range", "powerRange")).toMatch(/\(O\)/);
        document.documentElement.dataset.controls = "touch";
        expect(km.hint("Power range", "powerRange")).toBe("Power range");
        delete document.documentElement.dataset.controls;
        document.documentElement.dataset.layout = "phone";
        expect(km.hint("Power range", "powerRange")).toBe("Power range");
    });

    test("shows floating hint after 500 ms hold and suppresses click, cancels on drag > 12 px", () => {
        jest.useFakeTimers();
        const btn = document.createElement("button");
        btn.type = "button";
        btn.title = "Open match menu (Esc)";
        const onClick = jest.fn();
        btn.addEventListener("click", onClick);
        document.body.appendChild(btn);

        const hints = installTouchHoldHints({ root: document.body, doc: document, win: window });

        // Hold for 500 ms -> tooltip visible, key hint stripped, click suppressed
        btn.dispatchEvent(new Event("touchstart", { bubbles: true }));
        const touchStart = Object.assign(new Event("touchstart", { bubbles: true }), {
            touches: [{ identifier: 1, clientX: 40, clientY: 40 }]
        });
        btn.dispatchEvent(touchStart);
        jest.advanceTimersByTime(HOLD_HINT_DELAY_MS - 1);
        expect(document.getElementById("touch-hold-tip").hidden).toBe(true);
        jest.advanceTimersByTime(1);
        expect(document.getElementById("touch-hold-tip").hidden).toBe(false);
        expect(document.getElementById("touch-hold-tip").textContent).toBe("Open match menu");

        btn.dispatchEvent(new Event("touchend", { bubbles: true }));
        btn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
        expect(onClick).not.toHaveBeenCalled();

        // Moving > 12 px cancels timer before 500 ms
        hints.hide();
        btn.dispatchEvent(Object.assign(new Event("touchstart", { bubbles: true }), {
            touches: [{ identifier: 2, clientX: 40, clientY: 40 }]
        }));
        window.dispatchEvent(Object.assign(new Event("touchmove", { bubbles: true }), {
            touches: [{ identifier: 2, clientX: 70, clientY: 40 }]
        }));
        jest.advanceTimersByTime(HOLD_HINT_DELAY_MS + 100);
        expect(document.getElementById("touch-hold-tip").hidden).toBe(true);

        hints.destroy();
    });
});

describe("phoneMatchSession fullscreen, orientation lock & wake lock (UI62)", () => {
    test("requests fullscreen and landscape lock on phone, fails silently on refusal", async () => {
        const requestFullscreen = jest.fn(() => Promise.reject(new Error("denied")));
        const lock = jest.fn(() => Promise.reject(new Error("not supported")));
        const doc = { documentElement: { requestFullscreen }, fullscreenElement: null };
        const win = {
            innerWidth: 360,
            innerHeight: 640,
            matchMedia: () => ({ matches: true }),
            screen: { orientation: { lock } }
        };
        const res = enterPhoneMatchDisplay({ doc, win });
        expect(res).toEqual({ fullscreen: true, locked: true });
        await flushMicrotasks();
        expect(requestFullscreen).toHaveBeenCalledWith({ navigationUI: "hide" });
        expect(lock).toHaveBeenCalledWith("landscape");
    });

    test("does not request fullscreen or lock on desktop", () => {
        const requestFullscreen = jest.fn();
        const lock = jest.fn();
        const doc = { documentElement: { requestFullscreen }, fullscreenElement: null };
        const win = {
            innerWidth: 1280,
            innerHeight: 720,
            matchMedia: () => ({ matches: false }),
            screen: { orientation: { lock } }
        };
        expect(enterPhoneMatchDisplay({ doc, win })).toEqual({ fullscreen: false, locked: false });
        expect(requestFullscreen).not.toHaveBeenCalled();
        expect(lock).not.toHaveBeenCalled();
    });

    test("MatchWakeLock acquires, re-acquires when returning visible, and releases on destroy", async () => {
        const listeners = new Map();
        const release = jest.fn(() => Promise.resolve());
        const sentinel = {
            release,
            addEventListener: jest.fn((evt, fn) => listeners.set(evt, fn)),
            removeEventListener: jest.fn()
        };
        const doc = new EventTarget();
        doc.hidden = false;
        const nav = { wakeLock: { request: jest.fn(() => Promise.resolve(sentinel)) } };

        const lock = new MatchWakeLock({ doc, nav });
        expect(await lock.acquire()).toBe(true);
        expect(nav.wakeLock.request).toHaveBeenCalledTimes(1);

        // Simulate OS dropping wake lock on background then returning visible
        listeners.get("release")?.();
        doc.hidden = false;
        doc.dispatchEvent(new Event("visibilitychange"));
        await flushMicrotasks();
        expect(nav.wakeLock.request).toHaveBeenCalledTimes(2);

        lock.destroy();
        expect(release).toHaveBeenCalled();
    });
});

describe("ResourceBar, CardStrip & InGameMenu phone controls (UI62)", () => {
    test("ResourceBar marks 4 phone-top chips, renders stocks summary, and toggles actions popover", () => {
        const onTogglePause = jest.fn();
        const onReport = jest.fn();
        const onOpenMenu = jest.fn();
        const bar = new ResourceBar({
            resources: {
                food: { name: "Food", color: "#eab308" },
                concrete: { name: "Concrete", color: "#94a3b8" },
                steel: { name: "Steel", color: "#64748b" },
                diesel: { name: "Diesel", color: "#d97706" },
                crystal: { name: "Blueglass", color: "#38bdf8" }
            },
            onTogglePause,
            onReport,
            onOpenMenu,
            hideOrderBar: true
        });
        bar.update({
            pool: { food: 10, concrete: 20, steel: 30, diesel: 40, crystal: 50 },
            power: { local: { text: "10 / 20", fill: 0.5, state: "ok" }, global: { text: "10 / 20", fill: 0.5, state: "ok" } },
            armyCount: 7,
            simTimeSeconds: 95,
            shortageResources: ["crystal"]
        });

        const topChips = [...bar.barEl.querySelectorAll(".resource-bar__chip[data-phone-top=\"true\"]")];
        expect(topChips).toHaveLength(4);
        expect(topChips.map((el) => el.dataset.resourceId)).toContain("crystal");
        expect(document.getElementById("phone-stocks-summary").textContent).toContain("Power: 10/20");
        expect(document.getElementById("phone-stocks-summary").textContent).toContain("Army: 7");

        bar.phoneActionsBtn.click();
        expect(document.getElementById("phone-actions-menu").hidden).toBe(false);
        document.getElementById("phone-menu-pause-btn").click();
        expect(onTogglePause).toHaveBeenCalledTimes(1);
        expect(document.getElementById("phone-actions-menu").hidden).toBe(true);
        bar.destroy();
    });

    test("on a phone the strip and the open card count as covered, not the frame that isn't there (UI100)", () => {
        document.documentElement.dataset.layout = "phone";
        const win = { innerWidth: 863, innerHeight: 360, addEventListener: jest.fn(), removeEventListener: jest.fn() };
        const pm = new PanelManager({ storage: localStorage, win, doc: document });
        const dock = document.createElement("div");
        dock.innerHTML = "<div class=\"card-strip\"></div><div class=\"base-panel\" hidden></div>";
        const at = { x: 4, y: 308, width: 620, height: 48 };
        dock.children[0].getBoundingClientRect = () => at;
        dock.children[1].getBoundingClientRect = () => ({ x: 0, y: 0, width: 0, height: 0 });
        pm.register({ id: "build", element: dock, closable: true, resizable: true });
        expect(pm.coveredRects()).toEqual([at]);
        document.documentElement.dataset.layout = "computer";
        expect(pm.coveredRects()).toEqual([pm.getPanelState("build").rect]);
        pm.destroy();
    });

    test("CardStrip includes Army and Box buttons with live state updates", () => {
        const onArmy = jest.fn();
        const onBox = jest.fn();
        const strip = new CardStrip({ kinds: [{ id: "base" }], onOpen: jest.fn(), onArmy, onBox });
        strip.setArmyState({ count: 5, active: true });
        strip.setBoxArmed(true);
        expect(strip.armyBtn.getAttribute("aria-pressed")).toBe("true");
        expect(strip.armyBadge.textContent).toBe("5");
        expect(strip.boxBtn.getAttribute("aria-pressed")).toBe("true");
        strip.armyBtn.click();
        strip.boxBtn.click();
        expect(onArmy).toHaveBeenCalledTimes(1);
        expect(onBox).toHaveBeenCalledTimes(1);
    });

    test("InGameMenu omits extra battlefield window and Panels section on phone", () => {
        document.documentElement.dataset.layout = "phone";
        const menu = new InGameMenu({
            onOpenView: jest.fn(),
            getPanels: () => [{ id: "map", title: "Radar", closable: true, closed: false }],
            onTogglePanel: jest.fn(),
            onResetLayout: jest.fn()
        });
        menu.open();
        expect(document.getElementById("ingame-menu-view")).toBeNull();
        expect(document.querySelector(".ingame-menu__panels")).toBeNull();
        menu.destroy();
    });
});

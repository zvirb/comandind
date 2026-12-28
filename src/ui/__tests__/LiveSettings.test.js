/**
 * UI29 tests: every stored setting has a live reader, every active setting
 * takes effect immediately (controls, sound, display, accessibility, reset
 * confirmation, quality hidden), and every colour-vision palette stays
 * distinct and meets WCAG contrast without whole-screen CSS filters.
 */

import { Camera } from "../../core/Camera.js";
import { Entity } from "../../ecs/Entity.js";
import { HealthComponent, SelectableComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { SelectionSystem } from "../../ecs/SelectionSystem.js";
import { shouldShowHealthBar, getHealthBarColor } from "../../ecs/selectionMath.js";
import { teamColorEntryOfSide } from "../../game/players.js";
import {
    COLOR_VISION_PALETTES,
    applyTheme,
    contrast,
    getColorVisionMode,
    getResourceColors,
    getTeamColors,
    setColorVisionMode,
    themeCss
} from "../../theme/index.js";
import { PanelManager } from "../PanelManager.js";
import { ResourceBar } from "../ResourceBar.js";
import { SettingsScreen } from "../SettingsScreen.js";
import { drawMark } from "../minimapMarks.js";
import {
    COLOR_VISION_MODES,
    DEFERRED_SETTINGS,
    SETTING_READERS,
    createSettings,
    effectiveShapeCues,
    saveSettings,
    subscribeSettings
} from "../settingsStore.js";

function createMockStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v)),
        map
    };
}

function collectLeafPaths(obj, prefix = "") {
    const paths = [];
    for (const [k, v] of Object.entries(obj)) {
        const next = prefix ? `${prefix}.${k}` : k;
        if (v && typeof v === "object" && !Array.isArray(v)) {
            paths.push(...collectLeafPaths(v, next));
        } else {
            paths.push(next);
        }
    }
    return paths;
}

function openTab(label) {
    const tab = [...document.querySelectorAll("[role='tab']")].find((t) => t.textContent === label);
    expect(tab).toBeTruthy();
    tab.click();
}

function makeMockCtx() {
    const calls = [];
    return {
        calls,
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 1,
        lineJoin: "miter",
        beginPath: () => calls.push(["beginPath"]),
        closePath: () => calls.push(["closePath"]),
        moveTo: (...a) => calls.push(["moveTo", ...a]),
        lineTo: (...a) => calls.push(["lineTo", ...a]),
        rect: (...a) => calls.push(["rect", ...a]),
        arc: (...a) => calls.push(["arc", ...a]),
        fillRect: (...a) => calls.push(["fillRect", ...a]),
        fill: () => calls.push(["fill"]),
        stroke: () => calls.push(["stroke"])
    };
}

describe("UI29 settings coverage gate", () => {
    test("every stored setting leaf path has a live reader or explicit deferred owner", () => {
        const defaults = createSettings();
        const leaves = collectLeafPaths(defaults);
        const missing = [];
        for (const path of leaves) {
            if (path.startsWith("hotkeys.")) {
                if (!SETTING_READERS["hotkeys.*"]) missing.push(path);
                continue;
            }
            if (!SETTING_READERS[path] && !DEFERRED_SETTINGS[path]) {
                missing.push(path);
            }
        }
        expect(missing).toEqual([]);
    });

    test("every colour-vision palette has 8 unique team hues and passes WCAG contrast", () => {
        const css = themeCss();
        for (const mode of COLOR_VISION_MODES) {
            const pal = COLOR_VISION_PALETTES[mode];
            expect(pal).toBeDefined();
            expect(pal.teams).toHaveLength(8);
            const bases = new Set(pal.teams.map((t) => t.base.toLowerCase()));
            expect(bases.size).toBe(8);
            for (const team of pal.teams) {
                expect(contrast(team.base, "#0B0D10")).toBeGreaterThanOrEqual(3.0);
                expect(contrast(team.minimap, "#0B0D10")).toBeGreaterThanOrEqual(3.0);
            }
            expect(contrast(pal.status["status-hp-high"], pal.status["status-hp-track"])).toBeGreaterThanOrEqual(3.5);
            expect(contrast(pal.status["status-hp-mid"], pal.status["status-hp-track"])).toBeGreaterThanOrEqual(3.5);
            expect(contrast(pal.status["status-hp-low"], pal.status["status-hp-track"])).toBeGreaterThanOrEqual(3.5);
            if (mode !== "off") {
                expect(css).toContain(`[data-color-vision="${mode}"]`);
            }
        }
        // Never a whole-screen CSS filter
        expect(css).not.toMatch(/filter\s*:/);
    });
});

describe("UI29 live settings effects", () => {
    afterEach(() => {
        document.body.replaceChildren();
        document.documentElement.style.fontSize = "";
        delete document.documentElement.dataset.motion;
        delete document.documentElement.dataset.colorVision;
        setColorVisionMode("off");
    });

    test("controls settings update Camera speed, edge scroll, and live subscribers", () => {
        const storage = createMockStorage();
        const stage = { x: 0, y: 0, scale: { x: 1, y: 1 } };
        const camera = new Camera(stage, 1280, 720);
        const received = [];
        const unsub = subscribeSettings((s) => {
            received.push(s);
            camera.setScrollSpeedMultiplier(s.controls.scrollSpeed);
            camera.setEdgeScrollEnabled(s.controls.edgeScroll);
        });

        const screen = new SettingsScreen({ storage });
        screen.show();

        const speedSlider = document.querySelector("input[aria-label='Scroll speed']");
        speedSlider.value = "175";
        speedSlider.dispatchEvent(new Event("input"));
        expect(camera.scrollSpeedMultiplier).toBe(1.75);

        const edgeToggle = [...document.querySelectorAll("button[role='switch']")].find((b) => b.textContent.includes("Pan at screen edges"));
        edgeToggle.click();
        expect(camera.edgeScrollEnabled).toBe(false);

        const invertToggle = [...document.querySelectorAll("button[role='switch']")].find((b) => b.textContent.includes("Invert mouse wheel zoom"));
        invertToggle.click();
        expect(received.at(-1).controls.invertZoom).toBe(true);

        unsub();
        screen.destroy();
    });

    test("sound slider release plays a sample for that bus", () => {
        const storage = createMockStorage();
        const onVolumeSample = jest.fn();
        const screen = new SettingsScreen({ storage, onVolumeSample });
        screen.show();
        openTab("Sound");

        const effectsSlider = document.querySelector("input[aria-label='World effects']");
        effectsSlider.value = "65";
        effectsSlider.dispatchEvent(new Event("input"));
        expect(onVolumeSample).not.toHaveBeenCalled();

        effectsSlider.dispatchEvent(new Event("change"));
        expect(onVolumeSample).toHaveBeenCalledWith("effects");

        screen.destroy();
    });

    test("display tab hides Graphics quality, includes Full screen, and scales UI + PanelManager", () => {
        const storage = createMockStorage();
        const pm = new PanelManager({ storage, scale: 1 });
        const mapEl = document.createElement("div");
        document.body.appendChild(mapEl);
        pm.register({ id: "map", title: "Radar", element: mapEl, closable: true, resizable: true });
        const baseMapWidth = pm.getPanelState("map").rect.width;

        const unsub = subscribeSettings((s) => pm.setScale(s.display.uiScale));
        const screen = new SettingsScreen({ storage });
        screen.show();
        openTab("Display");

        // Graphics quality is hidden until P04
        expect(document.body.textContent).not.toContain("Graphics quality");
        // Full screen toggle exists
        expect(document.body.textContent).toContain("Full screen");

        // Scale to 125% -> root font-size and radar panel both scale
        const scaleBtn = document.querySelector("button[aria-label^='Interface size']");
        scaleBtn.click();
        const opt125 = [...document.querySelectorAll("ul[aria-label='Interface size'] li")].find((li) => li.textContent === "125%");
        opt125.click();
        expect(document.documentElement.style.fontSize).toBe("20px");
        expect(pm.getPanelState("map").rect.width).toBeGreaterThanOrEqual(baseMapWidth);

        unsub();
        pm.destroy();
        screen.destroy();
    });

    test("accessibility colorVision swaps palettes across theme, players, ResourceBar, and locks shapeCues on", () => {
        const storage = createMockStorage();
        const bar = new ResourceBar({ resources: { food: { name: "Food", color: "#EAB308" }, crystal: { name: "Crystal", color: "#4CB8FF" } } });
        const screen = new SettingsScreen({ storage, initialTab: "accessibility" });
        screen.show();

        const cvBtn = document.querySelector("button[aria-label^='Colour vision']");
        cvBtn.click();
        const deut = [...document.querySelectorAll("ul[aria-label='Colour vision'] li")].find((li) => li.textContent === "Deuteranopia");
        deut.click();

        expect(document.documentElement.dataset.colorVision).toBe("deuteranopia");
        expect(getColorVisionMode()).toBe("deuteranopia");
        expect(teamColorEntryOfSide(null, "factionA", 0).base).toBe(getTeamColors("deuteranopia")[0].base);
        expect(getHealthBarColor(0.9)).toBe(COLOR_VISION_PALETTES.deuteranopia.status["status-hp-high"]);

        bar.applyColorVision();
        const cleanHex = (c) => c.toLowerCase();
        expect(cleanHex(getResourceColors("deuteranopia").food)).toBe("#facc15");

        // Shape cues forced on & disabled while colorVision !== off
        const shapeToggle = [...document.querySelectorAll("button[role='switch']")].find((b) => b.textContent.includes("Shapes on every player colour"));
        expect(shapeToggle.getAttribute("aria-checked")).toBe("true");
        expect(shapeToggle.getAttribute("aria-disabled")).toBe("true");
        expect(effectiveShapeCues({ accessibility: { colorVision: "deuteranopia", shapeCues: false } })).toBe(true);
        expect(effectiveShapeCues({ accessibility: { colorVision: "off", shapeCues: false } })).toBe(false);

        bar.destroy();
        screen.destroy();
    });

    test("reducedMotion reaches Camera and healthBars + shapeCues control SelectionSystem & minimap pips", () => {
        const stage = { x: 0, y: 0, scale: { x: 1, y: 1 } };
        const camera = new Camera(stage, 1280, 720);
        const s = createSettings({ accessibility: { reducedMotion: true, healthBars: "damaged", shapeCues: false } });
        saveSettings(s, createMockStorage());
        camera.setReducedMotion(s.accessibility.reducedMotion);
        expect(camera.reducedMotion).toBe(true);
        applyTheme({ reducedMotion: s.accessibility.reducedMotion });
        expect(document.documentElement.dataset.motion).toBe("reduced");

        // Health bar visibility modes
        expect(shouldShowHealthBar("smart", { selected: true, hovered: false, pct: 1 })).toBe(true);
        expect(shouldShowHealthBar("smart", { selected: false, hovered: false, pct: 1 })).toBe(false);
        expect(shouldShowHealthBar("smart", { selected: false, hovered: false, pct: 0.5 })).toBe(true);
        expect(shouldShowHealthBar("always", { selected: false, hovered: false, pct: 1 })).toBe(true);
        expect(shouldShowHealthBar("damaged", { selected: true, hovered: true, pct: 1 })).toBe(false);
        expect(shouldShowHealthBar("damaged", { selected: false, hovered: false, pct: 0.8 })).toBe(true);

        // SelectionSystem live mode & shape badge toggle
        const entity = new Entity(1);
        entity.addComponent(new TransformComponent(100, 100));
        entity.addComponent(new SelectableComponent(20));
        entity.addComponent(new HealthComponent(100, 100));
        entity.addComponent(new UnitComponent("main-tank", "factionA", { colorIndex: 1 }));
        const world = { entities: [entity] };
        const input = { on: jest.fn(), off: jest.fn(), isAlive: () => true };
        const selStage = { addChild: jest.fn(), removeChild: jest.fn(), children: [] };
        const sys = new SelectionSystem(world, input, camera, selStage);

        sys.setHealthBarMode("always");
        expect(entity.getComponent(SelectableComponent).healthBar).toBeTruthy();
        expect(entity.getComponent(SelectableComponent).healthBar.children[2].visible).toBe(true);

        sys.setShapeCues(false);
        expect(entity.getComponent(SelectableComponent).healthBar.children[2].visible).toBe(false);

        sys.setHealthBarMode("damaged");
        expect(entity.getComponent(SelectableComponent).healthBar).toBeNull();
        sys.destroy();

        // Minimap pip draws diamond when shapeCues=true and circle (arc) when shapeCues=false
        const ctxOn = makeMockCtx();
        drawMark(ctxOn, { kind: "unit", faction: "factionB", colorIndex: 1 }, 10, 10, null, { shapeCues: true });
        expect(ctxOn.calls.some(([op]) => op === "lineTo")).toBe(true);

        const ctxOff = makeMockCtx();
        drawMark(ctxOff, { kind: "unit", faction: "factionB", colorIndex: 1 }, 10, 10, null, { shapeCues: false });
        expect(ctxOff.calls.some(([op]) => op === "arc")).toBe(true);
    });

    test("Reset this page asks for confirmation before restoring defaults", () => {
        const storage = createMockStorage();
        const screen = new SettingsScreen({ storage, initialTab: "controls" });
        screen.show();

        const speedSlider = document.querySelector("input[aria-label='Scroll speed']");
        speedSlider.value = "180";
        speedSlider.dispatchEvent(new Event("input"));
        expect(screen.settings.controls.scrollSpeed).toBe(1.8);

        const resetBtn = [...document.querySelectorAll("button")].find((b) => b.textContent === "Reset this page");
        resetBtn.click();
        expect(document.getElementById("settings-reset-dialog")).not.toBeNull();

        // Cancel preserves setting
        document.getElementById("settings-reset-cancel").click();
        expect(screen.settings.controls.scrollSpeed).toBe(1.8);

        // Confirm resets to default 1.0
        resetBtn.click();
        document.getElementById("settings-reset-confirm").click();
        expect(screen.settings.controls.scrollSpeed).toBe(1);

        screen.destroy();
    });
});

/**
 * Comprehensive unit & DOM tests for UI24: panel snapping, non-overlap push
 * aside, pinned protection, min/max & square resize, close/reopen rules,
 * localStorage persistence, multi-viewport + 125% scaling, keyboard move &
 * resize, and click/wheel isolation from the battlefield.
 */

import {
    PANEL_STORAGE_KEY,
    SNAP_DISTANCE_PX,
    anchorFromRect,
    clampPanelResize,
    defaultPanelRect,
    loadPanelLayouts,
    panelConstraints,
    rectFromAnchor,
    rectsOverlap,
    resolveOverlaps,
    snapPanelRect
} from "../panelLayout.js";
import { createPanelFrame } from "../kit/panelFrame.js";
import { PanelManager } from "../PanelManager.js";

function memoryStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v)),
        removeItem: (k) => map.delete(k)
    };
}

afterEach(() => {
    document.body.replaceChildren();
});

describe("panelLayout pure geometry (UI24)", () => {
    test("snaps within 26 px to screen edges, center, and peer panels, and ignores farther offsets", () => {
        const peer = { x: 100, y: 100, width: 200, height: 150 };
        const nearLeft = snapPanelRect("build", { x: 20, y: 100, width: 200, height: 200 }, { peer }, 1280, 720, SNAP_DISTANCE_PX);
        expect(nearLeft.snappedX).toBe(true);
        expect(nearLeft.rect.x).toBe(4);

        const nearPeerRight = snapPanelRect("build", { x: 320, y: 112, width: 200, height: 200 }, { peer }, 1280, 720, SNAP_DISTANCE_PX);
        expect(nearPeerRight.snappedX).toBe(true);
        expect(nearPeerRight.rect.x).toBe(306); // 100 + 200 + 6 gap
        expect(nearPeerRight.snappedY).toBe(true);
        expect(nearPeerRight.rect.y).toBe(100);

        const far = snapPanelRect("build", { x: 420, y: 220, width: 200, height: 200 }, { peer }, 1280, 720, SNAP_DISTANCE_PX);
        expect(far.snappedX).toBe(false);
        expect(far.snappedY).toBe(false);
        expect(far.rect.x).toBe(420);
        expect(far.rect.y).toBe(220);
    });

    test("resolves overlaps without moving priority or pinned panels", () => {
        const rects = {
            build: { x: 100, y: 100, width: 220, height: 220 },
            alerts: { x: 180, y: 120, width: 200, height: 120 }
        };
        const after = resolveOverlaps("build", rects, 1280, 720);
        expect(after.build).toEqual(rects.build);
        expect(rectsOverlap(after.build, after.alerts)).toBe(false);

        const pinned = new Set(["alerts"]);
        const afterPin = resolveOverlaps(null, rects, 1280, 720, pinned);
        expect(afterPin.alerts).toEqual(rects.alerts);
        expect(rectsOverlap(afterPin.build, afterPin.alerts)).toBe(false);
    });

    test("enforces min/max resize bounds and square aspect lock for map (140 px to 60% height)", () => {
        expect(clampPanelResize("map", 60, 80, 1280, 720)).toEqual({ width: 140, height: 140 });
        expect(clampPanelResize("map", 999, 300, 1280, 720)).toEqual({ width: 432, height: 432 });
        expect(clampPanelResize("map", 999, 999, 1920, 1080)).toEqual({ width: 648, height: 648 });

        const bc = panelConstraints("build", 1280, 720);
        expect(clampPanelResize("build", 10, 10, 1280, 720)).toEqual({ width: bc.minWidth, height: bc.minHeight });
        expect(clampPanelResize("build", 2000, 2000, 1280, 720)).toEqual({ width: bc.maxWidth, height: bc.maxHeight });
    });

    test("anchors to nearest edges and stays strictly on-screen across 1280x720..2560x1080 at 100% and 125%", () => {
        const sizes = [
            [1280, 720, 1],
            [1280, 720, 1.25],
            [1920, 1080, 1],
            [1920, 1080, 1.25],
            [2560, 1080, 1],
            [2560, 1080, 1.25]
        ];
        const anchor = anchorFromRect({ x: 1020, y: 44, width: 256, height: 320 }, 1280, 720);
        expect(anchor.ax).toBe("right");
        for (const [vw, vh, scale] of sizes) {
            const restored = rectFromAnchor("build", anchor, vw, vh, scale);
            expect(restored.x).toBeGreaterThanOrEqual(4);
            expect(restored.y).toBeGreaterThanOrEqual(4);
            expect(restored.x + restored.width).toBeLessThanOrEqual(vw - 4);
            expect(restored.y + restored.height).toBeLessThanOrEqual(vh - 4);

            const ids = ["resource-bar", "map", "build"];
            const rects = Object.fromEntries(ids.map((id) => [id, defaultPanelRect(id, vw, vh, scale)]));
            const resolved = resolveOverlaps(null, rects, vw, vh);
            for (const id of ids) {
                expect(resolved[id].x + resolved[id].width).toBeLessThanOrEqual(vw - 4);
                expect(resolved[id].y + resolved[id].height).toBeLessThanOrEqual(vh - 4);
            }
            expect(rectsOverlap(resolved["resource-bar"], resolved.map)).toBe(false);
            expect(rectsOverlap(resolved.map, resolved.build)).toBe(false);
        }
    });
});

describe("PanelManager & panelFrame integration (UI24)", () => {
    test("every button in a panel's title bar is a picture with a name, never a lone letter (UI96)", () => {
        const frame = createPanelFrame({ id: "build", title: "Build", closable: true, resizable: true });
        document.body.append(frame.root);
        const buttons = [...document.body.querySelectorAll("button")];
        expect(buttons.length).toBeGreaterThanOrEqual(2);
        for (const node of buttons) {
            expect(node.textContent.trim()).toBe("");
            expect(node.querySelector("svg")).not.toBeNull();
            expect(node.getAttribute("aria-label") || node.title).toMatch(/\w{3,}/);
        }
    });

    test("the top bar stays in the middle when its figures grow (UI92)", () => {
        const manager = new PanelManager({ storage: memoryStorage(), win: { innerWidth: 1280, innerHeight: 720, addEventListener: jest.fn(), removeEventListener: jest.fn() } });
        let width = 600;
        manager.register({ id: "resource-bar", title: "Resources", element: document.createElement("div"), resizable: false, onMeasure: () => ({ width, height: 32 }) });
        for (width of [600, 900, 1100]) {
            manager.measurePanel("resource-bar");
            expect(manager.rects["resource-bar"].x).toBe((1280 - width) / 2);
        }
        manager.destroy();
    });

    test("close/reopen, non-closable resource bar, reload persistence, reset, and double-click size reset", () => {
        const storage = memoryStorage();
        const pm1 = new PanelManager({ storage, win: { innerWidth: 1280, innerHeight: 720, addEventListener: jest.fn(), removeEventListener: jest.fn() } });
        const buildFrame = createPanelFrame({
            id: "build",
            title: "Build",
            closable: true,
            resizable: true,
            onKeyMove: (dx, dy) => pm1.nudgePanel("build", dx, dy),
            onKeyResize: (dw, dh) => pm1.resizeByKey("build", dw, dh),
            onResetSize: () => pm1.resetPanelSize("build"),
            onPinToggle: (p) => pm1.setPinned("build", p),
            onClose: () => pm1.closePanel("build")
        });
        const barFrame = createPanelFrame({ id: "resource-bar", title: "Resources", closable: false, resizable: false, compactHeader: true });
        document.body.append(barFrame.root, buildFrame.root);

        pm1.register({ id: "resource-bar", title: "Resources", element: barFrame.root, frame: barFrame, closable: false, resizable: false });
        pm1.register({ id: "build", title: "Build", element: buildFrame.root, frame: buildFrame, closable: true, resizable: true });

        // Resource bar cannot be closed
        expect(pm1.closePanel("resource-bar")).toBe(false);
        expect(barFrame.closeBtn).toBeNull();
        expect(barFrame.root.hidden).toBe(false);

        // Resize via keyboard & double-click reset
        const initialW = pm1.getPanelState("build").rect.width;
        buildFrame.resizeHandle.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", shiftKey: true, bubbles: true }));
        expect(pm1.getPanelState("build").rect.width).toBeGreaterThan(initialW);
        buildFrame.resizeHandle.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
        expect(pm1.getPanelState("build").rect.width).toBe(initialW);

        // Keyboard move & close persist in localStorage
        buildFrame.header.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", shiftKey: true, bubbles: true }));
        const movedX = pm1.getPanelState("build").rect.x;
        buildFrame.closeBtn.click();
        expect(buildFrame.root.hidden).toBe(true);
        expect(loadPanelLayouts(storage).build.closed).toBe(true);
        pm1.destroy();

        // Simulate page reload with a new PanelManager reading the same storage
        const pm2 = new PanelManager({ storage, win: { innerWidth: 1280, innerHeight: 720, addEventListener: jest.fn(), removeEventListener: jest.fn() } });
        pm2.register({ id: "build", title: "Build", element: buildFrame.root, frame: buildFrame, closable: true, resizable: true });
        expect(pm2.getPanelState("build").closed).toBe(true);
        expect(pm2.getPanelState("build").rect.x).toBe(movedX);

        pm2.openPanel("build");
        expect(buildFrame.root.hidden).toBe(false);

        pm2.resetAll();
        expect(storage.getItem(PANEL_STORAGE_KEY)).toBeNull();
        expect(pm2.getPanelState("build").closed).toBe(false);
        pm2.destroy();
    });

    test("stops clicks, pointerdown, and wheel from reaching battlefield", () => {
        const frame = createPanelFrame({ id: "build", title: "Build", closable: true, resizable: true });
        document.body.appendChild(frame.root);
        const onClick = jest.fn();
        const onDown = jest.fn();
        const onWheel = jest.fn();
        document.body.addEventListener("click", onClick);
        document.body.addEventListener("pointerdown", onDown);
        document.body.addEventListener("wheel", onWheel);

        frame.root.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        frame.root.dispatchEvent(new Event("pointerdown", { bubbles: true }));
        frame.root.dispatchEvent(new Event("wheel", { bubbles: true }));

        expect(onClick).not.toHaveBeenCalled();
        expect(onDown).not.toHaveBeenCalled();
        expect(onWheel).not.toHaveBeenCalled();

        document.body.removeEventListener("click", onClick);
        document.body.removeEventListener("pointerdown", onDown);
        document.body.removeEventListener("wheel", onWheel);
    });
});

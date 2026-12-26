import { Camera } from "../Camera.js";
import {
    EDGE_PAN_SPEED_PX_S,
    EDGE_SCROLL_MARGIN_PX,
    KEY_PAN_SPEED_PX_S,
    PRIMARY_ZOOM_LEVELS,
    ZOOM_STEPS,
    clampCameraPosition,
    clampScrollMultiplier,
    easeZoomFactor,
    stepZoomScale,
    worldPanSpeed
} from "../cameraMath.js";

function makeStage() {
    return { x: 0, y: 0, scale: { x: 1, y: 1 } };
}

describe("Camera bounds, zoom levels and edge scroll feel (M08 / DS19 gate)", () => {
    test("reset returns the stage to the origin at normal zoom", () => {
        const stage = makeStage();
        const camera = new Camera(stage, 800, 600);
        camera.setPosition(300, 200);
        camera.zoomToPoint(1.5, 100, 100);
        camera.velocity.x = 10;
        camera.reset();
        expect(stage.x).toBeCloseTo(0);
        expect(stage.y).toBeCloseTo(0);
        expect(stage.scale).toEqual({ x: 1, y: 1 });
        camera.update(1 / 60);
        expect(stage.x).toBeCloseTo(0);
    });

    test("clamps camera to map bounds and accounts for right-hand sidebar width", () => {
        const stage = makeStage();
        const camera = new Camera(stage, 1280, 720);
        camera.setBounds(0, 0, 2000, 1500);

        camera.setPosition(-200, -100);
        expect(camera.x).toBe(0);
        expect(camera.y).toBe(0);

        camera.setPosition(5000, 5000);
        expect(camera.x).toBeCloseTo(2000 - 1280);
        expect(camera.y).toBeCloseTo(1500 - 720);

        // With a 240px right-hand sidebar, rightmost map tile can still scroll clear of HUD
        camera.setSidebarWidth(240);
        camera.setPosition(5000, 5000);
        expect(camera.x).toBeCloseTo(2000 - (1280 - 240));

        const clamped = clampCameraPosition(9999, 9999, 1280, 720, { x: 0, y: 0, width: 2000, height: 1500 }, { scale: 2, sidebarWidthPx: 240 });
        expect(clamped.x).toBeCloseTo(2000 - (1040 / 2));
    });

    test("steps cleanly through DS19 discrete zoom steps and 3 primary levels without overscroll", () => {
        expect(ZOOM_STEPS).toEqual([0.5, 0.65, 0.8, 1.0, 1.25, 1.5, 2.0]);
        expect(PRIMARY_ZOOM_LEVELS).toEqual([0.5, 1.0, 2.0]);

        expect(stepZoomScale(1.0, 1)).toBe(1.25);
        expect(stepZoomScale(1.0, -1)).toBe(0.8);
        expect(stepZoomScale(2.0, 1)).toBe(2.0);
        expect(stepZoomScale(0.5, -1)).toBe(0.5);

        const stage = makeStage();
        const camera = new Camera(stage, 1280, 720);
        camera.setReducedMotion(true);
        expect(camera.setZoomLevel(0)).toBe(0.5);
        expect(camera.scale).toBe(0.5);
        expect(camera.setZoomLevel(1)).toBe(1.0);
        expect(camera.scale).toBe(1.0);
        expect(camera.setZoomLevel(2)).toBe(2.0);
        expect(camera.scale).toBe(2.0);
        // Overscroll clamped hard
        expect(camera.stepZoom(1)).toBe(2.0);
        expect(camera.scale).toBe(2.0);
    });

    test("smooth wheel zoom damps over 120ms and keeps cursor world point pinned", () => {
        const stage = makeStage();
        const camera = new Camera(stage, 1280, 720);
        camera.setPosition(100, 100);
        const anchorX = 400;
        const anchorY = 300;
        const before = camera.screenToWorld(anchorX, anchorY);

        expect(camera.stepZoom(1, anchorX, anchorY)).toBe(1.25);
        expect(camera.scale).toBe(1.0); // smooth damping has not snapped yet

        // Advance simulation smoothly (60 frames = 1s)
        for (let i = 0; i < 60; i++) camera.update(1 / 60);
        expect(camera.scale).toBeCloseTo(1.25, 3);
        const after = camera.screenToWorld(anchorX, anchorY);
        expect(after.x).toBeCloseTo(before.x, 1);
        expect(after.y).toBeCloseTo(before.y, 1);

        expect(easeZoomFactor(1 / 60, 120, false)).toBeGreaterThan(0);
        expect(easeZoomFactor(1 / 60, 120, false)).toBeLessThan(1);
        expect(easeZoomFactor(1 / 60, 120, true)).toBe(1);
    });

    test("settings-controlled scroll speed multiplier, inverse-zoom scaling, and edge-scroll toggle work", () => {
        const stage = makeStage();
        const camera = new Camera(stage, 1280, 720);
        expect(camera.edgeScrollMarginPx).toBe(EDGE_SCROLL_MARGIN_PX);
        expect(EDGE_SCROLL_MARGIN_PX).toBe(16);

        // Inverse-zoom scaling: 0.5x doubles world pan speed, 2x halves it
        expect(worldPanSpeed(KEY_PAN_SPEED_PX_S, 0.5, 1)).toBeCloseTo(KEY_PAN_SPEED_PX_S * 2);
        expect(worldPanSpeed(KEY_PAN_SPEED_PX_S, 2.0, 1)).toBeCloseTo(KEY_PAN_SPEED_PX_S * 0.5);

        // Clamped multiplier 0.5..2.0
        expect(clampScrollMultiplier(0.1)).toBe(0.5);
        expect(clampScrollMultiplier(5.0)).toBe(2.0);
        expect(clampScrollMultiplier(NaN)).toBe(1);

        const baseKey = camera.getEffectiveKeySpeed();
        const baseEdge = camera.getEffectiveEdgeSpeed();
        expect(baseKey).toBeCloseTo(KEY_PAN_SPEED_PX_S / 60);
        expect(baseEdge).toBeCloseTo(EDGE_PAN_SPEED_PX_S / 60);

        camera.setScrollSpeedMultiplier(2.0);
        expect(camera.getEffectiveKeySpeed()).toBeCloseTo(baseKey * 2);
        expect(camera.getEffectiveEdgeSpeed()).toBeCloseTo(baseEdge * 2);

        camera.setScrollSpeedMultiplier(0.5);
        expect(camera.getEffectiveKeySpeed()).toBeCloseTo(baseKey * 0.5);

        camera.setEdgeScrollEnabled(false);
        expect(camera.getEffectiveEdgeSpeed()).toBe(0);
    });
});

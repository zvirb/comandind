/**
 * Pure camera math and DS19 gameplay-feel constants (no PixiJS / DOM).
 */

export const DEFAULT_MIN_ZOOM = 0.5;
export const DEFAULT_MAX_ZOOM = 2.0;

/** DS19 discrete mouse-wheel zoom steps. */
export const ZOOM_STEPS = Object.freeze([0.5, 0.65, 0.8, 1.0, 1.25, 1.5, 2.0]);

/** Three primary tactical / standard / close zoom levels (M08). */
export const PRIMARY_ZOOM_LEVELS = Object.freeze([0.5, 1.0, 2.0]);

/** DS19 zoom exponential ease-out damping (ms). */
export const ZOOM_SMOOTHING_MS = 120;

/** DS19 pan speed targets (screen px/s) and edge-scroll margin (px). */
export const KEY_PAN_SPEED_PX_S = 900;
export const EDGE_PAN_SPEED_PX_S = 850;
export const EDGE_SCROLL_MARGIN_PX = 16;

/** DS19 configurable scroll-speed multiplier range (50%..200%). */
export const MIN_SCROLL_MULTIPLIER = 0.5;
export const MAX_SCROLL_MULTIPLIER = 2.0;

/**
 * Clamp a zoom scale to [min, max]. Non-finite input keeps the fallback scale.
 */
export function clampZoom(scale, min = DEFAULT_MIN_ZOOM, max = DEFAULT_MAX_ZOOM, fallback = 1) {
    if (!Number.isFinite(scale)) {
        scale = Number.isFinite(fallback) ? fallback : 1;
    }
    return Math.max(min, Math.min(scale, max));
}

/** Clamp a scroll-speed multiplier setting to [0.5, 2.0]. */
export function clampScrollMultiplier(multiplier) {
    if (!Number.isFinite(multiplier)) return 1;
    return Math.max(MIN_SCROLL_MULTIPLIER, Math.min(MAX_SCROLL_MULTIPLIER, multiplier));
}

/**
 * Step one notch up (`direction > 0`) or down (`direction < 0`) through
 * discrete DS19 zoom steps, hard-clamped at the ends.
 */
export function stepZoomScale(currentScale, direction, steps = ZOOM_STEPS) {
    const dir = direction > 0 ? 1 : direction < 0 ? -1 : 0;
    const min = steps[0];
    const max = steps[steps.length - 1];
    const clamped = clampZoom(currentScale, min, max, 1);
    if (dir === 0) return clamped;

    if (dir > 0) {
        for (const s of steps) {
            if (s > clamped + 1e-4) return s;
        }
        return max;
    }
    for (let i = steps.length - 1; i >= 0; i--) {
        if (steps[i] < clamped - 1e-4) return steps[i];
    }
    return min;
}

/** Return the closest scale from `levels`. */
export function nearestZoomLevel(scale, levels = PRIMARY_ZOOM_LEVELS) {
    let best = levels[0];
    let bestDiff = Math.abs(scale - best);
    for (let i = 1; i < levels.length; i++) {
        const diff = Math.abs(scale - levels[i]);
        if (diff < bestDiff) {
            best = levels[i];
            bestDiff = diff;
        }
    }
    return best;
}

/** Inverse-zoom world pan speed in world px/s (DS19). */
export function worldPanSpeed(screenSpeedPxS, zoom = 1, multiplier = 1) {
    const safeZoom = Math.max(DEFAULT_MIN_ZOOM, Number.isFinite(zoom) ? zoom : 1);
    return (screenSpeedPxS * clampScrollMultiplier(multiplier)) / safeZoom;
}

/**
 * Exponential damping factor for smooth zoom steps (DS19: 120 ms).
 * Honours DS22 reduced-motion by returning 1 (instant snap).
 */
export function easeZoomFactor(dtSeconds, dampingMs = ZOOM_SMOOTHING_MS, reducedMotion = false) {
    if (reducedMotion || !Number.isFinite(dampingMs) || dampingMs <= 0) return 1;
    const dtMs = Math.max(0, dtSeconds * 1000);
    return 1 - Math.exp(-dtMs / dampingMs);
}

/**
 * Camera position after zooming so the world point under (screenX, screenY)
 * stays under the same screen point.
 * @param {{x:number, y:number, scale:number}} camera current camera (x/y = world top-left)
 * @param {number} newScale already clamped scale
 * @returns {{x:number, y:number}}
 */
export function zoomAboutPoint(camera, newScale, screenX, screenY) {
    const worldX = camera.x + screenX / camera.scale;
    const worldY = camera.y + screenY / camera.scale;
    return {
        x: worldX - screenX / newScale,
        y: worldY - screenY / newScale
    };
}

/**
 * Clamp camera top-left world position to map bounds, accounting for any
 * right-hand sidebar width so the rightmost map tiles remain visible (DS19).
 */
export function clampCameraPosition(
    x,
    y,
    screenWidth,
    screenHeight,
    bounds,
    { scale = 1, sidebarWidthPx = 0 } = {}
) {
    if (!bounds) return { x, y };
    const safeScale = Math.max(DEFAULT_MIN_ZOOM, Number.isFinite(scale) ? scale : 1);
    const playableW = Math.max(0, screenWidth - Math.max(0, sidebarWidthPx));
    const viewW = playableW / safeScale;
    const viewH = screenHeight / safeScale;

    const minX = bounds.x;
    const maxX = Math.max(minX, bounds.x + bounds.width - viewW);
    const minY = bounds.y;
    const maxY = Math.max(minY, bounds.y + bounds.height - viewH);

    return {
        x: Math.max(minX, Math.min(x, maxX)),
        y: Math.max(minY, Math.min(y, maxY))
    };
}

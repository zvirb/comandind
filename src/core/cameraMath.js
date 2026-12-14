/**
 * Pure camera math (no PixiJS) so it can be unit tested without WebGL.
 */

export const DEFAULT_MIN_ZOOM = 0.5;
export const DEFAULT_MAX_ZOOM = 2;

/**
 * Clamp a zoom scale to [min, max]. Non-finite input keeps the fallback scale.
 */
export function clampZoom(scale, min = DEFAULT_MIN_ZOOM, max = DEFAULT_MAX_ZOOM, fallback = 1) {
    if (!Number.isFinite(scale)) {
        scale = Number.isFinite(fallback) ? fallback : 1;
    }
    return Math.max(min, Math.min(scale, max));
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

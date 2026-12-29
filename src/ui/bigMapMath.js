/**
 * Pure geometry, zoom/pan clamping, inverse world projection, and persisted
 * layer visibility for the expandable Tactical Big Map (UI27 / DS28).
 *
 * Zero DOM or PixiJS imports so every rule is unit-tested directly in Node.
 */

export const BIG_MAP_DRAG_THRESHOLD_PX = 5;
export const BIG_MAP_MAX_ZOOM = 4;
export const BIG_MAP_MIN_ZOOM = 1;
export const BIG_MAP_LAYERS_KEY = "cit.bigmap.layers.v1";

export const DEFAULT_BIG_MAP_LAYERS = Object.freeze({
    resources: true,
    lines: true,
    names: true,
    units: true
});

/** Fit the map aspect ratio inside the largest centered area of `(viewportW, viewportH)`. */
export function fitBigMapCanvas(mapWidth, mapHeight, viewportW = 1280, viewportH = 720) {
    if (mapWidth <= 0 || mapHeight <= 0 || viewportW <= 0 || viewportH <= 0) {
        return { width: 0, height: 0 };
    }
    const maxW = Math.max(240, Math.floor(viewportW * 0.88));
    const maxH = Math.max(180, Math.floor(viewportH * 0.78));
    const scale = Math.min(maxW / mapWidth, maxH / mapHeight);
    return {
        width: Math.max(1, Math.round(mapWidth * scale)),
        height: Math.max(1, Math.round(mapHeight * scale))
    };
}

/** Clamp zoom in `[1, 4]` and keep pan inside the zoomed canvas bounds. */
export function clampBigMapView(view, canvasW, canvasH) {
    const zoom = Math.min(BIG_MAP_MAX_ZOOM, Math.max(BIG_MAP_MIN_ZOOM, Number(view?.zoom) || 1));
    const maxPanX = Math.max(0, canvasW * (zoom - 1));
    const maxPanY = Math.max(0, canvasH * (zoom - 1));
    const panX = Math.min(maxPanX, Math.max(0, Number(view?.panX) || 0));
    const panY = Math.min(maxPanY, Math.max(0, Number(view?.panY) || 0));
    return { zoom, panX, panY };
}

/** Zoom around local canvas point `(localX, localY)` keeping the hovered spot pinned. */
export function zoomBigMapAt(view, factor, localX, localY, canvasW, canvasH) {
    const prev = clampBigMapView(view, canvasW, canvasH);
    const nextZoom = Math.min(BIG_MAP_MAX_ZOOM, Math.max(BIG_MAP_MIN_ZOOM, prev.zoom * factor));
    const mapX = (localX + prev.panX) / prev.zoom;
    const mapY = (localY + prev.panY) / prev.zoom;
    return clampBigMapView({
        zoom: nextZoom,
        panX: mapX * nextZoom - localX,
        panY: mapY * nextZoom - localY
    }, canvasW, canvasH);
}

/** Convert local big-map canvas coordinates `(localX, localY)` to clamped world `{ x, y }`. */
export function bigMapPointToWorld(localX, localY, view, canvasW, canvasH, mapWidth, mapHeight, tileSize) {
    const worldW = mapWidth * tileSize;
    const worldH = mapHeight * tileSize;
    if (canvasW <= 0 || canvasH <= 0 || worldW <= 0 || worldH <= 0) {
        return { x: 0, y: 0 };
    }
    const v = clampBigMapView(view, canvasW, canvasH);
    const nx = Math.max(0, Math.min(1, (localX + v.panX) / (canvasW * v.zoom)));
    const ny = Math.max(0, Math.min(1, (localY + v.panY) / (canvasH * v.zoom)));
    return { x: nx * worldW, y: ny * worldH };
}

/** Convert world coordinates `(wx, wy)` to big-map canvas coordinates `{ x, y }`. */
export function worldToBigMapPoint(wx, wy, view, canvasW, canvasH, mapWidth, mapHeight, tileSize) {
    const worldW = mapWidth * tileSize;
    const worldH = mapHeight * tileSize;
    if (canvasW <= 0 || canvasH <= 0 || worldW <= 0 || worldH <= 0) {
        return { x: 0, y: 0 };
    }
    const v = clampBigMapView(view, canvasW, canvasH);
    return {
        x: (wx / worldW) * canvasW * v.zoom - v.panX,
        y: (wy / worldH) * canvasH * v.zoom - v.panY
    };
}

/** Load persisted layer toggles safely, falling back to all layers visible. */
export function loadBigMapLayers(storage = (typeof localStorage !== "undefined" ? localStorage : null)) {
    if (!storage || typeof storage.getItem !== "function") {
        return { ...DEFAULT_BIG_MAP_LAYERS };
    }
    try {
        const raw = storage.getItem(BIG_MAP_LAYERS_KEY);
        if (!raw) return { ...DEFAULT_BIG_MAP_LAYERS };
        const parsed = JSON.parse(raw);
        return {
            resources: parsed.resources !== false,
            lines: parsed.lines !== false,
            names: parsed.names !== false,
            units: parsed.units !== false
        };
    } catch {
        return { ...DEFAULT_BIG_MAP_LAYERS };
    }
}

/** Persist layer toggles safely. */
export function saveBigMapLayers(layers, storage = (typeof localStorage !== "undefined" ? localStorage : null)) {
    const clean = {
        resources: layers?.resources !== false,
        lines: layers?.lines !== false,
        names: layers?.names !== false,
        units: layers?.units !== false
    };
    if (!storage || typeof storage.setItem !== "function") return false;
    try {
        storage.setItem(BIG_MAP_LAYERS_KEY, JSON.stringify(clean));
        return true;
    } catch {
        return false;
    }
}

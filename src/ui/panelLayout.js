/**
 * Pure geometry, snapping, non-overlap resolution, resize bounds, edge-anchor
 * persistence, and viewport clamping for movable/resizable HUD panels (UI24).
 *
 * No DOM or PixiJS imports so every rule is unit-tested in Node.
 */

import { hudLayout } from "../theme/layout.js";

export const SNAP_DISTANCE_PX = 26;
export const PANEL_GAP_PX = 6;
export const VIEWPORT_MARGIN_PX = 4;
export const PANEL_STORAGE_KEY = "cit.panels.v1";

export const PANEL_IDS = Object.freeze([
    "resource-bar",
    "map",
    "build",
    "selection",
    "alerts"
]);

/** Size, close, and resize constraints for a panel inside `(vw, vh)`. */
export function panelConstraints(id, vw = 1280, vh = 720) {
    const safeW = Math.max(320, Math.round(vw));
    const safeH = Math.max(240, Math.round(vh));
    switch (id) {
    case "resource-bar":
        return {
            closable: false,
            resizable: false,
            square: false,
            minWidth: 280,
            minHeight: 32,
            maxWidth: safeW - VIEWPORT_MARGIN_PX * 2,
            maxHeight: 56
        };
    case "map": {
        const maxSide = Math.max(140, Math.floor(safeH * 0.6));
        return {
            closable: true,
            resizable: true,
            square: true,
            minWidth: 140,
            minHeight: 140,
            maxWidth: Math.min(maxSide, safeW - VIEWPORT_MARGIN_PX * 2),
            maxHeight: Math.min(maxSide, safeH - VIEWPORT_MARGIN_PX * 2)
        };
    }
    case "build":
        return {
            closable: true,
            resizable: true,
            square: false,
            minWidth: 200,
            minHeight: 220,
            maxWidth: Math.min(540, safeW - 16),
            maxHeight: Math.max(240, safeH - 56)
        };
    case "selection":
        return {
            closable: true,
            resizable: true,
            square: false,
            minWidth: 260,
            minHeight: 116,
            maxWidth: Math.min(680, safeW - 16),
            maxHeight: Math.min(360, safeH - 56)
        };
    case "alerts":
        return {
            closable: true,
            resizable: true,
            square: false,
            minWidth: 220,
            minHeight: 96,
            maxWidth: Math.min(440, safeW - 16),
            maxHeight: Math.min(400, safeH - 56)
        };
    default:
        return {
            closable: true,
            resizable: true,
            square: false,
            minWidth: 180,
            minHeight: 120,
            maxWidth: safeW - 16,
            maxHeight: safeH - 56
        };
    }
}

/** Read resolved CSS `--safe-*` inset pixel values without failing in Node tests. */
export function readSafeAreaInsets(doc = null, win = null) {
    const root = doc?.documentElement;
    const getComputed = win?.getComputedStyle;
    if (!root || typeof getComputed !== "function") {
        return { top: 0, right: 0, bottom: 0, left: 0 };
    }
    const style = getComputed.call(win, root);
    const num = (name) => {
        const val = parseFloat(style?.getPropertyValue?.(name) || "0");
        return Number.isFinite(val) && val > 0 ? Math.round(val) : 0;
    };
    return {
        top: num("--safe-top"),
        right: num("--safe-right"),
        bottom: num("--safe-bottom"),
        left: num("--safe-left")
    };
}

/** Clamp a rect strictly inside the viewport with margin and optional safe-area insets. */
export function clampRectToViewport(rect, vw = 1280, vh = 720, margin = VIEWPORT_MARGIN_PX, insets = null) {
    const safeW = Math.max(100, Math.round(vw));
    const safeH = Math.max(100, Math.round(vh));
    const left = margin + Math.max(0, Math.round(insets?.left || 0));
    const right = margin + Math.max(0, Math.round(insets?.right || 0));
    const top = margin + Math.max(0, Math.round(insets?.top || 0));
    const bottom = margin + Math.max(0, Math.round(insets?.bottom || 0));
    const availW = Math.max(1, safeW - left - right);
    const availH = Math.max(1, safeH - top - bottom);
    const width = Math.min(Math.max(1, Math.round(rect.width)), availW);
    const height = Math.min(Math.max(1, Math.round(rect.height)), availH);
    const x = Math.min(Math.max(left, Math.round(rect.x)), safeW - right - width);
    const y = Math.min(Math.max(top, Math.round(rect.y)), safeH - bottom - height);
    return { x, y, width, height };
}

/** Enforce panel min/max size constraints and square aspect lock for `map`. */
export function clampPanelResize(id, rawWidth, rawHeight, vw = 1280, vh = 720) {
    const c = panelConstraints(id, vw, vh);
    if (c.square) {
        const raw = Math.max(Number(rawWidth) || 0, Number(rawHeight) || 0);
        const side = Math.min(Math.max(c.minWidth, Math.round(raw)), Math.min(c.maxWidth, c.maxHeight));
        return { width: side, height: side };
    }
    const width = Math.min(Math.max(c.minWidth, Math.round(Number(rawWidth) || c.minWidth)), c.maxWidth);
    const height = Math.min(Math.max(c.minHeight, Math.round(Number(rawHeight) || c.minHeight)), c.maxHeight);
    return { width, height };
}

/** Height of the title line of a panel in kit.css: taller for fingers, so that its buttons are 44 px (UI96). */
export function frameHeaderHeight(win = globalThis.window) {
    return win?.matchMedia?.("(pointer: coarse)")?.matches ? 44 : 24;
}

/** Default rect for each HUD panel using DS09 `hudLayout`. */
export function defaultPanelRect(id, vw = 1280, vh = 720, scale = 1, { tablet = false } = {}) {
    const layout = hudLayout(vw, vh, scale);
    if (id.startsWith("battlefield-")) {
        return clampRectToViewport({ x: 40, y: 80, width: 480, height: 320 }, vw, vh);
    }
    switch (id) {
    case "resource-bar": {
        const width = Math.min(tablet ? 960 : 640, vw - VIEWPORT_MARGIN_PX * 2);
        const height = tablet ? 48 : 32;
        return clampRectToViewport({ x: Math.round((vw - width) / 2), y: 4, width, height }, vw, vh);
    }
    case "map": {
        const c = panelConstraints("map", vw, vh);
        const inner = Math.min(Math.max(c.minWidth, layout.minimap.width), c.maxWidth);
        const height = inner + (tablet ? 46 : frameHeaderHeight());
        return clampRectToViewport({
            x: vw - inner - 12,
            y: tablet ? 58 : 44,
            width: inner,
            height
        }, vw, vh);
    }
    case "build": {
        const width = Math.round(240 * Math.min(scale, 1.125));
        const mapRect = defaultPanelRect("map", vw, vh, scale, { tablet });
        const y = mapRect.y + mapRect.height + PANEL_GAP_PX;
        const height = Math.max(220, Math.min(520, vh - y - 8));
        return clampRectToViewport({ x: vw - width - VIEWPORT_MARGIN_PX, y, width, height }, vw, vh);
    }
    case "selection":
        return clampRectToViewport({ ...layout.selection }, vw, vh);
    case "alerts":
        return clampRectToViewport({ ...layout.alerts }, vw, vh);
    default:
        return clampRectToViewport({ x: 16, y: 60, width: 220, height: 180 }, vw, vh);
    }
}

/** Anchor a panel rect to its nearest horizontal and vertical screen edge. */
export function anchorFromRect(rect, vw = 1280, vh = 720) {
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;

    const distLeft = rect.x;
    const distRight = vw - (rect.x + rect.width);
    const distCenterX = Math.abs(cx - vw / 2);
    let ax = "left";
    let ox = rect.x;
    if (distCenterX < Math.min(distLeft, distRight) && distCenterX <= 48) {
        ax = "center";
        ox = Math.round(cx - vw / 2);
    } else if (distRight < distLeft) {
        ax = "right";
        ox = Math.round(distRight);
    } else {
        ax = "left";
        ox = Math.round(distLeft);
    }

    const distTop = rect.y;
    const distBottom = vh - (rect.y + rect.height);
    const distCenterY = Math.abs(cy - vh / 2);
    let ay = "top";
    let oy = rect.y;
    if (distCenterY < Math.min(distTop, distBottom) && distCenterY <= 48) {
        ay = "center";
        oy = Math.round(cy - vh / 2);
    } else if (distBottom < distTop) {
        ay = "bottom";
        oy = Math.round(distBottom);
    } else {
        ay = "top";
        oy = Math.round(distTop);
    }

    return { ax, ox, ay, oy, width: Math.round(rect.width), height: Math.round(rect.height) };
}

/** Restore a viewport-clamped rect from an edge-anchored entry. */
export function rectFromAnchor(id, entry, vw = 1280, vh = 720, scale = 1) {
    if (!entry || typeof entry !== "object") {
        return defaultPanelRect(id, vw, vh, scale);
    }
    const c = panelConstraints(id, vw, vh);
    let width = Number(entry.width);
    let height = Number(entry.height);
    if (!Number.isFinite(width) || !Number.isFinite(height)) {
        const def = defaultPanelRect(id, vw, vh, scale);
        width = def.width;
        height = def.height;
    } else if (c.resizable) {
        if (c.square) {
            const inner = clampPanelResize(id, width, height - frameHeaderHeight(), vw, vh);
            width = inner.width;
            height = inner.height + frameHeaderHeight();
        } else {
            const clamped = clampPanelResize(id, width, height, vw, vh);
            width = clamped.width;
            height = clamped.height;
        }
    }

    let x = Number(entry.ox) || 0;
    if (entry.ax === "right") x = vw - width - (Number(entry.ox) || 0);
    else if (entry.ax === "center") x = Math.round(vw / 2 + (Number(entry.ox) || 0) - width / 2);

    let y = Number(entry.oy) || 0;
    if (entry.ay === "bottom") y = vh - height - (Number(entry.oy) || 0);
    else if (entry.ay === "center") y = Math.round(vh / 2 + (Number(entry.oy) || 0) - height / 2);

    return clampRectToViewport({ x, y, width, height }, vw, vh);
}

/** Snap a rect within `snapDist` to viewport edges, center, and peer panels. */
export function snapPanelRect(id, rawRect, otherRects = {}, vw = 1280, vh = 720, snapDist = SNAP_DISTANCE_PX) {
    const w = Math.round(rawRect.width);
    const h = Math.round(rawRect.height);
    let x = Math.round(rawRect.x);
    let y = Math.round(rawRect.y);

    const xTargets = [
        VIEWPORT_MARGIN_PX,
        Math.round((vw - w) / 2),
        vw - VIEWPORT_MARGIN_PX - w
    ];
    const yTargets = [
        VIEWPORT_MARGIN_PX,
        Math.round((vh - h) / 2),
        vh - VIEWPORT_MARGIN_PX - h
    ];

    for (const [otherId, other] of Object.entries(otherRects || {})) {
        if (otherId === id || !other) continue;
        // Peer outer sides (adjacent snap with gap) and aligned edges
        xTargets.push(other.x - w - PANEL_GAP_PX);
        xTargets.push(other.x + other.width + PANEL_GAP_PX);
        xTargets.push(other.x);
        xTargets.push(other.x + other.width - w);

        yTargets.push(other.y - h - PANEL_GAP_PX);
        yTargets.push(other.y + other.height + PANEL_GAP_PX);
        yTargets.push(other.y);
        yTargets.push(other.y + other.height - h);
    }

    let snappedX = false;
    let bestDx = snapDist + 1;
    for (const tx of xTargets) {
        const dx = Math.abs(x - tx);
        if (dx <= snapDist && dx < bestDx) {
            bestDx = dx;
            x = tx;
            snappedX = true;
        }
    }

    let snappedY = false;
    let bestDy = snapDist + 1;
    for (const ty of yTargets) {
        const dy = Math.abs(y - ty);
        if (dy <= snapDist && dy < bestDy) {
            bestDy = dy;
            y = ty;
            snappedY = true;
        }
    }

    return {
        rect: clampRectToViewport({ x, y, width: w, height: h }, vw, vh),
        snappedX,
        snappedY
    };
}

/** True iff two rectangles overlap (strictly intersecting area). */
export function rectsOverlap(a, b, gap = 0) {
    if (!a || !b) return false;
    return (
        a.x < b.x + b.width + gap &&
        a.x + a.width + gap > b.x &&
        a.y < b.y + b.height + gap &&
        a.y + a.height + gap > b.y
    );
}

function pushOutCandidates(mover, obstacle, vw, vh) {
    const gap = PANEL_GAP_PX;
    const candidates = [
        { x: obstacle.x - mover.width - gap, y: mover.y },
        { x: obstacle.x + obstacle.width + gap, y: mover.y },
        { x: mover.x, y: obstacle.y - mover.height - gap },
        { x: mover.x, y: obstacle.y + obstacle.height + gap }
    ];
    return candidates
        .filter((pos) => (
            pos.x >= VIEWPORT_MARGIN_PX &&
            pos.y >= VIEWPORT_MARGIN_PX &&
            pos.x + mover.width <= vw - VIEWPORT_MARGIN_PX &&
            pos.y + mover.height <= vh - VIEWPORT_MARGIN_PX
        ))
        .map((pos) => ({
            rect: { x: pos.x, y: pos.y, width: mover.width, height: mover.height },
            dist: Math.hypot(pos.x - mover.x, pos.y - mover.y)
        }))
        .sort((a, b) => a.dist - b.dist);
}

/**
 * Push overlapping non-priority panels aside so zero visible panels overlap.
 * Respects `pinnedIds` by moving the unpinned side instead when possible.
 */
export function resolveOverlaps(priorityId, rectsById, vw = 1280, vh = 720, pinnedIds = new Set()) {
    const out = {};
    for (const [id, r] of Object.entries(rectsById || {})) {
        if (r) out[id] = clampRectToViewport(r, vw, vh);
    }
    const ids = Object.keys(out);
    const maxPasses = ids.length * 4 + 4;

    for (let pass = 0; pass < maxPasses; pass++) {
        let movedAny = false;
        for (let i = 0; i < ids.length; i++) {
            for (let j = i + 1; j < ids.length; j++) {
                const idA = ids[i];
                const idB = ids[j];
                if (!rectsOverlap(out[idA], out[idB])) continue;

                // Choose which panel yields: never move priority or pinned first.
                let moverId = idB;
                let obstacleId = idA;
                if (idB === priorityId || (pinnedIds.has(idB) && !pinnedIds.has(idA) && idA !== priorityId)) {
                    moverId = idA;
                    obstacleId = idB;
                }

                const tryMove = (mId, oId) => {
                    const options = pushOutCandidates(out[mId], out[oId], vw, vh);
                    const clean = options.find(({ rect }) => ids.every((otherId) => otherId === mId || !rectsOverlap(rect, out[otherId])));
                    if (clean) {
                        out[mId] = clean.rect;
                        return true;
                    }
                    if (options.length > 0) {
                        out[mId] = options[0].rect;
                        return true;
                    }
                    return false;
                };

                if (tryMove(moverId, obstacleId) || tryMove(obstacleId, moverId)) {
                    movedAny = true;
                }
            }
        }
        if (!movedAny) break;
    }

    return out;
}

/** Load saved panel layouts safely from `localStorage`. */
export function loadPanelLayouts(storage = typeof localStorage !== "undefined" ? localStorage : null) {
    if (!storage?.getItem) return {};
    try {
        const raw = storage.getItem(PANEL_STORAGE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
}

/** Save panel layouts safely to `localStorage`. */
export function savePanelLayouts(state, storage = typeof localStorage !== "undefined" ? localStorage : null) {
    if (!storage?.setItem) return false;
    try {
        storage.setItem(PANEL_STORAGE_KEY, JSON.stringify(state || {}));
        return true;
    } catch {
        return false;
    }
}

/** Clear saved panel layouts safely from `localStorage`. */
export function resetPanelLayouts(storage = typeof localStorage !== "undefined" ? localStorage : null) {
    if (!storage?.removeItem) return false;
    try {
        storage.removeItem(PANEL_STORAGE_KEY);
        return true;
    } catch {
        return false;
    }
}

/**
 * Fixed, non-overlapping DS30 section 5 panel rects for phones (`data-layout="phone"`).
 * Keeps the middle clear, honours safe-area insets, and respects <= 20% idle /
 * <= 45% card-open screen coverage in both landscape and portrait.
 */
export function phonePanelRect(id, vw = 863, vh = 360, insets = null) {
    const safeW = Math.max(320, Math.round(vw));
    const safeH = Math.max(240, Math.round(vh));
    const left = VIEWPORT_MARGIN_PX + Math.max(0, Math.round(insets?.left || 0));
    const right = VIEWPORT_MARGIN_PX + Math.max(0, Math.round(insets?.right || 0));
    const top = VIEWPORT_MARGIN_PX + Math.max(0, Math.round(insets?.top || 0));
    const bottom = VIEWPORT_MARGIN_PX + Math.max(0, Math.round(insets?.bottom || 0));
    const availW = Math.max(120, safeW - left - right);
    const landscape = safeW >= safeH;
    const mapSide = landscape ? 96 : (availW < 380 ? 88 : 92);
    const gap = PANEL_GAP_PX;

    switch (id) {
    case "map":
        return clampRectToViewport({
            x: safeW - right - mapSide,
            y: top,
            width: mapSide,
            height: mapSide
        }, safeW, safeH, VIEWPORT_MARGIN_PX, insets);
    case "resource-bar": {
        const maxBarW = Math.max(200, availW - mapSide - gap);
        const width = Math.min(landscape ? 280 : 284, maxBarW);
        return clampRectToViewport({
            x: left,
            y: top,
            width,
            height: 48
        }, safeW, safeH, VIEWPORT_MARGIN_PX, insets);
    }
    case "alerts": {
        const maxAlertW = Math.max(160, availW - mapSide - gap);
        const width = Math.min(landscape ? 240 : 260, maxAlertW);
        return clampRectToViewport({
            x: left,
            y: top + 48 + gap,
            width,
            height: 48
        }, safeW, safeH, VIEWPORT_MARGIN_PX, insets);
    }
    case "strip": {
        const width = Math.min(landscape ? 404 : availW, availW);
        return clampRectToViewport({
            x: left,
            y: safeH - bottom - 48,
            width,
            height: 48
        }, safeW, safeH, VIEWPORT_MARGIN_PX, insets);
    }
    case "card": {
        if (landscape) {
            const width = Math.min(336, Math.max(220, availW - 404 - gap));
            const height = Math.min(200, Math.max(140, safeH - top - bottom - mapSide - gap * 2));
            return clampRectToViewport({
                x: safeW - right - width,
                y: safeH - bottom - height,
                width,
                height
            }, safeW, safeH, VIEWPORT_MARGIN_PX, insets);
        }
        const height = Math.min(safeH <= 660 ? 220 : 240, Math.floor(safeH * 0.36));
        return clampRectToViewport({
            x: left,
            y: safeH - bottom - height,
            width: availW,
            height
        }, safeW, safeH, VIEWPORT_MARGIN_PX, insets);
    }
    default:
        return defaultPanelRect(id, safeW, safeH, 1);
    }
}

/**
 * Compute union screen-coverage fraction (`0..1`) of visible HUD rectangles
 * inside `(vw, vh)` so overlapping areas are never double-counted.
 */
export function computeHudCoverageShare(rects = [], vw = 863, vh = 360) {
    const safeW = Math.max(1, Math.round(vw));
    const safeH = Math.max(1, Math.round(vh));
    const list = (Array.isArray(rects) ? rects : Object.values(rects || {}))
        .filter((r) => r && r.width > 0 && r.height > 0)
        .map((r) => ({
            x0: Math.max(0, Math.min(safeW, r.x)),
            y0: Math.max(0, Math.min(safeH, r.y)),
            x1: Math.max(0, Math.min(safeW, r.x + r.width)),
            y1: Math.max(0, Math.min(safeH, r.y + r.height))
        }))
        .filter((r) => r.x1 > r.x0 && r.y1 > r.y0);
    if (list.length === 0) return 0;

    // Coordinate sweep over unique X slices gives exact union area
    const xs = [...new Set(list.flatMap((r) => [r.x0, r.x1]))].sort((a, b) => a - b);
    let area = 0;
    for (let i = 0; i < xs.length - 1; i++) {
        const x0 = xs[i];
        const x1 = xs[i + 1];
        if (x1 <= x0) continue;
        const intervals = list
            .filter((r) => r.x0 <= x0 && r.x1 >= x1)
            .map((r) => [r.y0, r.y1])
            .sort((a, b) => a[0] - b[0]);
        let yCovered = 0;
        let curStart = -1;
        let curEnd = -1;
        for (const [y0, y1] of intervals) {
            if (y0 > curEnd) {
                if (curEnd > curStart) yCovered += curEnd - curStart;
                curStart = y0;
                curEnd = y1;
            } else if (y1 > curEnd) {
                curEnd = y1;
            }
        }
        if (curEnd > curStart) yCovered += curEnd - curStart;
        area += (x1 - x0) * yCovered;
    }
    return area / (safeW * safeH);
}


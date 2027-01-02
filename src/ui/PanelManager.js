/**
 * Coordinates movable, pinnable, closable, resizable, snapping HUD panels
 * with zero overlap and edge-anchored `localStorage` persistence (UI24 / DS28).
 */

import {
    SNAP_DISTANCE_PX,
    VIEWPORT_MARGIN_PX,
    anchorFromRect,
    clampPanelResize,
    clampRectToViewport,
    defaultPanelRect,
    loadPanelLayouts,
    panelConstraints,
    phonePanelRect,
    readSafeAreaInsets,
    rectFromAnchor,
    resetPanelLayouts,
    resolveOverlaps,
    savePanelLayouts,
    snapPanelRect
} from "./panelLayout.js";
import { subscribeDeviceProfile } from "../core/deviceProfile.js";

const HEADER_HEIGHT_PX = 24;

export class PanelManager {
    constructor({
        faction = "factionA",
        scale = 1,
        storage = typeof localStorage !== "undefined" ? localStorage : null,
        win = typeof window !== "undefined" ? window : null,
        doc = typeof document !== "undefined" ? document : null
    } = {}) {
        this.faction = faction;
        this.scale = scale;
        this.storage = storage;
        this.win = win;
        this.doc = doc;

        this.saved = loadPanelLayouts(this.storage);
        this.panels = new Map(); // id -> entry
        this.rects = {}; // id -> { x, y, width, height }
        this.dragStartRect = null;
        this.resizeStartRect = null;
        this.activeGhostRect = null;

        this.ghostEl = null;
        if (this.doc?.body) {
            this.ghostEl = this.doc.createElement("div");
            this.ghostEl.className = "ui-frame-ghost";
            this.ghostEl.dataset.faction = this.faction;
            this.ghostEl.hidden = true;
            this.doc.body.appendChild(this.ghostEl);
        }

        this._onWindowResize = () => this.relayout();
        this.win?.addEventListener?.("resize", this._onWindowResize);
        this._unsubProfile = subscribeDeviceProfile(() => this.relayout(), this.win);
    }

    isPhoneLayout() {
        return this.doc?.documentElement?.dataset?.layout === "phone";
    }

    isTabletLayout() {
        return this.doc?.documentElement?.dataset?.layout === "tablet";
    }

    viewport() {
        return {
            vw: this.win?.innerWidth || 1280,
            vh: this.win?.innerHeight || 720
        };
    }

    _pinnedIds() {
        const set = new Set();
        for (const [id, entry] of this.panels) {
            if (entry.pinned) set.add(id);
        }
        return set;
    }

    _visibleRects() {
        const out = {};
        for (const [id, entry] of this.panels) {
            if (!entry.closed && entry.available !== false && this.rects[id]) {
                out[id] = this.rects[id];
            }
        }
        return out;
    }

    safeInsets() {
        return readSafeAreaInsets(this.doc, this.win);
    }

    _applyRect(id, rect) {
        const entry = this.panels.get(id);
        if (!entry || !rect) return;
        const insets = this.safeInsets();
        const finalRect = (insets.top || insets.right || insets.bottom || insets.left)
            ? clampRectToViewport(rect, this.viewport().vw, this.viewport().vh, VIEWPORT_MARGIN_PX, insets)
            : rect;
        this.rects[id] = finalRect;
        const el = entry.element;
        if (el?.style) {
            if (this.isPhoneLayout() && id === "build") {
                el.style.left = "";
                el.style.top = "";
                el.style.right = "";
                el.style.bottom = "";
                el.style.width = "";
                el.style.height = "";
                el.style.transform = "";
            } else {
                el.style.left = `${Math.round(finalRect.x)}px`;
                el.style.top = `${Math.round(finalRect.y)}px`;
                el.style.right = "auto";
                el.style.bottom = "auto";
                el.style.transform = "none";
                if (this.isPhoneLayout() && id === "resource-bar") {
                    el.style.width = "";
                    el.style.height = "";
                } else if (entry.resizable) {
                    el.style.width = `${Math.round(finalRect.width)}px`;
                    el.style.height = `${Math.round(finalRect.height)}px`;
                }
            }
        }
        entry.onRectChange?.(finalRect);
    }

    _showGhost(rect) {
        if (!this.ghostEl) return;
        this.activeGhostRect = rect;
        if (!rect) {
            this.ghostEl.hidden = true;
            return;
        }
        this.ghostEl.hidden = false;
        this.ghostEl.style.left = `${Math.round(rect.x)}px`;
        this.ghostEl.style.top = `${Math.round(rect.y)}px`;
        this.ghostEl.style.width = `${Math.round(rect.width)}px`;
        this.ghostEl.style.height = `${Math.round(rect.height)}px`;
    }

    _persist() {
        if (this.isPhoneLayout()) return;
        const { vw, vh } = this.viewport();
        const data = { ...this.saved };
        for (const [id, entry] of this.panels) {
            const rect = this.rects[id];
            if (!rect) continue;
            data[id] = {
                ...anchorFromRect(rect, vw, vh),
                closed: Boolean(entry.closed),
                pinned: Boolean(entry.pinned)
            };
        }
        this.saved = data;
        savePanelLayouts(this.saved, this.storage);
    }

    /** Register a panel with the manager and apply its saved or default rect. */
    register({
        id,
        title = id,
        element,
        frame = null,
        closable = true,
        resizable = false,
        onRectChange = null,
        onVisibilityChange = null,
        onMeasure = null
    }) {
        const { vw, vh } = this.viewport();
        const phone = this.isPhoneLayout();
        const c = panelConstraints(id, vw, vh);
        const stored = phone ? null : this.saved[id];
        const canClose = phone ? false : Boolean(closable && c.closable);
        const entry = {
            id,
            title,
            element,
            frame,
            closable: canClose,
            resizable: phone ? false : Boolean(resizable && c.resizable),
            closed: canClose ? Boolean(stored?.closed) : false,
            pinned: phone ? true : Boolean(stored?.pinned),
            available: true,
            onRectChange,
            onVisibilityChange,
            onMeasure
        };
        this.panels.set(id, entry);
        frame?.setPinned?.(entry.pinned);

        if (phone) {
            const rect = phonePanelRect(id, vw, vh, this.safeInsets());
            this.rects[id] = rect;
            if (element) element.hidden = false;
            this._applyRect(id, rect);
            onVisibilityChange?.(true);
            return this.getPanelState(id);
        }

        let rect = stored
            ? rectFromAnchor(id, stored, vw, vh, this.scale)
            : defaultPanelRect(id, vw, vh, this.scale, { tablet: this.isTabletLayout() });
        if (!entry.resizable && typeof onMeasure === "function") {
            const measured = onMeasure();
            if (measured?.width > 0 && measured?.height > 0) {
                rect = clampRectToViewport({ ...rect, width: measured.width, height: measured.height }, vw, vh);
            }
        }
        this.rects[id] = rect;
        if (element) {
            element.hidden = entry.closed;
        }
        const resolved = resolveOverlaps(id, this._visibleRects(), vw, vh, this._pinnedIds());
        for (const [pid, r] of Object.entries(resolved)) {
            this._applyRect(pid, r);
        }
        if (!entry.closed) {
            this._applyRect(id, resolved[id] || rect);
        }
        onVisibilityChange?.(!entry.closed);
        return this.getPanelState(id);
    }

    unregister(id) {
        this.panels.delete(id);
        delete this.rects[id];
    }

    /** Refresh dynamic dimensions of non-resizable panels (e.g. resource bar chip changes). */
    measurePanel(id) {
        if (this.isPhoneLayout()) return;
        const entry = this.panels.get(id);
        if (!entry || entry.resizable || typeof entry.onMeasure !== "function") return;
        const measured = entry.onMeasure();
        if (!measured || measured.width <= 0 || measured.height <= 0) return;
        const { vw, vh } = this.viewport();
        const prev = this.rects[id] || defaultPanelRect(id, vw, vh, this.scale, { tablet: this.isTabletLayout() });
        const cx = prev.x + prev.width / 2;
        const next = clampRectToViewport({
            x: Math.round(cx - measured.width / 2),
            y: prev.y,
            width: measured.width,
            height: measured.height
        }, vw, vh);
        this._applyRect(id, next);
    }

    /** Mark whether a panel is currently allowed by game rules (e.g. radar building). */
    setAvailable(id, available) {
        const entry = this.panels.get(id);
        if (!entry || entry.available === Boolean(available)) return;
        entry.available = Boolean(available);
        this.syncVisibility(id);
    }

    syncVisibility(id) {
        const entry = this.panels.get(id);
        if (!entry) return;
        const visible = !entry.closed && entry.available;
        if (entry.element) entry.element.hidden = !visible;
        entry.onVisibilityChange?.(visible);
    }

    beginDrag(id) {
        if (this.isPhoneLayout()) return;
        const rect = this.rects[id];
        if (!rect) return;
        this.dragStartRect = { ...rect };
        this._showGhost(rect);
    }

    moveDrag(id, dx, dy) {
        if (this.isPhoneLayout() || !this.dragStartRect) return;
        const { vw, vh } = this.viewport();
        const raw = {
            x: this.dragStartRect.x + dx,
            y: this.dragStartRect.y + dy,
            width: this.dragStartRect.width,
            height: this.dragStartRect.height
        };
        const { rect: snapped } = snapPanelRect(id, raw, this._visibleRects(), vw, vh, SNAP_DISTANCE_PX);
        this._showGhost(snapped);
        this._applyRect(id, snapped);
    }

    endDrag(id) {
        if (this.isPhoneLayout() || !this.dragStartRect) return;
        const target = this.activeGhostRect || this.rects[id];
        this.dragStartRect = null;
        this._showGhost(null);
        const { vw, vh } = this.viewport();
        const visible = this._visibleRects();
        if (target) visible[id] = target;
        const resolved = resolveOverlaps(id, visible, vw, vh, this._pinnedIds());
        for (const [pid, r] of Object.entries(resolved)) {
            this._applyRect(pid, r);
        }
        this._persist();
    }

    nudgePanel(id, dx, dy) {
        if (this.isPhoneLayout()) return;
        const entry = this.panels.get(id);
        const rect = this.rects[id];
        if (!entry || entry.pinned || !rect) return;
        const { vw, vh } = this.viewport();
        const raw = { x: rect.x + dx, y: rect.y + dy, width: rect.width, height: rect.height };
        const { rect: snapped } = snapPanelRect(id, raw, this._visibleRects(), vw, vh, 10);
        const visible = this._visibleRects();
        visible[id] = snapped;
        const resolved = resolveOverlaps(id, visible, vw, vh, this._pinnedIds());
        for (const [pid, r] of Object.entries(resolved)) {
            this._applyRect(pid, r);
        }
        this._persist();
    }

    beginResize(id) {
        if (this.isPhoneLayout()) return;
        const rect = this.rects[id];
        if (!rect) return;
        this.resizeStartRect = { ...rect };
    }

    moveResize(id, dw, dh) {
        if (this.isPhoneLayout()) return;
        const entry = this.panels.get(id);
        if (!entry?.resizable || !this.resizeStartRect) return;
        const { vw, vh } = this.viewport();
        const c = panelConstraints(id, vw, vh);
        let width;
        let height;
        if (c.square) {
            const inner = clampPanelResize(
                id,
                this.resizeStartRect.width + dw,
                this.resizeStartRect.height - HEADER_HEIGHT_PX + dh,
                vw,
                vh
            );
            width = inner.width;
            height = inner.height + HEADER_HEIGHT_PX;
        } else {
            const clamped = clampPanelResize(
                id,
                this.resizeStartRect.width + dw,
                this.resizeStartRect.height + dh,
                vw,
                vh
            );
            width = clamped.width;
            height = clamped.height;
        }
        const rect = clampRectToViewport({
            x: this.resizeStartRect.x,
            y: this.resizeStartRect.y,
            width,
            height
        }, vw, vh);
        this._applyRect(id, rect);
    }

    endResize(id) {
        if (this.isPhoneLayout() || !this.resizeStartRect) return;
        this.resizeStartRect = null;
        const { vw, vh } = this.viewport();
        const resolved = resolveOverlaps(id, this._visibleRects(), vw, vh, this._pinnedIds());
        for (const [pid, r] of Object.entries(resolved)) {
            this._applyRect(pid, r);
        }
        this._persist();
    }

    resizeByKey(id, dw, dh) {
        if (this.isPhoneLayout()) return;
        this.beginResize(id);
        this.moveResize(id, dw, dh);
        this.endResize(id);
    }

    resetPanelSize(id) {
        if (this.isPhoneLayout()) return;
        const entry = this.panels.get(id);
        if (!entry) return;
        const { vw, vh } = this.viewport();
        const def = defaultPanelRect(id, vw, vh, this.scale, { tablet: this.isTabletLayout() });
        const curr = this.rects[id] || def;
        const next = clampRectToViewport({ x: curr.x, y: curr.y, width: def.width, height: def.height }, vw, vh);
        const visible = this._visibleRects();
        visible[id] = next;
        const resolved = resolveOverlaps(id, visible, vw, vh, this._pinnedIds());
        for (const [pid, r] of Object.entries(resolved)) {
            this._applyRect(pid, r);
        }
        this._persist();
    }

    closePanel(id) {
        if (this.isPhoneLayout()) return false;
        const entry = this.panels.get(id);
        if (!entry || !entry.closable) return false;
        entry.closed = true;
        this.syncVisibility(id);
        this._persist();
        return true;
    }

    openPanel(id) {
        const entry = this.panels.get(id);
        if (!entry) return false;
        entry.closed = false;
        this.syncVisibility(id);
        const { vw, vh } = this.viewport();
        if (this.isPhoneLayout()) {
            this._applyRect(id, phonePanelRect(id, vw, vh, this.safeInsets()));
            return true;
        }
        const resolved = resolveOverlaps(id, this._visibleRects(), vw, vh, this._pinnedIds());
        for (const [pid, r] of Object.entries(resolved)) {
            this._applyRect(pid, r);
        }
        this._persist();
        return true;
    }

    togglePanel(id) {
        const entry = this.panels.get(id);
        if (!entry) return false;
        return entry.closed ? this.openPanel(id) : this.closePanel(id);
    }

    setPinned(id, pinned) {
        if (this.isPhoneLayout()) return;
        const entry = this.panels.get(id);
        if (!entry) return;
        entry.pinned = Boolean(pinned);
        entry.frame?.setPinned?.(entry.pinned);
        this._persist();
    }

    /** Update UI scale, rescaling default-sized panels (such as radar/top bar) immediately (UI29). */
    setScale(scale) {
        const nextScale = Number(scale);
        if (!Number.isFinite(nextScale) || nextScale <= 0) return;
        if (nextScale === this.scale) return;
        const { vw, vh } = this.viewport();
        this.scale = nextScale;
        if (this.isPhoneLayout()) {
            this.relayout(this.scale);
            return;
        }
        for (const [id] of this.panels) {
            if (!this.saved[id]) {
                this.rects[id] = defaultPanelRect(id, vw, vh, this.scale, { tablet: this.isTabletLayout() });
            } else if (id === "map") {
                const def = defaultPanelRect(id, vw, vh, this.scale, { tablet: this.isTabletLayout() });
                this.rects[id] = clampRectToViewport({
                    ...this.rects[id],
                    width: def.width,
                    height: def.height
                }, vw, vh);
                this.saved[id] = {
                    ...this.saved[id],
                    ...anchorFromRect(this.rects[id], vw, vh)
                };
            }
        }
        this.relayout(this.scale);
    }

    relayout(scale = this.scale) {
        this.scale = scale;
        const { vw, vh } = this.viewport();
        if (this.isPhoneLayout()) {
            const insets = this.safeInsets();
            for (const [id, entry] of this.panels) {
                entry.closed = false;
                const rect = phonePanelRect(id, vw, vh, insets);
                this._applyRect(id, rect);
                this.syncVisibility(id);
            }
            return;
        }
        const visible = {};
        for (const [id, entry] of this.panels) {
            const stored = this.saved[id];
            let rect = stored
                ? rectFromAnchor(id, stored, vw, vh, this.scale)
                : defaultPanelRect(id, vw, vh, this.scale, { tablet: this.isTabletLayout() });
            if (!entry.resizable && typeof entry.onMeasure === "function") {
                const measured = entry.onMeasure();
                if (measured?.width > 0 && measured?.height > 0) {
                    rect = clampRectToViewport({ ...rect, width: measured.width, height: measured.height }, vw, vh);
                }
            }
            this.rects[id] = rect;
            if (!entry.closed && entry.available) visible[id] = rect;
        }
        const resolved = resolveOverlaps(null, visible, vw, vh, this._pinnedIds());
        for (const [pid, r] of Object.entries(resolved)) {
            this._applyRect(pid, r);
        }
    }

    resetAll() {
        if (this.isPhoneLayout()) {
            this.relayout(this.scale);
            return;
        }
        resetPanelLayouts(this.storage);
        this.saved = {};
        const { vw, vh } = this.viewport();
        for (const [id, entry] of this.panels) {
            entry.closed = false;
            entry.pinned = false;
            entry.frame?.setPinned?.(false);
            let rect = defaultPanelRect(id, vw, vh, this.scale, { tablet: this.isTabletLayout() });
            if (!entry.resizable && typeof entry.onMeasure === "function") {
                const measured = entry.onMeasure();
                if (measured?.width > 0 && measured?.height > 0) {
                    rect = clampRectToViewport({ ...rect, width: measured.width, height: measured.height }, vw, vh);
                }
            }
            this._applyRect(id, rect);
            this.syncVisibility(id);
        }
        const resolved = resolveOverlaps(null, this._visibleRects(), vw, vh, new Set());
        for (const [pid, r] of Object.entries(resolved)) {
            this._applyRect(pid, r);
        }
    }

    getPanelState(id) {
        const entry = this.panels.get(id);
        if (!entry) return null;
        return {
            id,
            title: entry.title,
            closable: entry.closable,
            resizable: entry.resizable,
            closed: entry.closed,
            pinned: entry.pinned,
            available: entry.available,
            rect: this.rects[id] ? { ...this.rects[id] } : null
        };
    }

    listPanels() {
        return [...this.panels.keys()].map((id) => this.getPanelState(id));
    }

    destroy() {
        this._unsubProfile?.();
        this._unsubProfile = null;
        this.win?.removeEventListener?.("resize", this._onWindowResize);
        this.ghostEl?.remove();
        this.ghostEl = null;
        this.panels.clear();
    }
}

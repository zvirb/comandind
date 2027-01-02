import { minimapPointToWorld } from "./minimapMath.js";
import { Camera } from "../core/Camera.js";
import { SCROLL_AXES } from "../scenes/gameInput.js";
import { createPanelFrame } from "./kit/panelFrame.js";
import { FACTION_SKINS, SHARED_COLORS } from "../theme/colors.js";
import { drawView, prepareTerrain, visibleFrames } from "./battleViewRenderer.js";

/** A window of its own has no style sheet of the game, so its few colours come straight from the theme. */
const SKIN = FACTION_SKINS.factionA;

// Move the live controls, retaining their command handlers and state. A marker
// restores their original position when the player switches panel or closes.
export function dockControls(panels, popup) {
    if (!panels) return;
    const doc = popup.document;
    const picker = doc.createElement("select");
    picker.setAttribute("aria-label", "Move a panel to this window");
    picker.style.cssText = `position:absolute;right:6px;top:3px;max-width:28%;background:${SKIN["hud-surface"]};color:${SKIN["hud-accent-hover"]}`;
    const option = (value, label) => {
        const item = doc.createElement("option");
        item.value = value;
        item.textContent = label;
        picker.append(item);
    };
    option("", "Panels");
    for (const { id, title } of panels.listPanels()) {
        if (id !== "map" && !id.startsWith("battlefield-")) option(id, title);
    }
    doc.body.append(picker);
    let docked;
    const restore = () => {
        if (!docked) return;
        const { marker, element, closed, id } = docked;
        marker.replaceWith(element);
        element.removeAttribute("data-battle-dock");
        if (closed) panels.closePanel(id);
        docked = null;
        picker.value = "";
    };
    picker.onchange = () => {
        const id = picker.value;
        restore();
        const entry = panels.panels.get(id);
        if (!entry?.element || entry.element.ownerDocument !== document || !entry.available) {
            picker.value = "";
            return;
        }
        if (!doc.getElementById("dock-styles")) {
            for (const style of document.querySelectorAll("link[rel=stylesheet], style")) {
                const copy = style.cloneNode(true);
                if (style.href) copy.href = style.href;
                doc.head.append(copy);
            }
            const css = doc.createElement("style");
            css.id = "dock-styles";
            css.textContent = `
                [data-battle-dock] {position:fixed!important;left:auto!important;right:6px!important;
                    top:34px!important;max-height:calc(100vh - 40px)!important;max-width:96vw!important}
                [data-battle-dock] :is(.ui-frame__header,.ui-frame__grip,.ui-frame__resize){display:none!important}
            `;
            doc.head.append(css);
        }
        const { element, closed } = entry;
        const marker = document.createComment("Battlefield panel");
        element.before(marker);
        docked = { marker, element, id, closed };
        if (closed) panels.openPanel(id);
        element.setAttribute("data-battle-dock", "");
        doc.body.append(element);
        picker.value = id;
        picker.blur();
    };
    return restore;
}

function mountPanel(scene, id, canvas, close) {
    const panels = scene.panelManager;
    const frame = createPanelFrame({
        id, title: "Battlefield", content: canvas, faction: scene.playerFaction,
        closable: true, resizable: true, onClose: close,
        onDragStart: () => panels.beginDrag(id),
        onDragMove: (dx, dy) => panels.moveDrag(id, dx, dy),
        onDragEnd: () => panels.endDrag(id),
        onKeyMove: (dx, dy) => panels.nudgePanel(id, dx, dy),
        onResizeStart: () => panels.beginResize(id),
        onResizeMove: (dx, dy) => panels.moveResize(id, dx, dy),
        onResizeEnd: () => panels.endResize(id),
        onResetSize: () => panels.resetPanelSize(id),
        onKeyResize: (dx, dy) => panels.resizeByKey(id, dx, dy),
        onPinToggle: pinned => panels.setPinned(id, pinned)
    });
    document.body.append(frame.root);
    panels.register({ id, element: frame.root, frame, title: "Battlefield", resizable: true });
    panels.openPanel(id);
    return () => {
        panels.unregister(id);
        frame.destroy();
        frame.root.remove();
    };
}

function bindInput(scene, view) {
    const { canvas, camera, popup } = view;
    const selection = scene.selectionSystem;
    const point = e => camera.screenToWorld(e.clientX, e.clientY, canvas);
    canvas.oncontextmenu = e => e.preventDefault();
    canvas.onwheel = e => {
        e.preventDefault();
        camera.stepZoom(-Math.sign(e.deltaY), e.offsetX, e.offsetY);
    };
    canvas.onpointerdown = e => {
        canvas.focus();
        canvas.setPointerCapture(e.pointerId);
        if (e.button === 1) view.pan = true;
        if (e.button === 2) view.right = e;
        if (e.button === 0) view.drag = { start: point(e), end: point(e) };
    };
    canvas.onpointermove = e => {
        if (view.pan) camera.setPosition(camera.x - e.movementX / camera.scale, camera.y - e.movementY / camera.scale);
        if (view.drag) view.drag.end = point(e);
    };
    canvas.onlostpointercapture = () => {
        view.pan = false;
        view.drag = null;
    };
    canvas.onpointerup = e => {
        const { x, y } = point(e);
        if (scene.inGameMenu?.isOpen() || selection.toolActive) return;
        if (e.button === 0 && selection.onPointPicked) {
            const start = view.drag?.start;
            view.drag = null;
            const isArea = selection.pointPickIsArea && start && Math.hypot(x - start.x, y - start.y) * camera.scale > 4;
            selection.pointPicked(isArea ? { ...start, endX: x, endY: y } : { x, y }, e);
            return;
        }
        if (e.button === 0 && view.drag && !selection.commandsDisabled) {
            const { start } = view.drag;
            view.drag = null;
            if (Math.hypot(x - start.x, y - start.y) * camera.scale > 4) {
                selection.selectEntitiesInBox(Math.min(x, start.x), Math.min(y, start.y),
                    Math.max(x, start.x), Math.max(y, start.y), e.shiftKey);
            } else {
                const hit = selection.getEntityAtPosition(x, y, true);
                if (!e.shiftKey && !e.ctrlKey) selection.clearSelection();
                if (hit) selection.toggleEntitySelection(hit);
            }
        }
        if (e.button === 2 && view.right) {
            const visibility = {
                isTargetVisible: entity => scene.contacts.shows(entity),
                isExplored: pos => scene.isExploredAt(pos)
            };
            selection.handleRightMouseDown(view.right, camera, canvas, visibility);
            selection.handleRightMouseUp(e, camera, canvas);
            view.right = null;
        }
    };
    const keys = popup || canvas;
    keys.onkeydown = e => {
        if (e.defaultPrevented || e.target?.closest?.("input,select,textarea,button")) return;
        const hit = scene.keyMap.match(e, ["match"]);
        const scroll = SCROLL_AXES[hit?.id];
        if (scroll) {
            camera.setPosition(camera.x + (scroll.axis === "x" ? scroll.sign * 48 : 0) / camera.scale,
                camera.y + (scroll.axis === "y" ? scroll.sign * 48 : 0) / camera.scale);
        } else if (hit?.id === "bigMap") {
            if (scene.minimap?.isVisible()) view.map.hidden = !view.map.hidden;
            else scene.showNotice("Radar unavailable.");
        } else {
            const { services } = scene;
            const primary = services.camera;
            const selectionCamera = selection.camera;
            try {
                services.camera = camera;
                selection.camera = camera;
                services.application.view.dispatchEvent(new KeyboardEvent("keydown", e));
            } finally {
                services.camera = primary;
                selection.camera = selectionCamera;
            }
        }
        if (hit || e.key === "Escape") e.preventDefault();
    };
    keys.onkeyup = e => scene.services.application.view.dispatchEvent(new KeyboardEvent("keyup", e));
}

export class BattleViews {
    constructor(scene) {
        this.scene = scene;
        this.views = new Set();
        this.closeAll = () => {
            for (const view of this.views) this.close(view);
        };
        if (typeof window === "undefined") return;
        window.addEventListener("pagehide", this.closeAll);
    }

    open(point) {
        const { scene } = this;
        if (!scene.terrainRenderer || !scene.contacts) {
            scene.showNotice("Battlefield windows require a loaded map.");
            return;
        }
        if (this.views.size >= 3) {
            scene.showNotice("Three battlefield views are already open.");
            return;
        }
        const primary = scene.services.camera;
        const center = point || primary.screenToWorld(primary.screenWidth / 2, primary.screenHeight / 2);
        const popup = window.open("", "_blank", "popup,width=880,height=560");
        const doc = popup?.document || document;
        const canvas = doc.createElement("canvas");
        canvas.tabIndex = 0;
        canvas.style.cssText = "display:block;width:100%;height:100%;cursor:crosshair;touch-action:none;outline:none";
        const camera = new Camera({ scale: {} }, 1, 1);
        camera.bounds = primary.bounds;
        camera.scale = camera.targetScale = primary.scale;
        camera.reducedMotion = primary.reducedMotion;
        const map = doc.createElement("canvas");
        map.width = map.height = 180;
        map.hidden = true;
        map.style.cssText = `position:absolute;right:8px;top:32px;width:180px;height:180px;border:1px solid ${SKIN["hud-bezel-trim"]}`;
        const id = [1, 2, 3].map(i => "battlefield-" + i).find(name => ![...this.views].some(v => v.id === name));
        const view = { id, popup, camera, canvas, center, map, ground: document.createElement("canvas") };
        this.views.add(view);
        if (popup) {
            doc.title = "Battlefield " + id.slice(-1);
            doc.body.style.cssText = `margin:0;background:${SHARED_COLORS["color-void"]};overflow:hidden;color:${SKIN["hud-ink-primary"]};font:13px system-ui`;
            const title = doc.createElement("div");
            title.style.cssText = `padding:0 10px;line-height:28px;color:${SKIN["hud-accent-hover"]}`;
            canvas.style.height = "calc(100vh - 28px)";
            doc.body.append(title, canvas, map);
            view.title = title;
            view.restorePanels = dockControls(scene.panelManager, popup);
            popup.addEventListener("pagehide", () => this.close(view, false), { once: true });
            const pulse = () => {
                if (!this.views.has(view)) return;
                const host = scene.services.gameLoop;
                if (host && (document.hidden || performance.now() - host.lastTime > 100)) host.wake();
                if (view.pending) {
                    drawView(scene, view, view.pending);
                    view.pending = null;
                }
                view.raf = popup.requestAnimationFrame(pulse);
            };
            view.raf = popup.requestAnimationFrame(pulse);
        } else {
            scene.showNotice("Pop-up blocked. Battlefield opened in a panel.");
            view.unmount = mountPanel(scene, id, canvas, () => this.close(view));
            canvas.parentElement.append(map);
        }
        map.onclick = e => {
            const radar = scene.minimap;
            if (!radar?.isVisible()) return;
            const { fit, grid } = radar;
            const at = minimapPointToWorld(e.offsetX * radar.boxSize / map.clientWidth,
                e.offsetY * radar.boxSize / map.clientHeight, fit, grid.width, grid.height, grid.tileSize);
            camera.centerOn(at.x, at.y);
            camera.setPosition(camera.targetX, camera.targetY);
        };
        bindInput(scene, view);
        canvas.focus();
    }

    prepareTerrain() {
        for (const view of this.views) {
            const { canvas, camera, popup } = view;
            if (popup?.closed) {
                this.close(view, false);
                continue;
            }
            if (popup?.document.hidden) continue;
            const w = canvas.clientWidth, h = canvas.clientHeight;
            if (!w || !h) continue;
            if (canvas.width !== w || canvas.height !== h || view.center) {
                const center = view.center || camera.screenToWorld(camera.screenWidth / 2, camera.screenHeight / 2);
                canvas.width = w;
                canvas.height = h;
                camera.resize(w, h);
                camera.centerOn(center.x, center.y);
                camera.setPosition(camera.targetX, camera.targetY);
                view.center = null;
            }
            camera.update(1 / 60);
            prepareTerrain(this.scene, view);
        }
    }

    render() {
        if (!this.views.size) return;
        const frames = visibleFrames(this.scene, [...this.views]);
        for (const view of this.views) {
            if (!view.key || view.popup?.document.hidden) continue;
            // A slow popup paints only the latest frame. Never queue stale frames.
            if (view.popup) view.pending = frames;
            else drawView(this.scene, view, frames);
            if (view.title) {
                const label = view.popup.document.title + (this.scene.match.paused ? " · PAUSED" : "") +
                    "   ·   Middle drag to pan   ·   Wheel to zoom   ·   M for radar";
                if (view.title.textContent !== label) view.title.textContent = label;
            }
            if (!view.map.hidden && view.radarTick !== this.scene.world.tick) {
                view.radarTick = this.scene.world.tick;
                const radar = this.scene.minimap;
                if (!radar?.isVisible()) view.map.hidden = true;
                else radar.drawRadar(view.map.getContext("2d"), view.camera, view.map.width / radar.boxSize);
            }
        }
    }

    /** True if a window of its own shows the battlefield now, for a player with two screens. */
    isSeen() {
        return [...this.views].some(({ popup }) => popup && !popup.closed && !popup.document.hidden);
    }

    shiftPosition(shift) {
        for (const view of this.views) view.camera.shiftPosition(shift);
    }

    close(view, closePopup = true) {
        if (!this.views.delete(view)) return;
        view.restorePanels?.();
        view.unmount?.();
        if (view.popup && !view.popup.closed) {
            view.popup.cancelAnimationFrame(view.raf);
            if (closePopup) view.popup.close();
        }
    }

    destroy() {
        this.closeAll();
        if (typeof window !== "undefined") window.removeEventListener("pagehide", this.closeAll);
    }
}

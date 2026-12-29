import { Camera } from "../core/Camera.js";
import { SCROLL_AXES } from "../scenes/gameInput.js";
import { createPanelFrame } from "./kit/panelFrame.js";
import { drawView, prepareTerrain, visibleFrames } from "./battleViewRenderer.js";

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
            const pick = selection.onPointPicked;
            selection.onPointPicked = null;
            selection.pointPickMode = null;
            pick({ x, y });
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
        const hit = scene.keyMap.match(e, ["match"]);
        const scroll = SCROLL_AXES[hit?.id];
        if (scroll) {
            camera.setPosition(camera.x + (scroll.axis === "x" ? scroll.sign * 48 : 0) / camera.scale,
                camera.y + (scroll.axis === "y" ? scroll.sign * 48 : 0) / camera.scale);
        } else if (hit?.id === "bigMap") {
            view.map.hidden = !view.map.hidden;
        } else {
            const { services } = scene;
            const primary = services.camera;
            try {
                services.camera = camera;
                services.application.view.dispatchEvent(new KeyboardEvent("keydown", e));
            } finally {
                services.camera = primary;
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
        if (scene.match.online && typeof Worker !== "undefined") {
            this.clock = new Worker("/onlineClock.js");
            this.clock.onmessage = () => {
                if (document.hidden) scene.services.gameLoop?.wake();
            };
        }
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
        map.style.cssText = "position:absolute;right:8px;top:32px;width:180px;height:180px;border:1px solid #c59b38";
        const id = [1, 2, 3].map(i => "battlefield-" + i).find(name => ![...this.views].some(v => v.id === name));
        const view = { id, popup, camera, canvas, center, map, ground: document.createElement("canvas") };
        this.views.add(view);
        if (popup) {
            doc.title = "Battlefield " + id.slice(-1);
            doc.body.style.cssText = "margin:0;background:#0b0d10;overflow:hidden;color:#eee;font:13px system-ui";
            const title = doc.createElement("div");
            title.style.cssText = "padding:0 10px;line-height:28px;color:#f4d38b";
            canvas.style.height = "calc(100vh - 28px)";
            doc.body.append(title, canvas, map);
            view.title = title;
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
            const x = (e.offsetX * radar.boxSize / map.clientWidth - fit.drawX) / fit.drawWidth;
            const y = (e.offsetY * radar.boxSize / map.clientHeight - fit.drawY) / fit.drawHeight;
            camera.centerOn(x * grid.width * grid.tileSize, y * grid.height * grid.tileSize);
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
            if (!view.map.hidden) {
                const radar = this.scene.minimap;
                const ctx = view.map.getContext("2d");
                ctx.clearRect(0, 0, 180, 180);
                if (radar?.isVisible()) ctx.drawImage(radar.canvas, 0, 0, 180, 180);
            }
        }
    }

    shiftPosition(shift) {
        for (const view of this.views) view.camera.shiftPosition(shift);
    }

    close(view, closePopup = true) {
        if (!this.views.delete(view)) return;
        view.unmount?.();
        if (view.popup && !view.popup.closed) {
            view.popup.cancelAnimationFrame(view.raf);
            if (closePopup) view.popup.close();
        }
    }

    destroy() {
        this.closeAll();
        this.clock?.terminate();
        if (typeof window !== "undefined") window.removeEventListener("pagehide", this.closeAll);
    }
}

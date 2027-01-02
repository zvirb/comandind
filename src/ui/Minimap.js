/**
 * Interactive DS09 minimap widget (M07).
 *
 * Shows downsampled terrain (cached offscreen canvas), strip mines / diesel
 * seeps, units, buildings and headquarters by side (DS03, DS22),
 * a ping where an enemy was spotted, and the live camera viewport box.
 * Supports square, non-square, and very large maps up to 1024x1024 tiles.
 * Left-click/drag moves the camera; right-click issues a move order for
 * selected units through SelectionSystem / CommandSystem.
 * It is only on the screen while the player has a working radar building (B08).
 */

import { hudLayout } from "../theme/layout.js";
import {
    computeCameraBox,
    computeMinimapFit,
    minimapPointToWorld,
    rasterizeTerrainToRGBA,
    worldToMinimapPoint
} from "./minimapMath.js";
import { drawOreMark } from "./orePatches.js";
import { drawLitGlow, drawMark, drawPing, drawRadioIntercept, drawSeep, drawSpottedLabel, marksFor, pingLabelFor, rivalLitGlowsFor } from "./minimapMarks.js";
import { drawSeaRoutes } from "./seaSupplyHud.js";
import { createPanelFrame } from "./kit/panelFrame.js";

const EXPAND_LABEL = "Expand radar to full-screen map";

function createExpandIcon(doc = document) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = doc.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 12 12");
    svg.setAttribute("aria-hidden", "true");
    const path = doc.createElementNS(ns, "path");
    path.setAttribute("d", "M1.5 4.5V1.5h3M10.5 4.5V1.5h-3M1.5 7.5v3h3M10.5 7.5v3h-3");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.5");
    path.setAttribute("stroke-linecap", "square");
    svg.appendChild(path);
    return svg;
}

export class Minimap {
    constructor({ grid, world, camera, selectionSystem = null, parent = null, isVisible = () => true, contacts = null, fogMap = null, getSeeps = () => [], getSeaRoutes = () => [], reducedMotion = false, shapeCues = true, onOpenBigMap = null, onOpenView = null, panelManager = null, faction = "factionA", keyMap = null } = {}) {
        this.grid = grid;
        this.world = world;
        this.camera = camera;
        this.onOpenView = onOpenView;
        this.selectionSystem = selectionSystem;
        this.parent = parent || (typeof document !== "undefined" ? document.body : null);
        this.isVisible = isVisible;
        this.fogMap = fogMap;
        this.contacts = contacts; // RadarContacts: which enemies the player sees; without it all show
        this.getSeaRoutes = getSeaRoutes; // the player's ways across the water (UI88)
        this.getSeeps = getSeeps; // oil seeps to light up while an oil rig is selected
        this.reducedMotion = Boolean(reducedMotion);
        this.shapeCues = shapeCues !== false;
        this.onOpenBigMap = onOpenBigMap;
        this.panelManager = panelManager;
        this.faction = faction;
        this.keyMap = keyMap;
        this.alertPings = [];
        this.destroyed = false;
        this.dragging = false;
        this.expandBtn = null;

        this.canvas = document.createElement("canvas");
        this.canvas.id = "game-minimap";
        this.canvas.style.cssText = this.panelManager
            ? "display:block;width:100%;height:100%;background:var(--color-void);cursor:crosshair;user-select:none;touch-action:none;"
            : [
                "position:fixed",
                "z-index:25",
                "background:var(--color-void)",
                "border:2px solid var(--hud-bezel-trim)",
                "border-radius:2px",
                "box-shadow:var(--shadow-float)",
                "cursor:crosshair",
                "user-select:none",
                "touch-action:none"
            ].join(";");
        this.ctx = this.canvas.getContext("2d");

        this.terrainCanvas = document.createElement("canvas");
        this.terrainCtx = this.terrainCanvas.getContext("2d");
        this.fit = { drawX: 0, drawY: 0, drawWidth: 0, drawHeight: 0, scale: 0 };
        this.boxSize = 216;

        this._onPointerDown = this._handlePointerDown.bind(this);
        this._onPointerMove = this._handlePointerMove.bind(this);
        this._onPointerUp = this._handlePointerUp.bind(this);
        this._onTouchStart = this._handleTouchStart.bind(this);
        this._onTouchMove = this._handleTouchMove.bind(this);
        this._onTouchEnd = this._handleTouchEnd.bind(this);
        this._onContextMenu = this._handleContextMenu.bind(this);

        this.canvas.addEventListener("pointerdown", this._onPointerDown);
        window.addEventListener("pointermove", this._onPointerMove);
        window.addEventListener("pointerup", this._onPointerUp);
        this.canvas.addEventListener("touchstart", this._onTouchStart, { passive: false });
        this.canvas.addEventListener("touchmove", this._onTouchMove, { passive: false });
        this.canvas.addEventListener("touchend", this._onTouchEnd, { passive: false });
        this.canvas.addEventListener("touchcancel", this._onTouchEnd, { passive: true });
        this.canvas.addEventListener("contextmenu", this._onContextMenu);

        if (this.panelManager) {
            const extraActions = this.onOpenBigMap
                ? [{
                    id: "radar-expand-btn",
                    action: "expand",
                    label: EXPAND_LABEL,
                    title: this._expandTitle(),
                    content: createExpandIcon(),
                    onClick: () => this.onOpenBigMap?.()
                }]
                : [];
            this.frame = createPanelFrame({
                id: "map",
                elementId: "radar-panel",
                className: "radar-panel",
                title: "Radar",
                faction: this.faction,
                closable: true,
                resizable: true,
                content: this.canvas,
                extraActions,
                onDragStart: () => this.panelManager.beginDrag("map"),
                onDragMove: (dx, dy) => this.panelManager.moveDrag("map", dx, dy),
                onDragEnd: () => this.panelManager.endDrag("map"),
                onKeyMove: (dx, dy) => this.panelManager.nudgePanel("map", dx, dy),
                onResizeStart: () => this.panelManager.beginResize("map"),
                onResizeMove: (dw, dh) => this.panelManager.moveResize("map", dw, dh),
                onResizeEnd: () => this.panelManager.endResize("map"),
                onResetSize: () => this.panelManager.resetPanelSize("map"),
                onKeyResize: (dw, dh) => this.panelManager.resizeByKey("map", dw, dh),
                onPinToggle: (next) => this.panelManager.setPinned("map", next),
                onClose: () => this.panelManager.closePanel("map")
            });
            this.expandBtn = this.frame.actionButtons?.[0] ?? null;
            if (this.parent) this.parent.appendChild(this.frame.root);
            this.panelManager.register({
                id: "map",
                title: "Radar",
                element: this.frame.root,
                frame: this.frame,
                closable: true,
                resizable: true,
                onRectChange: (rect) => {
                    const phone = typeof document !== "undefined" && document.documentElement?.dataset?.layout === "phone";
                    const inner = phone
                        ? Math.max(84, Math.round(rect.width - 4))
                        : Math.max(132, Math.round(rect.width - 8));
                    if (inner !== this.boxSize) this.setBoxSize(inner);
                }
            });
        } else {
            this.frame = null;
            if (this.parent) this.parent.appendChild(this.canvas);
            if (this.onOpenBigMap) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.id = "radar-expand-btn";
                btn.className = "ui minimap-expand-btn";
                btn.dataset.frameAction = "expand";
                btn.dataset.faction = this.faction;
                btn.setAttribute("aria-label", EXPAND_LABEL);
                btn.title = this._expandTitle();
                btn.appendChild(createExpandIcon());
                for (const evt of ["mousedown", "pointerdown", "contextmenu"]) {
                    btn.addEventListener(evt, (e) => e.stopPropagation());
                }
                btn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    this.onOpenBigMap?.();
                });
                this.expandBtn = btn;
                if (this.parent) this.parent.appendChild(btn);
            }
        }

        this.resize();
        this.rebuildTerrainCache();
        this.update();
    }

    _expandTitle() {
        return this.keyMap?.hint
            ? this.keyMap.hint(EXPAND_LABEL, "bigMap")
            : `${EXPAND_LABEL} (M)`;
    }

    showKeys(keyMap = this.keyMap) {
        this.keyMap = keyMap;
        if (this.expandBtn) {
            this.expandBtn.title = this._expandTitle();
        }
    }

    setReducedMotion(reduced) {
        this.reducedMotion = Boolean(reduced);
        this.update();
    }

    setShapeCues(enabled) {
        this.shapeCues = Boolean(enabled);
        this.update();
    }

    setGrid(grid) {
        this.grid = grid;
        this.rebuildTerrainCache();
        this.update();
    }

    /** Re-rasterize offscreen terrain bitmap and redraw minimap after GPU/WebGL context restore (E09). */
    restoreContext() {
        if (this.destroyed) return;
        this.rebuildTerrainCache();
        this.update();
    }

    setBoxSize(size) {
        if (this.destroyed || typeof window === "undefined") return;
        const phone = typeof document !== "undefined" && document.documentElement?.dataset?.layout === "phone";
        this.boxSize = Math.max(phone ? 84 : 120, Math.round(size));
        this.pixelRatio = window.devicePixelRatio || 1;
        this.canvas.width = Math.round(this.boxSize * this.pixelRatio);
        this.canvas.height = Math.round(this.boxSize * this.pixelRatio);
        this.rebuildTerrainCache();
        this.update();
    }

    resize() {
        if (this.destroyed || typeof window === "undefined") return;
        if (this.panelManager) {
            const state = this.panelManager.getPanelState("map");
            const phone = typeof document !== "undefined" && document.documentElement?.dataset?.layout === "phone";
            const inner = state?.rect
                ? (phone ? Math.max(84, Math.round(state.rect.width - 4)) : Math.max(132, Math.round(state.rect.width - 8)))
                : this.boxSize;
            this.boxSize = inner;
            this.pixelRatio = window.devicePixelRatio || 1;
            this.canvas.width = Math.round(inner * this.pixelRatio);
            this.canvas.height = Math.round(inner * this.pixelRatio);
            this.rebuildTerrainCache();
            return;
        }
        const layout = hudLayout(window.innerWidth, window.innerHeight, 1);
        const rect = layout.minimap;
        this.boxSize = rect.width;
        // Sharp marks on screens with more than one pixel per CSS pixel
        this.pixelRatio = window.devicePixelRatio || 1;
        this.canvas.width = Math.round(rect.width * this.pixelRatio);
        this.canvas.height = Math.round(rect.height * this.pixelRatio);
        this.canvas.style.left = `${rect.x}px`;
        this.canvas.style.top = `${rect.y}px`;
        this.canvas.style.width = `${rect.width}px`;
        this.canvas.style.height = `${rect.height}px`;
        if (this.expandBtn && !this.panelManager) {
            this.expandBtn.style.right = `${Math.max(4, window.innerWidth - (rect.x + rect.width) + 6)}px`;
            this.expandBtn.style.top = `${rect.y + 6}px`;
        }
        this.rebuildTerrainCache();
    }

    rebuildTerrainCache() {
        if (!this.grid || !this.terrainCtx || typeof ImageData === "undefined") return;
        this.fit = computeMinimapFit(this.grid.width, this.grid.height, this.boxSize, this.boxSize);
        if (this.fit.drawWidth <= 0 || this.fit.drawHeight <= 0) return;

        // As fine as the screen, so that it needs no stretching
        const sharpness = Math.min(2, Math.max(1, this.pixelRatio || 1));
        const [width, height] = [Math.round(this.fit.drawWidth * sharpness), Math.round(this.fit.drawHeight * sharpness)];
        Object.assign(this.terrainCanvas, { width, height });
        const rgba = rasterizeTerrainToRGBA(this.grid, width, height);
        const img = new ImageData(rgba, width, height);
        this.terrainCtx.putImageData(img, 0, 0);
    }

    _localPoint(event) {
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top
        };
    }

    _moveCameraToPoint(pt) {
        if (!this.grid || !this.camera) return;
        const worldPos = minimapPointToWorld(pt.x, pt.y, this.fit, this.grid.width, this.grid.height, this.grid.tileSize);
        this.camera.centerOn(worldPos.x, worldPos.y);
        this.camera.setPosition(this.camera.targetX, this.camera.targetY);
        if (this.camera.bounds) this.camera.applyBounds();
        this.camera.updateStagePosition();
    }

    _handlePointerDown(event) {
        const pt = this._localPoint(event);
        if (event.button === 2) {
            if (this.selectionSystem && this.grid) {
                const worldPos = minimapPointToWorld(pt.x, pt.y, this.fit, this.grid.width, this.grid.height, this.grid.tileSize);
                this.selectionSystem.issueCommandToSelected("move", worldPos, Boolean(event.shiftKey));
            }
            return;
        }
        if (event.button === 0) {
            if (event.ctrlKey && this.onOpenView) {
                this.onOpenView(minimapPointToWorld(pt.x, pt.y, this.fit, this.grid.width, this.grid.height, this.grid.tileSize));
                return;
            }
            this.dragging = true;
            this._moveCameraToPoint(pt);
        }
    }

    _handlePointerMove(event) {
        if (!this.dragging) return;
        this._moveCameraToPoint(this._localPoint(event));
    }

    _handlePointerUp() {
        this.dragging = false;
    }

    _handleTouchStart(event) {
        if (typeof event.preventDefault === "function") event.preventDefault();
        if (typeof event.stopPropagation === "function") event.stopPropagation();
        const touch = event.touches?.[0];
        if (!touch) return;
        this.dragging = true;
        this._moveCameraToPoint(this._localPoint(touch));
    }

    _handleTouchMove(event) {
        if (!this.dragging) return;
        if (typeof event.preventDefault === "function") event.preventDefault();
        if (typeof event.stopPropagation === "function") event.stopPropagation();
        const touch = event.touches?.[0];
        if (touch) this._moveCameraToPoint(this._localPoint(touch));
    }

    _handleTouchEnd(event) {
        if (typeof event.stopPropagation === "function") event.stopPropagation();
        if (!event.touches || event.touches.length === 0) {
            this.dragging = false;
        }
    }

    _handleContextMenu(event) {
        event.preventDefault();
    }

    update() {
        if (this.destroyed || !this.ctx || !this.grid) return;
        const available = this.isVisible();
        if (this.panelManager) {
            this.panelManager.setAvailable("map", available);
            const closed = Boolean(this.panelManager.getPanelState("map")?.closed);
            const visible = available && !closed;
            this.canvas.style.display = visible ? "block" : "none";
            if (!visible) {
                this.dragging = false;
                return;
            }
        } else {
            const visible = available;
            this.canvas.style.display = visible ? "block" : "none"; // hidden, it lets clicks through to the battlefield
            if (this.expandBtn) this.expandBtn.style.display = visible ? "inline-flex" : "none";
            if (!visible) {
                this.dragging = false;
                return;
            }
        }
        this.drawRadar(this.ctx, this.camera, this.pixelRatio);
    }

    // A second camera has its own viewport box even if the host panel is closed.
    drawRadar(ctx, camera, pixelRatio) {
        const size = this.boxSize;
        ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

        // Letterbox background for non-square maps
        ctx.fillStyle = "#0B0D10";
        ctx.fillRect(0, 0, size, size);

        // Cached terrain bitmap
        if (this.fit.drawWidth > 0 && this.fit.drawHeight > 0) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(this.terrainCanvas, this.fit.drawX, this.fit.drawY, this.fit.drawWidth, this.fit.drawHeight);
            this.fogMap?.draw(ctx, this.fit.drawX, this.fit.drawY, this.fit.drawWidth, this.fit.drawHeight);
        }

        // Crisp camera viewport box
        if (camera) {
            const box = computeCameraBox(
                {
                    x: camera.x,
                    y: camera.y,
                    width: camera.screenWidth / camera.scale,
                    height: camera.screenHeight / camera.scale
                },
                this.fit,
                this.grid.width,
                this.grid.height,
                this.grid.tileSize
            );
            ctx.strokeStyle = "#F2EFE6";
            ctx.lineWidth = 1.5;
            ctx.strokeRect(
                Math.round(box.x) + 0.5,
                Math.round(box.y) + 0.5,
                Math.max(4, Math.round(box.width) - 1),
                Math.max(4, Math.round(box.height) - 1)
            );
        }

        const place = (x, y) => worldToMinimapPoint(x, y, this.fit, this.grid.width, this.grid.height, this.grid.tileSize);
        drawSeaRoutes(ctx, this.getSeaRoutes(), place);
        if (this.world?.dayNight?.lighting) {
            const viewerSides = this.contacts?._activeViewerSides?.() ?? [this.contacts?.faction].filter(Boolean);
            const mapWorldW = Math.max(1, this.grid.width * this.grid.tileSize);
            const pxPerWorld = this.fit.drawWidth / mapWorldW;
            for (const glow of rivalLitGlowsFor(this.world, { viewerSides })) {
                const at = place(glow.x, glow.y);
                drawLitGlow(ctx, glow, at.x, at.y, Math.max(7, glow.radiusPx * pxPerWorld));
            }
        }
        if (this.world?.entities) {
            const locate = this.contacts
                ? (entity, at) => this.contacts.blipPosition(entity, at)
                : null;
            for (const mark of marksFor(this.world.entities, (entity) => this.contacts?.shows(entity) ?? true, locate, this.contacts?.memory?.outOfSight())) {
                const at = place(mark.x, mark.y);
                drawMark(ctx, mark, at.x, at.y, this.world, { shapeCues: this.shapeCues, viewer: this.contacts?.faction });
            }
        }

        for (const seep of this.getSeeps()) {
            const { x: tx, y: ty } = seep.seepTile ?? seep;
            const at = place((tx + 0.5) * this.grid.tileSize, (ty + 0.5) * this.grid.tileSize);
            if (seep.resourceType && seep.tiles) drawOreMark(ctx, seep.resourceType, at.x, at.y);
            else drawSeep(ctx, at.x, at.y);
        }

        for (const intercept of this.contacts?.activeIntercepts?.() ?? []) {
            const at = place(intercept.x, intercept.y);
            drawRadioIntercept(ctx, at.x, at.y);
        }

        const pings = this.contacts?.pings ?? [];
        for (const ping of pings) {
            const at = place(ping.x, ping.y);
            drawPing(ctx, at.x, at.y, this.contacts.time - ping.time, this.reducedMotion);
        }
        if (pings.length > 0) drawSpottedLabel(ctx, size, pingLabelFor(pings));

        // Alert pings (base/harvester under attack, lost unit/building) (UI05)
        const nowSec = (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000;
        if (this.alertPings.length > 0) {
            this.alertPings = this.alertPings.filter((p) => nowSec < p.untilSec);
            for (const p of this.alertPings) {
                const at = place(p.x, p.y);
                drawPing(ctx, at.x, at.y, Math.max(0, nowSec - p.startSec), this.reducedMotion);
            }
        }

        // Tactical marks placed by players or defeated helper allies (GM28 Do #3)
        if (Array.isArray(this.mapMarks) && this.mapMarks.length > 0) {
            for (const mark of this.mapMarks) {
                const at = place(mark.x, mark.y);
                ctx.save();
                ctx.strokeStyle = "#fbbf24";
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(at.x, at.y, 6, 0, Math.PI * 2);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(at.x - 4, at.y);
                ctx.lineTo(at.x + 4, at.y);
                ctx.moveTo(at.x, at.y - 4);
                ctx.lineTo(at.x, at.y + 4);
                ctx.stroke();
                ctx.restore();
            }
        }
    }

    addPing({ x, y, durationSec = 5 } = {}) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const nowSec = (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000;
        this.alertPings.push({ x, y, startSec: nowSec, untilSec: nowSec + durationSec });
        if (this.alertPings.length > 8) this.alertPings.shift();
    }

    setMarks(marks) {
        this.mapMarks = Array.isArray(marks) ? marks : [];
    }

    destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        this.canvas.removeEventListener("pointerdown", this._onPointerDown);
        window.removeEventListener("pointermove", this._onPointerMove);
        window.removeEventListener("pointerup", this._onPointerUp);
        this.canvas.removeEventListener("touchstart", this._onTouchStart);
        this.canvas.removeEventListener("touchmove", this._onTouchMove);
        this.canvas.removeEventListener("touchend", this._onTouchEnd);
        this.canvas.removeEventListener("touchcancel", this._onTouchEnd);
        this.canvas.removeEventListener("contextmenu", this._onContextMenu);
        if (this.panelManager) this.panelManager.unregister("map");
        this.frame?.destroy();
        if (this.frame?.root?.parentNode) {
            this.frame.root.parentNode.removeChild(this.frame.root);
        } else {
            if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
            if (this.expandBtn?.parentNode) this.expandBtn.parentNode.removeChild(this.expandBtn);
        }
        this.expandBtn = null;
        this.grid = null;
        this.world = null;
        this.camera = null;
        this.selectionSystem = null;
        this.contacts = null;
    }
}

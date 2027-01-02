/**
 * Expandable Tactical Big Map overlay (UI27 / DS28).
 *
 * - Fills most of the viewport while keeping exact map aspect ratio.
 * - Closes on Esc, M, the close button, clicking outside the frame, or when
 *   the player loses their working radar building.
 * - Left-click jumps the camera there and closes; left-drag pans when zoomed;
 *   right-click sends selected units there and leaves the map open; wheel
 *   zooms up to 4x around the cursor.
 * - Renders terrain ONCE per open/resize into an offscreen bitmap (capped to
 *   512 px wide for < 100 ms open even on 1024x1024 maps), then draws only
 *   marks, lines, resource sites, names, pings, and the camera box per frame.
 */

import { BuildingComponent, TransformComponent } from "../ecs/Component.js";
import { linesOf } from "../ecs/economy/NetworkLines.js";
import { STRIP_MINE_DEFAULTS } from "../map/stripMines.js";
import { button, el } from "./kit/controls.js";
import { drawOreMark } from "./orePatches.js";
import { drawLitGlow, drawMark, drawPing, drawRadioIntercept, drawSeep, marksFor, rivalLitGlowsFor } from "./minimapMarks.js";
import { drawSeaRoutes } from "./seaSupplyHud.js";
import { rasterizeTerrainToRGBA } from "./minimapMath.js";
import {
    BIG_MAP_DRAG_THRESHOLD_PX,
    bigMapPointToWorld,
    clampBigMapView,
    fitBigMapCanvas,
    loadBigMapLayers,
    saveBigMapLayers,
    worldToBigMapPoint,
    zoomBigMapAt
} from "./bigMapMath.js";

const MAX_RASTER_SIDE = 512;

const LINE_COLORS = Object.freeze({
    "power-line": "#facc15",
    "sea-cable": "#38bdf8",
    pipeline: "#fb923c",
    "sea-pipe": "#f97316",
    railway: "#cbd5e1"
});

const LAYER_SPECS = Object.freeze([
    { id: "resources", label: "Resources" },
    { id: "lines", label: "Lines" },
    { id: "names", label: "Names" },
    { id: "units", label: "Units" }
]);

export class BigMapOverlay {
    constructor({
        grid,
        world,
        camera,
        selectionSystem = null,
        contacts = null,
        fogMap = null,
        getSeeps = () => [], getSeaRoutes = () => [],
        getAlertPings = () => [],
        isRadarAvailable = () => true,
        onOpenView = null,
        onRadarLost = () => {},
        onClose = () => {},
        reducedMotion = false,
        faction = "factionA",
        storage = (typeof localStorage !== "undefined" ? localStorage : null),
        doc = (typeof document !== "undefined" ? document : null)
    } = {}) {
        Object.assign(this, {
            grid,
            world,
            camera,
            selectionSystem,
            contacts,
            fogMap,
            getSeeps,
            getSeaRoutes,
            getAlertPings,
            isRadarAvailable,
            onOpenView,
            onRadarLost,
            onClose,
            reducedMotion,
            faction,
            storage,
            doc
        });

        this.layers = loadBigMapLayers(this.storage);
        this.open = false;
        this.destroyed = false;
        this.view = { zoom: 1, panX: 0, panY: 0 };
        this.canvasW = 640;
        this.canvasH = 640;
        this.pixelRatio = 1;
        this.dragState = null;

        this.terrainCanvas = this.doc ? this.doc.createElement("canvas") : null;
        this.terrainCtx = this.terrainCanvas?.getContext?.("2d") ?? null;
        this.terrainBuiltFor = null;

        this.root = null;
        this.canvas = null;
        this.ctx = null;
        this.zoomBadge = null;
        this.layerButtons = new Map();

        if (this.doc?.body) this._build();
    }

    _build() {
        const title = el("h2", { class: "font-heading big-map__title" }, "Tactical Map");
        const toggles = LAYER_SPECS.map(({ id, label }) => {
            const btn = button({
                label,
                pressed: this.layers[id],
                onClick: () => {
                    this.layers[id] = !this.layers[id];
                    btn.setAttribute("aria-pressed", String(this.layers[id]));
                    saveBigMapLayers(this.layers, this.storage);
                    this.render();
                }
            });
            btn.dataset.layer = id;
            btn.classList.add("big-map__layer-btn");
            this.layerButtons.set(id, btn);
            return btn;
        });

        this.zoomBadge = el("span", { class: "big-map__zoom", "aria-label": "Map zoom" }, "1.0×");
        const closeBtn = button({
            label: "Close big map",
            iconId: "close",
            iconOnly: true,
            onClick: () => this.close()
        });
        closeBtn.id = "big-map-close";
        closeBtn.setAttribute("aria-label", "Close big map");
        closeBtn.classList.add("big-map__close");

        const header = el(
            "header",
            { class: "big-map__header" },
            title,
            el("div", { class: "big-map__layers", role: "group", "aria-label": "Map layers" }, ...toggles),
            this.zoomBadge,
            closeBtn
        );

        this.canvas = this.doc.createElement("canvas");
        this.canvas.id = "big-map-canvas";
        this.canvas.className = "big-map__canvas";
        this.ctx = this.canvas.getContext?.("2d") ?? null;

        const stop = (e) => e.stopPropagation();
        this.canvas.addEventListener("pointerdown", (e) => this._onPointerDown(e));
        this.canvas.addEventListener("pointermove", (e) => this._onPointerMove(e));
        this.canvas.addEventListener("pointerup", (e) => this._onPointerUp(e));
        this.canvas.addEventListener("pointercancel", () => { this.dragState = null; });
        this.canvas.addEventListener("wheel", (e) => this._onWheel(e), { passive: false });
        this.canvas.addEventListener("contextmenu", (e) => { e.preventDefault(); stop(e); });

        this.frame = el("div", { class: "ui-panel big-map__frame", onclick: stop, onmousedown: stop, onpointerdown: stop }, header, this.canvas);
        this.root = el(
            "div",
            {
                id: "big-map-overlay",
                class: "ui big-map-overlay",
                role: "dialog",
                "aria-modal": "false",
                "aria-label": "Tactical Map",
                "data-faction": this.faction,
                hidden: true,
                onclick: () => this.close(),
                onmousedown: stop
            },
            this.frame
        );
        this.doc.body.appendChild(this.root);
    }

    isOpen() {
        return this.open;
    }

    setGrid(grid) {
        this.grid = grid;
        this.terrainBuiltFor = null;
        if (this.open) {
            this.resize();
            this.rebuildTerrainCache();
            this.render();
        }
    }

    show() {
        if (this.destroyed || !this.grid) return false;
        if (!this.isRadarAvailable()) return false;
        this.open = true; // with the zoom and the part of the map it had last
        this.dragState = null;
        if (this.root) this.root.hidden = false;
        this.resize();
        this.rebuildTerrainCache();
        this.render();
        return true;
    }

    close() {
        if (!this.open) return;
        this.open = false;
        this.dragState = null;
        if (this.root) this.root.hidden = true;
        this.onClose?.();
    }

    toggle() {
        return this.open ? (this.close(), false) : this.show();
    }

    resize() {
        if (!this.grid || !this.canvas) return;
        const win = this.doc?.defaultView || (typeof window !== "undefined" ? window : null);
        const vw = win?.innerWidth || 1280;
        const vh = win?.innerHeight || 720;
        const fit = fitBigMapCanvas(this.grid.width, this.grid.height, vw, vh);
        this.canvasW = fit.width;
        this.canvasH = fit.height;
        this.pixelRatio = win?.devicePixelRatio || 1;
        this.canvas.width = Math.max(1, Math.round(fit.width * this.pixelRatio));
        this.canvas.height = Math.max(1, Math.round(fit.height * this.pixelRatio));
        this.canvas.style.width = `${fit.width}px`;
        this.canvas.style.height = `${fit.height}px`;
        this.view = clampBigMapView(this.view, this.canvasW, this.canvasH);
    }

    rebuildTerrainCache() {
        if (!this.grid || !this.terrainCtx || typeof ImageData === "undefined") return;
        const key = `${this.grid.width}x${this.grid.height}:${this.grid.biome || "temperate"}`;
        if (this.terrainBuiltFor === key) return;
        const scale = Math.min(1, MAX_RASTER_SIDE / Math.max(this.grid.width, this.grid.height, 1));
        const outW = Math.max(1, Math.round(this.grid.width * scale));
        const outH = Math.max(1, Math.round(this.grid.height * scale));
        this.terrainCanvas.width = outW;
        this.terrainCanvas.height = outH;
        const rgba = rasterizeTerrainToRGBA(this.grid, outW, outH);
        const img = new ImageData(rgba, outW, outH);
        this.terrainCtx.putImageData(img, 0, 0);
        this.terrainBuiltFor = key;
    }

    _localPoint(event) {
        const rect = this.canvas.getBoundingClientRect();
        return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }

    _onPointerDown(event) {
        event.stopPropagation();
        const pt = this._localPoint(event);
        if (event.button === 2) {
            if (this.selectionSystem && this.grid) {
                const worldPos = bigMapPointToWorld(
                    pt.x, pt.y, this.view, this.canvasW, this.canvasH,
                    this.grid.width, this.grid.height, this.grid.tileSize
                );
                this.selectionSystem.issueCommandToSelected("move", worldPos, Boolean(event.shiftKey));
            }
            return;
        }
        if (event.button === 0) {
            this.dragState = {
                startX: event.clientX,
                startY: event.clientY,
                startPanX: this.view.panX,
                startPanY: this.view.panY,
                moved: false
            };
        }
    }

    _onPointerMove(event) {
        if (!this.dragState) return;
        const dx = event.clientX - this.dragState.startX;
        const dy = event.clientY - this.dragState.startY;
        if (!this.dragState.moved && Math.hypot(dx, dy) >= BIG_MAP_DRAG_THRESHOLD_PX) {
            this.dragState.moved = true;
        }
        if (this.dragState.moved && this.view.zoom > 1) {
            this.view = clampBigMapView({
                zoom: this.view.zoom,
                panX: this.dragState.startPanX - dx,
                panY: this.dragState.startPanY - dy
            }, this.canvasW, this.canvasH);
            this.render();
        }
    }

    _onPointerUp(event) {
        if (event.button !== 0 || !this.dragState) return;
        const wasDrag = this.dragState.moved;
        this.dragState = null;
        if (wasDrag) return;
        if (this.grid && this.camera) {
            const pt = this._localPoint(event);
            const worldPos = bigMapPointToWorld(
                pt.x, pt.y, this.view, this.canvasW, this.canvasH,
                this.grid.width, this.grid.height, this.grid.tileSize
            );
            if (event.ctrlKey && this.onOpenView) {
                this.onOpenView(worldPos);
                this.close();
                return;
            }
            this.camera.centerOn(worldPos.x, worldPos.y);
            this.camera.setPosition(this.camera.targetX, this.camera.targetY);
            if (this.camera.bounds) this.camera.applyBounds();
            this.camera.updateStagePosition();
        }
        this.close();
    }

    _onWheel(event) {
        event.preventDefault();
        event.stopPropagation();
        const pt = this._localPoint(event);
        const factor = event.deltaY < 0 ? 1.25 : 0.8;
        this.view = zoomBigMapAt(this.view, factor, pt.x, pt.y, this.canvasW, this.canvasH);
        this.render();
    }

    render() {
        if (!this.open || this.destroyed || !this.ctx || !this.grid) return;
        if (!this.isRadarAvailable()) {
            this.close();
            this.onRadarLost?.();
            return;
        }
        const ctx = this.ctx;
        const w = this.canvasW;
        const h = this.canvasH;
        const v = this.view;
        if (this.zoomBadge) this.zoomBadge.textContent = `${v.zoom.toFixed(1)}×`;

        ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
        ctx.fillStyle = "#0B0D10";
        ctx.fillRect(0, 0, w, h);

        if (this.terrainCanvas && this.terrainCanvas.width > 0) {
            ctx.imageSmoothingEnabled = true; // soft ground; the marks are drawn on top, sharp
            ctx.drawImage(this.terrainCanvas, -v.panX, -v.panY, w * v.zoom, h * v.zoom);
            this.fogMap?.draw(ctx, -v.panX, -v.panY, w * v.zoom, h * v.zoom);
        }

        const place = (wx, wy) => worldToBigMapPoint(
            wx, wy, v, w, h, this.grid.width, this.grid.height, this.grid.tileSize
        );

        drawSeaRoutes(ctx, this.getSeaRoutes(), place);
        // Optional transport / power lines
        if (this.layers.lines && this.world) {
            try {
                const lines = linesOf(this.world);
                ctx.lineWidth = 1.5;
                for (const line of lines || []) {
                    if (!Array.isArray(line.points) || line.points.length < 2) continue;
                    ctx.strokeStyle = LINE_COLORS[line.kind] || "#94a3b8";
                    ctx.beginPath();
                    line.points.forEach((p, idx) => {
                        const at = place(p.x, p.y);
                        if (idx === 0) ctx.moveTo(at.x, at.y);
                        else ctx.lineTo(at.x, at.y);
                    });
                    ctx.stroke();
                }
            } catch {
                // World without LinePostComponent entities
            }
        }

        // Optional resource sites & oil seeps with remaining amounts
        if (this.layers.resources) {
            for (const site of this.grid.stripMines || []) {
                const cx = (site.x + (site.width || 1) / 2) * this.grid.tileSize;
                const cy = (site.y + (site.height || 1) / 2) * this.grid.tileSize;
                const at = place(cx, cy);
                const hex = `#${((STRIP_MINE_DEFAULTS[site.resourceType]?.color ?? 0x94a3b8) & 0xffffff).toString(16).padStart(6, "0")}`;
                ctx.fillStyle = hex;
                ctx.strokeStyle = "#0B0D10";
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(at.x, at.y, 4.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                const typeLabel = site.resourceType === "copper"
                    ? "Copper"
                    : site.resourceType === "steel"
                        ? "Steel"
                        : site.resourceType === "concrete"
                            ? "Concrete"
                            : "";
                const labelText = Number.isFinite(site.remaining)
                    ? `${typeLabel ? `${typeLabel} ` : ""}${Math.round(site.remaining)}`
                    : typeLabel;
                if (labelText) {
                    ctx.fillStyle = "#F2EFE6";
                    ctx.font = "600 10px monospace";
                    ctx.textAlign = "center";
                    ctx.fillText(labelText, at.x, at.y - 8);
                }
            }
            for (const seep of this.getSeeps() || []) {
                const { x: tx, y: ty } = seep.seepTile ?? seep;
                const at = place((tx + 0.5) * this.grid.tileSize, (ty + 0.5) * this.grid.tileSize);
                if (seep.resourceType && seep.tiles) drawOreMark(ctx, seep.resourceType, at.x, at.y);
                else drawSeep(ctx, at.x, at.y);
            }
        }

        // Rival lit-base and town glow at night (B12), visible even outside direct ground sight
        if (this.world?.dayNight?.lighting) {
            const viewerSides = this.contacts?._activeViewerSides?.() ?? [this.contacts?.faction ?? this.faction].filter(Boolean);
            const mapWorldW = Math.max(1, this.grid.width * this.grid.tileSize);
            const pxPerWorld = (w * v.zoom) / mapWorldW;
            for (const glow of rivalLitGlowsFor(this.world, { viewerSides })) {
                const at = place(glow.x, glow.y);
                drawLitGlow(ctx, glow, at.x, at.y, Math.max(10, glow.radiusPx * pxPerWorld));
            }
        }

        // Optional units/buildings obeying the exact same RadarContacts rule as Minimap
        if (this.layers.units && this.world?.entities) {
            const locate = this.contacts
                ? (entity, at) => this.contacts.blipPosition(entity, at)
                : null;
            for (const mark of marksFor(this.world.entities, (entity) => this.contacts?.shows(entity) ?? true, locate, this.contacts?.memory?.outOfSight())) {
                const at = place(mark.x, mark.y);
                drawMark(ctx, mark, at.x, at.y, this.world, { viewer: this.contacts?.faction ?? this.faction });
            }
        }

        // Optional base / HQ names
        if (this.layers.names && this.world?.entities) {
            ctx.font = "600 11px sans-serif";
            ctx.textAlign = "center";
            for (const entity of this.world.entities) {
                if (!entity?.active || entity.destroyed) continue;
                const b = entity.getComponent?.(BuildingComponent);
                if (!b || !(b.isHeadquarters ?? b.buildingType === "hq")) continue;
                if (this.contacts && !this.contacts.shows(entity)) continue;
                const t = entity.getComponent?.(TransformComponent);
                if (!t) continue;
                const at = place(t.x, t.y);
                const label = b.baseName || "HQ";
                ctx.fillStyle = "rgba(11,13,16,0.78)";
                ctx.fillRect(at.x - 24, at.y - 22, 48, 14);
                ctx.fillStyle = "#F2EFE6";
                ctx.fillText(label, at.x, at.y - 11);
            }
        }

        // Radio-order intercepts from NALF Listening Post (B08)
        for (const intercept of this.contacts?.activeIntercepts?.() ?? []) {
            const at = place(intercept.x, intercept.y);
            drawRadioIntercept(ctx, at.x, at.y);
        }

        // Pings (radar contacts + UI05 alert pings)
        for (const ping of this.contacts?.pings ?? []) {
            const at = place(ping.x, ping.y);
            drawPing(ctx, at.x, at.y, this.contacts.time - ping.time, this.reducedMotion);
        }
        const nowSec = (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000;
        for (const ping of this.getAlertPings() || []) {
            if (nowSec >= ping.untilSec) continue;
            const at = place(ping.x, ping.y);
            drawPing(ctx, at.x, at.y, Math.max(0, nowSec - ping.startSec), this.reducedMotion);
        }

        // Current camera viewport box
        if (this.camera) {
            const p0 = place(this.camera.x, this.camera.y);
            const p1 = place(
                this.camera.x + this.camera.screenWidth / this.camera.scale,
                this.camera.y + this.camera.screenHeight / this.camera.scale
            );
            ctx.strokeStyle = "#F2EFE6";
            ctx.lineWidth = 2;
            ctx.strokeRect(
                Math.round(p0.x) + 0.5,
                Math.round(p0.y) + 0.5,
                Math.max(6, Math.round(p1.x - p0.x)),
                Math.max(6, Math.round(p1.y - p0.y))
            );
        }
    }

    destroy() {
        this.destroyed = true;
        this.open = false;
        this.root?.remove();
        this.root = null;
        this.canvas = null;
        this.ctx = null;
        this.terrainCanvas = null;
        this.terrainCtx = null;
    }
}

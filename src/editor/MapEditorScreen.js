/**
 * In-browser DS08/DS21 Map Editor screen (M10 / Q20).
 *
 * Paint terrain, place crystal fields, diesel & marine oil seeps, player
 * starting positions, and props; preview live DS15 autotiling (M03); save &
 * load M09 JSON map files; and launch straight into a playable match.
 */

import { applyTheme, installTheme } from "../theme/index.js";
import { getTeamColors } from "../theme/colors.js";
import { loadSettings, subscribeSettings } from "../ui/settingsStore.js";
import { TERRAIN, WATER_DEPTH } from "../map/TileMap.js";
import { BIOME_PALETTES, normalizeBiome } from "../rendering/terrainChunkMath.js";
import { ATLAS_BASE_PATH } from "../rendering/atlasManifest.js";
import { button, el } from "../ui/kit/controls.js";
import { openDialog } from "../ui/kit/dialog.js";
import { getPlayableFactions } from "../ui/skirmishSetupModel.js";
import { EDITOR_OPPONENTS, loadEditorPlayChoice, saveEditorPlayChoice } from "./playSetup.js";
import {
    BRUSH_SIZES,
    EDITOR_BIOMES,
    EDITOR_TOOLS,
    MAP_PRESET_SIZES,
    MapEditorModel
} from "./MapEditorModel.js";
import { placeOf, restorePlace, savePlace } from "../ui/kit/keepPlace.js";

const STYLE_ID = "map-editor-styles";
export const EDITOR_STORAGE_KEY = "cit.editor.lastMap";

const EDITOR_CSS = `
.maped-overlay {
    position: fixed;
    inset: 0;
    z-index: 500;
    display: flex;
    flex-direction: column;
    background: #101419;
    color: var(--hud-ink-primary, #f2efe6);
    font-family: var(--font-sans, "IBM Plex Sans", system-ui, sans-serif);
    overflow: hidden;
}
.maped-overlay[hidden] { display: none; }
.maped-play-fields { display: grid; gap: 8px; }
.maped-play-options { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
.maped-topbar {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0.75rem;
    background: var(--hud-surface, #1f2420);
    border-bottom: 1px solid var(--hud-border, #525c50);
    flex-shrink: 0;
    overflow-x: auto;
}
.maped-title {
    font: 700 0.9375rem/1 var(--font-display, "Barlow Condensed", sans-serif);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--hud-accent, #e89d24);
    white-space: nowrap;
    margin-right: 0.25rem;
}
.maped-input, .maped-select {
    height: 1.875rem;
    padding: 0 0.5rem;
    background: var(--hud-surface-sunken, #151916);
    color: var(--hud-ink-primary, #f2efe6);
    border: 1px solid var(--hud-border, #525c50);
    border-radius: 3px;
    font: 500 0.75rem/1 var(--font-sans, system-ui, sans-serif);
}
.maped-input { width: 9.375rem; }
.maped-spacer { flex: 1 1 auto; }
.maped-topbar button {
    white-space: nowrap;
    flex-shrink: 0;
    padding: 0.3125rem 0.625rem !important;
    font-size: 0.75rem !important;
}
.maped-body {
    flex: 1 1 auto;
    display: flex;
    min-height: 0;
    overflow: hidden;
}
.maped-sidebar {
    width: 14.5rem;
    flex-shrink: 0;
    background: var(--hud-surface, #1f2420);
    border-right: 1px solid var(--hud-border, #525c50);
    padding: 0.625rem;
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
    overflow-y: auto;
}
.maped-group-label {
    font: 600 0.625rem/1.2 var(--font-mono, monospace);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--hud-ink-secondary, #b7b8aa);
    margin-bottom: 0.25rem;
}
.maped-tool-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.25rem;
}
.maped-tool-btn {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.3125rem 0.4375rem;
    background: var(--hud-surface-sunken, #151916);
    color: var(--hud-ink-primary, #f2efe6);
    border: 1px solid var(--hud-border, #525c50);
    border-radius: 3px;
    font-size: 0.6875rem;
    cursor: pointer;
    text-align: left;
}
.maped-tool-btn.active {
    border-color: var(--hud-accent, #e89d24);
    background: var(--hud-tab-active-bg, #394238);
    box-shadow: inset 0 0 0 1px var(--hud-accent, #e89d24);
}
.maped-swatch {
    width: 11px;
    height: 11px;
    border-radius: 2px;
    border: 1px solid rgba(255, 255, 255, 0.35);
    flex-shrink: 0;
}
.maped-row {
    display: flex;
    gap: 4px;
    flex-wrap: wrap;
}
.maped-chip {
    flex: 1 1 0;
    min-width: 2.125rem;
    padding: 0.25rem 0.375rem;
    background: var(--hud-surface-sunken, #151916);
    color: var(--hud-ink-primary, #f2efe6);
    border: 1px solid var(--hud-border, #525c50);
    border-radius: 3px;
    font: 600 0.6875rem/1 var(--font-mono, monospace);
    cursor: pointer;
}
.maped-chip.active {
    border-color: var(--hud-accent, #e89d24);
    background: var(--hud-tab-active-bg, #394238);
    color: var(--hud-accent, #e89d24);
}
.maped-canvas-wrap {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    background: #0d1014;
    overflow: auto;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 12px;
}
#editor-canvas {
    border: 1px solid #3c4652;
    background: #14181d;
    cursor: crosshair;
    touch-action: none;
    image-rendering: pixelated;
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55);
}
.maped-statusbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.375rem 0.75rem;
    background: var(--hud-surface-sunken, #151916);
    border-top: 1px solid var(--hud-border, #525c50);
    font: 500 0.6875rem/1.2 var(--font-mono, monospace);
    color: var(--hud-ink-secondary, #b7b8aa);
    flex-shrink: 0;
}
.maped-badge-ok { color: #2ecc71; }
.maped-badge-warn { color: #facc15; }
.maped-badge-err { color: #f87171; }
.maped-phone-notice {
    display: none;
}
html[data-layout="phone"] .maped-overlay {
    align-items: center;
    justify-content: center;
    padding:
        max(16px, var(--safe-top, 0px))
        max(16px, var(--safe-right, 0px))
        max(16px, var(--safe-bottom, 0px))
        max(16px, var(--safe-left, 0px));
}
html[data-layout="phone"] .maped-topbar,
html[data-layout="phone"] .maped-body,
html[data-layout="phone"] .maped-statusbar {
    display: none !important;
}
html[data-layout="phone"] .maped-phone-notice {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: min(24rem, 100%);
    padding: 16px;
}
html[data-layout="phone"] .maped-phone-notice h2 {
    margin: 0;
}
html[data-layout="phone"] .maped-phone-notice p {
    margin: 0;
    color: var(--hud-ink-secondary, #b7b8aa);
    font-size: 14px;
    line-height: 1.45;
}
`;

function injectStyles(doc) {
    if (doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement("style");
    style.id = STYLE_ID;
    style.textContent = EDITOR_CSS;
    doc.head.appendChild(style);
}

function hexCss(num) {
    return `#${(num & 0xffffff).toString(16).padStart(6, "0")}`;
}

function safeCtx(canvas) {
    try {
        return canvas.getContext("2d");
    } catch {
        return null;
    }
}

export class MapEditorScreen {
    constructor({
        model = null,
        factions = null,
        onPlay = null,
        onBack = null,
        doc = typeof document !== "undefined" ? document : null
    } = {}) {
        this.doc = doc;
        this.model = model instanceof MapEditorModel ? model : new MapEditorModel();
        this.factions = factions;
        this.onPlay = onPlay;
        this.playDialog = null;
        this.onBack = onBack;

        const { tool = "ground", brushSize = 1, playerSlot = 1, autotile = true } = placeOf("editor") ?? {};
        this.activeTool = tool;
        this.brushSize = brushSize;
        this.playerSlot = playerSlot;
        this.autotileEnabled = autotile;
        this.tilePx = 18;
        this.hoverTile = null;
        this.painting = false;
        this.erasing = false;
        this.statusMessage = "Select a tool and paint on the map.";
        this.statusError = false;

        this.atlasManifest = null;
        this.atlasPages = [];
        this.destroyed = false;

        this.root = null;
        this.canvas = null;
        this.toolButtons = new Map();
        this.brushButtons = new Map();
        this.slotButtons = new Map();

        this._onKeyDown = (event) => {
            if (this.playDialog) return; // its own keys
            if (event.key === "Escape") {
                event.preventDefault();
                this.onBack?.();
            } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
                event.preventDefault();
                if (event.shiftKey) this.handleRedo();
                else this.handleUndo();
            }
        };

        this.build();
        this.applySettings(loadSettings());
        this.unsubscribeSettings = subscribeSettings((settings) => this.applySettings(settings));
        this.loadAtlasAsync();
    }

    applySettings(settings) {
        if (!this.doc?.documentElement || !settings) return;
        applyTheme({
            scale: settings.display?.uiScale,
            reducedMotion: settings.accessibility?.reducedMotion,
            colorVision: settings.accessibility?.colorVision
        }, this.doc.documentElement);
        const palette = getTeamColors();
        for (const [slot, btn] of this.slotButtons.entries()) {
            const team = palette[(slot - 1) % palette.length];
            if (team) btn.style.borderBottom = `3px solid ${team.base}`;
        }
        this.fitZoom();
        this.draw();
    }

    build() {
        if (!this.doc) return;
        installTheme();
        injectStyles(this.doc);

        this.nameInput = el("input", {
            id: "editor-map-name",
            class: "maped-input",
            type: "text",
            value: this.model.name,
            "aria-label": "Map name"
        });
        this.nameInput.addEventListener("input", () => {
            this.model.setName(this.nameInput.value);
            this.updateStatus();
        });

        this.biomeSelect = el("select", { id: "editor-biome-select", class: "maped-select", "aria-label": "Biome" },
            ...EDITOR_BIOMES.map((b) => el("option", { value: b }, b[0].toUpperCase() + b.slice(1)))
        );
        this.biomeSelect.value = this.model.biome;
        this.biomeSelect.addEventListener("change", () => {
            this.model.setBiome(this.biomeSelect.value);
            this.setStatus(`Biome set to ${this.model.biome}.`);
            this.draw();
        });

        this.sizeSelect = el("select", { id: "editor-size-select", class: "maped-select", "aria-label": "Map size" },
            ...MAP_PRESET_SIZES.map((p) => el("option", { value: `${p.width}x${p.height}` }, p.label))
        );
        this.sizeSelect.value = `${this.model.width}x${this.model.height}`;
        this.sizeSelect.addEventListener("change", () => {
            const [w, h] = this.sizeSelect.value.split("x").map(Number);
            this.model.resize(w, h);
            this.fitZoom();
            this.setStatus(`Resized map to ${w}×${h}.`);
            this.draw();
        });

        this.fileInput = el("input", {
            type: "file",
            accept: ".json,application/json",
            style: "display:none"
        });
        this.fileInput.addEventListener("change", async () => {
            const file = this.fileInput.files?.[0];
            if (!file) return;
            try {
                const text = await file.text();
                this.loadFromJson(text, file.name);
            } catch (err) {
                this.setStatus(`Load failed: ${err.message}`, true);
            }
            this.fileInput.value = "";
        });

        const saveBtn = button({ label: "Save JSON", onClick: () => this.handleSave() });
        saveBtn.id = "editor-save-btn";
        const loadBtn = button({ label: "Load JSON", onClick: () => this.fileInput.click() });
        loadBtn.id = "editor-load-btn";
        const loadSavedBtn = button({ label: "Load Saved", onClick: () => this.handleLoadSaved() });
        loadSavedBtn.id = "editor-load-saved-btn";
        const playBtn = button({ label: "Play Map", kind: "primary", onClick: () => this.handlePlay() });
        playBtn.id = "editor-play-btn";
        const backBtn = button({ label: "Back", onClick: () => this.onBack?.() });
        backBtn.id = "editor-back-btn";

        const topbar = el("div", { class: "maped-topbar" },
            el("span", { class: "maped-title" }, "Map Editor"),
            this.nameInput,
            this.biomeSelect,
            this.sizeSelect,
            button({ label: "Undo", onClick: () => this.handleUndo() }),
            button({ label: "Redo", onClick: () => this.handleRedo() }),
            button({ label: "Clear", onClick: () => { this.model.clear(); this.setStatus("Map cleared."); this.draw(); } }),
            el("span", { class: "maped-spacer" }),
            saveBtn,
            loadBtn,
            loadSavedBtn,
            playBtn,
            backBtn,
            this.fileInput
        );

        const mkToolBtn = (toolId) => {
            const spec = EDITOR_TOOLS[toolId];
            const btn = el("button", {
                type: "button",
                class: "maped-tool-btn",
                "data-tool": toolId
            },
            el("span", { class: "maped-swatch", style: `background:${spec.swatch}` }),
            el("span", {}, spec.label)
            );
            btn.addEventListener("click", () => this.selectTool(toolId));
            this.toolButtons.set(toolId, btn);
            return btn;
        };

        const brushRow = el("div", { class: "maped-row" },
            ...BRUSH_SIZES.map((sz) => {
                const btn = el("button", { type: "button", class: "maped-chip", "data-brush": String(sz) }, `${sz}×`);
                btn.addEventListener("click", () => this.selectBrush(sz));
                this.brushButtons.set(sz, btn);
                return btn;
            })
        );

        const slotRow = el("div", { class: "maped-row" },
            ...[1, 2, 3, 4].map((slot) => {
                const palette = getTeamColors();
                const btn = el("button", {
                    type: "button",
                    class: "maped-chip",
                    "data-slot": String(slot),
                    style: `border-bottom:3px solid ${palette[slot - 1].base}`
                }, `P${slot}`);
                btn.addEventListener("click", () => {
                    this.playerSlot = slot;
                    this.selectTool("start");
                    this.syncPaletteState();
                });
                this.slotButtons.set(slot, btn);
                return btn;
            })
        );

        this.autotileBtn = el("button", { type: "button", class: `maped-chip${this.autotileEnabled ? " active" : ""}` }, `Autotile: ${this.autotileEnabled ? "ON" : "OFF"}`);
        this.autotileBtn.addEventListener("click", () => {
            this.autotileEnabled = !this.autotileEnabled;
            this.autotileBtn.textContent = `Autotile: ${this.autotileEnabled ? "ON" : "OFF"}`;
            this.autotileBtn.classList.toggle("active", this.autotileEnabled);
            this.draw();
        });

        const zoomRow = el("div", { class: "maped-row" },
            el("button", { type: "button", class: "maped-chip" }, "−"),
            el("button", { type: "button", class: "maped-chip" }, "Fit"),
            el("button", { type: "button", class: "maped-chip" }, "+")
        );
        zoomRow.children[0].addEventListener("click", () => { this.tilePx = Math.max(8, this.tilePx - 4); this.draw(); });
        zoomRow.children[1].addEventListener("click", () => { this.fitZoom(); this.draw(); });
        zoomRow.children[2].addEventListener("click", () => { this.tilePx = Math.min(48, this.tilePx + 4); this.draw(); });

        const sidebar = el("aside", { class: "maped-sidebar" },
            el("div", {},
                el("div", { class: "maped-group-label" }, "Terrain"),
                el("div", { class: "maped-tool-grid" },
                    mkToolBtn("ground"), mkToolBtn("earth"),
                    mkToolBtn("road"), mkToolBtn("water"),
                    mkToolBtn("water-shallow"), mkToolBtn("water-middle"),
                    mkToolBtn("water-deep"), mkToolBtn("shore"),
                    mkToolBtn("cliff"), mkToolBtn("trees"),
                    mkToolBtn("bridge")
                )
            ),
            el("div", {},
                el("div", { class: "maped-group-label" }, "Resources & Seeps"),
                el("div", { class: "maped-tool-grid" },
                    mkToolBtn("crystal-green"), mkToolBtn("crystal-blue"),
                    mkToolBtn("seam-green"), mkToolBtn("seam-blue"),
                    mkToolBtn("diesel-seep"), mkToolBtn("marine-seep")
                )
            ),
            el("div", {},
                el("div", { class: "maped-group-label" }, "Starts & Props"),
                slotRow,
                el("div", { class: "maped-tool-grid", style: "margin-top:4px" },
                    mkToolBtn("start"), mkToolBtn("erase"),
                    mkToolBtn("prop-rock"), mkToolBtn("prop-tree"),
                    mkToolBtn("prop-ruin"), mkToolBtn("prop-crate")
                )
            ),
            el("div", {},
                el("div", { class: "maped-group-label" }, "Brush Size"),
                brushRow
            ),
            el("div", {},
                el("div", { class: "maped-group-label" }, "View"),
                el("div", { class: "maped-row", style: "margin-bottom:4px" }, this.autotileBtn),
                zoomRow
            )
        );

        this.canvas = el("canvas", { id: "editor-canvas", "aria-label": "Map editor canvas" });
        this.bindCanvasEvents();

        this.canvasWrap = el("div", { class: "maped-canvas-wrap" }, this.canvas);
        this.statusMsgEl = el("span", { id: "editor-status-msg" }, this.statusMessage);
        this.validEl = el("span", { id: "editor-valid-badge" }, "");
        this.coordEl = el("span", { id: "editor-coords" }, "Tile —");

        const statusbar = el("div", { id: "editor-status", class: "maped-statusbar" },
            this.statusMsgEl,
            el("div", { style: "display:flex;gap:16px;align-items:center;" }, this.validEl, this.coordEl)
        );

        const phoneBackBtn = button({
            label: "Back to main menu",
            kind: "primary",
            wide: true,
            onClick: () => this.onBack?.()
        });
        phoneBackBtn.id = "editor-phone-back-btn";
        this.phoneBackBtn = phoneBackBtn;
        this.phoneNotice = el(
            "section",
            { class: "ui-panel maped-phone-notice", role: "region", "aria-label": "Map editor notice" },
            el("h2", { class: "font-display-lg" }, "Map editor"),
            el("p", {}, "The map editor needs a larger screen (a tablet or computer) to paint terrain and place starting positions."),
            phoneBackBtn
        );

        this.root = el("div", {
            id: "map-editor-screen",
            class: "ui maped-overlay",
            role: "application",
            "aria-label": "Map editor",
            hidden: true
        }, topbar, el("div", { class: "maped-body" }, sidebar, this.canvasWrap), statusbar, this.phoneNotice);

        this.doc.body.appendChild(this.root);
        this.syncPaletteState();
        this.fitZoom();
        this.draw();
    }

    bindCanvasEvents() {
        const tileFromEvent = (event) => {
            const rect = this.canvas.getBoundingClientRect();
            const px = event.clientX - rect.left;
            const py = event.clientY - rect.top;
            return {
                tx: Math.floor((px / Math.max(1, rect.width)) * this.model.width),
                ty: Math.floor((py / Math.max(1, rect.height)) * this.model.height)
            };
        };

        this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
        this.canvas.addEventListener("pointerdown", (event) => {
            const { tx, ty } = tileFromEvent(event);
            this.painting = true;
            this.erasing = event.button === 2;
            this.model.beginStroke();
            this.paint(tx, ty);
            this.canvas.setPointerCapture?.(event.pointerId);
        });
        this.canvas.addEventListener("pointermove", (event) => {
            const { tx, ty } = tileFromEvent(event);
            this.hoverTile = this.model.inBounds(tx, ty) ? { tx, ty } : null;
            this.coordEl.textContent = this.hoverTile
                ? `Tile (${tx}, ${ty}) • ${this.model.width}×${this.model.height} ${this.model.biome}`
                : `${this.model.width}×${this.model.height} ${this.model.biome}`;
            // One seam for each click
            if (this.painting && (this.erasing || !this.activeTool.startsWith("seam-"))) this.paint(tx, ty);
            else this.draw();
        });
        const stop = () => {
            this.painting = false;
            this.erasing = false;
        };
        this.canvas.addEventListener("pointerup", stop);
        this.canvas.addEventListener("pointercancel", stop);
        this.canvas.addEventListener("pointerleave", () => {
            this.hoverTile = null;
            this.draw();
        });
    }

    paint(tx, ty) {
        const tool = this.erasing ? "erase" : this.activeTool;
        if (this.model.paintAt(tx, ty, { tool, brushSize: this.brushSize, playerSlot: this.playerSlot })) {
            this.updateStatus();
            this.draw();
        }
    }

    selectTool(toolId) {
        if (!EDITOR_TOOLS[toolId]) return;
        this.activeTool = toolId;
        this.syncPaletteState();
    }

    selectBrush(size) {
        if (!BRUSH_SIZES.includes(size)) return;
        this.brushSize = size;
        this.syncPaletteState();
        this.draw();
    }

    syncPaletteState() {
        for (const [id, btn] of this.toolButtons.entries()) {
            btn.classList.toggle("active", id === this.activeTool);
        }
        for (const [sz, btn] of this.brushButtons.entries()) {
            btn.classList.toggle("active", sz === this.brushSize);
        }
        for (const [slot, btn] of this.slotButtons.entries()) {
            btn.classList.toggle("active", slot === this.playerSlot);
        }
    }

    setStatus(msg, isError = false) {
        this.statusMessage = msg;
        this.statusError = isError;
        this.updateStatus();
    }

    updateStatus() {
        if (!this.statusMsgEl) return;
        this.statusMsgEl.textContent = this.statusMessage;
        this.statusMsgEl.className = this.statusError ? "maped-badge-err" : "";

        const check = this.model.validate();
        if (check.valid) {
            if (check.warnings.length > 0) {
                this.validEl.textContent = `Ready to play (${this.model.startingPositions.length} starts) — ${check.warnings[0]}`;
                this.validEl.className = "maped-badge-warn";
            } else {
                this.validEl.textContent = `Ready to play (${this.model.startingPositions.length} starts)`;
                this.validEl.className = "maped-badge-ok";
            }
        } else {
            this.validEl.textContent = check.errors[0];
            this.validEl.className = "maped-badge-err";
        }
        this.coordEl.textContent = this.hoverTile
            ? `Tile (${this.hoverTile.tx}, ${this.hoverTile.ty}) • ${this.model.width}×${this.model.height} ${this.model.biome}`
            : `${this.model.width}×${this.model.height} ${this.model.biome}`;
    }

    handleUndo() {
        if (this.model.undo()) {
            this.syncInputsFromModel();
            this.setStatus("Undid last change.");
            this.draw();
        }
    }

    handleRedo() {
        if (this.model.redo()) {
            this.syncInputsFromModel();
            this.setStatus("Redid change.");
            this.draw();
        }
    }

    handleSave() {
        const json = this.model.toMapFileJson();
        try {
            window.localStorage?.setItem(EDITOR_STORAGE_KEY, json);
        } catch {
            // Storage may be disabled in strict sandboxes
        }
        try {
            const blob = new Blob([json], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = this.doc.createElement("a");
            a.href = url;
            const slug = this.model.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "custom-map";
            a.download = `${slug}.map.json`;
            this.doc.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
        } catch {
            // Headless environments without Blob download support still save to localStorage
        }
        const kb = (json.length / 1024).toFixed(1);
        this.setStatus(`Saved "${this.model.name}" (${kb} KB).`);
    }

    handleLoadSaved() {
        let json = null;
        try {
            json = window.localStorage?.getItem(EDITOR_STORAGE_KEY) || null;
        } catch {
            json = null;
        }
        if (!json) {
            this.setStatus("No saved map found in browser storage.", true);
            return;
        }
        try {
            this.loadFromJson(json, "saved map");
        } catch (err) {
            this.setStatus(`Load failed: ${err.message}`, true);
        }
    }

    loadFromJson(json, sourceName = "map file") {
        const loaded = MapEditorModel.fromMapFileJson(json);
        this.model.beginStroke();
        this.model.name = loaded.name;
        this.model.tileMap = loaded.tileMap;
        this.model.resources = loaded.resources;
        this.model.startingPositions = loaded.startingPositions;
        this.model.props = loaded.props;
        this.model.stripMines = loaded.stripMines;
        this.model.dieselSeeps = loaded.dieselSeeps;
        this.model.marineOilSeeps = loaded.marineOilSeeps;
        this.model.wildHerds = loaded.wildHerds;
        this.model.blossomTrees = loaded.blossomTrees;
        this.model.bolideCraters = loaded.bolideCraters;
        this.syncInputsFromModel();
        this.fitZoom();
        this.setStatus(`Loaded "${this.model.name}" from ${sourceName}.`);
        this.draw();
    }

    syncInputsFromModel() {
        if (this.nameInput) this.nameInput.value = this.model.name;
        if (this.biomeSelect) this.biomeSelect.value = this.model.biome;
        if (this.sizeSelect) {
            const key = `${this.model.width}x${this.model.height}`;
            if ([...this.sizeSelect.options].some((o) => o.value === key)) {
                this.sizeSelect.value = key;
            }
        }
    }

    handlePlay() {
        const check = this.model.validate();
        if (!check.valid) {
            this.setStatus(check.errors[0], true);
            return;
        }
        this.askOpponents();
    }

    /** Your faction and the level of the others, one for each start on the map. */
    askOpponents() {
        if (this.playDialog) return;
        const choice = loadEditorPlayChoice();
        const others = this.model.startingPositions.length - 1;
        const oneOf = (label, options, key) => {
            const buttons = options.map((option) => button({
                label: option.label,
                pressed: option.id === choice[key],
                onClick: () => {
                    choice[key] = option.id;
                    buttons.forEach((node, i) => node.setAttribute("aria-pressed", String(options[i].id === option.id)));
                }
            }));
            return el("div", { class: "maped-play-options", role: "group", "aria-label": label }, ...buttons);
        };
        const body = el("div", { class: "maped-play-fields" },
            el("span", {}, "You play"),
            oneOf("You play", getPlayableFactions(this.factions), "faction"),
            el("span", {}, others === 1 ? "Opponent" : `${others} opponents`),
            oneOf("Opponents", EDITOR_OPPONENTS, "opponents")
        );
        this.playDialog = openDialog({
            id: "editor-play-dialog",
            title: "Play this map",
            body,
            initialFocusSelector: "#editor-play-start",
            actions: [
                { id: "editor-play-cancel", label: "Cancel", onClick: () => this.playDialog?.close() },
                {
                    id: "editor-play-start", label: "Play", kind: "primary", onClick: () => {
                        saveEditorPlayChoice(choice);
                        this.playDialog?.close();
                        this.onPlay?.(this.model.toPlayableMapData(), choice);
                    }
                }
            ],
            onClose: () => { this.playDialog = null; }
        });
    }

    async loadAtlasAsync() {
        if (typeof fetch !== "function" || typeof Image === "undefined") return;
        try {
            const res = await fetch(`${ATLAS_BASE_PATH}/manifest.json`, { cache: "no-cache" });
            if (!res.ok) return;
            const manifest = await res.json();
            const sprite = manifest.sprites?.["terrain-temperate"];
            if (!sprite) return;
            const pageSet = new Set();
            for (const anim of Object.values(sprite.animations)) {
                for (const fi of anim.frames[0]) pageSet.add(manifest.frames[fi][0]);
            }
            const pages = [];
            for (const pi of pageSet) {
                pages[pi] = await new Promise((resolve, reject) => {
                    const img = new Image();
                    img.onload = () => resolve(img);
                    img.onerror = reject;
                    img.src = `${ATLAS_BASE_PATH}/${manifest.pages[pi].image}`;
                });
            }
            if (this.destroyed) return;
            this.atlasManifest = manifest;
            this.atlasPages = pages;
            this.draw();
        } catch {
            // Procedural biome palette fallback stays active
        }
    }

    fitZoom() {
        const viewW = Math.max(480, (window.innerWidth || 1280) - 268);
        const viewH = Math.max(360, (window.innerHeight || 720) - 116);
        const best = Math.floor(Math.min(viewW / this.model.width, viewH / this.model.height));
        this.tilePx = Math.max(8, Math.min(32, best));
    }

    draw() {
        if (!this.canvas) return;
        const s = this.tilePx;
        const w = this.model.width;
        const h = this.model.height;
        this.canvas.width = w * s;
        this.canvas.height = h * s;

        const ctx = safeCtx(this.canvas);
        if (!ctx) return;

        const palette = BIOME_PALETTES[normalizeBiome(this.model.biome)] || BIOME_PALETTES.temperate;
        const atlasSprite = this.model.biome === "temperate" ? this.atlasManifest?.sprites?.["terrain-temperate"] : null;
        const autotiled = this.autotileEnabled ? this.model.getAutotileGrid() : null;

        // 1. Base & autotiled terrain layer
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const idx = y * w + x;
                const t = this.model.tileMap.terrain[idx];
                const px = x * s;
                const py = y * s;

                let drewAtlas = false;
                if (atlasSprite && autotiled && t !== TERRAIN.TREES && t !== TERRAIN.CRYSTAL) {
                    const desc = autotiled.tiles[idx];
                    const anim = atlasSprite.animations[desc.animation];
                    if (anim) {
                        const frames = anim.frames[0];
                        const fi = frames[Math.min(desc.frame, frames.length - 1)];
                        const [page, sx, sy, sw, sh] = this.atlasManifest.frames[fi];
                        const img = this.atlasPages[page];
                        if (img) {
                            ctx.drawImage(img, sx, sy, sw, sh, px, py, s, s);
                            drewAtlas = true;
                        }
                    }
                }
                if (!drewAtlas) {
                    const entry = palette[t] || palette[TERRAIN.GROUND];
                    ctx.fillStyle = hexCss(entry.base);
                    ctx.fillRect(px, py, s, s);
                    if (t === TERRAIN.WATER) {
                        const depth = this.model.tileMap.waterDepth[idx];
                        if (depth === WATER_DEPTH.SHALLOW) {
                            ctx.fillStyle = "rgba(170, 224, 228, 0.32)";
                            ctx.fillRect(px, py, s, s);
                        } else if (depth === WATER_DEPTH.DEEP) {
                            ctx.fillStyle = "rgba(8, 22, 30, 0.42)";
                            ctx.fillRect(px, py, s, s);
                        }
                    } else if (t === TERRAIN.TREES) {
                        ctx.fillStyle = hexCss(entry.accent);
                        ctx.beginPath();
                        ctx.arc(px + s * 0.5, py + s * 0.5, s * 0.34, 0, Math.PI * 2);
                        ctx.fill();
                    } else if (t === TERRAIN.CLIFF) {
                        ctx.fillStyle = "rgba(11,13,16,0.45)";
                        ctx.fillRect(px, py + s * 0.45, s, s * 0.55);
                    } else if (t === TERRAIN.BRIDGE) {
                        ctx.fillStyle = hexCss(entry.accent);
                        ctx.fillRect(px, py + 2, s, Math.max(2, s * 0.14));
                        ctx.fillRect(px, py + s - Math.max(4, s * 0.2), s, Math.max(2, s * 0.14));
                    }
                }
            }
        }

        // 2. Subtle grid lines
        if (s >= 10) {
            ctx.strokeStyle = "rgba(255,255,255,0.06)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let x = 0; x <= w; x++) {
                ctx.moveTo(x * s + 0.5, 0);
                ctx.lineTo(x * s + 0.5, h * s);
            }
            for (let y = 0; y <= h; y++) {
                ctx.moveTo(0, y * s + 0.5);
                ctx.lineTo(w * s, y * s + 0.5);
            }
            ctx.stroke();
        }

        // 3. Crystal fields
        for (const node of this.model.resources.values()) {
            const cx = (node.x + 0.5) * s;
            const cy = (node.y + 0.5) * s;
            ctx.fillStyle = node.rich ? "#7B61FF" : "#4CB8FF";
            ctx.beginPath();
            ctx.moveTo(cx, cy - s * 0.36);
            ctx.lineTo(cx + s * 0.28, cy + s * 0.08);
            ctx.lineTo(cx, cy + s * 0.32);
            ctx.lineTo(cx - s * 0.28, cy + s * 0.08);
            ctx.closePath();
            ctx.fill();
        }

        // 3b. Strip mine pits (steel, concrete, copper)
        const MINE_COLORS = { steel: "#6E9BB8", concrete: "#94A3B8", copper: "#D97B4F" };
        for (const site of this.model.stripMines || []) {
            const mx = site.x * s;
            const my = site.y * s;
            const mw = site.width * s;
            const mh = site.height * s;
            ctx.fillStyle = "rgba(38, 35, 32, 0.72)";
            ctx.fillRect(mx, my, mw, mh);
            ctx.strokeStyle = MINE_COLORS[site.resourceType] || "#94A3B8";
            ctx.lineWidth = 2;
            ctx.strokeRect(mx + 1, my + 1, Math.max(2, mw - 2), Math.max(2, mh - 2));
            for (const seam of site.seamTiles || []) {
                ctx.fillStyle = MINE_COLORS[seam.resourceType || site.resourceType] || "#94A3B8";
                ctx.fillRect(seam.x * s + s * 0.2, seam.y * s + s * 0.2, s * 0.6, s * 0.6);
            }
        }

        // 3c. Wild herds (food)
        for (const herd of this.model.wildHerds || []) {
            const cx = (herd.x + (herd.width || 2) * 0.5) * s;
            const cy = (herd.y + (herd.height || 2) * 0.5) * s;
            ctx.fillStyle = "#eab308";
            ctx.strokeStyle = "#0b0d10";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(cx, cy, Math.max(3, s * 0.45), 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }

        // 4. Land diesel seeps
        for (const seep of this.model.dieselSeeps) {
            const cx = (seep.x + 0.5) * s;
            const cy = (seep.y + 0.5) * s;
            ctx.fillStyle = "#1c1917";
            ctx.strokeStyle = "#d97706";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, s * 0.42, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }

        // 5. Marine Oil Seeps
        for (const seep of this.model.marineOilSeeps) {
            const cx = (seep.x + seep.width * 0.5) * s;
            const cy = (seep.y + seep.height * 0.5) * s;
            ctx.fillStyle = "rgba(124, 58, 237, 0.45)";
            ctx.beginPath();
            ctx.ellipse(cx, cy, seep.width * s * 0.5, seep.height * s * 0.45, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "rgba(6, 182, 212, 0.55)";
            ctx.beginPath();
            ctx.ellipse(cx, cy, seep.width * s * 0.36, seep.height * s * 0.32, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#0e1621";
            ctx.beginPath();
            ctx.ellipse(cx, cy, seep.width * s * 0.22, seep.height * s * 0.2, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#7dd3fc";
            ctx.beginPath();
            ctx.arc(cx - s * 0.3, cy - s * 0.2, Math.max(2, s * 0.14), 0, Math.PI * 2);
            ctx.arc(cx + s * 0.3, cy + s * 0.25, Math.max(1.5, s * 0.11), 0, Math.PI * 2);
            ctx.fill();
        }

        // 6. Props
        for (const prop of this.model.props) {
            const px = prop.x * s;
            const py = prop.y * s;
            if (prop.kind === "rock") {
                ctx.fillStyle = "#6b7280";
                ctx.beginPath();
                ctx.arc(px + s * 0.5, py + s * 0.55, s * 0.34, 0, Math.PI * 2);
                ctx.fill();
            } else if (prop.kind === "tree") {
                ctx.fillStyle = "#2d6a4f";
                ctx.beginPath();
                ctx.arc(px + s * 0.5, py + s * 0.45, s * 0.38, 0, Math.PI * 2);
                ctx.fill();
            } else if (prop.kind === "ruin") {
                ctx.strokeStyle = "#cbd5e1";
                ctx.lineWidth = 2;
                ctx.strokeRect(px + s * 0.18, py + s * 0.18, s * 0.64, s * 0.64);
            } else if (prop.kind === "crate") {
                ctx.fillStyle = "#c59b38";
                ctx.fillRect(px + s * 0.22, py + s * 0.22, s * 0.56, s * 0.56);
                ctx.strokeStyle = "#101318";
                ctx.lineWidth = 1;
                ctx.strokeRect(px + s * 0.22, py + s * 0.22, s * 0.56, s * 0.56);
            }
        }

        // 7. Player starting positions
        for (const start of this.model.startingPositions) {
            const palette = getTeamColors();
            const team = palette[(start.player - 1) % palette.length];
            const cx = (start.x + 0.5) * s;
            const cy = (start.y + 0.5) * s;
            ctx.fillStyle = team.base;
            ctx.strokeStyle = "#f8fafc";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, Math.max(8, s * 0.68), 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#ffffff";
            ctx.font = `700 ${Math.max(10, Math.round(s * 0.6))}px "IBM Plex Mono",monospace`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(`P${start.player}`, cx, cy + 0.5);
        }

        // 8. Hover brush preview
        if (this.hoverTile) {
            const sz = EDITOR_TOOLS[this.activeTool]?.category === "terrain"
                || this.activeTool === "crystal-green"
                || this.activeTool === "crystal-blue"
                || this.activeTool === "erase"
                ? this.brushSize
                : 1;
            const start = -Math.floor((sz - 1) / 2);
            ctx.strokeStyle = "#f8fafc";
            ctx.lineWidth = 2;
            ctx.strokeRect(
                (this.hoverTile.tx + start) * s + 1,
                (this.hoverTile.ty + start) * s + 1,
                sz * s - 2,
                sz * s - 2
            );
        }
    }

    show() {
        if (!this.root) return;
        this.root.hidden = false;
        this.applySettings(loadSettings());
        if (this.doc?.documentElement?.dataset?.layout === "phone") {
            this.phoneBackBtn?.focus?.({ preventScroll: true });
        } else {
            this.updateStatus();
            this.fitZoom();
            const last = placeOf("editor");
            if (last && last.size === `${this.model.width}x${this.model.height}`) this.tilePx = last.tilePx;
            this.draw();
            restorePlace("editor", this.root);
        }
        window.addEventListener("keydown", this._onKeyDown);
    }

    savePlace() {
        if (!this.root || this.root.hidden) return;
        savePlace("editor", this.root, {
            tool: this.activeTool, brushSize: this.brushSize, playerSlot: this.playerSlot, autotile: this.autotileEnabled,
            tilePx: this.tilePx, size: `${this.model.width}x${this.model.height}`
        });
    }

    hide() {
        this.savePlace();
        if (this.root) this.root.hidden = true;
        window.removeEventListener("keydown", this._onKeyDown);
    }

    resize() {
        this.fitZoom();
        this.draw();
    }

    destroy() {
        this.savePlace();
        this.destroyed = true;
        this.playDialog?.close();
        this.unsubscribeSettings?.();
        this.unsubscribeSettings = null;
        window.removeEventListener("keydown", this._onKeyDown);
        if (this.root && this.root.parentNode) {
            this.root.parentNode.removeChild(this.root);
        }
        this.root = null;
        this.canvas = null;
    }
}

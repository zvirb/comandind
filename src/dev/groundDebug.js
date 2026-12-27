/**
 * `?debug=ground` visual overlay and interactive mouse brush for M19.
 *
 * Lets developers and visual tests (including GV11) inspect and paint all five
 * `GroundState` channels (wet, burnt, shelled, crystal, worn) directly in a
 * running match without altering terrain types or passability.
 */

import { GROUND_BLOCK_MASK, GROUND_BLOCK_SHIFT, GROUND_CHANNELS } from "../map/GroundState.js";
import { TERRAIN_NAME } from "../map/TileMap.js";

export const GROUND_DEBUG_STYLES = Object.freeze({
    wet: Object.freeze({ label: "Wet", key: "1", hex: "#0ea5e9", color: 0x0ea5e9 }),
    burnt: Object.freeze({ label: "Burnt", key: "2", hex: "#f97316", color: 0xf97316 }),
    shelled: Object.freeze({ label: "Shelled", key: "3", hex: "#ef4444", color: 0xef4444 }),
    crystal: Object.freeze({ label: "Crystal", key: "4", hex: "#c084fc", color: 0xc084fc }),
    worn: Object.freeze({ label: "Worn", key: "5", hex: "#eab308", color: 0xeab308 })
});

const CHANNEL_ORDER = GROUND_CHANNELS;
const VALUE_PRESETS = Object.freeze([64, 128, 192, 255]);
const RADIUS_PRESETS = Object.freeze([1, 2, 4]);

/** True when the page URL enables the ground debug overlay (`?debug=ground` or `?ground=1`). */
export function isGroundDebug(search = typeof window !== "undefined" ? window.location.search : "") {
    const params = new URLSearchParams(search);
    return params.get("debug") === "ground" || params.get("ground") === "1";
}

function hasAnyBlockInRect(ground, rect) {
    if (!ground || ground.blockCount === 0) return false;
    const bx0 = rect.x0 >> GROUND_BLOCK_SHIFT;
    const bx1 = (rect.x0 + rect.width - 1) >> GROUND_BLOCK_SHIFT;
    const by0 = rect.y0 >> GROUND_BLOCK_SHIFT;
    const by1 = (rect.y0 + rect.height - 1) >> GROUND_BLOCK_SHIFT;
    for (let by = by0; by <= by1; by++) {
        for (let bx = bx0; bx <= bx1; bx++) {
            if (ground.getBlock(bx, by)) return true;
        }
    }
    return false;
}

/**
 * Draw debug overlays for all five ground channels inside one terrain chunk.
 * Uses distinct corner glyphs per channel so multi-channel tiles stay clear.
 */
export function drawGroundDebugChunk(g, ground, rect, tileSize) {
    if (!hasAnyBlockInRect(ground, rect)) return false;

    g.clear();
    let drew = false;
    const bx0 = rect.x0 >> GROUND_BLOCK_SHIFT;
    const bx1 = (rect.x0 + rect.width - 1) >> GROUND_BLOCK_SHIFT;
    const by0 = rect.y0 >> GROUND_BLOCK_SHIFT;
    const by1 = (rect.y0 + rect.height - 1) >> GROUND_BLOCK_SHIFT;

    for (let by = by0; by <= by1; by++) {
        const blockY = by << GROUND_BLOCK_SHIFT;
        for (let bx = bx0; bx <= bx1; bx++) {
            const block = ground.getBlock(bx, by);
            if (!block || block.nonZero === 0) continue;

            const blockX = bx << GROUND_BLOCK_SHIFT;
            const sx = Math.max(rect.x0, blockX);
            const ex = Math.min(rect.x0 + rect.width - 1, blockX + GROUND_BLOCK_MASK);
            const sy = Math.max(rect.y0, blockY);
            const ey = Math.min(rect.y0 + rect.height - 1, blockY + GROUND_BLOCK_MASK);
            const data = block.data;

            for (let ty = sy; ty <= ey; ty++) {
                const ly = ty - blockY;
                const rowBase = ly << GROUND_BLOCK_SHIFT;
                const py = (ty - rect.y0) * tileSize;
                for (let tx = sx; tx <= ex; tx++) {
                    const lx = tx - blockX;
                    const local = rowBase | lx;
                    const wet = data[local];
                    const burnt = data[1024 | local];
                    const shelled = data[2048 | local];
                    const crystal = data[3072 | local];
                    const worn = data[4096 | local];
                    if ((wet | burnt | shelled | crystal | worn) === 0) continue;

                    drew = true;
                    const px = (tx - rect.x0) * tileSize;
                    const total = wet + burnt + shelled + crystal + worn;
                    let r = 0;
                    let gr = 0;
                    let b = 0;
                    let peak = 0;

                    if (wet > 0) { r += 14 * wet; gr += 165 * wet; b += 233 * wet; if (wet > peak) peak = wet; }
                    if (burnt > 0) { r += 249 * burnt; gr += 115 * burnt; b += 22 * burnt; if (burnt > peak) peak = burnt; }
                    if (shelled > 0) { r += 239 * shelled; gr += 68 * shelled; b += 68 * shelled; if (shelled > peak) peak = shelled; }
                    if (crystal > 0) { r += 192 * crystal; gr += 132 * crystal; b += 252 * crystal; if (crystal > peak) peak = crystal; }
                    if (worn > 0) { r += 234 * worn; gr += 179 * worn; b += 8 * worn; if (worn > peak) peak = worn; }

                    const mixColor = (Math.round(r / total) << 16) | (Math.round(gr / total) << 8) | Math.round(b / total);
                    const washAlpha = 0.16 + 0.34 * (peak / 255);
                    g.rect(px + 1, py + 1, tileSize - 2, tileSize - 2)
                        .fill({ color: mixColor, alpha: washAlpha })
                        .stroke({ width: 1, color: mixColor, alpha: 0.65 });

                    // Distinct geometric indicator per channel (multi-channel safe)
                    if (wet > 0) {
                        const s = wet / 255;
                        g.rect(px + 4, py + 5, 6 + 9 * s, 4).fill({ color: GROUND_DEBUG_STYLES.wet.color, alpha: 0.92 });
                        g.rect(px + 4, py + 11, 4 + 7 * s, 2.5).fill({ color: 0xbae6fd, alpha: 0.9 });
                    }
                    if (burnt > 0) {
                        const s = burnt / 255;
                        const sz = 6 + 7 * s;
                        g.rect(px + tileSize - 4 - sz, py + 4, sz, sz)
                            .fill({ color: 0x1c1917, alpha: 0.86 })
                            .stroke({ width: 1.5, color: GROUND_DEBUG_STYLES.burnt.color, alpha: 0.95 });
                    }
                    if (shelled > 0) {
                        const s = shelled / 255;
                        const rad = 5 + 7 * s;
                        g.circle(px + tileSize * 0.5, py + tileSize * 0.5, rad)
                            .fill({ color: 0x7f1d1d, alpha: 0.48 })
                            .stroke({ width: 2, color: GROUND_DEBUG_STYLES.shelled.color, alpha: 0.95 });
                    }
                    if (crystal > 0) {
                        const s = crystal / 255;
                        const cx = px + 11;
                        const cy = py + tileSize - 11;
                        const rad = 4 + 5 * s;
                        g.poly([cx, cy - rad, cx + rad, cy, cx, cy + rad, cx - rad, cy])
                            .fill({ color: GROUND_DEBUG_STYLES.crystal.color, alpha: 0.95 })
                            .stroke({ width: 1, color: 0xf3e8ff, alpha: 0.9 });
                    }
                    if (worn > 0) {
                        const s = worn / 255;
                        const len = 8 + 8 * s;
                        const x0 = px + tileSize - 4 - len;
                        g.rect(x0, py + tileSize - 13, len, 3).fill({ color: GROUND_DEBUG_STYLES.worn.color, alpha: 0.95 });
                        g.rect(x0, py + tileSize - 8, len, 3).fill({ color: GROUND_DEBUG_STYLES.worn.color, alpha: 0.95 });
                    }
                }
            }
        }
    }
    return drew;
}

/**
 * Deterministically stamp a showcase patch of all five ground states (plus
 * combined multi-channel tiles) near `(centerTx, centerTy)` so opening
 * `?debug=ground` displays every state immediately.
 */
export function seedGroundDebugSample(tileMap, centerTx, centerTy) {
    if (!tileMap?.ground) return 0;
    const candidates = [
        [centerTx + 3, centerTy - 3],
        [centerTx + 3, centerTy + 2],
        [centerTx - 7, centerTy - 2],
        [centerTx - 3, centerTy - 3]
    ];
    let originX = Math.max(1, Math.min(tileMap.width - 7, Math.trunc(centerTx) + 3));
    let originY = Math.max(1, Math.min(tileMap.height - 6, Math.trunc(centerTy) - 3));

    for (const [cx, cy] of candidates) {
        if (cx < 0 || cy < 0 || cx + 5 >= tileMap.width || cy + 4 >= tileMap.height) continue;
        let markable = 0;
        for (let dy = 0; dy < 5; dy++) {
            for (let dx = 0; dx < 5; dx++) {
                if (tileMap.ground.setWet(cx + dx, cy + dy, 1)) {
                    tileMap.ground.clearTile(cx + dx, cy + dy);
                    markable++;
                }
            }
        }
        if (markable >= 20) {
            originX = cx;
            originY = cy;
            break;
        }
    }

    let stamped = 0;
    for (let row = 0; row < CHANNEL_ORDER.length; row++) {
        const ch = CHANNEL_ORDER[row];
        for (let col = 0; col < VALUE_PRESETS.length; col++) {
            if (tileMap.ground.set(ch, originX + col, originY + row, VALUE_PRESETS[col])) {
                stamped++;
            }
        }
    }

    // Extra right column: multi-channel combined tiles
    const combos = [
        { wet: 220, burnt: 220 },
        { burnt: 220, shelled: 220 },
        { wet: 220, worn: 220 },
        { crystal: 220, shelled: 180 },
        { wet: 180, burnt: 180, shelled: 180, crystal: 180, worn: 180 }
    ];
    for (let row = 0; row < combos.length; row++) {
        for (const [ch, val] of Object.entries(combos[row])) {
            if (tileMap.ground.set(ch, originX + 4, originY + row, val)) {
                stamped++;
            }
        }
    }
    return stamped;
}

/**
 * Interactive DOM panel + mouse brush controller for `?debug=ground`.
 * Uses `selectionSystem.toolActive` while brush mode is enabled so painting
 * never triggers unit selection boxes.
 */
export class GroundDebugController {
    constructor({ tileMap, terrainRenderer, camera, application, selectionSystem = null }) {
        this.tileMap = tileMap;
        this.terrainRenderer = terrainRenderer;
        this.camera = camera;
        this.application = application;
        this.selectionSystem = selectionSystem;
        this.canvas = application?.view || null;

        this.activeChannel = "wet"; // channel name or "erase"
        this.activeValue = 255;
        this.radius = 1;
        this.brushEnabled = true;
        this.overlayEnabled = true;
        this.painting = false;
        this.destroyed = false;

        this.panel = null;
        this.readout = null;
        this.channelButtons = new Map();
        this.valueButtons = new Map();
        this.radiusButtons = new Map();
        this.brushButton = null;
        this.overlayButton = null;

        this.boundMouseDown = (e) => this.onMouseDown(e);
        this.boundMouseMove = (e) => this.onMouseMove(e);
        this.boundMouseUp = () => this.onMouseUp();
        this.boundContextMenu = (e) => {
            if (this.brushEnabled) e.preventDefault();
        };
        this.boundKeyDown = (e) => this.onKeyDown(e);

        if (this.selectionSystem) this.selectionSystem.toolActive = this.brushEnabled;
        this.terrainRenderer?.setDebugGround?.(this.overlayEnabled);
        this.mountPanel();
        this.bindEvents();
        this.updateInspector(null, null);
    }

    mountPanel() {
        if (typeof document === "undefined" || !document.body) return;
        const panel = document.createElement("div");
        panel.id = "ground-debug-panel";
        panel.style.cssText = [
            "position:fixed",
            "bottom:12px",
            "left:50%",
            "transform:translateX(-50%)",
            "z-index:920",
            "display:flex",
            "flex-direction:column",
            "gap:6px",
            "padding:8px 12px",
            "background:rgba(15,23,42,0.92)",
            "border:1px solid #475569",
            "border-radius:6px",
            "color:#e2e8f0",
            "font-family:monospace",
            "font-size:12px",
            "box-shadow:0 4px 16px rgba(0,0,0,0.45)",
            "user-select:none"
        ].join(";");

        const row1 = document.createElement("div");
        row1.style.cssText = "display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:center;";

        const title = document.createElement("span");
        title.textContent = "GROUND DEBUG";
        title.style.cssText = "font-weight:bold;color:#f8fafc;margin-right:4px;letter-spacing:0.04em;";
        row1.appendChild(title);

        for (const ch of CHANNEL_ORDER) {
            const style = GROUND_DEBUG_STYLES[ch];
            const btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = `${style.key} ${style.label}`;
            btn.dataset.channel = ch;
            btn.style.cssText = "display:inline-flex;align-items:center;gap:4px;padding:3px 7px;border-radius:4px;border:1px solid #64748b;background:#1e293b;color:#e2e8f0;font:inherit;cursor:pointer;";
            const swatch = document.createElement("span");
            swatch.style.cssText = `width:8px;height:8px;border-radius:2px;background:${style.hex};display:inline-block;`;
            btn.prepend(swatch);
            btn.addEventListener("click", () => this.setChannel(ch));
            this.channelButtons.set(ch, btn);
            row1.appendChild(btn);
        }

        const eraseBtn = document.createElement("button");
        eraseBtn.type = "button";
        eraseBtn.textContent = "0 Erase";
        eraseBtn.dataset.channel = "erase";
        eraseBtn.style.cssText = "padding:3px 7px;border-radius:4px;border:1px solid #64748b;background:#1e293b;color:#e2e8f0;font:inherit;cursor:pointer;";
        eraseBtn.addEventListener("click", () => this.setChannel("erase"));
        this.channelButtons.set("erase", eraseBtn);
        row1.appendChild(eraseBtn);

        const row2 = document.createElement("div");
        row2.style.cssText = "display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:center;";

        const valLabel = document.createElement("span");
        valLabel.textContent = "Value:";
        valLabel.style.color = "#94a3b8";
        row2.appendChild(valLabel);
        for (const val of VALUE_PRESETS) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = String(val);
            btn.style.cssText = "padding:2px 6px;border-radius:4px;border:1px solid #64748b;background:#1e293b;color:#e2e8f0;font:inherit;cursor:pointer;";
            btn.addEventListener("click", () => this.setValue(val));
            this.valueButtons.set(val, btn);
            row2.appendChild(btn);
        }

        const radLabel = document.createElement("span");
        radLabel.textContent = "Size:";
        radLabel.style.cssText = "color:#94a3b8;margin-left:4px;";
        row2.appendChild(radLabel);
        for (const r of RADIUS_PRESETS) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = `${r}x${r}`;
            btn.style.cssText = "padding:2px 6px;border-radius:4px;border:1px solid #64748b;background:#1e293b;color:#e2e8f0;font:inherit;cursor:pointer;";
            btn.addEventListener("click", () => this.setRadius(r));
            this.radiusButtons.set(r, btn);
            row2.appendChild(btn);
        }

        this.brushButton = document.createElement("button");
        this.brushButton.type = "button";
        this.brushButton.style.cssText = "padding:2px 7px;border-radius:4px;border:1px solid #64748b;background:#1e293b;color:#e2e8f0;font:inherit;cursor:pointer;margin-left:4px;";
        this.brushButton.addEventListener("click", () => this.setBrushEnabled(!this.brushEnabled));
        row2.appendChild(this.brushButton);

        this.overlayButton = document.createElement("button");
        this.overlayButton.type = "button";
        this.overlayButton.style.cssText = "padding:2px 7px;border-radius:4px;border:1px solid #64748b;background:#1e293b;color:#e2e8f0;font:inherit;cursor:pointer;";
        this.overlayButton.addEventListener("click", () => this.setOverlayEnabled(!this.overlayEnabled));
        row2.appendChild(this.overlayButton);

        const clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.textContent = "Clear all";
        clearBtn.style.cssText = "padding:2px 7px;border-radius:4px;border:1px solid #ef4444;background:#450a0a;color:#fecaca;font:inherit;cursor:pointer;";
        clearBtn.addEventListener("click", () => {
            this.tileMap?.ground?.clearAll();
            this.updateInspector(null, null);
        });
        row2.appendChild(clearBtn);

        this.readout = document.createElement("div");
        this.readout.id = "ground-debug-readout";
        this.readout.style.cssText = "text-align:center;color:#cbd5e1;font-variant-numeric:tabular-nums;";

        panel.appendChild(row1);
        panel.appendChild(row2);
        panel.appendChild(this.readout);
        document.body.appendChild(panel);
        this.panel = panel;
        this.syncButtons();
    }

    bindEvents() {
        if (this.canvas) {
            this.canvas.addEventListener("mousedown", this.boundMouseDown);
            this.canvas.addEventListener("mousemove", this.boundMouseMove);
            this.canvas.addEventListener("contextmenu", this.boundContextMenu);
        }
        if (typeof window !== "undefined") {
            window.addEventListener("mouseup", this.boundMouseUp);
            window.addEventListener("keydown", this.boundKeyDown);
        }
    }

    syncButtons() {
        for (const [ch, btn] of this.channelButtons.entries()) {
            const active = this.activeChannel === ch;
            const border = active ? (GROUND_DEBUG_STYLES[ch]?.hex || "#f8fafc") : "#64748b";
            btn.style.borderColor = border;
            btn.style.background = active ? "#334155" : "#1e293b";
            btn.style.fontWeight = active ? "bold" : "normal";
        }
        for (const [val, btn] of this.valueButtons.entries()) {
            const active = this.activeValue === val;
            btn.style.borderColor = active ? "#38bdf8" : "#64748b";
            btn.style.background = active ? "#0c4a6e" : "#1e293b";
        }
        for (const [rad, btn] of this.radiusButtons.entries()) {
            const active = this.radius === rad;
            btn.style.borderColor = active ? "#38bdf8" : "#64748b";
            btn.style.background = active ? "#0c4a6e" : "#1e293b";
        }
        if (this.brushButton) {
            this.brushButton.textContent = this.brushEnabled ? "Brush: ON" : "Brush: OFF";
            this.brushButton.style.background = this.brushEnabled ? "#14532d" : "#1e293b";
            this.brushButton.style.borderColor = this.brushEnabled ? "#22c55e" : "#64748b";
        }
        if (this.overlayButton) {
            this.overlayButton.textContent = this.overlayEnabled ? "Overlay: ON" : "Overlay: OFF";
            this.overlayButton.style.background = this.overlayEnabled ? "#1e3a8a" : "#1e293b";
            this.overlayButton.style.borderColor = this.overlayEnabled ? "#60a5fa" : "#64748b";
        }
    }

    setChannel(channel) {
        this.activeChannel = channel;
        this.syncButtons();
    }

    setValue(value) {
        this.activeValue = value;
        this.syncButtons();
    }

    setRadius(radius) {
        this.radius = radius;
        this.syncButtons();
    }

    setBrushEnabled(enabled) {
        this.brushEnabled = Boolean(enabled);
        this.painting = false;
        if (this.selectionSystem) this.selectionSystem.toolActive = this.brushEnabled;
        this.syncButtons();
    }

    setOverlayEnabled(enabled) {
        this.overlayEnabled = Boolean(enabled);
        this.terrainRenderer?.setDebugGround?.(this.overlayEnabled);
        this.syncButtons();
    }

    eventToTile(event) {
        if (!this.camera || !this.tileMap) return null;
        const world = this.camera.screenToWorld(event.clientX, event.clientY, this.canvas);
        return this.tileMap.worldToTile(world.x, world.y);
    }

    paintAt(tx, ty, erase = false) {
        const ground = this.tileMap?.ground;
        if (!ground) return;
        const start = -Math.floor((this.radius - 1) / 2);
        const end = start + this.radius - 1;
        for (let dy = start; dy <= end; dy++) {
            for (let dx = start; dx <= end; dx++) {
                const cx = tx + dx;
                const cy = ty + dy;
                if (erase || this.activeChannel === "erase") {
                    ground.clearTile(cx, cy);
                } else {
                    ground.set(this.activeChannel, cx, cy, this.activeValue);
                }
            }
        }
    }

    onMouseDown(event) {
        if (!this.brushEnabled || this.destroyed) return;
        if (event.button !== 0 && event.button !== 2) return;
        const tile = this.eventToTile(event);
        if (!tile) return;
        this.painting = event.button === 2 ? "erase" : "paint";
        this.paintAt(tile.tx, tile.ty, this.painting === "erase");
        this.updateInspector(tile.tx, tile.ty);
    }

    onMouseMove(event) {
        if (this.destroyed) return;
        const tile = this.eventToTile(event);
        if (!tile) return;
        if (this.painting && this.brushEnabled) {
            this.paintAt(tile.tx, tile.ty, this.painting === "erase");
        }
        this.updateInspector(tile.tx, tile.ty);
    }

    onMouseUp() {
        this.painting = false;
    }

    onKeyDown(event) {
        if (this.destroyed) return;
        const tag = event.target?.tagName?.toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select") return;
        if (event.key === "0") this.setChannel("erase");
        else if (event.key === "1") this.setChannel("wet");
        else if (event.key === "2") this.setChannel("burnt");
        else if (event.key === "3") this.setChannel("shelled");
        else if (event.key === "4") this.setChannel("crystal");
        else if (event.key === "5") this.setChannel("worn");
    }

    updateInspector(tx, ty) {
        if (!this.readout || !this.tileMap?.ground) return;
        const ground = this.tileMap.ground;
        const mem = ground.memoryBytes();
        const kb = (mem.totalBytes / 1024).toFixed(1);
        if (tx === null || ty === null || !this.tileMap.inBounds(tx, ty)) {
            this.readout.textContent = `Left-drag paint · Right-drag erase · Keys 0-5 | ${mem.blockCount} blocks (${kb} KB)`;
            return;
        }
        const terrain = TERRAIN_NAME[this.tileMap.getTerrain(tx, ty)] || "?";
        const vals = ground.getTile(tx, ty);
        this.readout.textContent = `(${tx},${ty}) ${terrain} | wet:${vals.wet} burnt:${vals.burnt} shelled:${vals.shelled} crystal:${vals.crystal} worn:${vals.worn} | ${mem.blockCount} blocks (${kb} KB)`;
    }

    destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        this.painting = false;
        if (this.selectionSystem) this.selectionSystem.toolActive = false;
        if (this.canvas) {
            this.canvas.removeEventListener("mousedown", this.boundMouseDown);
            this.canvas.removeEventListener("mousemove", this.boundMouseMove);
            this.canvas.removeEventListener("contextmenu", this.boundContextMenu);
        }
        if (typeof window !== "undefined") {
            window.removeEventListener("mouseup", this.boundMouseUp);
            window.removeEventListener("keydown", this.boundKeyDown);
        }
        if (this.panel?.parentNode) this.panel.parentNode.removeChild(this.panel);
        this.panel = null;
        this.readout = null;
    }
}

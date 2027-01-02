/**
 * `?debug=mapcheck`: the faults that `mapCheck.js` finds, painted on the map of
 * a running match (M73). The panel lists every kind of fault; a click on one
 * jumps to the next place where it shows. Its other buttons turn on the tile
 * grid, black and white, and red and green for where vehicles can go.
 */

import * as PIXI from "pixi.js";
import { MAP_FAULTS, checkMap } from "./mapCheck.js";

const COLORS = ["#ff3b30", "#ffcc00", "#00e5ff", "#ff2dff", "#7cff00", "#ff8a00", "#8f7bff", "#ffffff"];
/** Pixels of the fault picture for each tile. */
const TILE_PX = 8;

export function isMapCheckDebug(search = typeof window !== "undefined" ? window.location.search : "") {
    return new URLSearchParams(search).get("debug") === "mapcheck";
}

const colorOf = (kind) => COLORS[Object.keys(MAP_FAULTS).indexOf(kind) % COLORS.length];

export class MapCheckOverlay {
    /** `mapData` holds the fields, pits and herds of the match; `tileMap` the ground as it is now. */
    constructor({ tileMap, mapData = {}, towns = [], camera, application }) {
        Object.assign(this, { tileMap, camera, application });
        this.result = checkMap(tileMap, { extras: { ...mapData, terrain: tileMap.terrain, towns } });
        this.kinds = Object.keys(MAP_FAULTS).filter((kind) => this.result.counts[kind] > 0);
        // Single plants would hide everything else
        this.hidden = new Set(["same-plant"]);
        this.seen = new Map();
        this.layer = new PIXI.Container({ label: "map-check", eventMode: "none" });
        application.addToLayer(this.layer, "effects");
        this.faults = this.addPicture((context) => this.paintFaults(context), TILE_PX);
        this.ways = this.addPicture((context) => this.paintWays(context), 1);
        this.ways.alpha = 0.35;
        this.ways.visible = false;
        this.grid = this.createGrid();
        this.grid.visible = false;
        this.mountPanel();
    }

    addPicture(paint, px) {
        const canvas = document.createElement("canvas");
        canvas.width = this.tileMap.width * px;
        canvas.height = this.tileMap.height * px;
        paint(canvas.getContext("2d"));
        const source = new PIXI.CanvasSource({ resource: canvas, scaleMode: "nearest" });
        const sprite = new PIXI.Sprite({ texture: new PIXI.Texture({ source }) });
        sprite.scale.set(this.tileMap.tileSize / px);
        sprite.repaint = () => {
            const context = canvas.getContext("2d");
            context.clearRect(0, 0, canvas.width, canvas.height);
            paint(context);
            source.update();
        };
        this.layer.addChild(sprite);
        return sprite;
    }

    paintFaults(context) {
        for (const { kind, x, y } of this.result.faults) {
            if (this.hidden.has(kind)) continue;
            context.fillStyle = colorOf(kind);
            context.globalAlpha = 0.35;
            context.fillRect(x * TILE_PX, y * TILE_PX, TILE_PX, TILE_PX);
            context.globalAlpha = 1;
            context.strokeStyle = colorOf(kind);
            context.strokeRect(x * TILE_PX + 0.5, y * TILE_PX + 0.5, TILE_PX - 1, TILE_PX - 1);
        }
    }

    paintWays(context) {
        const { width, height } = this.tileMap;
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                context.fillStyle = this.tileMap.isPassable(x, y, "tracked", { ignoreOccupancy: true }) ? "#18c02c" : "#e01818";
                context.fillRect(x, y, 1, 1);
            }
        }
    }

    createGrid() {
        const { tileSize, width, height } = this.tileMap;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = tileSize;
        const context = canvas.getContext("2d");
        context.fillStyle = "rgba(255,255,255,0.55)";
        context.fillRect(0, 0, tileSize, 1);
        context.fillRect(0, 0, 1, tileSize);
        const texture = new PIXI.Texture({ source: new PIXI.CanvasSource({ resource: canvas, addressMode: "repeat", scaleMode: "nearest" }) });
        const grid = new PIXI.TilingSprite({ texture, width: width * tileSize, height: height * tileSize });
        this.layer.addChild(grid);
        return grid;
    }

    /** Move the view to the next fault of this kind, or the first again after the last. */
    showNext(kind) {
        const places = this.result.faults.filter((fault) => fault.kind === kind);
        if (places.length === 0) return null;
        const k = (this.seen.get(kind) ?? -1) + 1;
        const fault = places[k % places.length];
        this.seen.set(kind, k);
        const { tileSize } = this.tileMap;
        this.camera.centerOn((fault.x + 0.5) * tileSize, (fault.y + 0.5) * tileSize);
        if (this.hidden.delete(kind)) this.faults.repaint();
        this.readout.textContent = `${kind} at ${fault.x}, ${fault.y}. ${MAP_FAULTS[kind].text}. ${MAP_FAULTS[kind].row}. ${fault.note}`;
        return fault;
    }

    setGrey(on) {
        this.application.view.style.filter = on ? "grayscale(1)" : "";
    }

    mountPanel() {
        const panel = document.createElement("div");
        panel.id = "map-check-panel";
        panel.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:920;width:260px;max-height:60vh;overflow:auto;padding:8px 12px;background:rgba(15,23,42,0.92);border:1px solid #475569;border-radius:6px;color:#e2e8f0;font:12px monospace";
        const button = (text, onClick, parent = panel) => {
            const el = document.createElement("button");
            el.type = "button";
            el.textContent = text;
            el.style.cssText = "margin:2px;padding:3px 7px;border:1px solid #64748b;border-radius:4px;background:#1e293b;color:#e2e8f0;font:inherit;cursor:pointer;text-align:left";
            el.addEventListener("click", onClick);
            parent.appendChild(el);
            return el;
        };
        const toggle = (text, name, set, on = false) => {
            const el = button(text, () => {
                on = !on;
                set(on);
                el.setAttribute("aria-pressed", String(on));
                el.style.borderColor = on ? "#38bdf8" : "#64748b";
            });
            el.dataset.view = name;
            el.setAttribute("aria-pressed", String(on));
            el.style.borderColor = on ? "#38bdf8" : "#64748b";
        };
        toggle("Faults", "faults", (on) => { this.faults.visible = on; }, true);
        toggle("Grid", "grid", (on) => { this.grid.visible = on; });
        toggle("Black and white", "grey", (on) => this.setGrey(on));
        toggle("Ways", "ways", (on) => { this.ways.visible = on; });
        for (const kind of this.kinds) {
            const el = button(`${kind}: ${this.result.counts[kind]}`, () => this.showNext(kind));
            el.dataset.fault = kind;
            el.style.display = "block";
            el.style.borderLeft = `6px solid ${colorOf(kind)}`;
        }
        this.readout = document.createElement("div");
        this.readout.textContent = this.kinds.length ? "Click a fault to go there." : "No faults found.";
        panel.appendChild(this.readout);
        document.body.appendChild(panel);
        this.panel = panel;
    }

    destroy() {
        this.panel?.remove();
        this.setGrey(false);
        this.layer.destroy({ children: true, texture: true, textureSource: true });
    }
}

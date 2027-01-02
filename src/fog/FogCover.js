/**
 * The cover over the battlefield (FW02, Q41): black where nobody of the viewer's has been, grey where nobody is looking
 * now, clear in sight. Edges are soft over one tile, and the cover fades when sight changes.
 *
 * One dot of a small picture stands for one corner between tiles, as covered as the four tiles around it on average, and
 * the graphics card blends from dot to dot. That makes round edges, and the work depends on the size of the screen and
 * not on the size of the map. It only looks, and never changes the match.
 */

import * as PIXI from "pixi.js";
import { DURATION } from "../theme/motion.js";
import { WORLD_COLORS, toPixi } from "../theme/colors.js";

const SHROUD = 255;
const GREY = Math.round(toPixi(WORLD_COLORS["fog-dim"]).alpha * 255);
const { color: COLOR } = toPixi(WORLD_COLORS["fog-shroud"]);
const COLOR_PARTS = [COLOR >> 16, (COLOR >> 8) & 255, COLOR & 255];
/** A radar map is small, so it takes over what changed a few times a second. */
const MAP_REFRESH_MS = 250;

/** How covered a tile is for the sides that share these layers, 0 to 255. */
function coverOf(layers, tile) {
    let cover = SHROUD;
    for (let i = 0; i < layers.length; i++) {
        if (layers[i].refCounts[tile] > 0) return 0;
        if (layers[i].explored[tile] !== 0) cover = GREY;
    }
    return cover;
}

const layersOf = (grid, sides) => sides.map((side) => grid.layers.get(String(side))).filter(Boolean);
const stampOf = (sides, layers) => `${sides} ${layers.map((layer) => layer.version)}`;
/** The picture grows in steps, so that zooming doesn't ask for a new one all the time. */
const GROW_TILES = 16;

export class FogCover {
    /**
     * @param {object} options
     * @param {() => object|null} options.getGrid - the match's `VisibilityGrid`
     * @param {() => {wholeMap: boolean, viewerSides: string[]}} options.getSight
     * @param {number} options.tileSize
     * @param {boolean} [options.reducedMotion] - change at once, without a fade
     */
    constructor({ getGrid, getSight, tileSize = 48, reducedMotion = false }) {
        Object.assign(this, { getGrid, getSight, tileSize });
        this.fadeMs = reducedMotion ? 0 : DURATION.slow;
        this.container = new PIXI.Container();
        this.container.label = "fog";
        this.container.eventMode = "none";
        this.sprite = null;
        this.pixels = null;
        this.cover = null; // how covered each tile is now, 0 to 255
        this.area = { x: 0, y: 0, width: 0, height: 0 }; // in tiles, what the picture shows
        this.stamp = null;
        this.fading = false;
    }

    /** Take a picture that is large enough for the screen and a tile more on each side. */
    _makeRoom(columns, rows) {
        if (this.sprite && this.area.width >= columns && this.area.height >= rows
            && this.area.width <= columns * 2 + GROW_TILES && this.area.height <= rows * 2 + GROW_TILES) return;
        const width = Math.ceil(columns / GROW_TILES) * GROW_TILES;
        const height = Math.ceil(rows / GROW_TILES) * GROW_TILES;
        this._clear();
        this.pixels = new Uint8Array(width * height * 4);
        this.cover = new Uint8Array(width * height);
        const source = new PIXI.BufferImageSource({
            resource: this.pixels, width, height, format: "rgba8unorm", scaleMode: "linear", addressMode: "clamp-to-edge",
            alphaMode: "premultiplied-alpha"
        });
        this.sprite = this.container.addChild(new PIXI.Sprite({ texture: new PIXI.Texture({ source }) }));
        this.sprite.setSize(width * this.tileSize, height * this.tileSize);
        this.area = { x: NaN, y: NaN, width, height };
        this.stamp = null;
    }

    _clear() {
        this.sprite?.texture.destroy(true);
        this.sprite?.destroy();
        this.sprite = null;
    }

    /** @param {{x: number, y: number, width: number, height: number}} viewport - what the screen shows, in world pixels */
    update(viewport, deltaMs) {
        const grid = this.getGrid();
        const { wholeMap, viewerSides } = this.getSight();
        this.container.visible = Boolean(grid) && !wholeMap;
        if (!this.container.visible) {
            this.stamp = null;
            return;
        }
        const { tileSize } = this;
        this._makeRoom(Math.ceil(viewport.width / tileSize) + 3, Math.ceil(viewport.height / tileSize) + 3);
        const x = Math.floor(viewport.x / tileSize) - 1;
        const y = Math.floor(viewport.y / tileSize) - 1;
        const layers = layersOf(grid, viewerSides);
        const stamp = stampOf(viewerSides, layers);
        const moved = x !== this.area.x || y !== this.area.y;
        if (!moved && !this.fading && stamp === this.stamp) return;

        // What comes into view, or is on a map that is new or has just grown, has its cover at once
        const isNew = this.stamp === null || grid.width !== this.mapWidth || grid.height !== this.mapHeight;
        this.mapWidth = grid.width;
        this.mapHeight = grid.height;
        this._shift(x, y, isNew);
        this.stamp = stamp;
        this.fading = this._fade(grid, layers, isNew || this.fadeMs <= 0 ? 1 : deltaMs / this.fadeMs);
        this._paint();
    }

    /** Move the picture over the map, and remember how covered the tiles are that it showed already. */
    _shift(x, y, isNew) {
        const { area, cover } = this;
        const [dx, dy] = [x - area.x, y - area.y];
        this.fresh = { left: 0, right: 0, top: 0, bottom: 0, all: isNew || !(Math.abs(dx) < area.width && Math.abs(dy) < area.height) };
        area.x = x;
        area.y = y;
        this.sprite.position.set((x + 0.5) * this.tileSize, (y + 0.5) * this.tileSize); // the middle of a dot is a corner
        if (this.fresh.all || (dx === 0 && dy === 0)) return;
        const { width, height } = area;
        const rows = dy >= 0 ? [0, height - dy, 1] : [height - 1, -dy - 1, -1];
        for (let row = rows[0]; row !== rows[1]; row += rows[2]) {
            const from = (row + dy) * width;
            cover.copyWithin(row * width + Math.max(0, -dx), from + Math.max(0, dx), from + width - Math.max(0, -dx));
        }
        this.fresh.left = Math.max(0, -dx);
        this.fresh.right = Math.max(0, dx);
        this.fresh.top = Math.max(0, -dy);
        this.fresh.bottom = Math.max(0, dy);
    }

    /**
     * Bring every tile nearer to what it should be. Returns whether some are still on their way.
     * @param {number} part - of the whole way, from 0 to 1
     */
    _fade(grid, layers, part) {
        const { cover, fresh, area: { x, y, width, height } } = this;
        let fading = false;
        for (let row = 0; row < height; row++) {
            // Beyond the edge of the map it goes on as at the edge
            const from = Math.max(0, Math.min(grid.height - 1, y + row)) * grid.width;
            const freshRow = fresh.all || row < fresh.top || row >= height - fresh.bottom;
            for (let column = 0; column < width; column++) {
                const tile = from + Math.max(0, Math.min(grid.width - 1, x + column));
                const goal = coverOf(layers, tile);
                const at = row * width + column;
                const now = cover[at];
                if (now === goal) continue;
                const step = part * (goal === GREY ? GREY : SHROUD);
                if (freshRow || column < fresh.left || column >= width - fresh.right || Math.abs(goal - now) <= step) {
                    cover[at] = goal;
                } else {
                    cover[at] = now + (goal > now ? Math.ceil(step) : -Math.ceil(step));
                    fading = true;
                }
            }
        }
        return fading;
    }

    _paint() {
        const { cover, pixels, area: { width, height } } = this;
        const [r, g, b] = COLOR_PARTS;
        for (let row = 0, at = 0; row < height; row++) {
            const below = row + 1 < height ? width : 0;
            for (let column = 0; column < width; column++, at++) {
                const right = column + 1 < width ? 1 : 0;
                const a = (cover[at] + cover[at + right] + cover[at + below] + cover[at + below + right]) / 4;
                pixels[at * 4] = (r * a) / 255;
                pixels[at * 4 + 1] = (g * a) / 255;
                pixels[at * 4 + 2] = (b * a) / 255;
                pixels[at * 4 + 3] = a;
            }
        }
        this.sprite.texture.source.update();
    }

    /** The graphics card lost its memory: the next picture is made anew. */
    restoreAfterContextLoss() {
        this._clear();
        this.stamp = null;
    }

    destroy() {
        this._clear();
        this.container.parent?.removeChild(this.container);
        this.container.destroy({ children: true });
    }
}

/** The same cover for the radar map and the big map, over the whole map at once (FW04). */
export class FogMap {
    /** Takes the same `getGrid` and `getSight` as `FogCover`. */
    constructor({ getGrid, getSight }) {
        Object.assign(this, { getGrid, getSight });
        this.canvas = null;
        this.stamp = null;
        this.drawnAt = -Infinity;
    }

    /** Lay it over a map that is drawn in this box. */
    draw(ctx, x, y, width, height, now = performance.now()) {
        const grid = this.getGrid();
        const { wholeMap, viewerSides } = this.getSight();
        if (!grid || wholeMap) return;
        this._refresh(grid, viewerSides, now);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(this.canvas, x, y, width, height);
    }

    _refresh(grid, viewerSides, now) {
        const { width, height } = grid;
        const layers = layersOf(grid, viewerSides);
        const stamp = stampOf(viewerSides, layers);
        const isSameMap = this.canvas?.width === width && this.canvas.height === height;
        if (isSameMap && (stamp === this.stamp || now - this.drawnAt < MAP_REFRESH_MS)) return;
        this.canvas ??= document.createElement("canvas");
        if (!isSameMap) Object.assign(this.canvas, { width, height });
        const ctx = this.canvas.getContext("2d");
        const image = ctx.createImageData(width, height);
        const { data } = image;
        for (let tile = 0; tile < width * height; tile++) {
            const cover = coverOf(layers, tile);
            if (cover === 0) continue;
            data[tile * 4] = COLOR_PARTS[0];
            data[tile * 4 + 1] = COLOR_PARTS[1];
            data[tile * 4 + 2] = COLOR_PARTS[2];
            data[tile * 4 + 3] = cover;
        }
        ctx.putImageData(image, 0, 0);
        this.stamp = stamp;
        this.drawnAt = now;
    }
}

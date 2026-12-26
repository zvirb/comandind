/**
 * Chunked terrain renderer using cached PIXI.RenderTexture chunks (M02).
 *
 * Splits the tile map into `chunkTiles x chunkTiles` cached textures, builds
 * chunks lazily on first visibility (or after tile/biome invalidation), and
 * draws only chunks overlapping the current camera viewport so large maps
 * (160x160+) pan smoothly at 60 FPS with minimal draw calls.
 */

import * as PIXI from "pixi.js";
import { TERRAIN } from "../map/TileMap.js";
import { STRIP_MINE_DEFAULTS } from "../map/stripMines.js";
import {
    BIOME_PALETTES,
    DEFAULT_CHUNK_TILES,
    DEFAULT_MAX_CACHED_CHUNKS,
    blendColor,
    getChunkGridDimensions,
    getChunkTileRect,
    getVisibleChunkBounds,
    normalizeBiome,
    selectChunksToEvict,
    tileHash
} from "./terrainChunkMath.js";

export class ChunkedTerrainRenderer {
    constructor(renderer, grid, options = {}) {
        this.renderer = renderer;
        this.grid = grid;
        this.chunkTiles = options.chunkTiles || DEFAULT_CHUNK_TILES;
        this.maxCachedChunks = Math.max(1, options.maxCachedChunks ?? DEFAULT_MAX_CACHED_CHUNKS);
        this.margin = options.margin ?? 0;
        this.biome = normalizeBiome(options.biome ?? grid?.biome);
        this.container = new PIXI.Container();
        this.container.name = "chunked-terrain";
        this.chunks = new Map();
        this.dirtyChunks = new Set();
        this.scratch = new PIXI.Graphics();
        this.visibleSet = new Set();
        this.frameSeq = 0;
        this.destroyed = false;

        this.stats = {
            totalChunks: 0,
            cachedChunks: 0,
            peakCachedChunks: 0,
            visibleChunks: 0,
            rebuilds: 0,
            evictions: 0,
            maxCachedChunks: this.maxCachedChunks,
            lastCullMs: 0
        };

        this.setMap(grid);
    }

    _chunkKey(cx, cy) {
        return (cy << 16) | (cx & 0xffff);
    }

    /** Always read live dimensions from `this.grid` so grown maps stay accurate (LM03). */
    _getGridDims() {
        if (!this.grid) return { cols: 0, rows: 0, totalChunks: 0 };
        return getChunkGridDimensions(this.grid.width, this.grid.height, this.chunkTiles);
    }

    setMap(grid) {
        this.clearChunks();
        this.grid = grid;
        if (grid) {
            this.biome = normalizeBiome(grid.biome ?? this.biome);
            this.stats.totalChunks = this._getGridDims().totalChunks;
        } else {
            this.stats.totalChunks = 0;
        }
    }

    /**
     * Invalidate and clear all cached chunk textures (e.g. after a campaign
     * map grows between missions — LM02 / LM03) so the next viewport update
     * reads the new map size and redraws every visible chunk cleanly.
     */
    redrawAll(nextGrid = this.grid) {
        this.clearChunks();
        this.grid = nextGrid;
        if (nextGrid) {
            this.biome = normalizeBiome(nextGrid.biome ?? this.biome);
            this.stats.totalChunks = this._getGridDims().totalChunks;
        } else {
            this.stats.totalChunks = 0;
        }
        return this.stats;
    }

    setBiome(biome) {
        const next = normalizeBiome(biome);
        if (next === this.biome) return;
        this.biome = next;
        for (const key of this.chunks.keys()) {
            this.dirtyChunks.add(key);
        }
    }

    invalidateChunk(cx, cy) {
        const dims = this._getGridDims();
        if (cx < 0 || cy < 0 || cx >= dims.cols || cy >= dims.rows) return;
        this.dirtyChunks.add(this._chunkKey(cx, cy));
    }

    invalidateTile(tx, ty) {
        if (!this.grid || tx < 0 || ty < 0 || tx >= this.grid.width || ty >= this.grid.height) return;
        this.invalidateChunk(Math.floor(tx / this.chunkTiles), Math.floor(ty / this.chunkTiles));
    }

    /**
     * Draw one chunk into its cached RenderTexture using the reusable scratch Graphics.
     */
    _buildChunk(cx, cy) {
        const rect = getChunkTileRect(cx, cy, this.grid.width, this.grid.height, this.chunkTiles);
        const tileSize = this.grid.tileSize;
        const pxW = Math.max(1, rect.width * tileSize);
        const pxH = Math.max(1, rect.height * tileSize);
        const key = this._chunkKey(cx, cy);
        const palette = BIOME_PALETTES[this.biome] || BIOME_PALETTES.temperate;

        const g = this.scratch;
        g.clear();

        const tiles = this.grid.tiles;
        const richMask = this.grid.richMask;
        const mapW = this.grid.width;

        for (let ly = 0; ly < rect.height; ly++) {
            const ty = rect.y0 + ly;
            const py = ly * tileSize;
            const rowBase = ty * mapW;

            for (let lx = 0; lx < rect.width; lx++) {
                const tx = rect.x0 + lx;
                const px = lx * tileSize;
                const idx = rowBase + tx;
                const t = tiles[idx];
                const entry = palette[t] || palette[TERRAIN.GROUND];
                const h = tileHash(tx, ty);
                const fill = blendColor(entry.base, entry.alt, h);

                g.beginFill(fill, 1);
                g.drawRect(px, py, tileSize, tileSize);
                g.endFill();

                if (t === TERRAIN.WATER) {
                    // Subtle horizontal water ripple highlights
                    if (h > 0.35) {
                        g.beginFill(entry.accent, 0.25);
                        g.drawRect(px + Math.floor(h * 12), py + Math.floor(tileSize * (0.25 + (h % 0.5))), Math.floor(tileSize * 0.45), 2);
                        g.endFill();
                    }
                } else if (t === TERRAIN.SHORE) {
                    g.beginFill(entry.accent, 0.35);
                    g.drawRect(px + 2, py + 2, tileSize - 4, 4);
                    g.endFill();
                } else if (t === TERRAIN.ROAD) {
                    g.beginFill(entry.accent, 0.4);
                    g.drawRect(px + Math.floor(tileSize * 0.46), py + 6, Math.max(2, Math.floor(tileSize * 0.08)), tileSize - 12);
                    g.endFill();
                } else if (t === TERRAIN.CLIFF) {
                    // Raised bevel top + dark bottom shadow
                    g.beginFill(entry.accent, 0.55);
                    g.drawRect(px, py, tileSize, Math.floor(tileSize * 0.26));
                    g.endFill();
                    g.beginFill(0x141418, 0.35);
                    g.drawRect(px, py + Math.floor(tileSize * 0.78), tileSize, Math.ceil(tileSize * 0.22));
                    g.endFill();
                } else if (t === TERRAIN.TREES) {
                    const cx0 = px + tileSize * (0.35 + (h % 0.3));
                    const cy0 = py + tileSize * (0.38 + ((h * 7) % 0.24));
                    g.beginFill(0x141418, 0.28);
                    g.drawCircle(cx0 + 3, cy0 + 4, tileSize * 0.28);
                    g.endFill();
                    g.beginFill(entry.alt, 1);
                    g.drawCircle(cx0, cy0, tileSize * 0.28);
                    g.endFill();
                    g.beginFill(entry.accent, 0.85);
                    g.drawCircle(cx0 - 3, cy0 - 3, tileSize * 0.16);
                    g.endFill();
                } else if (t === TERRAIN.CRYSTAL) {
                    const isRich = richMask && richMask[idx] === 1;
                    const crystalColor = isRich ? entry.richAccent : entry.accent;
                    const cx0 = px + tileSize * 0.5;
                    const cy0 = py + tileSize * 0.5;
                    // Soft crystal glow halo
                    g.beginFill(crystalColor, 0.2);
                    g.drawCircle(cx0, cy0, tileSize * 0.38);
                    g.endFill();
                    // Faceted shard silhouette
                    g.beginFill(crystalColor, 0.95);
                    g.drawPolygon([
                        cx0, cy0 - tileSize * 0.3,
                        cx0 + tileSize * 0.18, cy0 + tileSize * 0.08,
                        cx0, cy0 + tileSize * 0.24,
                        cx0 - tileSize * 0.18, cy0 + tileSize * 0.08
                    ]);
                    g.endFill();
                    g.beginFill(0xffffff, 0.55);
                    g.drawPolygon([
                        cx0 - 2, cy0 - tileSize * 0.26,
                        cx0 + tileSize * 0.08, cy0 - tileSize * 0.04,
                        cx0 - 2, cy0 + tileSize * 0.08
                    ]);
                    g.endFill();
                } else if (t === TERRAIN.BRIDGE) {
                    g.beginFill(entry.accent, 0.65);
                    g.drawRect(px, py + 2, tileSize, 4);
                    g.drawRect(px, py + tileSize - 6, tileSize, 4);
                    g.endFill();
                } else if (h > 0.72) {
                    // Subtle surface fleck for natural classic-RTS ground texture
                    g.beginFill(entry.accent, 0.18);
                    g.drawRect(px + Math.floor(h * (tileSize - 8)), py + Math.floor(((h * 13) % 1) * (tileSize - 8)), 6, 3);
                    g.endFill();
                }
            }
        }

        let entry = this.chunks.get(key);
        if (!entry) {
            const texture = PIXI.RenderTexture.create({ width: pxW, height: pxH, resolution: 1 });
            const sprite = new PIXI.Sprite(texture);
            sprite.x = rect.x0 * tileSize;
            sprite.y = rect.y0 * tileSize;
            this.container.addChild(sprite);
            entry = { key, cx, cy, texture, sprite, lastUsed: this.frameSeq };
            this.chunks.set(key, entry);
        } else if (entry.texture.width !== pxW || entry.texture.height !== pxH) {
            entry.texture.resize(pxW, pxH);
            entry.sprite.x = rect.x0 * tileSize;
            entry.sprite.y = rect.y0 * tileSize;
        }
        entry.lastUsed = this.frameSeq;

        this.renderer.render(g, { renderTexture: entry.texture, clear: true });
        this._drawStripMinesOverlay(g, rect, tileSize);
        if (this.grid.stripMines && this.grid.stripMines.length > 0) {
            this.renderer.render(g, { renderTexture: entry.texture, clear: false });
        }
        if (this._drawMapFeaturesOverlay(g, rect, tileSize)) {
            this.renderer.render(g, { renderTexture: entry.texture, clear: false });
        }
        this.dirtyChunks.delete(key);
        this.stats.rebuilds++;
        this.stats.cachedChunks = this.chunks.size;
        if (this.chunks.size > this.stats.peakCachedChunks) {
            this.stats.peakCachedChunks = this.chunks.size;
        }
        return entry;
    }

    /**
     * Draw stepped 8x8 dieselpunk excavation pits, ore seams, haul ramps, and
     * 2x2 Mine pad markers over any strip mine overlapping this chunk (HM01).
     */
    _drawStripMinesOverlay(g, rect, tileSize) {
        const mines = this.grid.stripMines;
        if (!mines || mines.length === 0) return;
        g.clear();
        const originX = rect.x0 * tileSize;
        const originY = rect.y0 * tileSize;

        for (const site of mines) {
            if (
                site.x + site.width < rect.x0 || site.x >= rect.x0 + rect.width ||
                site.y + site.height < rect.y0 || site.y >= rect.y0 + rect.height
            ) {
                continue;
            }
            const sx = site.x * tileSize - originX;
            const sy = site.y * tileSize - originY;
            const sw = site.width * tileSize;
            const sh = site.height * tileSize;
            const oreColor = STRIP_MINE_DEFAULTS[site.resourceType]?.color ?? 0x94a3b8;

            // Level excavation rim outline
            g.lineStyle(2, 0x3b352c, 0.85);
            g.beginFill(0x8a7d65, 0.35);
            g.drawRect(sx, sy, sw, sh);
            g.endFill();

            // Outer stepped bench terrace (-1)
            const px = site.pitBounds.x * tileSize - originX;
            const py = site.pitBounds.y * tileSize - originY;
            const pw = site.pitBounds.width * tileSize;
            const ph = site.pitBounds.height * tileSize;
            g.lineStyle(2, 0x262320, 0.9);
            g.beginFill(0x524c44, 0.92);
            g.drawRect(px, py, pw, ph);
            g.endFill();

            // Inner deep pit core (-2) + dark shadow lip
            const cx = site.coreBounds.x * tileSize - originX;
            const cy = site.coreBounds.y * tileSize - originY;
            const cw = site.coreBounds.width * tileSize;
            const ch = site.coreBounds.height * tileSize;
            g.lineStyle(2, 0x141418, 0.95);
            g.beginFill(0x2f2d2a, 0.96);
            g.drawRect(cx, cy, cw, ch);
            g.endFill();

            // Exposed ore vein seams (steel / concrete / copper)
            g.lineStyle(0);
            g.beginFill(oreColor, 0.95);
            g.drawPolygon([
                cx + cw * 0.14, cy + ch * 0.28,
                cx + cw * 0.56, cy + ch * 0.18,
                cx + cw * 0.86, cy + ch * 0.44,
                cx + cw * 0.72, cy + ch * 0.78,
                cx + cw * 0.26, cy + ch * 0.72
            ]);
            g.endFill();
            g.beginFill(0xffffff, 0.28);
            g.drawPolygon([
                cx + cw * 0.24, cy + ch * 0.34,
                cx + cw * 0.52, cy + ch * 0.26,
                cx + cw * 0.62, cy + ch * 0.48
            ]);
            g.endFill();

            // 2-tile-wide haul ramp for the metal truck
            for (const rt of site.rampTiles) {
                const rx = rt.x * tileSize - originX;
                const ry = rt.y * tileSize - originY;
                g.beginFill(0x7c7468, 0.95);
                g.drawRect(rx, ry, tileSize, tileSize);
                g.endFill();
                g.beginFill(0xe89d24, 0.65);
                g.drawRect(rx + 4, ry + tileSize * 0.45, tileSize - 8, 4);
                g.endFill();
            }

            // Recommended 2x2 Mine build pad dashed border on the level rim
            const mp = site.minePad;
            g.lineStyle(2, oreColor, 0.95);
            g.beginFill(oreColor, 0.16);
            g.drawRect(mp.x * tileSize - originX, mp.y * tileSize - originY, mp.width * tileSize, mp.height * tileSize);
            g.endFill();
            g.lineStyle(0);
        }
    }

    /**
     * Draw diesel seeps (+ 2x2 Mine pad), wild herds, and green-field Blossom
     * Trees overlapping this chunk (HM05).
     */
    _drawMapFeaturesOverlay(g, rect, tileSize) {
        const seeps = this.grid.dieselSeeps || [];
        const herds = this.grid.wildHerds || [];
        const trees = this.grid.blossomTrees || [];
        if (seeps.length === 0 && herds.length === 0 && trees.length === 0) return false;

        g.clear();
        let drew = false;
        const originX = rect.x0 * tileSize;
        const originY = rect.y0 * tileSize;
        const inRect = (x, y, w, h) => !(
            x + w < rect.x0 || x >= rect.x0 + rect.width ||
            y + h < rect.y0 || y >= rect.y0 + rect.height
        );

        for (const seep of seeps) {
            if (!inRect(seep.x, seep.y, seep.width + 2, seep.height)) continue;
            drew = true;
            const cx = (seep.x + seep.width * 0.5) * tileSize - originX;
            const cy = (seep.y + seep.height * 0.5) * tileSize - originY;
            g.lineStyle(2, 0xd97706, 0.9);
            g.beginFill(0x1c1917, 0.95);
            g.drawCircle(cx, cy, tileSize * 0.72);
            g.endFill();
            g.lineStyle(0);
            g.beginFill(0xd97706, 0.45);
            g.drawCircle(cx - 6, cy - 5, tileSize * 0.28);
            g.endFill();
            if (seep.minePad) {
                const mp = seep.minePad;
                g.lineStyle(2, 0xd97706, 0.9);
                g.beginFill(0xd97706, 0.14);
                g.drawRect(mp.x * tileSize - originX, mp.y * tileSize - originY, mp.width * tileSize, mp.height * tileSize);
                g.endFill();
                g.lineStyle(0);
            }
        }

        for (const herd of herds) {
            if (!inRect(herd.x, herd.y, herd.width, herd.height)) continue;
            drew = true;
            const baseX = herd.x * tileSize - originX;
            const baseY = herd.y * tileSize - originY;
            const offsets = [[0.45, 0.5], [1.2, 0.45], [0.7, 1.35], [1.45, 1.25]];
            for (const [ox, oy] of offsets.slice(0, herd.animalCount)) {
                const ax = baseX + ox * tileSize;
                const ay = baseY + oy * tileSize;
                g.beginFill(0x141418, 0.3);
                g.drawCircle(ax + 2, ay + 3, tileSize * 0.16);
                g.endFill();
                g.beginFill(0xb88b5a, 0.95);
                g.drawCircle(ax, ay, tileSize * 0.16);
                g.endFill();
                g.beginFill(0xead2b5, 0.9);
                g.drawCircle(ax + 4, ay - 2, tileSize * 0.08);
                g.endFill();
            }
        }

        for (const tree of trees) {
            if (!inRect(tree.x, tree.y, 1, 1)) continue;
            drew = true;
            const tx = (tree.x + 0.5) * tileSize - originX;
            const ty = (tree.y + 0.5) * tileSize - originY;
            g.beginFill(0x2ee6b8, 0.28);
            g.drawCircle(tx, ty, tileSize * 0.48);
            g.endFill();
            g.beginFill(0x3a2a1c, 1);
            g.drawRect(tx - 4, ty - 2, 8, 12);
            g.endFill();
            g.beginFill(0x1f8a63, 0.98);
            g.drawCircle(tx, ty - 6, tileSize * 0.3);
            g.endFill();
            g.beginFill(0x7fffe0, 0.92);
            g.drawCircle(tx - 4, ty - 10, tileSize * 0.13);
            g.drawCircle(tx + 6, ty - 4, tileSize * 0.09);
            g.endFill();
        }

        return drew;
    }

    /**
     * Cull off-screen chunks, lazily build visible chunks, and evict distant
     * non-visible chunks so GPU texture memory stays bounded on 1024x1024 maps.
     */
    updateViewport(viewport) {
        if (this.destroyed || !this.grid || !viewport) return this.stats;

        const t0 = typeof performance !== "undefined" ? performance.now() : 0;
        this.frameSeq++;
        const dims = this._getGridDims();
        this.stats.totalChunks = dims.totalChunks;

        const bounds = getVisibleChunkBounds(
            viewport,
            this.grid.width,
            this.grid.height,
            this.grid.tileSize,
            this.chunkTiles,
            this.margin
        );

        const nextVisible = new Set();
        for (let cy = bounds.minCy; cy <= bounds.maxCy; cy++) {
            for (let cx = bounds.minCx; cx <= bounds.maxCx; cx++) {
                nextVisible.add(this._chunkKey(cx, cy));
            }
        }

        const chunkPx = this.chunkTiles * this.grid.tileSize;
        const centerCx = (viewport.x + viewport.width / 2) / chunkPx;
        const centerCy = (viewport.y + viewport.height / 2) / chunkPx;

        for (let cy = bounds.minCy; cy <= bounds.maxCy; cy++) {
            for (let cx = bounds.minCx; cx <= bounds.maxCx; cx++) {
                const key = this._chunkKey(cx, cy);
                let entry = this.chunks.get(key);
                if (!entry) {
                    // Evict farthest non-visible chunks BEFORE allocating a new GPU RenderTexture
                    // so peak texture memory never spikes above `maxCachedChunks` (LM03).
                    if (this.chunks.size >= this.maxCachedChunks) {
                        const toEvict = selectChunksToEvict(
                            Array.from(this.chunks.values()),
                            nextVisible,
                            centerCx,
                            centerCy,
                            this.maxCachedChunks - 1
                        );
                        for (const evictKey of toEvict) {
                            this._evictChunk(evictKey);
                        }
                    }
                    entry = this._buildChunk(cx, cy);
                } else if (this.dirtyChunks.has(key)) {
                    entry = this._buildChunk(cx, cy);
                } else {
                    entry.lastUsed = this.frameSeq;
                }
                entry.sprite.visible = true;
            }
        }

        for (const key of this.visibleSet) {
            if (!nextVisible.has(key)) {
                const prev = this.chunks.get(key);
                if (prev) prev.sprite.visible = false;
            }
        }

        this.visibleSet = nextVisible;

        this.stats.visibleChunks = nextVisible.size;
        this.stats.cachedChunks = this.chunks.size;
        if (this.chunks.size > this.stats.peakCachedChunks) {
            this.stats.peakCachedChunks = this.chunks.size;
        }
        this.stats.lastCullMs = typeof performance !== "undefined" ? performance.now() - t0 : 0;
        return this.stats;
    }

    _evictChunk(key) {
        const entry = this.chunks.get(key);
        if (!entry) return;
        if (entry.sprite.parent) {
            entry.sprite.parent.removeChild(entry.sprite);
        }
        entry.sprite.destroy();
        entry.texture.destroy(true);
        this.chunks.delete(key);
        this.dirtyChunks.delete(key);
        this.stats.evictions++;
    }

    getStats() {
        return { ...this.stats };
    }

    clearChunks() {
        for (const entry of this.chunks.values()) {
            if (entry.sprite.parent) {
                entry.sprite.parent.removeChild(entry.sprite);
            }
            entry.sprite.destroy();
            entry.texture.destroy(true);
        }
        this.chunks.clear();
        this.dirtyChunks.clear();
        this.visibleSet.clear();
        this.stats.cachedChunks = 0;
        this.stats.visibleChunks = 0;
    }

    destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        this.clearChunks();
        this.scratch.destroy();
        this.scratch = null;
        if (this.container.parent) {
            this.container.parent.removeChild(this.container);
        }
        this.container.destroy({ children: true });
        this.container = null;
        this.renderer = null;
        this.grid = null;
    }
}

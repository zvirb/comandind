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
import { resolveAutotileTileAt } from "../mapgen/AutoTiler.js";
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
        this.tileAtlas = options.tileAtlas || null;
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

        const atlasSprites = [];
        for (let ly = 0; ly < rect.height; ly++) {
            const ty = rect.y0 + ly;
            const py = ly * tileSize;
            const rowBase = ty * mapW;

            for (let lx = 0; lx < rect.width; lx++) {
                const tx = rect.x0 + lx;
                const px = lx * tileSize;
                const idx = rowBase + tx;
                const t = tiles[idx];

                // M03: use DS15 autotiled atlas sprite when an atlas provider is wired
                if (this.tileAtlas && t !== TERRAIN.TREES && t !== TERRAIN.CRYSTAL) {
                    const resolved = resolveAutotileTileAt(this.grid, tx, ty);
                    const tex = this.tileAtlas.getTexture(this.biome, resolved.animation, resolved.frame);
                    if (tex) {
                        const sp = new PIXI.Sprite(tex);
                        sp.x = px;
                        sp.y = py;
                        sp.width = tileSize;
                        sp.height = tileSize;
                        atlasSprites.push(sp);
                        continue;
                    }
                }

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
        if (atlasSprites.length > 0) {
            const batch = new PIXI.Container();
            for (const sp of atlasSprites) batch.addChild(sp);
            this.renderer.render(batch, { renderTexture: entry.texture, clear: false });
            for (const sp of atlasSprites) sp.destroy();
            batch.destroy();
        }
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
     * Draw stepped excavation pits with high-contrast ore/stone seam bands,
     * wide drivable haul ramps, and bare rock on depleted seams (HM01, HM06).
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
            const highlightColor = site.resourceType === "copper"
                ? 0xffc08c
                : site.resourceType === "steel"
                    ? 0xc4e2f7
                    : 0xe2e8f0;

            // Draw organic stepped pit silhouette when pitTiles are present (HM07)
            if (Array.isArray(site.pitTiles) && site.pitTiles.length > 0) {
                const depthByKey = new Map();
                for (const pt of site.pitTiles) {
                    depthByKey.set(`${pt.x},${pt.y}`, pt.depth || 1);
                }
                // Level rim halo around each organic pit tile
                g.lineStyle(0);
                g.beginFill(0x8a7d65, 0.3);
                for (const pt of site.pitTiles) {
                    g.drawRect(pt.x * tileSize - originX - 4, pt.y * tileSize - originY - 4, tileSize + 8, tileSize + 8);
                }
                g.endFill();

                // Bench terrace (depth 1) & deep floor (depth 2) fills
                for (const pt of site.pitTiles) {
                    const tx = pt.x * tileSize - originX;
                    const ty = pt.y * tileSize - originY;
                    const isDeep = (pt.depth || 1) >= 2;
                    g.beginFill(isDeep ? 0x3a3632 : 0x524c44, isDeep ? 0.95 : 0.92);
                    g.drawRect(tx, ty, tileSize, tileSize);
                    g.endFill();
                }

                // Crisp stepped cliff bevel edges along contour transitions
                const drawEdge = (tx, ty, dir, color, width) => {
                    g.lineStyle(width, color, 0.92);
                    if (dir === "n") g.moveTo(tx, ty).lineTo(tx + tileSize, ty);
                    else if (dir === "s") g.moveTo(tx, ty + tileSize).lineTo(tx + tileSize, ty + tileSize);
                    else if (dir === "w") g.moveTo(tx, ty).lineTo(tx, ty + tileSize);
                    else if (dir === "e") g.moveTo(tx + tileSize, ty).lineTo(tx + tileSize, ty + tileSize);
                };
                for (const pt of site.pitTiles) {
                    const tx = pt.x * tileSize - originX;
                    const ty = pt.y * tileSize - originY;
                    const d = pt.depth || 1;
                    const n = depthByKey.get(`${pt.x},${pt.y - 1}`) || 0;
                    const s = depthByKey.get(`${pt.x},${pt.y + 1}`) || 0;
                    const w = depthByKey.get(`${pt.x - 1},${pt.y}`) || 0;
                    const e = depthByKey.get(`${pt.x + 1},${pt.y}`) || 0;
                    const edgeColor = d >= 2 ? 0x1a1816 : 0x262320;
                    const edgeW = d >= 2 ? 2 : 3;
                    if (n < d) drawEdge(tx, ty, "n", edgeColor, edgeW);
                    if (s < d) drawEdge(tx, ty, "s", edgeColor, edgeW);
                    if (w < d) drawEdge(tx, ty, "w", edgeColor, edgeW);
                    if (e < d) drawEdge(tx, ty, "e", edgeColor, edgeW);
                }
                g.lineStyle(0);
            } else {
                // Legacy rectangular fallback
                g.lineStyle(2, 0x3b352c, 0.85);
                g.beginFill(0x8a7d65, 0.35);
                g.drawRect(sx, sy, sw, sh);
                g.endFill();

                const px = site.pitBounds.x * tileSize - originX;
                const py = site.pitBounds.y * tileSize - originY;
                const pw = site.pitBounds.width * tileSize;
                const ph = site.pitBounds.height * tileSize;
                g.lineStyle(2, 0x262320, 0.9);
                g.beginFill(0x524c44, 0.92);
                g.drawRect(px, py, pw, ph);
                g.endFill();

                const cx = site.coreBounds.x * tileSize - originX;
                const cy = site.coreBounds.y * tileSize - originY;
                const cw = site.coreBounds.width * tileSize;
                const ch = site.coreBounds.height * tileSize;
                g.lineStyle(2, 0x1a1816, 0.92);
                g.beginFill(0x3a3632, 0.94);
                g.drawRect(cx, cy, cw, ch);
                g.endFill();
            }

            // Wide haul ramp connecting rim to pit floor
            g.lineStyle(0);
            for (const rt of site.rampTiles) {
                const rx = rt.x * tileSize - originX;
                const ry = rt.y * tileSize - originY;
                g.beginFill(0x7c7468, 0.95);
                g.drawRect(rx, ry, tileSize, tileSize);
                g.endFill();
                g.beginFill(0xe89d24, 0.65);
                g.drawRect(rx + 6, ry + tileSize * 0.45, tileSize - 12, 4);
                g.endFill();
            }

            // Seam tile bands along bench and floor (high-contrast metallic/stone veins; bare rock if depleted)
            if (Array.isArray(site.seamTiles)) {
                for (const seam of site.seamTiles) {
                    const tx = seam.x * tileSize - originX;
                    const ty = seam.y * tileSize - originY;
                    if (seam.depleted || seam.surface === "rock") {
                        g.lineStyle(1, 0x1f1d1b, 0.9);
                        g.beginFill(0x4a4642, 0.95);
                        g.drawRect(tx + 3, ty + 3, tileSize - 6, tileSize - 6);
                        g.endFill();
                        g.lineStyle(0);
                        continue;
                    }
                    g.lineStyle(2, 0x141418, 0.85);
                    g.beginFill(oreColor, 0.96);
                    g.drawRoundedRect(tx + 3, ty + 3, tileSize - 6, tileSize - 6, 4);
                    g.endFill();
                    g.lineStyle(0);
                    // Diagonal specular ore vein stripe so seams pop clearly against dark pit floor
                    g.beginFill(highlightColor, 0.85);
                    g.drawPolygon([
                        tx + 7, ty + tileSize * 0.68,
                        tx + tileSize * 0.64, ty + 7,
                        tx + tileSize - 7, ty + 11,
                        tx + tileSize * 0.36, ty + tileSize - 7
                    ]);
                    g.endFill();
                    // Inner rivet/core glint for instant readability
                    g.beginFill(0xffffff, 0.45);
                    g.drawRect(tx + tileSize * 0.3, ty + tileSize * 0.28, tileSize * 0.4, 3);
                    g.endFill();
                }
            }
            g.lineStyle(0);
        }
    }

    /**
     * Draw diesel seeps (+ 2x2 Mine pad), wild herds, and green-field Blossom
     * Trees overlapping this chunk (HM05).
     */
    _drawMapFeaturesOverlay(g, rect, tileSize) {
        const seeps = this.grid.dieselSeeps || [];
        const marineSeeps = this.grid.marineOilSeeps || [];
        const herds = this.grid.wildHerds || [];
        const trees = this.grid.blossomTrees || [];
        if (seeps.length === 0 && marineSeeps.length === 0 && herds.length === 0 && trees.length === 0) return false;

        g.clear();
        let drew = false;
        const originX = rect.x0 * tileSize;
        const originY = rect.y0 * tileSize;
        const inRect = (x, y, w, h) => !(
            x + w < rect.x0 || x >= rect.x0 + rect.width ||
            y + h < rect.y0 || y >= rect.y0 + rect.height
        );

        for (const seep of seeps) {
            const area = seep.levelArea || { x: seep.x - 1, y: seep.y - 1, width: 3, height: 3 };
            if (!inRect(area.x, area.y, area.width, area.height)) continue;
            drew = true;
            // Subtle level clearing around the single seep tile
            g.lineStyle(1, 0xd97706, 0.45);
            g.beginFill(0x8a7d65, 0.2);
            g.drawRect(area.x * tileSize - originX, area.y * tileSize - originY, area.width * tileSize, area.height * tileSize);
            g.endFill();

            const sx = seep.seepTile ? seep.seepTile.x : seep.x;
            const sy = seep.seepTile ? seep.seepTile.y : seep.y;
            const cx = (sx + 0.5) * tileSize - originX;
            const cy = (sy + 0.5) * tileSize - originY;
            g.lineStyle(2, 0xd97706, 0.95);
            g.beginFill(0x1c1917, 0.96);
            g.drawCircle(cx, cy, tileSize * 0.44);
            g.endFill();
            g.lineStyle(0);
            g.beginFill(0xd97706, 0.65);
            g.drawCircle(cx - 4, cy - 4, tileSize * 0.18);
            g.endFill();
        }

        // Offshore Marine Oil Seeps (~4x4): dark crude slick, iridescent sheen & bubbling plumes (HM08)
        for (const seep of marineSeeps) {
            const w = seep.width || 4;
            const h = seep.height || 4;
            if (!inRect(seep.x - 1, seep.y - 1, w + 2, h + 2)) continue;
            drew = true;
            const cx = (seep.x + w * 0.5) * tileSize - originX;
            const cy = (seep.y + h * 0.5) * tileSize - originY;
            const rx = w * tileSize * 0.52;
            const ry = h * tileSize * 0.48;

            // Layered iridescent rainbow petrol sheen
            g.lineStyle(0);
            g.beginFill(0x7c3aed, 0.36);
            g.drawEllipse(cx + 3, cy + 2, rx * 1.12, ry * 1.1);
            g.endFill();
            g.beginFill(0x06b6d4, 0.42);
            g.drawEllipse(cx - 4, cy - 2, rx * 0.98, ry * 0.94);
            g.endFill();
            g.beginFill(0x10b981, 0.42);
            g.drawEllipse(cx + 5, cy - 3, rx * 0.78, ry * 0.72);
            g.endFill();
            g.beginFill(0xf59e0b, 0.38);
            g.drawEllipse(cx - 3, cy + 4, rx * 0.6, ry * 0.56);
            g.endFill();

            // Dark crude oil slick core
            g.lineStyle(2, 0x38bdf8, 0.55);
            g.beginFill(0x0e1621, 0.84);
            g.drawEllipse(cx, cy, rx * 0.46, ry * 0.42);
            g.endFill();

            // Bubbling helium/gas vent plumes inside the slick
            const vents = [
                [-0.24, -0.18, 0.17],
                [0.26, -0.1, 0.14],
                [-0.08, 0.24, 0.16],
                [0.2, 0.22, 0.11]
            ];
            for (const [ox, oy, br] of vents) {
                const vx = cx + ox * w * tileSize * 0.5;
                const vy = cy + oy * h * tileSize * 0.5;
                const rad = Math.max(4, br * tileSize);
                g.lineStyle(1.5, 0x7dd3fc, 0.9);
                g.beginFill(0x0ea5e9, 0.28);
                g.drawCircle(vx, vy, rad * 1.65);
                g.endFill();
                g.lineStyle(1, 0xe0f2fe, 0.95);
                g.beginFill(0x7dd3fc, 0.7);
                g.drawCircle(vx, vy, rad * 0.8);
                g.endFill();
                g.lineStyle(0);
                g.beginFill(0xffffff, 0.9);
                g.drawCircle(vx - rad * 0.28, vy - rad * 0.28, Math.max(1.5, rad * 0.28));
                g.endFill();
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

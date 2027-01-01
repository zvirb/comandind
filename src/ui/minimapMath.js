/**
 * Pure math and downsampling helpers for the minimap (M07).
 *
 * Supports square, non-square, and very large maps up to 1024x1024 tiles by
 * letterboxing inside a fixed box and stride-sampling terrain into a compact
 * RGBA buffer. No DOM, PIXI, or wall-clock dependencies.
 */

import { TERRAIN } from "../map/TileMap.js";
import { STRIP_MINE_DEFAULTS } from "../map/stripMines.js";
import { tintDistrictsRGBA } from "../map/miningDistricts.js";
import { BIOME_PALETTES, normalizeBiome } from "../rendering/terrainChunkMath.js";
import { TEAM_COLORS, NEUTRAL_COLOR } from "../theme/colors.js";

function hexToRgb(hex) {
    return [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff];
}

function parseHexStringToRgb(str) {
    const clean = String(str || "#8A929A").replace("#", "");
    const num = parseInt(clean, 16);
    return Number.isFinite(num) ? hexToRgb(num) : [138, 146, 154];
}

const FACTION_COLOR_MAP = Object.freeze({
    factionA: TEAM_COLORS[0].minimap,
    factionB: TEAM_COLORS[1].minimap,
    factionC: TEAM_COLORS[2].minimap,
    neutral: NEUTRAL_COLOR.minimap
});

/** Return the minimap CSS hex colour for a faction slot id (DS03 / DS22). */
export function getUnitMinimapColor(faction) {
    return FACTION_COLOR_MAP[faction] || NEUTRAL_COLOR.minimap;
}

/**
 * Compute aspect-preserving letterboxed placement for any map inside a
 * square or rectangular minimap box (`boxWidth x boxHeight`).
 */
export function computeMinimapFit(mapWidth, mapHeight, boxWidth, boxHeight = boxWidth) {
    if (mapWidth <= 0 || mapHeight <= 0 || boxWidth <= 0 || boxHeight <= 0) {
        return { drawX: 0, drawY: 0, drawWidth: 0, drawHeight: 0, scale: 0 };
    }
    const scale = Math.min(boxWidth / mapWidth, boxHeight / mapHeight);
    const drawWidth = Math.max(1, Math.round(mapWidth * scale));
    const drawHeight = Math.max(1, Math.round(mapHeight * scale));
    const drawX = Math.floor((boxWidth - drawWidth) / 2);
    const drawY = Math.floor((boxHeight - drawHeight) / 2);
    return { drawX, drawY, drawWidth, drawHeight, scale };
}

/** Convert a local minimap pixel `(px, py)` to clamped world pixel `{ x, y }`. */
export function minimapPointToWorld(px, py, fit, mapWidth, mapHeight, tileSize) {
    const worldW = mapWidth * tileSize;
    const worldH = mapHeight * tileSize;
    if (!fit || fit.drawWidth <= 0 || fit.drawHeight <= 0) {
        return { x: 0, y: 0 };
    }
    const nx = Math.max(0, Math.min(1, (px - fit.drawX) / fit.drawWidth));
    const ny = Math.max(0, Math.min(1, (py - fit.drawY) / fit.drawHeight));
    return {
        x: nx * worldW,
        y: ny * worldH
    };
}

/** Convert a world pixel `(wx, wy)` to minimap pixel `{ x, y }`. */
export function worldToMinimapPoint(wx, wy, fit, mapWidth, mapHeight, tileSize) {
    const worldW = mapWidth * tileSize;
    const worldH = mapHeight * tileSize;
    if (!fit || worldW <= 0 || worldH <= 0) {
        return { x: 0, y: 0 };
    }
    return {
        x: fit.drawX + (wx / worldW) * fit.drawWidth,
        y: fit.drawY + (wy / worldH) * fit.drawHeight
    };
}

/** Compute the camera viewport rectangle in minimap pixels, clamped to the drawn map. */
export function computeCameraBox(viewport, fit, mapWidth, mapHeight, tileSize) {
    const worldW = mapWidth * tileSize;
    const worldH = mapHeight * tileSize;
    if (!viewport || !fit || worldW <= 0 || worldH <= 0) {
        return { x: 0, y: 0, width: 0, height: 0 };
    }
    const x0 = Math.max(0, Math.min(1, viewport.x / worldW));
    const y0 = Math.max(0, Math.min(1, viewport.y / worldH));
    const x1 = Math.max(x0, Math.min(1, (viewport.x + viewport.width) / worldW));
    const y1 = Math.max(y0, Math.min(1, (viewport.y + viewport.height) / worldH));
    return {
        x: fit.drawX + x0 * fit.drawWidth,
        y: fit.drawY + y0 * fit.drawHeight,
        width: Math.max(4, (x1 - x0) * fit.drawWidth),
        height: Math.max(4, (y1 - y0) * fit.drawHeight)
    };
}

/**
 * Downsample a tile grid (up to 1024x1024+) into a compact RGBA buffer of size
 * `outWidth x outHeight`. Highlights crystal deposits, strip mines, and diesel seeps.
 */
export function rasterizeTerrainToRGBA(grid, outWidth, outHeight) {
    const w = Math.max(1, Math.trunc(outWidth));
    const h = Math.max(1, Math.trunc(outHeight));
    const rgba = new Uint8ClampedArray(w * h * 4);
    if (!grid || !grid.tiles || grid.width <= 0 || grid.height <= 0) {
        return rgba;
    }

    const palette = BIOME_PALETTES[normalizeBiome(grid.biome)] || BIOME_PALETTES.temperate;
    const rgbCache = {};
    for (const key of Object.values(TERRAIN)) {
        const entry = palette[key] || palette[TERRAIN.GROUND];
        rgbCache[key] = hexToRgb(key === TERRAIN.CRYSTAL ? entry.accent : entry.base);
    }
    const richRgb = hexToRgb(palette[TERRAIN.CRYSTAL].richAccent || 0x7b61ff);
    const mapW = grid.width;
    const mapH = grid.height;
    const tiles = grid.tiles;
    const richMask = grid.richMask;

    for (let py = 0; py < h; py++) {
        const ty = Math.min(mapH - 1, Math.floor((py / h) * mapH));
        const rowBase = ty * mapW;
        const outRow = py * w * 4;
        for (let px = 0; px < w; px++) {
            const tx = Math.min(mapW - 1, Math.floor((px / w) * mapW));
            const idx = rowBase + tx;
            const t = tiles[idx];
            const rgb = (t === TERRAIN.CRYSTAL && richMask && richMask[idx] === 1)
                ? richRgb
                : (rgbCache[t] || rgbCache[TERRAIN.GROUND]);
            const o = outRow + px * 4;
            rgba[o] = rgb[0];
            rgba[o + 1] = rgb[1];
            rgba[o + 2] = rgb[2];
            rgba[o + 3] = 255;
        }
    }

    // Light tints for the kinds of country: ironstone, copper mountains, oil basins (M53)
    tintDistrictsRGBA(rgba, w, h, mapW, mapH, grid.miningDistricts);

    // Stamp strip mines preserving organic pitTile silhouettes (HM07)
    if (Array.isArray(grid.stripMines)) {
        for (const site of grid.stripMines) {
            const rgb = hexToRgb(STRIP_MINE_DEFAULTS[site.resourceType]?.color ?? 0x94a3b8);
            if (Array.isArray(site.pitTiles) && site.pitTiles.length > 0) {
                for (const pt of site.pitTiles) {
                    const px = Math.min(w - 1, Math.max(0, Math.floor((pt.x / mapW) * w)));
                    const py = Math.min(h - 1, Math.max(0, Math.floor((pt.y / mapH) * h)));
                    const o = (py * w + px) * 4;
                    rgba[o] = rgb[0];
                    rgba[o + 1] = rgb[1];
                    rgba[o + 2] = rgb[2];
                    rgba[o + 3] = 255;
                }
            } else {
                const sx0 = Math.max(0, Math.floor((site.x / mapW) * w));
                const sy0 = Math.max(0, Math.floor((site.y / mapH) * h));
                const sx1 = Math.min(w, Math.max(sx0 + 2, Math.ceil(((site.x + site.width) / mapW) * w)));
                const sy1 = Math.min(h, Math.max(sy0 + 2, Math.ceil(((site.y + site.height) / mapH) * h)));
                for (let py = sy0; py < sy1; py++) {
                    for (let px = sx0; px < sx1; px++) {
                        const o = (py * w + px) * 4;
                        rgba[o] = rgb[0];
                        rgba[o + 1] = rgb[1];
                        rgba[o + 2] = rgb[2];
                        rgba[o + 3] = 255;
                    }
                }
            }
        }
    }

    // Stamp diesel seeps as distinct amber markers
    if (Array.isArray(grid.dieselSeeps)) {
        const dieselRgb = parseHexStringToRgb("#D97706");
        for (const seep of grid.dieselSeeps) {
            const sx = seep.seepTile ? seep.seepTile.x : seep.x;
            const sy = seep.seepTile ? seep.seepTile.y : seep.y;
            const px = Math.min(w - 1, Math.max(0, Math.floor(((sx + 0.5) / mapW) * w)));
            const py = Math.min(h - 1, Math.max(0, Math.floor(((sy + 0.5) / mapH) * h)));
            const o = (py * w + px) * 4;
            rgba[o] = dieselRgb[0];
            rgba[o + 1] = dieselRgb[1];
            rgba[o + 2] = dieselRgb[2];
            rgba[o + 3] = 255;
        }
    }

    // Stamp discovered offshore Marine Oil Seeps as crisp cyan/violet 2x2 markers (HM08)
    if (Array.isArray(grid.marineOilSeeps)) {
        const cyanRgb = parseHexStringToRgb("#38BDF8");
        const violetRgb = parseHexStringToRgb("#A855F7");
        for (const seep of grid.marineOilSeeps) {
            if (!seep || seep.discovered === false) continue;
            const cx = seep.centerX ?? (seep.x + (seep.width || 4) / 2);
            const cy = seep.centerY ?? (seep.y + (seep.height || 4) / 2);
            const px = Math.min(w - 2, Math.max(0, Math.floor((cx / mapW) * w)));
            const py = Math.min(h - 2, Math.max(0, Math.floor((cy / mapH) * h)));
            const stamps = [
                [px, py, cyanRgb],
                [px + 1, py, violetRgb],
                [px, py + 1, violetRgb],
                [px + 1, py + 1, cyanRgb]
            ];
            for (const [sx, sy, rgb] of stamps) {
                const o = (sy * w + sx) * 4;
                rgba[o] = rgb[0];
                rgba[o + 1] = rgb[1];
                rgba[o + 2] = rgb[2];
                rgba[o + 3] = 255;
            }
        }
    }

    // Stamp bolide impact crater rims in pale limestone or basalt slate (M17), keeping crystal cores glowing
    if (Array.isArray(grid.bolideCraters)) {
        const limestoneRgb = parseHexStringToRgb("#B8AFA0");
        const basaltRgb = parseHexStringToRgb("#64748B");
        for (const crater of grid.bolideCraters) {
            if (!crater || !Array.isArray(crater.rimTiles)) continue;
            const rgb = crater.rimMaterial === "basalt" ? basaltRgb : limestoneRgb;
            for (const rt of crater.rimTiles) {
                const tx = Math.min(mapW - 1, Math.max(0, Math.trunc(rt.x)));
                const ty = Math.min(mapH - 1, Math.max(0, Math.trunc(rt.y)));
                if (tiles[ty * mapW + tx] === TERRAIN.CRYSTAL) continue;
                const px = Math.min(w - 1, Math.max(0, Math.floor(((tx + 0.5) / mapW) * w)));
                const py = Math.min(h - 1, Math.max(0, Math.floor(((ty + 0.5) / mapH) * h)));
                const o = (py * w + px) * 4;
                rgba[o] = rgb[0];
                rgba[o + 1] = rgb[1];
                rgba[o + 2] = rgb[2];
                rgba[o + 3] = 255;
            }
        }
    }

    return rgba;
}

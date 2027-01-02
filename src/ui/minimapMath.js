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
import { normalizeBiome } from "../rendering/terrainChunkMath.js";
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

/**
 * Ground on the radar (UI93): the climates' own hues, but dark, low in colour and close together, so that every side's
 * mark has a contrast of at least 3:1 on all of them, in the colour-blind palettes too (tested).
 * Crystals and ore keep their colour as small marks.
 */
export const RADAR_GROUND = Object.freeze({
    temperate: Object.freeze({
        [TERRAIN.WATER]: 0x14283a, [TERRAIN.SHORE]: 0x3d392c, [TERRAIN.GROUND]: 0x303a2a, [TERRAIN.EARTH]: 0x3b3629,
        [TERRAIN.ROAD]: 0x3e3a32, [TERRAIN.CLIFF]: 0x17191a, [TERRAIN.TREES]: 0x1d2b1b, [TERRAIN.BRIDGE]: 0x3e3a32
    }),
    desert: Object.freeze({
        [TERRAIN.WATER]: 0x14303a, [TERRAIN.SHORE]: 0x3f3829, [TERRAIN.GROUND]: 0x3e331d, [TERRAIN.EARTH]: 0x37301f,
        [TERRAIN.ROAD]: 0x403a31, [TERRAIN.CLIFF]: 0x21160e, [TERRAIN.TREES]: 0x28301d, [TERRAIN.BRIDGE]: 0x403a31
    }),
    winter: Object.freeze({
        [TERRAIN.WATER]: 0x14293a, [TERRAIN.SHORE]: 0x2b3238, [TERRAIN.GROUND]: 0x343c43, [TERRAIN.EARTH]: 0x282f34,
        [TERRAIN.ROAD]: 0x3f3a32, [TERRAIN.CLIFF]: 0x15191d, [TERRAIN.TREES]: 0x1f302c, [TERRAIN.BRIDGE]: 0x3f3a32
    }),
    wetland: Object.freeze({
        [TERRAIN.WATER]: 0x1b2624, [TERRAIN.SHORE]: 0x383527, [TERRAIN.GROUND]: 0x2e3725, [TERRAIN.EARTH]: 0x353023,
        [TERRAIN.ROAD]: 0x3d3931, [TERRAIN.CLIFF]: 0x171812, [TERRAIN.TREES]: 0x182716, [TERRAIN.BRIDGE]: 0x3d3931
    })
});
const CRYSTAL_RGB = hexToRgb(0x4cb8ff);
const RICH_CRYSTAL_RGB = hexToRgb(0x7b61ff);
/** How much of the ore's colour the floor of a pit has; its middle has it in full. */
const PIT_TINT = 0.22;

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

    const ground = RADAR_GROUND[normalizeBiome(grid.biome)];
    const mapW = grid.width;
    const mapH = grid.height;
    const { tiles, richMask } = grid;
    const colors = Array.from({ length: 16 }, (_, terrain) => hexToRgb(ground[terrain] ?? ground[TERRAIN.GROUND]));
    // The two tiles a pixel lies between along one side of the map, and how far it is towards the second
    const between = (size, count) => Array.from({ length: size }, (_, pixel) => {
        const at = ((pixel + 0.5) / size) * count - 0.5;
        const first = Math.floor(at);
        return [Math.max(0, first), Math.min(count - 1, first + 1), at - first, Math.min(count - 1, Math.floor((pixel / size) * count))];
    });
    const columns = between(w, mapW);
    const rows = between(h, mapH);
    const put = (px, py, rgb) => {
        const o = (py * w + px) * 4;
        rgba[o] = rgb[0];
        rgba[o + 1] = rgb[1];
        rgba[o + 2] = rgb[2];
        rgba[o + 3] = 255;
    };

    for (let py = 0; py < h; py++) {
        const [y0, y1, fy, ty] = rows[py];
        for (let px = 0; px < w; px++) {
            const [x0, x1, fx, tx] = columns[px];
            const own = ty * mapW + tx;
            // Crystals as dots on their ground, sharp and in full colour
            if (tiles[own] === TERRAIN.CRYSTAL && (px + py) % 2 === 0) {
                put(px, py, richMask?.[own] === 1 ? RICH_CRYSTAL_RGB : CRYSTAL_RGB);
                continue;
            }
            const a = colors[tiles[y0 * mapW + x0]];
            const b = colors[tiles[y0 * mapW + x1]];
            const c = colors[tiles[y1 * mapW + x0]];
            const d = colors[tiles[y1 * mapW + x1]];
            const o = (py * w + px) * 4;
            for (let part = 0; part < 3; part++) {
                const top = a[part] + (b[part] - a[part]) * fx;
                const bottom = c[part] + (d[part] - c[part]) * fx;
                rgba[o + part] = top + (bottom - top) * fy;
            }
            rgba[o + 3] = 255;
        }
    }

    // Light tints for the kinds of country: ironstone, copper mountains, oil basins (M53)
    tintDistrictsRGBA(rgba, w, h, mapW, mapH, grid.miningDistricts);

    // Strip mines: the pit in its own outline (HM07) with a breath of the ore's colour, and a mark of it in the middle
    if (Array.isArray(grid.stripMines)) {
        const floor = colors[TERRAIN.CLIFF];
        for (const site of grid.stripMines) {
            const rgb = hexToRgb(STRIP_MINE_DEFAULTS[site.resourceType]?.color ?? 0x94a3b8);
            const tint = floor.map((value, part) => value + (rgb[part] - value) * PIT_TINT);
            const column = (x) => Math.min(w - 1, Math.max(0, Math.floor((x / mapW) * w)));
            const row = (y) => Math.min(h - 1, Math.max(0, Math.floor((y / mapH) * h)));
            const pit = site.pitTiles?.length > 0 ? site.pitTiles : [{ x: site.x, y: site.y, width: site.width, height: site.height }];
            for (const { x, y, width = 1, height = 1 } of pit) {
                const right = Math.max(column(x) + 1, Math.min(w, Math.ceil(((x + width) / mapW) * w)));
                const bottom = Math.max(row(y) + 1, Math.min(h, Math.ceil(((y + height) / mapH) * h)));
                for (let py = row(y); py < bottom; py++) {
                    for (let px = column(x); px < right; px++) put(px, py, tint);
                }
            }
            const [midX, midY] = [column(site.x + (site.width || 1) / 2), row(site.y + (site.height || 1) / 2)];
            for (let py = Math.max(0, midY - 1); py <= Math.min(h - 1, midY + 1); py++) {
                for (let px = Math.max(0, midX - 1); px <= Math.min(w - 1, midX + 1); px++) put(px, py, rgb);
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
        const limestoneRgb = parseHexStringToRgb("#48443E");
        const basaltRgb = parseHexStringToRgb("#39424E");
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

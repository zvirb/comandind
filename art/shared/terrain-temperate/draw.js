/**
 * Temperate biome terrain tile set (GT01 / DS15 / Q21).
 * 48x48 tiles: 4 animated water, 4x4 plain variants, 4x16 corner transitions,
 * and 12 cliff / ramp pieces.
 */

import { drawTerrainTile } from "../../../scripts/art/terrainTiles.js";

export function drawFrame(ctx, info) {
    drawTerrainTile(ctx, "temperate", info);
}

/**
 * Wetland & jungle terrain tile set (GV26 / DS15).
 * 48x48 tiles: brown still water, mudbanks/fords, mossy firm islands,
 * wet mud & roots, wooden walkway planks, 4x16 corner transitions, and cliffs.
 */

import { drawTerrainTile } from "../../../scripts/art/terrainTiles.js";

export function drawFrame(ctx, info) {
    drawTerrainTile(ctx, "wetland", info);
}

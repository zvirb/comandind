/**
 * Biome props sprite sheet (GT04 / DS15).
 * 32 frames @ 64x64: trees, rocks, ruins, and civilian structures per biome.
 */

import { drawBiomeProp } from "../../../scripts/art/biomeProps.js";

export function drawFrame(ctx, info) {
    drawBiomeProp(ctx, info);
}

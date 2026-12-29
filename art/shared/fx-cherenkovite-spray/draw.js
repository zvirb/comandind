/**
 * Directional Cherenkovite catalyst spray cones (`spray-lance` & `spray-jet`, GV113 / Q87).
 */

import { drawCherenkoviteSprayEffect } from "../../../scripts/art/fxCherenkoviteSpray.js";

export function drawFrame(ctx, info) {
    drawCherenkoviteSprayEffect(ctx, info);
}

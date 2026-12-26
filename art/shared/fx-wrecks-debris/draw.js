/**
 * Vehicle wrecks, infantry deaths, rubble, debris, and scorch decals (GV05 / DS16 §4).
 */

import { drawWreckEffect } from "../../../scripts/art/fxWrecks.js";

export function drawFrame(ctx, info) {
    drawWreckEffect(ctx, info);
}

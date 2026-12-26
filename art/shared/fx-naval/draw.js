/**
 * Naval bow waves, wakes, shell splashes, and sinking ships (GV06 / Q13).
 */

import { drawNavalEffect } from "../../../scripts/art/fxNaval.js";

export function drawFrame(ctx, info) {
    drawNavalEffect(ctx, info);
}

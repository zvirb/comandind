/**
 * Ground & air explosions across small, medium, and large sizes (GV03 / DS16 §3, §5).
 */

import { drawExplosionEffect } from "../../../scripts/art/fxExplosions.js";

export function drawFrame(ctx, info) {
    drawExplosionEffect(ctx, info);
}

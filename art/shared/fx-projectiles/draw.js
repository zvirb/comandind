/**
 * Weapon projectiles and trails across all five DS16 families (GV02 / DS16 §1).
 */

import { drawProjectileEffect } from "../../../scripts/art/fxProjectiles.js";

export function drawFrame(ctx, info) {
    drawProjectileEffect(ctx, info);
}

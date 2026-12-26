/**
 * Directional muzzle flashes across 16 facings (GV01 / DS16 §2).
 */

import { drawMuzzleFlash } from "../../../scripts/art/fxMuzzleFlashes.js";

export function drawFrame(ctx, info) {
    drawMuzzleFlash(ctx, info);
}

/**
 * GV19 — Tall leaning brown-black bush-fire smoke column (alpha <= 0.60, DS16 §5).
 */
import { drawBushFireSmokeColumn } from "../../../scripts/art/bushFireEffects.js";

export function drawFrame(ctx, info) {
    drawBushFireSmokeColumn(ctx, info);
}

/**
 * GV16 — C19 rolling gas wall (chlorine, 8 directions + ends + corners + curl/split/pour, alpha <= 0.60).
 */
import { drawGasWall } from "../../../scripts/art/gasEffects.js";

export function drawFrame(ctx, info) {
    drawGasWall(ctx, "chlorine", info);
}

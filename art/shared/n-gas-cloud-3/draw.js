/**
 * GV16 — Crystal poison gas low cloud strength 3 (pale blue-grey, NEVER green, alpha <= 0.60).
 */
import { drawGasCloudTile } from "../../../scripts/art/gasEffects.js";

export function drawFrame(ctx, info) {
    drawGasCloudTile(ctx, { strength: 3, version: 1, ...info });
}

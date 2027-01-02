/**
 * GV16 — Joining crystal gas cloud variant v2 (m1..m15, soft drawn edge, alpha <= 0.60).
 */
import { drawGasCloudTile } from "../../../scripts/art/gasEffects.js";

export function drawFrame(ctx, info) {
    drawGasCloudTile(ctx, { strength: 3, version: 2, ...info });
}

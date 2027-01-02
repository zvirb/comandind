/**
 * GV18 — Ripe wheat fire animations (4 seamless versions, 8-dir leaning fronts,
 * corners, ends, ignition & dying stages).
 */
import { drawGrassFireFuelFrame } from "../../../scripts/art/grassFireEffects.js";

export function drawFrame(ctx, info) {
    drawGrassFireFuelFrame(ctx, "wheat", info);
}

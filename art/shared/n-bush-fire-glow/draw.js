/**
 * GV19 — Soft orange under-glow cast beneath burning trees at night.
 */
import { drawBushFireNightGlow } from "../../../scripts/art/bushFireEffects.js";

export function drawFrame(ctx, info) {
    drawBushFireNightGlow(ctx, info);
}

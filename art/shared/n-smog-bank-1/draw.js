/**
 * GV17 — Smog bank step 1 (Clean Skies light grey-brown haze, max alpha <= 0.24).
 * Dual-grid 16-corner Wang tiles m1..m15 + gather & thin animations.
 */
import { drawSmogBankTile } from "../../../scripts/art/smogEffects.js";

export function drawFrame(ctx, info) {
    drawSmogBankTile(ctx, 1, info);
}

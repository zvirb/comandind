/**
 * GV17 — Smog bank step 2 (Industrial Haze grey-brown, max alpha <= 0.36).
 * Dual-grid 16-corner Wang tiles m1..m15 + gather & thin animations.
 */
import { drawSmogBankTile } from "../../../scripts/art/smogEffects.js";

export function drawFrame(ctx, info) {
    drawSmogBankTile(ctx, 2, info);
}

/**
 * GV17 — Smog bank step 3 (Acid Smog dense yellow-brown pea-souper, max alpha <= 0.48).
 * Dual-grid 16-corner Wang tiles m1..m15 + gather & thin animations.
 */
import { drawSmogBankTile } from "../../../scripts/art/smogEffects.js";

export function drawFrame(ctx, info) {
    drawSmogBankTile(ctx, 3, info);
}

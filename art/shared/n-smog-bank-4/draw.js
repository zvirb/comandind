/**
 * GV17 — Smog bank step 4 (Blackout Crisis dark-soot pea-souper, max alpha <= 0.58).
 * Dual-grid 16-corner Wang tiles m1..m15 + gather & thin animations.
 */
import { drawSmogBankTile } from "../../../scripts/art/smogEffects.js";

export function drawFrame(ctx, info) {
    drawSmogBankTile(ctx, 4, info);
}

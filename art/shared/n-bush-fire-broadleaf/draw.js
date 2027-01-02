/**
 * GV19 — Bush fire overlays for broad-leaved trees (RA02 `n-trees-temperate`).
 * Zero tree geometry redrawn; composites directly at anchor [0.38, 0.58].
 */
import { drawBushFireTreeOverlay } from "../../../scripts/art/bushFireEffects.js";

export function drawFrame(ctx, info) {
    drawBushFireTreeOverlay(ctx, { ...info, familyId: "broadleaf" });
}

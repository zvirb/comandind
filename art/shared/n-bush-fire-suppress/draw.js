/**
 * GV19 — Bush fire suppression overlays: retardant foam blanket, rain dousing, rising steam.
 */
import { drawBushFireSuppressOverlay } from "../../../scripts/art/bushFireEffects.js";

export function drawFrame(ctx, info) {
    drawBushFireSuppressOverlay(ctx, info);
}

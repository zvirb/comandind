/**
 * GV17 — Smog atmospheric halos & glows for day, dusk, and night:
 * compact warm streetlamp Mie halos and dull coal-ember fire glows.
 */
import { drawSmogGlow } from "../../../scripts/art/smogEffects.js";

export function drawFrame(ctx, info) {
    drawSmogGlow(ctx, info);
}

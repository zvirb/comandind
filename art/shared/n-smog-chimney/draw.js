/**
 * GV17 — Dirty plant chimney smoke plumes in 4 London-1952 strengths.
 * Anchored at the stack mouth [0.5, 0.9]; opacity strictly <= 0.60 (DS16 §5).
 */
import { drawSmogChimneyPlume } from "../../../scripts/art/smogEffects.js";

export function drawFrame(ctx, info) {
    drawSmogChimneyPlume(ctx, info);
}

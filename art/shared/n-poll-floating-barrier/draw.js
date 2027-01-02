/**
 * GV28 (PL09) — Floating Barrier.
 */
import { drawPollutionFrame } from "../../../scripts/art/pollutionArt.js";

export function drawFrame(ctx, info) {
    drawPollutionFrame(ctx, "n-poll-floating-barrier", info);
}

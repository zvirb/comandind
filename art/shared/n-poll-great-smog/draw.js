/**
 * GV28 (PL10) — Great Smog Overlay.
 */
import { drawPollutionFrame } from "../../../scripts/art/pollutionArt.js";

export function drawFrame(ctx, info) {
    drawPollutionFrame(ctx, "n-poll-great-smog", info);
}

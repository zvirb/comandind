/**
 * GV28 (PL09) — Beach Cleanup.
 */
import { drawPollutionFrame } from "../../../scripts/art/pollutionArt.js";

export function drawFrame(ctx, info) {
    drawPollutionFrame(ctx, "n-poll-beach-cleanup", info);
}

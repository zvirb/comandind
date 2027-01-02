/**
 * GV28 (PL02) — Waiting Room (Adults).
 */
import { drawPollutionFrame } from "../../../scripts/art/pollutionArt.js";

export function drawFrame(ctx, info) {
    drawPollutionFrame(ctx, "n-poll-waiting-room", info);
}

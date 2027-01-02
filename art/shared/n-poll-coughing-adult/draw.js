/**
 * GV28 (PL03) — Coughing Adult.
 */
import { drawPollutionFrame } from "../../../scripts/art/pollutionArt.js";

export function drawFrame(ctx, info) {
    drawPollutionFrame(ctx, "n-poll-coughing-adult", info);
}

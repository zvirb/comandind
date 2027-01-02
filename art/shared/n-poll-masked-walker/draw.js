/**
 * GV28 (PL02) — Masked Adult Walker.
 */
import { drawPollutionFrame } from "../../../scripts/art/pollutionArt.js";

export function drawFrame(ctx, info) {
    drawPollutionFrame(ctx, "n-poll-masked-walker", info);
}

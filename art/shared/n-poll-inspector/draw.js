/**
 * GV28 (PL05) — Inspector With Case.
 */
import { drawPollutionFrame } from "../../../scripts/art/pollutionArt.js";

export function drawFrame(ctx, info) {
    drawPollutionFrame(ctx, "n-poll-inspector", info);
}

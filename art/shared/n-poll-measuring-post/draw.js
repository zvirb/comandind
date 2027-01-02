/**
 * GV28 (PL05) — Air Measuring Post.
 */
import { drawPollutionFrame } from "../../../scripts/art/pollutionArt.js";

export function drawFrame(ctx, info) {
    drawPollutionFrame(ctx, "n-poll-measuring-post", info);
}

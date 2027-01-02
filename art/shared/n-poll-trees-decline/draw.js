/**
 * GV28 (PL06) — Woods Decline (3 Steps).
 */
import { drawPollutionFrame } from "../../../scripts/art/pollutionArt.js";

export function drawFrame(ctx, info) {
    drawPollutionFrame(ctx, "n-poll-trees-decline", info);
}

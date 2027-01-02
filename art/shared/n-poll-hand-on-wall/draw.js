/**
 * GV28 (PL02) — Adult With Hand on Wall.
 */
import { drawPollutionFrame } from "../../../scripts/art/pollutionArt.js";

export function drawFrame(ctx, info) {
    drawPollutionFrame(ctx, "n-poll-hand-on-wall", info);
}

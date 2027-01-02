/**
 * GV28 (PL07) — Oil Slick.
 */
import { drawPollutionFrame } from "../../../scripts/art/pollutionArt.js";

export function drawFrame(ctx, info) {
    drawPollutionFrame(ctx, "n-poll-oil-slick", info);
}

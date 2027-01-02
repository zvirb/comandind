/**
 * GV28 (PL09) — Industrial Filter Unit.
 */
import { drawPollutionFrame } from "../../../scripts/art/pollutionArt.js";

export function drawFrame(ctx, info) {
    drawPollutionFrame(ctx, "n-poll-filter-unit", info);
}

/**
 * GV28 (PL07) — Parked 1950s Vehicle.
 */
import { drawPollutionFrame } from "../../../scripts/art/pollutionArt.js";

export function drawFrame(ctx, info) {
    drawPollutionFrame(ctx, "n-poll-parked-vehicle-rust", info);
}

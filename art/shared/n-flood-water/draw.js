/**
 * GV73 — Flood Water (3 depths × 8 dirs).
 */
import { drawFloodFrame } from "../../../scripts/art/floodArt.js";

export function drawFrame(ctx, info) {
    drawFloodFrame(ctx, "n-flood-water", info);
}

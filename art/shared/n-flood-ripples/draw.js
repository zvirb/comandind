/**
 * GV73 — Obstacle Ripples (Wall, Tree, Vehicle).
 */
import { drawFloodFrame } from "../../../scripts/art/floodArt.js";

export function drawFrame(ctx, info) {
    drawFloodFrame(ctx, "n-flood-ripples", info);
}

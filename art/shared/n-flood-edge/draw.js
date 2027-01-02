/**
 * GV73 — Soft Flood & Mud Wang Edges.
 */
import { drawFloodFrame } from "../../../scripts/art/floodArt.js";

export function drawFrame(ctx, info) {
    drawFloodFrame(ctx, "n-flood-edge", info);
}

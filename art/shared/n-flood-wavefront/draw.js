/**
 * GV73 — Foaming Wave Front (4 Dirs).
 */
import { drawFloodFrame } from "../../../scripts/art/floodArt.js";

export function drawFrame(ctx, info) {
    drawFloodFrame(ctx, "n-flood-wavefront", info);
}

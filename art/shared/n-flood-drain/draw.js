/**
 * GV73 — Spouting Drains & Culvert.
 */
import { drawFloodFrame } from "../../../scripts/art/floodArt.js";

export function drawFrame(ctx, info) {
    drawFloodFrame(ctx, "n-flood-drain", info);
}

/**
 * GV73 — Buildings in Water, Wet Line & Mud.
 */
import { drawFloodFrame } from "../../../scripts/art/floodArt.js";

export function drawFrame(ctx, info) {
    drawFloodFrame(ctx, "n-flood-building", info);
}

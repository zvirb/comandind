/**
 * GV73 — Dikes: Intact, Seep, Break & Pour.
 */
import { drawFloodFrame } from "../../../scripts/art/floodArt.js";

export function drawFrame(ctx, info) {
    drawFloodFrame(ctx, "n-flood-dike", info);
}

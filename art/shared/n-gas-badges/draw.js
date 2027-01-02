/**
 * GV16 — Soldier gas status badges (mask-on, coughing, choking-alert; zero blood).
 */
import { drawGasBadge } from "../../../scripts/art/gasSoldiers.js";

export function drawFrame(ctx, info) {
    drawGasBadge(ctx, info);
}

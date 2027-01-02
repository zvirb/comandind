/**
 * GV16 — Poison gas sources (rocket/mortar bursts, tank hiss, hazmat spray, crack jets, building bursts).
 */
import { drawGasSource } from "../../../scripts/art/gasEffects.js";

export function drawFrame(ctx, info) {
    drawGasSource(ctx, info);
}

/**
 * Parachuting fuel crate: falling, landed, and nearly empty states (GV07 / SupplyOverlay).
 */

import { drawFuelCrateFrame } from "../../../scripts/art/supplyDropArt.js";

export function drawFrame(ctx, info) {
    drawFuelCrateFrame(ctx, info);
}

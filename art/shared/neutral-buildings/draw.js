/**
 * Neutral capturable tech buildings & civilian structures (GT06 / DS15 / Q48).
 */

import { drawNeutralBuilding } from "../../../scripts/art/neutralBuildings.js";

export function drawFrame(ctx, info) {
    drawNeutralBuilding(ctx, info);
}

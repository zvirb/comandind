/**
 * Marine oil seeps, burning water-slicks, and oil-fire column animations (GT08 / Q68 / HM08 / EC16).
 */

import { drawMarineOilHazard } from "../../../scripts/art/marineOilArt.js";

export function drawFrame(ctx, info) {
    drawMarineOilHazard(ctx, info);
}

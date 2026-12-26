/**
 * Cherenkovite crystal fields (green & blue, 12 stages each) and diesel seep (GT05 / DS15).
 */

import { drawCherenkoviteField } from "../../../scripts/art/resourceArt.js";

export function drawFrame(ctx, info) {
    drawCherenkoviteField(ctx, info);
}

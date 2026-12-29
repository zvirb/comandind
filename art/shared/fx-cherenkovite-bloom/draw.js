/**
 * Organic-to-crystal bloom (4 non-gory variants), 4 ground-seeding stages,
 * and UN flamethrower steam-and-ash burn-off frames (GV113 / Q87 / GT09).
 */

import { drawCherenkoviteBloomEffect } from "../../../scripts/art/fxCherenkoviteSpray.js";

export function drawFrame(ctx, info) {
    drawCherenkoviteBloomEffect(ctx, info);
}

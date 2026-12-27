/** Bullets, shells, bombs, rockets and their smoke, pointing to the right (DS16 §1). Made with scripts/art/hd/fx. */

import { drawArcBeam } from "../../../scripts/art/fxArcs.js";
import { createStripDrawer } from "../../../scripts/art/sliceSheet.js";

const drawStrip = createStripDrawer("fx-projectiles");

export function drawFrame(ctx, info) {
    if (info.animation === "arc-beam") drawArcBeam(ctx, info);
    else drawStrip(ctx, info);
}

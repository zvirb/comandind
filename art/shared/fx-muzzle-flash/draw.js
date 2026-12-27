/** Gun flashes with their smoke, pointing to the right (DS16 §2). Made with scripts/art/hd/fx. */

import { drawArcFlash } from "../../../scripts/art/fxArcs.js";
import { createStripDrawer } from "../../../scripts/art/sliceSheet.js";

const drawStrip = createStripDrawer("fx-muzzle-flash");

export function drawFrame(ctx, info) {
    if (info.animation === "arc") drawArcFlash(ctx, info);
    else drawStrip(ctx, info);
}

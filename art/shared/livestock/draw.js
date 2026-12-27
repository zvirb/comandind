/** Single animals of wild herds and farms, grazing and walking (EC14). */

import { drawAnimal } from "../../../scripts/art/livestock.js";

export function drawFrame(ctx, info) {
    if (info.layer === "base") drawAnimal(ctx, info);
}

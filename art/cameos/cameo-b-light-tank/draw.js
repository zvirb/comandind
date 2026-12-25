import { renderCameo } from "../../../scripts/art/cameo.js";
import { renderUnit } from "../../../scripts/art/models/factionB.js";
export function drawFrame(ctx, info) { renderCameo(ctx, info, "factionB", "light-tank", (c, i) => renderUnit(c, i, "light-tank")); }

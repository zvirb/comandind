import { renderCameo } from "../../../scripts/art/cameo.js";
import { renderUnit } from "../../../scripts/art/models/factionA.js";
export function drawFrame(ctx, info) { renderCameo(ctx, info, "factionA", "main-tank", (c, i) => renderUnit(c, i, "main-tank")); }

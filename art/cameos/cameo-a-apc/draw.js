import { renderCameo } from "../../../scripts/art/cameo.js";
import { renderUnit } from "../../../scripts/art/models/factionA.js";
export function drawFrame(ctx, info) { renderCameo(ctx, info, "factionA", "apc", (c, i) => renderUnit(c, i, "apc")); }

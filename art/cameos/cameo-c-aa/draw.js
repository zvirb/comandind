import { renderCameo } from "../../../scripts/art/cameo.js";
import { renderUnit } from "../../../scripts/art/models/factionC.js";
export function drawFrame(ctx, info) { renderCameo(ctx, info, "factionC", "aa", (c, i) => renderUnit(c, i, "aa")); }

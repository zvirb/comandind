import { renderCameo } from "../../../scripts/art/cameo.js";
import { renderUnit } from "../../../scripts/art/models/factionC.js";
export function drawFrame(ctx, info) { renderCameo(ctx, info, "factionC", "engineer", (c, i) => renderUnit(c, i, "engineer")); }

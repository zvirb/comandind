import { buildParkOrPlotBuilding } from "/hd/civilian-parks-and-plots.mjs";

export function buildBuilding(THREE, materials) {
    return buildParkOrPlotBuilding(THREE, materials, { id: "n-2050-street-tree-plane-md" });
}

import { buildParkOrPlotBuilding } from "/hd/civilian-parks-and-plots.mjs";

export function buildBuilding(THREE, materials) {
    return buildParkOrPlotBuilding(THREE, materials, { id: "n-1950-playground-climbing-frame" });
}

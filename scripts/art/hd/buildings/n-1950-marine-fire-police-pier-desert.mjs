import { buildWaterfrontBuilding } from "/hd/civilian-waterfront.mjs";

export function buildBuilding(THREE, materials) {
    return buildWaterfrontBuilding(THREE, materials, { id: "n-1950-marine-fire-police-pier-desert" });
}

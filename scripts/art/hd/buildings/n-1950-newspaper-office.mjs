import { buildCampCairoBuilding } from "/hd/civilian-camp-cairo.mjs";

export function buildBuilding(THREE, materials) {
    return buildCampCairoBuilding(THREE, materials, { kind: "newspaper-office" });
}

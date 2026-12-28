import { buildIndustrialEstateBuilding } from "/hd/civilian-industrial-estate.mjs";

export function buildBuilding(THREE, materials) {
    return buildIndustrialEstateBuilding(THREE, materials, { kind: "estate-boiler-house" });
}

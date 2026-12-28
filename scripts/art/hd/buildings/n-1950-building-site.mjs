import { buildCityIndustryBuilding } from "/hd/civilian-city-industry.mjs";

export function buildBuilding(THREE, materials) {
    return buildCityIndustryBuilding(THREE, materials, { kind: "building-site" });
}

import { buildMajorCityIndustryBuilding } from "/hd/civilian-major-city-industry.mjs";

export function buildBuilding(THREE, materials) {
    return buildMajorCityIndustryBuilding(THREE, materials, { kind: "city-power-plant-cold" });
}

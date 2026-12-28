import { buildMajorCityBuilding } from "/hd/civilian-major-city.mjs";

export function buildBuilding(THREE, materials) {
    return buildMajorCityBuilding(THREE, materials, { kind: "uni-lecture-hall" });
}

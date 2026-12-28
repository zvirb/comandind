import { buildCityPublicBuilding } from "/hd/civilian-city-public.mjs";

export function buildBuilding(THREE, materials) {
    return buildCityPublicBuilding(THREE, materials, { kind: "office-building-2" });
}

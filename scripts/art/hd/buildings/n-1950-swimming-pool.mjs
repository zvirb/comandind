import { buildCityLeisureBuilding } from "/hd/civilian-city-leisure.mjs";

export function buildBuilding(THREE, materials) {
    return buildCityLeisureBuilding(THREE, materials, { kind: "swimming-pool" });
}

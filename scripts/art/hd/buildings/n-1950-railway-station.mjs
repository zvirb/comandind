import { buildCityTransportBuilding } from "/hd/civilian-city-transport.mjs";

export function buildBuilding(THREE, materials) {
    return buildCityTransportBuilding(THREE, materials, { kind: "railway-station" });
}

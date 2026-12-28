import { buildMainStreetBuilding } from "/hd/civilian-main-street.mjs";

export function buildBuilding(THREE, materials) {
    return buildMainStreetBuilding(THREE, materials, { kind: "department-store" });
}

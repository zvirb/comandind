import { buildMiddleEastCountryBuilding } from "/hd/civilian-middle-east-country.mjs";

export function buildBuilding(THREE, materials) {
    return buildMiddleEastCountryBuilding(THREE, materials, { kind: "mudbrick-house-2" });
}

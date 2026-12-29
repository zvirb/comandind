import { buildMiddleEastTownBuilding } from "/hd/civilian-middle-east-town.mjs";

export function buildBuilding(THREE, materials) {
    return buildMiddleEastTownBuilding(THREE, materials, { kind: "southern-tower-house" });
}

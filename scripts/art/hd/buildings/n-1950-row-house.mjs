import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "brick-terrace",
        variantIndex: 0,
        seed: 1214,
        snow: false
    });
}

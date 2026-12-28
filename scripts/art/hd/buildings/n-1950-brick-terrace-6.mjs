import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "brick-terrace",
        variantIndex: 5,
        seed: 3342,
        snow: false
    });
}

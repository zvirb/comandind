import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "brick-terrace",
        variantIndex: 7,
        seed: 3356,
        snow: false
    });
}

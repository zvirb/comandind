import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "brick-terrace",
        variantIndex: 6,
        seed: 3349,
        snow: false
    });
}

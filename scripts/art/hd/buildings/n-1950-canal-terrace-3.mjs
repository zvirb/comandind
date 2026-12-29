import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "canal-terrace",
        variantIndex: 2,
        seed: 3521,
        snow: false
    });
}

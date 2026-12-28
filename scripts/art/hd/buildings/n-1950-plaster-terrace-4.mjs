import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "plaster-terrace",
        variantIndex: 3,
        seed: 3428,
        snow: false
    });
}

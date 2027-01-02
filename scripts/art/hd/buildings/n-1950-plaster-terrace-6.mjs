import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "plaster-terrace",
        variantIndex: 5,
        seed: 3442,
        snow: false
    });
}

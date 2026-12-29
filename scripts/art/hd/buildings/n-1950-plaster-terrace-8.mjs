import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "plaster-terrace",
        variantIndex: 7,
        seed: 3456,
        snow: false
    });
}

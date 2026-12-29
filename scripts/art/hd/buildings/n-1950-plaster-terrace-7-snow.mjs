import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "plaster-terrace",
        variantIndex: 6,
        seed: 3499,
        snow: true
    });
}

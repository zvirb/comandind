import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "plaster-terrace",
        variantIndex: 1,
        seed: 3414,
        snow: false
    });
}

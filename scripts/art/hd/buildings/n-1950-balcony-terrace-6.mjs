import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "balcony-terrace",
        variantIndex: 5,
        seed: 3642,
        snow: false
    });
}

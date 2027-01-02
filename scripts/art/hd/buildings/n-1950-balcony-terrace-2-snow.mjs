import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "balcony-terrace",
        variantIndex: 1,
        seed: 3664,
        snow: true
    });
}

import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "balcony-terrace",
        variantIndex: 4,
        seed: 3635,
        snow: false
    });
}

import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "balcony-terrace",
        variantIndex: 6,
        seed: 3649,
        snow: false
    });
}

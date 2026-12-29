import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "canal-terrace",
        variantIndex: 1,
        seed: 3564,
        snow: true
    });
}

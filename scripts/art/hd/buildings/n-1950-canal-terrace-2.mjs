import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "canal-terrace",
        variantIndex: 1,
        seed: 3514,
        snow: false
    });
}

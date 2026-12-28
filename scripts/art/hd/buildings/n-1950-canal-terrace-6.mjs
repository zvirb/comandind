import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "canal-terrace",
        variantIndex: 5,
        seed: 3542,
        snow: false
    });
}

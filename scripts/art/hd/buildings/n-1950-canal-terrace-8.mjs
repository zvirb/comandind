import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "canal-terrace",
        variantIndex: 7,
        seed: 3556,
        snow: false
    });
}

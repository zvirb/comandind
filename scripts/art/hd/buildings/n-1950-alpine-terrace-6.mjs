import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "alpine-terrace",
        variantIndex: 5,
        seed: 3742,
        snow: false
    });
}

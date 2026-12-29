import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "alpine-terrace",
        variantIndex: 7,
        seed: 3756,
        snow: false
    });
}

import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "alpine-terrace",
        variantIndex: 0,
        seed: 3707,
        snow: false
    });
}

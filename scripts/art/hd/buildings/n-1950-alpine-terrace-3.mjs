import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "alpine-terrace",
        variantIndex: 2,
        seed: 3721,
        snow: false
    });
}

import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "alpine-terrace",
        variantIndex: 1,
        seed: 3764,
        snow: true
    });
}

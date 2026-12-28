import { buildTerraceHouse } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceHouse(THREE, materials, {
        familyId: "balcony-terrace",
        variantIndex: 2,
        seed: 3621,
        snow: false
    });
}

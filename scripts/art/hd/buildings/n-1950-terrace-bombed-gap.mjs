import { buildTerraceBombedGap } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceBombedGap(THREE, materials, { snow: false, seed: 3901 });
}

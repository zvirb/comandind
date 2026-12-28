import { buildTerraceBombedGap } from "/hd/civilian-terrace.mjs";

export function buildBuilding(THREE, materials) {
    return buildTerraceBombedGap(THREE, materials, { snow: true, seed: 3910 });
}

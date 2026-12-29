import { buildBigTownBuilding } from "/hd/civilian-big-town.mjs";

export function buildBuilding(THREE, materials) {
    return buildBigTownBuilding(THREE, materials, { kind: "signal-box-siding" });
}

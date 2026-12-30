import { buildAirfieldPart } from "/hd/airfield-parts.mjs";

export function buildBuilding(THREE, materials) {
    return buildAirfieldPart(THREE, materials, { kind: "runway-piece", faction: "factionC" });
}

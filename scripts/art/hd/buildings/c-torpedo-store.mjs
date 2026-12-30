import { buildNavalPortPart } from "/hd/naval-port-parts.mjs";

export function buildBuilding(THREE, materials) {
    return buildNavalPortPart(THREE, materials, { kind: "torpedo-store", faction: "factionC" });
}

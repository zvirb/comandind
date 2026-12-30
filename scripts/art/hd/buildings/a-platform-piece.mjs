import { buildStationPart } from "/hd/station-parts.mjs";

export function buildBuilding(THREE, materials) {
    return buildStationPart(THREE, materials, { kind: "platform-piece", faction: "factionA" });
}

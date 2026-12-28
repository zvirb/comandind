import { buildHarbourBuilding } from "/hd/civilian-harbour-buildings.mjs";

export function buildBuilding(THREE, materials) {
    return buildHarbourBuilding(THREE, materials, { kind: "fishing-boats" });
}

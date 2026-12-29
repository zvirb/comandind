import { buildTownGatheringBuilding } from "/hd/civilian-town-gathering.mjs";

export function buildBuilding(THREE, materials) {
    return buildTownGatheringBuilding(THREE, materials, { id: "n-1950-woodcutters-hut-desert" });
}

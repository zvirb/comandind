import { buildStoryPlaceBuilding } from "/hd/civilian-story-places.mjs";

export function buildBuilding(THREE, materials) {
    return buildStoryPlaceBuilding(THREE, materials, { kind: "harvester-loading-bay" });
}

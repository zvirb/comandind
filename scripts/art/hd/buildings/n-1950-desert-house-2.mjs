/**
 * CV02 — Desert coast house variant 2 (`n-1950-desert-house-2`, 1x1).
 * Two-storey warm ochre plaster house with green shutters, rooftop stair-box
 * terrace, oil lamp and terracotta roof vents.
 */
import { buildCivilianHouse } from "/hd/civilian-house.mjs";

export function buildBuilding(THREE, materials) {
    return buildCivilianHouse(THREE, materials, {
        recipeId: "desert-house",
        seed: 202,
        kitId: "coastal-stone",
        era: "1950s",
        widthTiles: 1,
        depthTiles: 1,
        floors: 2,
        roof: "flat-edge",
        front: "balcony",
        doorSide: "right",
        windowStyle: "shuttered",
        hasShutters: true,
        chimneySide: "right",
        roofExtra: "vents",
        massing: "terrace-left",
        wear: 0.35,
        fixedParts: {}
    });
}

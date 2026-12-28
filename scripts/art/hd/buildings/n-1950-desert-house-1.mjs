/**
 * CV02 — Desert coast house variant 1 (`n-1950-desert-house-1`, 1x1).
 * Single-storey whitewashed plaster coastal house with ochre plinth, blue
 * shutters, oil lamp, chimney smoke and rooftop washing line.
 */
import { buildCivilianHouse } from "/hd/civilian-house.mjs";

export function buildBuilding(THREE, materials) {
    return buildCivilianHouse(THREE, materials, {
        recipeId: "desert-house",
        seed: 101,
        kitId: "coastal-stone",
        era: "1950s",
        widthTiles: 1,
        depthTiles: 1,
        floors: 1,
        roof: "flat-edge",
        front: "steps",
        doorSide: "left",
        windowStyle: "shuttered",
        hasShutters: true,
        chimneySide: "left",
        roofExtra: "washing-line",
        massing: "full",
        wear: 0.25,
        fixedParts: {}
    });
}

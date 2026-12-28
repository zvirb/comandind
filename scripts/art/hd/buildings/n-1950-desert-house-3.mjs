/**
 * CV02 — Desert coast house variant 3 (`n-1950-desert-house-3`, 1x1).
 * Single-storey sand-plaster house with low plastered roof dome, teal shutters,
 * wooden door, oil lamp and rooftop timber water tank.
 */
import { buildCivilianHouse } from "/hd/civilian-house.mjs";

export function buildBuilding(THREE, materials) {
    return buildCivilianHouse(THREE, materials, {
        recipeId: "desert-house",
        seed: 303,
        kitId: "coastal-stone",
        era: "1950s",
        widthTiles: 1,
        depthTiles: 1,
        floors: 1,
        roof: "dome",
        front: "plain",
        doorSide: "left",
        windowStyle: "shuttered",
        hasShutters: true,
        chimneySide: "left",
        roofExtra: "water-tank",
        massing: "full",
        wear: 0.3,
        fixedParts: {}
    });
}

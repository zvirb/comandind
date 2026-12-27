import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForBuilding } from "../../../scripts/art/buildingCatalog.js";

export const drawFrame = createSheetDrawer("b-1950-minefield", spriteJsonForBuilding("b-1950-minefield"), "buildings");

import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForBuilding } from "../../../scripts/art/buildingCatalog.js";

export const drawFrame = createSheetDrawer("n-2050-playground", spriteJsonForBuilding("n-2050-playground"), "buildings");

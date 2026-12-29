import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForBuilding } from "../../../scripts/art/buildingCatalog.js";

export const drawFrame = createSheetDrawer("a-runway-piece", spriteJsonForBuilding("runway-piece"), "buildings");

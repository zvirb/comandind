import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForBuilding } from "../../../scripts/art/buildingCatalog.js";

export const drawFrame = createSheetDrawer("c-spore-tower", spriteJsonForBuilding("spore-tower"), "buildings");

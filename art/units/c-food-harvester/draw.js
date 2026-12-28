import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-food-harvester", spriteJsonForUnit("food-harvester", { faction: "factionC", applyNewSizes: true }));

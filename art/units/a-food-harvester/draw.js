import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-food-harvester", spriteJsonForUnit("food-harvester", { faction: "factionA", applyNewSizes: true }));

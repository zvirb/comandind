import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-food-harvester", spriteJsonForUnit("food-harvester", { faction: "factionB", applyNewSizes: true }));

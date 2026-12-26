import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-bomber", spriteJsonForUnit("bomber", { faction: "factionB", applyNewSizes: true }));

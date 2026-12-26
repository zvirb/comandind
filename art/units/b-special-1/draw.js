import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-special-1", spriteJsonForUnit("special-1", { faction: "factionB", applyNewSizes: true }));

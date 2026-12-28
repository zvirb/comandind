import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-gunboat", spriteJsonForUnit("gunboat", { faction: "factionB", applyNewSizes: true }));

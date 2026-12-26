import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-special-2", spriteJsonForUnit("special-2", { faction: "factionA", applyNewSizes: true }));

import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-main-tank", spriteJsonForUnit("main-tank", { faction: "factionA", applyNewSizes: true }));

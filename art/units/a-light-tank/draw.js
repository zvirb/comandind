import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-light-tank", spriteJsonForUnit("light-tank", { faction: "factionA", applyNewSizes: true }));

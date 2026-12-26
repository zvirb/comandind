import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-main-tank", spriteJsonForUnit("main-tank", { faction: "factionC", applyNewSizes: true }));

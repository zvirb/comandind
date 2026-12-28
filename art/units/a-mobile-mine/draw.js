import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-mobile-mine", spriteJsonForUnit("mobile-mine", { faction: "factionA", applyNewSizes: true }));

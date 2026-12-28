import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-mobile-mine", spriteJsonForUnit("mobile-mine", { faction: "factionC", applyNewSizes: true }));

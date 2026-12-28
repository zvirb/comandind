import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-mobile-mine", spriteJsonForUnit("mobile-mine", { faction: "factionB", applyNewSizes: true }));

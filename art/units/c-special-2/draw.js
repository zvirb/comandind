import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-special-2", spriteJsonForUnit("special-2", { faction: "factionC", applyNewSizes: true }));

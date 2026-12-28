import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-bomber", spriteJsonForUnit("bomber", { faction: "factionC", applyNewSizes: true, id: "c-bomber" }));

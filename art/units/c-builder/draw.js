import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-builder", spriteJsonForUnit("builder", { faction: "factionC", applyNewSizes: true }));

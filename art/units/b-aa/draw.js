import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-aa", spriteJsonForUnit("aa", { faction: "factionB", applyNewSizes: true }));

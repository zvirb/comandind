import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-light-tank", spriteJsonForUnit("light-tank", { faction: "factionB", applyNewSizes: true }));

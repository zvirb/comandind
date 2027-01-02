import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-1950-transport-helicopter", spriteJsonForUnit("air", { faction: "factionA", applyNewSizes: true }));

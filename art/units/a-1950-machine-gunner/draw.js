import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-1950-machine-gunner", spriteJsonForUnit("rifle", { faction: "factionA", applyNewSizes: true }));

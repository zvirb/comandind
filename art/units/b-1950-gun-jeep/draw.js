import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-1950-gun-jeep", spriteJsonForUnit("light-tank", { faction: "factionB", applyNewSizes: true }));

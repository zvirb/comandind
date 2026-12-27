import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-1950-troop-truck", spriteJsonForUnit("apc", { faction: "factionB", applyNewSizes: true }));

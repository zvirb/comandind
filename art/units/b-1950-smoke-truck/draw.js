import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-1950-smoke-truck", spriteJsonForUnit("special-2", { faction: "factionB", applyNewSizes: true }));

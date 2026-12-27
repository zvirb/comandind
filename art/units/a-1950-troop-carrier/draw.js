import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-1950-troop-carrier", spriteJsonForUnit("apc", { faction: "factionA", applyNewSizes: true }));

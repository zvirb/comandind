import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-artillery", spriteJsonForUnit("artillery", { faction: "factionA", applyNewSizes: true }));

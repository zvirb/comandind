import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-artillery", spriteJsonForUnit("artillery", { faction: "factionB", applyNewSizes: true }));

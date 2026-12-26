import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-apc", spriteJsonForUnit("apc", { faction: "factionB", applyNewSizes: true }));
